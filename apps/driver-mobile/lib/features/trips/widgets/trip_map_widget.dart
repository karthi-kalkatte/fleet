import 'dart:async';
import 'package:dio/dio.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:geolocator/geolocator.dart';
import 'package:latlong2/latlong.dart';
import 'package:material_ui/material_ui.dart';

final _nominatim = Dio(BaseOptions(
  baseUrl: 'https://nominatim.openstreetmap.org',
  headers: {'Accept-Language': 'en', 'User-Agent': 'FleetTrackDriverApp/1.0'},
));

final _osrm = Dio(BaseOptions(baseUrl: 'https://router.project-osrm.org'));

Future<LatLng?> _geocode(String place) async {
  try {
    final res = await _nominatim.get<List<dynamic>>(
      '/search',
      queryParameters: {'format': 'json', 'limit': 1, 'countrycodes': 'in', 'q': place},
    );
    final data = res.data;
    if (data == null || data.isEmpty) return null;
    final item = data.first as Map<String, dynamic>;
    return LatLng(double.parse(item['lat'] as String), double.parse(item['lon'] as String));
  } catch (_) {
    return null;
  }
}

Future<List<LatLng>> _fetchRoute(LatLng from, LatLng to) async {
  try {
    final res = await _osrm.get<Map<String, dynamic>>(
      '/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}',
      queryParameters: {'overview': 'full', 'geometries': 'geojson'},
    );
    final routes = res.data?['routes'] as List?;
    if (routes == null || routes.isEmpty) return [];
    final coords = ((routes.first as Map)['geometry']['coordinates']) as List;
    return coords
        .map((c) => LatLng((c[1] as num).toDouble(), (c[0] as num).toDouble()))
        .toList();
  } catch (_) {
    return [];
  }
}

class TripMapWidget extends StatefulWidget {
  const TripMapWidget({super.key, required this.source, required this.destination});

  final String source;
  final String destination;

  @override
  State<TripMapWidget> createState() => _TripMapWidgetState();
}

class _TripMapWidgetState extends State<TripMapWidget> {
  final _mapController = MapController();
  StreamSubscription<Position>? _positionSub;

  LatLng? _vehicle;
  LatLng? _startPoint;
  LatLng? _endPoint;
  List<LatLng> _route = [];
  bool _centered = false;

  @override
  void initState() {
    super.initState();
    _loadRoute();
    _startGps();
  }

  @override
  void dispose() {
    _positionSub?.cancel();
    _mapController.dispose();
    super.dispose();
  }

  Future<void> _loadRoute() async {
    final start = await _geocode(widget.source);
    final end = await _geocode(widget.destination);
    if (!mounted) return;

    setState(() {
      _startPoint = start;
      _endPoint = end;
    });

    if (start != null && end != null) {
      final route = await _fetchRoute(start, end);
      if (!mounted) return;
      setState(() => _route = route);

      // Fit map to show full route if we haven't centred on vehicle yet
      if (!_centered && route.isNotEmpty) {
        final bounds = LatLngBounds.fromPoints(route);
        _mapController.fitCamera(
          CameraFit.bounds(bounds: bounds, padding: const EdgeInsets.all(40)),
        );
      }
    }
  }

  Future<void> _startGps() async {
    // Seed from last known position for instant display
    try {
      final last = await Geolocator.getLastKnownPosition();
      if (last != null && mounted) {
        _setVehicle(LatLng(last.latitude, last.longitude), initial: true);
      }
    } catch (_) {}

    final permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever) {
      return;
    }

    _positionSub = Geolocator.getPositionStream(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.medium,
        distanceFilter: 20,
      ),
    ).listen((pos) {
      if (!mounted) return;
      _setVehicle(LatLng(pos.latitude, pos.longitude));
    });
  }

  void _setVehicle(LatLng point, {bool initial = false}) {
    setState(() => _vehicle = point);
    if (!_centered || initial) {
      _centered = true;
      // Only auto-centre if route hasn't already set the view
      if (_route.isEmpty) {
        _mapController.move(point, 13);
      }
    }
  }

  void _fitAll() {
    final points = [
      if (_startPoint != null) _startPoint!,
      if (_endPoint != null) _endPoint!,
      if (_vehicle != null) _vehicle!,
      ..._route,
    ];
    if (points.isEmpty) return;
    if (points.length == 1) {
      _mapController.move(points.first, 13);
      return;
    }
    final bounds = LatLngBounds.fromPoints(points);
    _mapController.fitCamera(
      CameraFit.bounds(bounds: bounds, padding: const EdgeInsets.all(40)),
    );
  }

  Widget _stopMarker(String letter, Color bg, Color fg) {
    return Container(
      width: 28,
      height: 28,
      decoration: BoxDecoration(
        color: bg,
        shape: BoxShape.circle,
        border: Border.all(color: Colors.white, width: 2),
        boxShadow: const [BoxShadow(color: Colors.black26, blurRadius: 4)],
      ),
      child: Center(
        child: Text(letter,
            style: TextStyle(color: fg, fontWeight: FontWeight.bold, fontSize: 13)),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hasRoute = _route.isNotEmpty;
    final hasPoints = _startPoint != null || _endPoint != null || _vehicle != null;

    return ClipRRect(
      borderRadius: BorderRadius.circular(14),
      child: SizedBox(
        height: 240,
        child: Stack(
          children: [
            FlutterMap(
              mapController: _mapController,
              options: MapOptions(
                initialCenter: _vehicle ?? _startPoint ?? const LatLng(20.5937, 78.9629),
                initialZoom: hasPoints ? 13 : 5,
              ),
              children: [
                TileLayer(
                  urlTemplate: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                  userAgentPackageName: 'com.fleettrack.driver',
                ),
                if (hasRoute)
                  PolylineLayer(
                    polylines: [
                      Polyline(
                        points: _route,
                        strokeWidth: 4,
                        color: const Color(0xFF176B5B),
                      ),
                    ],
                  ),
                MarkerLayer(
                  markers: [
                    if (_startPoint != null)
                      Marker(
                        point: _startPoint!,
                        width: 28,
                        height: 28,
                        child: _stopMarker('A', const Color(0xFF176B5B), Colors.white),
                      ),
                    if (_endPoint != null)
                      Marker(
                        point: _endPoint!,
                        width: 28,
                        height: 28,
                        child: _stopMarker('B', Colors.red.shade700, Colors.white),
                      ),
                    if (_vehicle != null)
                      Marker(
                        point: _vehicle!,
                        width: 42,
                        height: 42,
                        child: Container(
                          decoration: BoxDecoration(
                            color: const Color(0xFF176B5B),
                            shape: BoxShape.circle,
                            border: Border.all(color: Colors.white, width: 3),
                            boxShadow: const [
                              BoxShadow(color: Colors.black26, blurRadius: 6, offset: Offset(0, 2)),
                            ],
                          ),
                          child: const Icon(Icons.local_shipping, color: Colors.white, size: 20),
                        ),
                      ),
                  ],
                ),
              ],
            ),

            // Loading indicator while fetching route
            if (!hasRoute && (_startPoint == null || _endPoint == null))
              Positioned(
                top: 8,
                left: 0,
                right: 0,
                child: Center(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: 0.9),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: const Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        SizedBox(
                          width: 12,
                          height: 12,
                          child: CircularProgressIndicator(strokeWidth: 1.5),
                        ),
                        SizedBox(width: 6),
                        Text('Loading route…', style: TextStyle(fontSize: 11)),
                      ],
                    ),
                  ),
                ),
              ),

            // Legend + fit button
            Positioned(
              bottom: 10,
              right: 10,
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  FloatingActionButton.small(
                    heroTag: 'trip-map-fit',
                    onPressed: _fitAll,
                    backgroundColor: Colors.white,
                    foregroundColor: const Color(0xFF176B5B),
                    child: const Icon(Icons.fit_screen, size: 18),
                  ),
                ],
              ),
            ),

            // A/B legend
            Positioned(
              bottom: 10,
              left: 10,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.92),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    _stopMarker('A', const Color(0xFF176B5B), Colors.white),
                    const SizedBox(width: 4),
                    Text(widget.source,
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis),
                    const SizedBox(width: 8),
                    _stopMarker('B', Colors.red, Colors.white),
                    const SizedBox(width: 4),
                    Text(widget.destination,
                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w600),
                        overflow: TextOverflow.ellipsis),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
