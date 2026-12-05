import '../services/odometer_photo_upload_service.dart';

import 'package:image_picker/image_picker.dart';
import 'package:flutter/foundation.dart';

import '../../auth/providers/auth_provider.dart';
import '../services/trip_tracking_service.dart';

class VehicleOption {
  final String id;
  final String registrationNumber;
  final String make;
  final String model;
  final double currentOdometer;

  const VehicleOption({
    required this.id,
    required this.registrationNumber,
    required this.make,
    required this.model,
    required this.currentOdometer,
  });

  factory VehicleOption.fromJson(Map<String, dynamic> json) {
    return VehicleOption(
      id: json['id'] as String,
      registrationNumber: json['registrationNumber'] as String,
      make: json['make'] as String? ?? '',
      model: json['model'] as String? ?? '',
      currentOdometer:
          double.tryParse(json['currentOdometer']?.toString() ?? '') ?? 0.0,
    );
  }
}

class PendingTrip {
  final String id;
  final String tripNumber;
  final String source;
  final String destination;
  final String vehicle;
  final double currentOdometer;

  const PendingTrip({
    required this.id,
    required this.tripNumber,
    required this.source,
    required this.destination,
    required this.vehicle,
    required this.currentOdometer,
  });

  factory PendingTrip.fromJson(Map<String, dynamic> json) {
    final vehicleData = json['vehicle'] is Map
        ? Map<String, dynamic>.from(json['vehicle'] as Map)
        : <String, dynamic>{};

    return PendingTrip(
      id: json['id'] as String,
      tripNumber: json['tripNumber']?.toString() ?? 'Trip',
      source: json['startLocation']?.toString() ?? 'Unknown',
      destination: json['endLocation']?.toString() ?? 'Unknown',
      vehicle:
          vehicleData['registrationNumber']?.toString() ??
          'Vehicle unavailable',
      currentOdometer:
          double.tryParse(vehicleData['currentOdometer']?.toString() ?? '') ??
          0.0,
    );
  }
}

class ActiveTrip {
  final String id;
  final String tripNumber;
  final String source;
  final String destination;
  final String vehicle;
  final double odometer;
  final DateTime startedAt;

  const ActiveTrip({
    required this.id,
    required this.tripNumber,
    required this.source,
    required this.destination,
    required this.vehicle,
    required this.odometer,
    required this.startedAt,
  });

  factory ActiveTrip.fromJson(Map<String, dynamic> json) {
    return ActiveTrip(
      id: json['id'] as String,
      tripNumber: json['tripNumber'] as String,
      source: json['startLocation'] as String,
      destination: json['endLocation'] as String,
      vehicle:
          (json['vehicle'] as Map<String, dynamic>)['registrationNumber']
              as String,
      odometer: double.tryParse(json['startOdometer']?.toString() ?? '') ?? 0.0,
      startedAt: DateTime.parse(
        json['startedAt'] as String? ?? json['createdAt'] as String,
      ),
    );
  }
}

class TripStore extends ChangeNotifier {
  TripStore._();

  static final TripStore instance = TripStore._();

  ActiveTrip? activeTrip;
  List<PendingTrip> pendingTrips = [];
  bool isLoading = false;

  bool get isTracking => TripTrackingService.instance.isTracking;

  Future<void> resumeTracking() async {
    final trip = activeTrip;
    if (trip == null) {
      throw StateError('There is no active trip');
    }

    await TripTrackingService.instance.startTracking(trip.id);
    notifyListeners();
  }

  Future<List<VehicleOption>> getAvailableVehicles() async {
    try {
      final response = await AuthService.client.get('/vehicles/available');
      final data = response.data as List;

      debugPrint(
        '[VehicleDiagnostic] HTTP ${response.statusCode}, '
        'vehicles returned: ${data.length}',
      );

      return data
          .map(
            (item) =>
                VehicleOption.fromJson(Map<String, dynamic>.from(item as Map)),
          )
          .toList();
    } catch (error) {
      debugPrint('[VehicleDiagnostic] Request failed: $error');
      rethrow;
    }
  }

  Future<void> restoreActiveTrip() async {
    isLoading = true;
    notifyListeners();

    try {
      await TripTrackingService.instance.initialize();

      final response = await AuthService.client.get('/trips');
      final trips = response.data as List;

      Map<String, dynamic>? active;
      final pending = <PendingTrip>[];

      for (final item in trips) {
        final trip = Map<String, dynamic>.from(item as Map);

        if (trip['status'] == 'CREATED') {
          pending.add(PendingTrip.fromJson(trip));
        } else if (trip['status'] == 'IN_PROGRESS' && active == null) {
          active = trip;
        }
      }

      pendingTrips = pending;

      final tracking = TripTrackingService.instance;
      final storedTripId = await tracking.restoreActiveTripId();

      if (active == null) {
        activeTrip = null;
        await tracking.clearActiveTripState();
      } else {
        activeTrip = ActiveTrip.fromJson(active);

        if (storedTripId != null && storedTripId != activeTrip!.id) {
          debugPrint(
            'Recovering backend active trip ${activeTrip!.id}; '
            'local tracking state referenced $storedTripId.',
          );
        }

        await tracking.startTracking(activeTrip!.id);
      }
    } finally {
      isLoading = false;
      notifyListeners();
    }
  }

  Future<void> startTrip({
    required String source,
    required String destination,
    required VehicleOption vehicle,
    required double odometer,
    XFile? odometerPhoto,
  }) async {
    if (activeTrip != null) {
      throw StateError('You already have an active trip');
    }

    final created = await AuthService.client.post(
      '/trips',
      data: {
        'vehicleId': vehicle.id,
        'startLocation': source,
        'endLocation': destination,
      },
    );

    final trip = Map<String, dynamic>.from(created.data as Map);
    final tripId = trip['id'] as String;

    String? photoKey;
    if (odometerPhoto != null) {
      photoKey = await OdometerPhotoUploadService.upload(
        file: odometerPhoto,
        tripId: tripId,
        phase: 'start',
      );
    }

    final started = await AuthService.client.post(
      '/trips/$tripId/start',
      data: {
        'startOdometer': odometer,
        if (photoKey != null) 'startOdometerPhotoKey': photoKey,
      },
    );

    final startedTrip = Map<String, dynamic>.from(started.data as Map);

    activeTrip = ActiveTrip.fromJson(startedTrip);
    notifyListeners();

    try {
      await TripTrackingService.instance.startTracking(activeTrip!.id);
    } catch (error) {
      // The backend trip is already started. Keep it visible so tracking
      // can be resumed after location permission or GPS is enabled.
      rethrow;
    }
  }

  Future<void> startAssignedTrip({
    required PendingTrip trip,
    required double odometer,
    XFile? odometerPhoto,
  }) async {
    if (activeTrip != null) {
      throw StateError('You already have an active trip');
    }

    if (odometer < trip.currentOdometer) {
      throw ArgumentError(
        'Starting odometer must be at least ${trip.currentOdometer} km.',
      );
    }

    String? photoKey;
    if (odometerPhoto != null) {
      photoKey = await OdometerPhotoUploadService.upload(
        file: odometerPhoto,
        tripId: trip.id,
        phase: 'start',
      );
    }

    final response = await AuthService.client.post(
      '/trips/${trip.id}/start',
      data: {
        'startOdometer': odometer,
        if (photoKey != null) 'startOdometerPhotoKey': photoKey,
      },
    );

    final startedTrip = Map<String, dynamic>.from(response.data as Map);
    activeTrip = ActiveTrip.fromJson(startedTrip);
    pendingTrips.removeWhere((item) => item.id == trip.id);
    notifyListeners();

    // The backend trip is already started. Keep it visible if GPS setup fails.
    await TripTrackingService.instance.startTracking(trip.id);
  }

  Future<void> completeTrip(double endOdometer, {XFile? odometerPhoto}) async {
    final trip = activeTrip;
    if (trip == null) {
      throw StateError('There is no active trip');
    }

    final tracking = TripTrackingService.instance;

    // Stop the GPS stream so no new points are queued.
    await tracking.pauseTracking();

    // Best-effort flush — if the network is unavailable the backend still
    // marks the trip complete; queued points will be retried on the next run.
    try {
      await tracking.flushPending();
    } catch (e) {
      debugPrint('GPS flush on trip completion failed (non-fatal): $e');
    }

    String? photoKey;
    if (odometerPhoto != null) {
      photoKey = await OdometerPhotoUploadService.upload(
        file: odometerPhoto,
        tripId: trip.id,
        phase: 'end',
      );
    }

    await AuthService.client.post(
      '/trips/${trip.id}/complete',
      data: {
        'endOdometer': endOdometer,
        if (photoKey != null) 'endOdometerPhotoKey': photoKey,
      },
    );

    // Clear local tracking state regardless of any remaining queued points.
    await tracking.clearActiveTripState();

    activeTrip = null;
    notifyListeners();
  }
}
