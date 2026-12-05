import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import 'package:uuid/uuid.dart';

import '../../auth/providers/auth_provider.dart';

class TripTrackingService {
  TripTrackingService._();

  static final TripTrackingService instance = TripTrackingService._();

  static const _uuid = Uuid();
  static const _batchSize = 100;

  Database? _database;
  StreamSubscription<Position>? _positionSubscription;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySubscription;

  String? _activeTripId;
  bool _syncing = false;
  Future<void> _saveQueue = Future<void>.value();

  String? get activeTripId => _activeTripId;
  bool get isTracking => _positionSubscription != null;

  Future<void> initialize() async {
    if (_database != null) return;

    final databasePath = await getDatabasesPath();

    _database = await openDatabase(
      p.join(databasePath, 'fleettrack_tracking.db'),
      version: 1,
      onCreate: (db, version) async {
        await db.execute('''
          CREATE TABLE gps_points (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            clientEventId TEXT NOT NULL UNIQUE,
            tripId TEXT NOT NULL,
            payload TEXT NOT NULL,
            recordedAt TEXT NOT NULL
          )
        ''');

        await db.execute('''
          CREATE INDEX gps_points_trip_idx
          ON gps_points(tripId, recordedAt)
        ''');

        await db.execute('''
          CREATE TABLE tracking_state (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            activeTripId TEXT
          )
        ''');

        await db.insert('tracking_state', {'id': 1, 'activeTripId': null});
      },
    );

    _connectivitySubscription ??= Connectivity().onConnectivityChanged.listen((
      results,
    ) {
      if (!results.contains(ConnectivityResult.none)) {
        unawaited(syncPending());
      }
    });
  }

  Future<String?> restoreActiveTripId() async {
    await initialize();

    final rows = await _database!.query(
      'tracking_state',
      columns: ['activeTripId'],
      where: 'id = ?',
      whereArgs: [1],
    );

    if (rows.isEmpty) return null;

    final value = rows.first['activeTripId'] as String?;
    _activeTripId = value;
    return value;
  }

  Future<void> startTracking(String tripId) async {
    await initialize();

    if (_positionSubscription != null) {
      if (_activeTripId == tripId) return;
      throw StateError('Another trip is already being tracked');
    }

    final serviceEnabled = await Geolocator.isLocationServiceEnabled();

    if (!serviceEnabled) {
      throw StateError('Please enable location services on your device');
    }

    var permission = await Geolocator.checkPermission();

    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }

    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      throw StateError('Location permission is required to track this trip');
    }

    await _database!.update(
      'tracking_state',
      {'activeTripId': tripId},
      where: 'id = ?',
      whereArgs: [1],
    );

    _activeTripId = tripId;

    final LocationSettings settings;
    if (Platform.isAndroid) {
      settings = AndroidSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        distanceFilter: 25,
        intervalDuration: const Duration(seconds: 15),
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'FleetTrack trip tracking',
          notificationText: 'Your active trip location is being recorded',
          notificationChannelName: 'FleetTrack location tracking',
          enableWakeLock: true,
          setOngoing: true,
        ),
      );
    } else if (Platform.isIOS || Platform.isMacOS) {
      settings = AppleSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        distanceFilter: 25,
        activityType: ActivityType.automotiveNavigation,
        pauseLocationUpdatesAutomatically: false,
        // Keeps sending location updates while the app is in the background
        // (requires NSLocationAlwaysAndWhenInUseUsageDescription in Info.plist
        // and UIBackgroundModes: location).
        allowBackgroundLocationUpdates: true,
        showBackgroundLocationIndicator: true,
      );
    } else {
      settings = const LocationSettings(
        accuracy: LocationAccuracy.bestForNavigation,
        distanceFilter: 25,
      );
    }

    _positionSubscription =
        Geolocator.getPositionStream(locationSettings: settings).listen(
          (position) {
            debugPrint(
              '[GPS] Stream fix: ${position.latitude}, '
              '${position.longitude}, accuracy=${position.accuracy}m',
            );
            _saveQueue = _saveQueue
                .then((_) => _savePosition(position))
                .catchError((Object error) {
                  debugPrint('GPS location save failed: $error');
                });
          },
          onError: (Object error) {
            debugPrint('GPS tracking error: $error');
          },
        );

    debugPrint('[GPS] Location stream started for trip $tripId');

    unawaited(
      Geolocator.getCurrentPosition(
            locationSettings: const LocationSettings(
              accuracy: LocationAccuracy.high,
              timeLimit: Duration(seconds: 20),
            ),
          )
          .then((position) {
            debugPrint(
              '[GPS] Initial fix: ${position.latitude}, '
              '${position.longitude}, accuracy=${position.accuracy}m',
            );
            _saveQueue = _saveQueue.then((_) => _savePosition(position));
          })
          .catchError((Object error) {
            debugPrint('[GPS] Initial location request failed: $error');
          }),
    );

    unawaited(syncPending());
  }

  Future<void> _savePosition(Position position) async {
    final tripId = _activeTripId;
    if (tripId == null) return;

    final eventId = _uuid.v4();
    final recordedAt = position.timestamp.toUtc().toIso8601String();

    final payload = <String, dynamic>{
      'clientEventId': eventId,
      'latitude': position.latitude,
      'longitude': position.longitude,
      'recordedAt': recordedAt,
      'accuracyMeters': position.accuracy,
      'speedKph': position.speed < 0 ? 0 : position.speed * 3.6,
      'heading': position.heading < 0 ? 0 : position.heading,
    };

    await _database!.insert('gps_points', {
      'clientEventId': eventId,
      'tripId': tripId,
      'payload': jsonEncode(payload),
      'recordedAt': recordedAt,
    }, conflictAlgorithm: ConflictAlgorithm.ignore);

    final pending = await _database!.rawQuery(
      'SELECT COUNT(*) AS count FROM gps_points WHERE tripId = ?',
      [tripId],
    );

    final count = Sqflite.firstIntValue(pending) ?? 0;

    if (count >= 1) {
      unawaited(syncPending());
    }
  }

  Future<int> pendingCount() async {
    await initialize();

    final result = await _database!.rawQuery(
      'SELECT COUNT(*) AS count FROM gps_points',
    );

    return Sqflite.firstIntValue(result) ?? 0;
  }

  Future<void> syncPending() async {
    if (_syncing) return;

    await initialize();
    _syncing = true;

    try {
      while (true) {
        final rows = await _database!.query(
          'gps_points',
          orderBy: 'id ASC',
          limit: _batchSize,
        );

        if (rows.isEmpty) break;

        final tripGroups = <String, List<Map<String, Object?>>>{};

        for (final row in rows) {
          final tripId = row['tripId'] as String;
          tripGroups.putIfAbsent(tripId, () => []).add(row);
        }

        for (final entry in tripGroups.entries) {
          final tripId = entry.key;
          final group = entry.value;

          try {
            await AuthService.client.post(
              '/trips/$tripId/gps/sync',
              data: {
                'locations': group.map((row) {
                  return jsonDecode(row['payload'] as String)
                      as Map<String, dynamic>;
                }).toList(),
              },
            );

            final ids = group
                .map((row) => row['clientEventId'] as String)
                .toList();

            final placeholders = List.filled(ids.length, '?').join(',');

            await _database!.delete(
              'gps_points',
              where: 'clientEventId IN ($placeholders)',
              whereArgs: ids,
            );
          } catch (error) {
            // Keep failed points in SQLite. Their UUIDs remain unchanged
            // so the server can safely deduplicate a later retry.
            debugPrint('GPS sync deferred for trip $tripId: $error');
          }
        }

        // Avoid repeatedly retrying the same failed batch in this run.
        break;
      }
    } finally {
      _syncing = false;
    }
  }

  Future<void> pauseTracking() async {
    await _positionSubscription?.cancel();
    _positionSubscription = null;

    // Wait for any location event already received to finish saving.
    await _saveQueue;
  }

  Future<void> clearActiveTripState() async {
    await pauseTracking();

    // Clear only the active-trip pointer. Never delete queued GPS records here.
    await _database!.update(
      'tracking_state',
      {'activeTripId': null},
      where: 'id = ?',
      whereArgs: [1],
    );

    _activeTripId = null;
  }

  Future<void> flushPending() async {
    var remaining = await pendingCount();

    while (remaining > 0) {
      await syncPending();

      final afterSync = await pendingCount();

      if (afterSync >= remaining) {
        throw StateError(
          '$afterSync GPS locations are still waiting to sync. '
          'Check your internet connection and try again.',
        );
      }

      remaining = afterSync;
    }
  }

  Future<void> stopTracking() async {
    await pauseTracking();
    await flushPending();

    await _database?.update(
      'tracking_state',
      {'activeTripId': null},
      where: 'id = ?',
      whereArgs: [1],
    );

    _activeTripId = null;
  }

  Future<void> dispose() async {
    await _positionSubscription?.cancel();
    await _connectivitySubscription?.cancel();
    await _database?.close();

    _positionSubscription = null;
    _connectivitySubscription = null;
    _database = null;
  }
}
