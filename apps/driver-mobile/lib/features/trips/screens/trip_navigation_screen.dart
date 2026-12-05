import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:go_router/go_router.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

import '../providers/trip_store.dart';

// ─── Shared geo helpers ───────────────────────────────────────────────────────

final _nominatim = Dio(
  BaseOptions(
    baseUrl: 'https://nominatim.openstreetmap.org',
    headers: {
      'Accept-Language': 'en',
      'User-Agent': 'FleetTrackDriverApp/1.0',
    },
    connectTimeout: const Duration(seconds: 8),
    receiveTimeout: const Duration(seconds: 10),
  ),
);

final _osrm = Dio(
  BaseOptions(
    baseUrl: 'https://router.project-osrm.org',
    connectTimeout: const Duration(seconds: 8),
    receiveTimeout: const Duration(seconds: 15),
  ),
);

Future<LatLng?> _geocode(String place) async {
  try {
    final res = await _nominatim.get<List<dynamic>>(
      '/search',
      queryParameters: {
        'format': 'json',
        'limit': 1,
        'countrycodes': 'in',
        'q': place,
      },
    );
    final data = res.data;
    if (data == null || data.isEmpty) return null;
    final item = data.first as Map<String, dynamic>;
    return LatLng(
      double.parse(item['lat'] as String),
      double.parse(item['lon'] as String),
    );
  } catch (_) {
    return null;
  }
}

Future<List<LatLng>> _fetchRoute(LatLng from, LatLng to) async {
  try {
    final res = await _osrm.get<Map<String, dynamic>>(
      '/route/v1/driving/'
      '${from.longitude},${from.latitude};'
      '${to.longitude},${to.latitude}',
      queryParameters: {'overview': 'full', 'geometries': 'geojson'},
    );
    final routes = res.data?['routes'] as List?;
    if (routes == null || routes.isEmpty) return [];
    final coords =
        ((routes.first as Map)['geometry']['coordinates']) as List;
    return coords
        .map((c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()))
        .toList();
  } catch (_) {
    return [];
  }
}

// ─── Remaining-distance calculator ───────────────────────────────────────────

double _routeDistanceKm(List<LatLng> points) {
  if (points.length < 2) return 0;
  const calc = Distance();
  double total = 0;
  for (int i = 0; i < points.length - 1; i++) {
    total += calc.as(LengthUnit.Kilometer, points[i], points[i + 1]);
  }
  return total;
}

// Returns the sub-route from the nearest route point to the destination.
List<LatLng> _remainingRoute(LatLng vehicle, List<LatLng> route) {
  if (route.isEmpty) return route;
  const calc = Distance();
  int nearest = 0;
  double minDist = double.infinity;
  for (int i = 0; i < route.length; i++) {
    final d = calc.as(LengthUnit.Meter, vehicle, route[i]);
    if (d < minDist) {
      minDist = d;
      nearest = i;
    }
  }
  // Only trim if we're within 300 m of the route; otherwise show full route.
  if (minDist > 300) return route;
  return nearest < route.length ? route.sublist(nearest) : [];
}

// ─── Screen ───────────────────────────────────────────────────────────────────

class TripNavigationScreen extends StatefulWidget {
  const TripNavigationScreen({super.key});

  @override
  State<TripNavigationScreen> createState() => _TripNavigationScreenState();
}

class _TripNavigationScreenState extends State<TripNavigationScreen> {
  final _mapController = MapController();
  StreamSubscription<Position>? _posSub;

  List<LatLng> _fullRoute = [];
  List<LatLng> _remaining = [];
  LatLng? _vehicle;
  double _heading = 0;

  // Rolling 5-sample speed average for stable display.
  final _speedBuf = <double>[];
  double _speedKph = 0;
  double? _distKm;
  DateTime? _eta;

  bool _loadingRoute = true;
  bool _followVehicle = true;

  static const _primaryGreen = Color(0xFF176B5B);
  static const _darkHud = Color(0xFF111A18);

  @override
  void initState() {
    super.initState();
    _init();
  }

  @override
  void dispose() {
    _posSub?.cancel();
    _mapController.dispose();
    super.dispose();
  }

  Future<void> _init() async {
    final trip = TripStore.instance.activeTrip;
    if (trip == null) return;

    // Show last-known position instantly.
    try {
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && mounted) _applyPosition(last, animate: false);
    } catch (_) {}

    // Geocode + fetch route in background.
    final src = await _geocode(trip.source);
    final dst = await _geocode(trip.destination);
    if (!mounted) return;

    if (src != null && dst != null) {
      final route = await _fetchRoute(src, dst);
      if (!mounted) return;
      setState(() {
        _fullRoute = route;
        _remaining = route;
        _loadingRoute = false;
        _recalcEta();
      });
      if (route.isNotEmpty && _vehicle == null) {
        final bounds = LatLngBounds.fromPoints(route);
        _mapController.fitCamera(
          CameraFit.bounds(
            bounds: bounds,
            padding: const EdgeInsets.fromLTRB(40, 100, 40, 180),
          ),
        );
      }
    } else {
      if (mounted) setState(() => _loadingRoute = false);
    }

    _startGps();
  }

  Future<void> _startGps() async {
    final perm = await Geolocator.checkPermission();
    if (perm == LocationPermission.denied ||
        perm == LocationPermission.deniedForever) return;

    _posSub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 8,
      ),
    ).listen(_applyPosition, onError: (_) {});
  }

  void _applyPosition(Position pos, {bool animate = true}) {
    if (!mounted) return;
    final pt = LatLng(pos.latitude, pos.longitude);
    final speed = pos.speed < 0 ? 0.0 : pos.speed * 3.6;

    _speedBuf.add(speed);
    if (_speedBuf.length > 5) _speedBuf.removeAt(0);
    final avg = _speedBuf.reduce((a, b) => a + b) / _speedBuf.length;

    List<LatLng> rem = _remaining;
    if (_fullRoute.isNotEmpty) {
      rem = _remainingRoute(pt, _fullRoute);
    }

    setState(() {
      _vehicle = pt;
      _heading = pos.heading < 0 ? 0 : pos.heading;
      _speedKph = avg;
      _remaining = rem;
      _recalcEta();
    });

    if (_followVehicle && animate) {
      _mapController.move(pt, _mapController.camera.zoom.clamp(14.0, 18.0));
    }
  }

  void _recalcEta() {
    if (_remaining.length < 2) {
      _distKm = null;
      _eta = null;
      return;
    }
    final dist = _routeDistanceKm(_remaining);
    _distKm = dist;
    if (_speedKph > 4) {
      _eta = DateTime.now().add(
        Duration(seconds: (dist / _speedKph * 3600).round()),
      );
    } else {
      _eta = null;
    }
  }

  String _fmtDist(double km) {
    if (km < 1) return '${(km * 1000).round()} m';
    return '${km.toStringAsFixed(1)} km';
  }

  String _fmtEta(DateTime t) {
    final h = t.hour.toString().padLeft(2, '0');
    final m = t.minute.toString().padLeft(2, '0');
    return '$h:$m';
  }

  @override
  Widget build(BuildContext context) {
    final trip = TripStore.instance.activeTrip;
    if (trip == null) {
      return Scaffold(
        body: Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('No active trip.'),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () => context.go('/dashboard'),
                child: const Text('Back to dashboard'),
              ),
            ],
          ),
        ),
      );
    }

    return Scaffold(
      extendBodyBehindAppBar: true,
      body: Stack(
        children: [
          // ── Full-screen map ──────────────────────────────────────────────
          FlutterMap(
            mapController: _mapController,
            options: MapOptions(
              initialCenter:
                  _vehicle ?? const LatLng(20.5937, 78.9629),
              initialZoom: 15,
              onPositionChanged: (_, hasGesture) {
                if (hasGesture && _followVehicle) {
                  setState(() => _followVehicle = false);
                }
              },
            ),
            children: [
              TileLayer(
                urlTemplate:
                    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                userAgentPackageName: 'com.fleettrack.driver',
              ),
              // Remaining route (bright)
              if (_remaining.length > 1)
                PolylineLayer(
                  polylines: [
                    Polyline(
                      points: _remaining,
                      strokeWidth: 6,
                      color: _primaryGreen,
                    ),
                  ],
                ),
              // Travelled route (dimmed)
              if (_fullRoute.length > _remaining.length)
                PolylineLayer(
                  polylines: [
                    Polyline(
                      points: _fullRoute.sublist(
                        0,
                        _fullRoute.length - _remaining.length + 1,
                      ),
                      strokeWidth: 4,
                      color: _primaryGreen.withOpacity(0.3),
                    ),
                  ],
                ),
              MarkerLayer(
                markers: [
                  // Destination pin
                  if (_fullRoute.isNotEmpty)
                    Marker(
                      point: _fullRoute.last,
                      width: 36,
                      height: 36,
                      child: Container(
                        decoration: BoxDecoration(
                          color: Colors.red.shade600,
                          shape: BoxShape.circle,
                          border:
                              Border.all(color: Colors.white, width: 2.5),
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black26,
                              blurRadius: 6,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: const Icon(
                          Icons.flag,
                          color: Colors.white,
                          size: 18,
                        ),
                      ),
                    ),
                  // Vehicle marker with heading rotation
                  if (_vehicle != null)
                    Marker(
                      point: _vehicle!,
                      width: 50,
                      height: 50,
                      child: Transform.rotate(
                        angle: _heading * 3.14159265 / 180,
                        child: Container(
                          decoration: BoxDecoration(
                            color: _primaryGreen,
                            shape: BoxShape.circle,
                            border: Border.all(
                              color: Colors.white,
                              width: 3,
                            ),
                            boxShadow: const [
                              BoxShadow(
                                color: Colors.black38,
                                blurRadius: 8,
                                offset: Offset(0, 3),
                              ),
                            ],
                          ),
                          child: const Icon(
                            Icons.navigation,
                            color: Colors.white,
                            size: 24,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),

          // ── Top overlay – route info + exit ─────────────────────────────
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            child: SafeArea(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Exit button
                    Material(
                      color: Colors.white,
                      shape: const CircleBorder(),
                      elevation: 3,
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: () => context.go('/dashboard'),
                        child: const Padding(
                          padding: EdgeInsets.all(10),
                          child: Icon(
                            Icons.arrow_back,
                            color: _darkHud,
                            size: 22,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    // Route label
                    Expanded(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(14),
                          boxShadow: const [
                            BoxShadow(
                              color: Colors.black26,
                              blurRadius: 6,
                              offset: Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment:
                                    CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Row(
                                    children: [
                                      const Icon(
                                        Icons.my_location,
                                        size: 13,
                                        color: _primaryGreen,
                                      ),
                                      const SizedBox(width: 4),
                                      Expanded(
                                        child: Text(
                                          trip.source,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            color: Color(0xFF555555),
                                          ),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 2),
                                  Row(
                                    children: [
                                      Icon(
                                        Icons.location_on,
                                        size: 13,
                                        color: Colors.red.shade600,
                                      ),
                                      const SizedBox(width: 4),
                                      Expanded(
                                        child: Text(
                                          trip.destination,
                                          style: const TextStyle(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w700,
                                            color: _darkHud,
                                          ),
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                            if (_loadingRoute)
                              const Padding(
                                padding: EdgeInsets.only(left: 8),
                                child: SizedBox(
                                  width: 14,
                                  height: 14,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // ── Re-centre button (shown when user panned away) ───────────────
          if (!_followVehicle && _vehicle != null)
            Positioned(
              bottom: 190,
              right: 16,
              child: Material(
                color: Colors.white,
                shape: const CircleBorder(),
                elevation: 4,
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () {
                    setState(() => _followVehicle = true);
                    if (_vehicle != null) {
                      _mapController.move(
                        _vehicle!,
                        _mapController.camera.zoom.clamp(14, 18),
                      );
                    }
                  },
                  child: const Padding(
                    padding: EdgeInsets.all(10),
                    child: Icon(
                      Icons.my_location,
                      color: _primaryGreen,
                      size: 22,
                    ),
                  ),
                ),
              ),
            ),

          // ── Bottom HUD ───────────────────────────────────────────────────
          Positioned(
            bottom: 0,
            left: 0,
            right: 0,
            child: Container(
              decoration: const BoxDecoration(
                color: _darkHud,
                borderRadius: BorderRadius.vertical(top: Radius.circular(22)),
              ),
              child: SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(24, 20, 24, 16),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      // Speed
                      _HudCell(
                        value: _speedKph < 1
                            ? '0'
                            : _speedKph.toStringAsFixed(0),
                        unit: 'km/h',
                        icon: Icons.speed,
                        highlight: _speedKph > 80,
                      ),
                      // Distance remaining
                      _HudCell(
                        value: _distKm != null
                            ? _fmtDist(_distKm!)
                            : '—',
                        unit: 'remaining',
                        icon: Icons.route_outlined,
                      ),
                      // ETA
                      _HudCell(
                        value: _eta != null ? _fmtEta(_eta!) : '—',
                        unit: 'arrival',
                        icon: Icons.access_time_outlined,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─── HUD cell widget ──────────────────────────────────────────────────────────

class _HudCell extends StatelessWidget {
  const _HudCell({
    required this.value,
    required this.unit,
    required this.icon,
    this.highlight = false,
  });

  final String value;
  final String unit;
  final IconData icon;
  final bool highlight;

  @override
  Widget build(BuildContext context) {
    final valueColor = highlight ? Colors.orange.shade300 : Colors.white;
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: Colors.white54, size: 15),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            color: valueColor,
            fontSize: 26,
            fontWeight: FontWeight.w700,
            letterSpacing: -0.5,
          ),
        ),
        Text(
          unit,
          style: const TextStyle(
            color: Colors.white54,
            fontSize: 11,
            letterSpacing: 0.3,
          ),
        ),
      ],
    );
  }
}
