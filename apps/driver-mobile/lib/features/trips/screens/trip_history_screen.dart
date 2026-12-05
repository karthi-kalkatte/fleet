import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../shared/widgets/app_bottom_nav.dart';

class TripHistoryScreen extends StatefulWidget {
  const TripHistoryScreen({super.key});

  @override
  State<TripHistoryScreen> createState() => _TripHistoryScreenState();
}

class _TripHistoryScreenState extends State<TripHistoryScreen> {
  List<Map<String, dynamic>> _trips = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadTrips();
  }

  Future<void> _loadTrips() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final response = await AuthService.client.get('/trips');
      final trips = (response.data as List)
          .map((item) => Map<String, dynamic>.from(item as Map))
          .where(
            (trip) =>
                trip['status'] != 'CREATED' && trip['status'] != 'IN_PROGRESS',
          )
          .toList();

      if (!mounted) return;
      setState(() {
        _trips = trips;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load trips. Please try again.';
        _loading = false;
      });
    }
  }

  String _date(dynamic value) {
    if (value == null) return 'Date unavailable';
    final date = DateTime.tryParse(value.toString())?.toLocal();
    if (date == null) return 'Date unavailable';

    final day = date.day.toString().padLeft(2, '0');
    final month = date.month.toString().padLeft(2, '0');
    return '$day/$month/${date.year}';
  }

  Color _statusColor(String status) {
    switch (status) {
      case 'IN_PROGRESS':
        return Colors.green;
      case 'APPROVED':
        return Colors.blue;
      case 'COMPLETED':
        return Colors.orange;
      case 'CANCELLED':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  String _statusLabel(String status) {
    switch (status) {
      case 'IN_PROGRESS':
        return 'In progress';
      case 'APPROVED':
        return 'Approved';
      case 'COMPLETED':
        return 'Pending approval';
      case 'CANCELLED':
        return 'Cancelled';
      default:
        return 'Created';
    }
  }

  Widget _tripCard(Map<String, dynamic> trip) {
    final vehicle = trip['vehicle'] is Map
        ? Map<String, dynamic>.from(trip['vehicle'] as Map)
        : <String, dynamic>{};
    final status = trip['status']?.toString() ?? 'CREATED';
    final start = trip['startLocation']?.toString() ?? 'Unknown';
    final end = trip['endLocation']?.toString() ?? 'Unknown';
    final registration =
        vehicle['registrationNumber']?.toString() ?? 'Vehicle unavailable';
    final tripNumber = trip['tripNumber']?.toString() ?? 'Trip';
    final date = _date(trip['startedAt'] ?? trip['createdAt']);
    final startOdometer = trip['startOdometer'];
    final endOdometer = trip['endOdometer'];

    return GestureDetector(
      onTap: () => context.push('/trip-details', extra: trip),
      child: Card(
        margin: const EdgeInsets.only(bottom: 12),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      tripNumber,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 5,
                    ),
                    decoration: BoxDecoration(
                      color: _statusColor(status).withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(20),
                    ),
                    child: Text(
                      _statusLabel(status),
                      style: TextStyle(
                        color: _statusColor(status),
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.trip_origin, size: 18),
                  const SizedBox(width: 10),
                  Expanded(child: Text(start)),
                ],
              ),
              const SizedBox(height: 8),
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.location_on_outlined, size: 18),
                  const SizedBox(width: 10),
                  Expanded(child: Text(end)),
                ],
              ),
              const Divider(height: 24),
              Wrap(
                spacing: 18,
                runSpacing: 8,
                children: [
                  _metadata(Icons.local_shipping_outlined, registration),
                  _metadata(Icons.calendar_today_outlined, date),
                  if (startOdometer != null)
                    _metadata(Icons.speed, 'Start: $startOdometer km'),
                  if (endOdometer != null)
                    _metadata(Icons.flag_outlined, 'End: $endOdometer km'),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _metadata(IconData icon, String value) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 15, color: Colors.black54),
        const SizedBox(width: 5),
        Text(value, style: const TextStyle(fontSize: 12)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Trip history'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loadTrips,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(_error!, textAlign: TextAlign.center),
                    const SizedBox(height: 12),
                    FilledButton(
                      onPressed: _loadTrips,
                      child: const Text('Retry'),
                    ),
                  ],
                ),
              ),
            )
          : _trips.isEmpty
          ? RefreshIndicator(
              onRefresh: _loadTrips,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                children: const [
                  SizedBox(height: 140),
                  Icon(Icons.route_outlined, size: 56),
                  SizedBox(height: 16),
                  Center(child: Text('No trips yet')),
                ],
              ),
            )
          : RefreshIndicator(
              onRefresh: _loadTrips,
              child: ListView.builder(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                itemCount: _trips.length,
                itemBuilder: (context, index) => _tripCard(_trips[index]),
              ),
            ),
      bottomNavigationBar: const AppBottomNav(currentTab: AppTab.trips),
    );
  }
}
