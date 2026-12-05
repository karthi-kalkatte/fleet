import 'package:material_ui/material_ui.dart';
import 'package:image_picker/image_picker.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';
import '../providers/trip_store.dart';
import '../widgets/trip_update_report_button.dart';

class TripDetailsScreen extends StatefulWidget {
  const TripDetailsScreen({super.key, required this.trip});

  final Map<String, dynamic> trip;

  @override
  State<TripDetailsScreen> createState() => _TripDetailsScreenState();
}

class _TripDetailsScreenState extends State<TripDetailsScreen> {
  late Future<Map<String, dynamic>> _tripFuture;
  late Future<List<Map<String, dynamic>>> _updatesFuture;

  @override
  void initState() {
    super.initState();
    _tripFuture = _loadTrip();
    _updatesFuture = _loadTripUpdates();
  }

  Future<Map<String, dynamic>> _loadTrip() async {
    final id = widget.trip['id']?.toString();
    if (id == null || id.isEmpty) {
      throw Exception('Trip ID is unavailable');
    }

    final response = await AuthService.client.get('/trips/$id');
    return Map<String, dynamic>.from(response.data as Map);
  }

  Future<List<Map<String, dynamic>>> _loadTripUpdates() async {
    final id = widget.trip['id']?.toString();
    if (id == null || id.isEmpty) {
      throw Exception('Trip ID is unavailable');
    }
    final response = await AuthService.client.get('/trips/$id/updates');
    if (response.data is! List) {
      throw const FormatException('Unexpected trip updates response.');
    }
    return (response.data as List)
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
  }

  String _dateTime(dynamic value) {
    if (value == null) return 'Not available';
    final date = DateTime.tryParse(value.toString())?.toLocal();
    if (date == null) return 'Not available';

    final day = date.day.toString().padLeft(2, '0');
    final month = date.month.toString().padLeft(2, '0');
    final hour = date.hour.toString().padLeft(2, '0');
    final minute = date.minute.toString().padLeft(2, '0');
    return '$day/$month/${date.year}  $hour:$minute';
  }

  String _value(dynamic value, {String suffix = ''}) {
    if (value == null || value.toString().isEmpty) return 'Not recorded';
    return '${value.toString()}$suffix';
  }

  Future<void> _viewOdometerPhoto(String tripId, String phase) async {
    try {
      final response = await AuthService.client.get(
        '/trips/$tripId/odometer-photo/$phase',
      );
      final data = Map<String, dynamic>.from(response.data as Map);
      final url = data['url']?.toString();

      if (url == null || url.isEmpty) {
        throw Exception('Photo URL is unavailable');
      }
      if (!mounted) return;

      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(
            phase == 'start'
                ? 'Starting odometer photo'
                : 'Ending odometer photo',
          ),
          content: SizedBox(
            width: double.maxFinite,
            child: InteractiveViewer(
              child: Image.network(
                url,
                fit: BoxFit.contain,
                loadingBuilder: (context, child, progress) {
                  if (progress == null) return child;
                  return const SizedBox(
                    height: 220,
                    child: Center(child: CircularProgressIndicator()),
                  );
                },
                errorBuilder: (context, error, stackTrace) => const SizedBox(
                  height: 160,
                  child: Center(child: Text('Could not load photo')),
                ),
              ),
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Close'),
            ),
          ],
        ),
      );
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Could not load odometer photo.')),
      );
    }
  }

  Future<void> _startAssignedTrip(Map<String, dynamic> trip) async {
    final pendingTrip = PendingTrip.fromJson(trip);
    final controller = TextEditingController(
      text: pendingTrip.currentOdometer.toString(),
    );
    XFile? odometerPhoto;

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: const Text('Start assigned trip'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                '${pendingTrip.source} → ${pendingTrip.destination}',
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 14),
              TextField(
                controller: controller,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Starting odometer (km)',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 10),
              OutlinedButton.icon(
                onPressed: () async {
                  final photo = await ImagePicker().pickImage(
                    source: ImageSource.camera,
                    imageQuality: 80,
                  );
                  if (photo != null) {
                    setDialogState(() => odometerPhoto = photo);
                  }
                },
                icon: const Icon(Icons.camera_alt_outlined),
                label: Text(
                  odometerPhoto == null
                      ? 'Add odometer photo (optional)'
                      : 'Odometer photo selected',
                ),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, true),
              child: const Text('Start trip'),
            ),
          ],
        ),
      ),
    );

    if (confirmed != true) return;

    final odometer = double.tryParse(controller.text.trim());

    if (odometer == null || odometer < pendingTrip.currentOdometer) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Enter an odometer reading of at least '
            '${pendingTrip.currentOdometer} km.',
          ),
        ),
      );
      return;
    }

    try {
      await TripStore.instance.startAssignedTrip(
        trip: pendingTrip,
        odometer: odometer,
        odometerPhoto: odometerPhoto,
      );

      if (!mounted) return;
      context.go('/trip-navigation');
    } catch (error) {
      if (!mounted) return;
      final tripStarted = TripStore.instance.activeTrip?.id == pendingTrip.id;
      if (tripStarted) {
        context.go('/trip-navigation');
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Could not start trip: ${AuthService.errorMessage(error)}',
            ),
          ),
        );
      }
    }
  }

  Widget _section(String title, List<Widget> children) {
    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 14),
            ...children,
          ],
        ),
      ),
    );
  }

  Widget _detailRow(
    IconData icon,
    String label,
    String value, {
    Widget? trailing,
  }) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 13),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 19, color: const Color(0xFF176B5B)),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  label,
                  style: const TextStyle(fontSize: 12, color: Colors.black54),
                ),
                const SizedBox(height: 3),
                Text(
                  value,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
              ],
            ),
          ),
          if (trailing != null) trailing,
        ],
      ),
    );
  }

  Widget _photoButton(String tripId, String phase, String label) {
    return Align(
      alignment: Alignment.centerLeft,
      child: OutlinedButton.icon(
        onPressed: () => _viewOdometerPhoto(tripId, phase),
        icon: const Icon(Icons.photo_outlined),
        label: Text(label),
      ),
    );
  }

  Widget _buildDetails(Map<String, dynamic> trip) {
    final vehicle = trip['vehicle'] is Map
        ? Map<String, dynamic>.from(trip['vehicle'] as Map)
        : <String, dynamic>{};

    final tripId = trip['id']?.toString() ?? '';
    final status = trip['status']?.toString() ?? 'UNKNOWN';
    final startPhoto = trip['startOdometerPhotoKey'];
    final endPhoto = trip['endOdometerPhotoKey'];

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _section('Trip information', [
          _detailRow(
            Icons.confirmation_number_outlined,
            'Trip number',
            _value(trip['tripNumber']),
          ),
          _detailRow(Icons.info_outline, 'Status', status.replaceAll('_', ' ')),
          _detailRow(
            Icons.local_shipping_outlined,
            'Vehicle',
            _value(vehicle['registrationNumber']),
          ),
          _detailRow(
            Icons.calendar_today_outlined,
            'Created',
            _dateTime(trip['createdAt']),
          ),
        ]),
        _section('Route details', [
          _detailRow(
            Icons.trip_origin,
            'Starting location',
            _value(trip['startLocation']),
          ),
          _detailRow(
            Icons.location_on_outlined,
            'Destination',
            _value(trip['endLocation']),
          ),
        ]),
        _section('Trip start', [
          _detailRow(
            Icons.play_circle_outline,
            'Started at',
            _dateTime(trip['startedAt']),
          ),
          _detailRow(
            Icons.speed,
            'Starting odometer',
            _value(trip['startOdometer'], suffix: ' km'),
          ),
          if (startPhoto != null && tripId.isNotEmpty)
            _photoButton(tripId, 'start', 'View starting odometer photo'),
        ]),
        _section('Trip end', [
          _detailRow(
            Icons.flag_outlined,
            'Completed at',
            _dateTime(trip['completedAt']),
          ),
          _detailRow(
            Icons.speed,
            'Ending odometer',
            _value(trip['endOdometer'], suffix: ' km'),
          ),
          if (endPhoto != null && tripId.isNotEmpty)
            _photoButton(tripId, 'end', 'View ending odometer photo'),
        ]),
        _section('Distance and notes', [
          _detailRow(
            Icons.route_outlined,
            'Total distance',
            _value(trip['totalDistanceKm'], suffix: ' km'),
          ),
          _detailRow(Icons.notes_outlined, 'Trip notes', _value(trip['notes'])),
        ]),
        Card(
          margin: const EdgeInsets.only(bottom: 14),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Trip update timeline',
                  style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 12),
                FutureBuilder<List<Map<String, dynamic>>>(
                  future: _updatesFuture,
                  builder: (context, snapshot) {
                    if (snapshot.connectionState == ConnectionState.waiting) {
                      return const LinearProgressIndicator();
                    }
                    if (snapshot.hasError) {
                      return const Text('Could not load trip updates.');
                    }
                    if (!(snapshot.hasData) || snapshot.data!.isEmpty) {
                      return const Text('No driver updates reported.');
                    }
                    return Column(
                      children: snapshot.data!.map((update) {
                        final latitude = update['latitude'];
                        final longitude = update['longitude'];
                        return ListTile(
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            (update['type']?.toString() ?? 'Update').replaceAll(
                              '_',
                              ' ',
                            ),
                          ),
                          subtitle: Text(
                            '${update['description'] ?? ''}\n'
                            '${_dateTime(update['createdAt'])}'
                            '${latitude != null && longitude != null ? '\nGPS: $latitude, $longitude' : ''}',
                          ),
                          isThreeLine: true,
                        );
                      }).toList(),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
        if (status == 'CREATED')
          Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                onPressed: () => _startAssignedTrip(trip),
                icon: const Icon(Icons.play_arrow),
                label: const Text('Start assigned trip'),
              ),
            ),
          ),
        if (status == 'IN_PROGRESS')
          Padding(
            padding: const EdgeInsets.only(bottom: 24),
            child: TripUpdateReportButton(tripId: tripId),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Trip details')),
      body: FutureBuilder<Map<String, dynamic>>(
        future: _tripFuture,
        builder: (context, snapshot) {
          if (snapshot.connectionState == ConnectionState.waiting) {
            return const Center(child: CircularProgressIndicator());
          }

          if (snapshot.hasError || !snapshot.hasData) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Text('Could not load trip details.'),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: () {
                        setState(() {
                          _tripFuture = _loadTrip();
                        });
                      },
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            );
          }

          return _buildDetails(snapshot.data!);
        },
      ),
    );
  }
}
