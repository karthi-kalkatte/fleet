import 'dart:async';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../auth/providers/auth_provider.dart';
import '../trips/providers/trip_store.dart';
import '../trips/widgets/trip_update_report_button.dart';
import '../../shared/widgets/app_bottom_nav.dart';

// ─── Brand colours ────────────────────────────────────────────────────────────
const _yellow = Color(0xFFFFCC00);
const _darkCard = Color(0xFF1A1A2E);
const _green = Color(0xFF34C759);
const _textDark = Color(0xFF1A1A2E);

class DashboardScreen extends StatefulWidget {
  const DashboardScreen({super.key});

  @override
  State<DashboardScreen> createState() => _DashboardScreenState();
}

class _DashboardScreenState extends State<DashboardScreen>
    with WidgetsBindingObserver {
  Timer? _tripRefreshTimer;
  bool _refreshingTrips = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _tripRefreshTimer = Timer.periodic(
      const Duration(seconds: 20),
      (_) => _refreshTrips(),
    );
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refreshTrips();
  }

  Future<void> _refreshTrips() async {
    if (_refreshingTrips) return;
    _refreshingTrips = true;
    try {
      await TripStore.instance.restoreActiveTrip();
    } catch (error) {
      debugPrint('Could not refresh assigned trips: $error');
    } finally {
      _refreshingTrips = false;
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _tripRefreshTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF5F5F5),
      body: SafeArea(
        child: AnimatedBuilder(
          animation: TripStore.instance,
          builder: (context, _) {
            final trip = TripStore.instance.activeTrip;
            return RefreshIndicator(
              onRefresh: _refreshTrips,
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  // ─── Header ─────────────────────────────────────────────
                  _DelMocHeader(
                    onNotificationsTap: () async {
                      await context.push('/notifications');
                    },
                    onProfileTap: () => context.push('/profile'),
                    onLogout: () async {
                      try {
                        await AuthService().logout();
                      } catch (_) {}
                      if (context.mounted) context.go('/login');
                    },
                  ),

                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // ─── Vehicle card ──────────────────────────────────
                        if (trip != null) _VehicleCard(trip: trip),

                        // ─── Mileage gauge ────────────────────────────────
                        const SizedBox(height: 14),
                        const _MileageGaugeCard(),

                        // ─── Current trip ─────────────────────────────────
                        if (trip != null) ...[
                          const SizedBox(height: 14),
                          _CurrentTripCard(
                            trip: trip,
                            onNavigate: () => context.push('/trip-navigation'),
                            onUpdateFuel: () => context.push('/fuel'),
                            onAddExpenses: () => context.push('/expenses'),
                            onEndTrip: () => _completeTrip(context, trip),
                          ),
                        ],

                        // ─── Pending trips ────────────────────────────────
                        if (TripStore.instance.pendingTrips.isNotEmpty) ...[
                          const SizedBox(height: 14),
                          _PendingTripsList(
                            trips: TripStore.instance.pendingTrips,
                            onStart: (t) => _startAssignedTrip(context, t),
                          ),
                        ],

                        // ─── No trip placeholder ───────────────────────────
                        if (trip == null &&
                            TripStore.instance.pendingTrips.isEmpty) ...[
                          const SizedBox(height: 14),
                          _NoTripCard(
                            onCreateTrip: () => context.push('/create-trip'),
                          ),
                        ],

                        // ─── Quick links row ──────────────────────────────
                        const SizedBox(height: 14),
                        _QuickLinksRow(
                          onSalary: () => context.push('/salary'),
                          onHistory: () => context.go('/trips'),
                          onReport: () => context.push('/performance'),
                          onAttendance: () => context.go('/attendance'),
                        ),

                        const SizedBox(height: 20),
                      ],
                    ),
                  ),
                ],
              ),
            );
          },
        ),
      ),
      bottomNavigationBar: const AppBottomNav(currentTab: AppTab.home),
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // Dialogs (unchanged logic, refreshed look)
  // ─────────────────────────────────────────────────────────────────────────────

  Future<void> _startAssignedTrip(
    BuildContext context,
    PendingTrip trip,
  ) async {
    final controller = TextEditingController(
      text: trip.currentOdometer.toString(),
    );
    XFile? startOdometerPhoto;

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Start Assigned Trip'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${trip.source} → ${trip.destination}',
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                Text('Vehicle: ${trip.vehicle}'),
                const SizedBox(height: 16),
                TextField(
                  controller: controller,
                  autofocus: true,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  decoration: InputDecoration(
                    labelText: 'Starting Odometer (km)',
                    helperText: 'Must be at least ${trip.currentOdometer} km',
                    border: const OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () async {
                    try {
                      final photo = await ImagePicker().pickImage(
                        source: ImageSource.camera,
                        imageQuality: 85,
                      );
                      if (photo != null) {
                        setDialogState(() => startOdometerPhoto = photo);
                      }
                    } catch (error) {
                      if (!ctx.mounted) return;
                      ScaffoldMessenger.of(ctx).showSnackBar(
                        SnackBar(
                          content: Text('Could not select photo: $error'),
                        ),
                      );
                    }
                  },
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(
                    startOdometerPhoto == null
                        ? 'Add odometer photo (optional)'
                        : 'Change odometer photo',
                  ),
                ),
                if (startOdometerPhoto != null)
                  Text(
                    'Photo selected: ${startOdometerPhoto!.name}',
                    style: const TextStyle(color: Colors.black54),
                  ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, {
                'odometer': controller.text.trim(),
                'photo': startOdometerPhoto,
              }),
              child: const Text('Start Trip'),
            ),
          ],
        ),
      ),
    );

    if (result == null || !context.mounted) return;

    final odometer = double.tryParse(result['odometer'] as String);
    final photo = result['photo'] as XFile?;

    if (odometer == null ||
        !odometer.isFinite ||
        odometer < trip.currentOdometer) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Enter a valid reading of at least ${trip.currentOdometer} km.',
          ),
        ),
      );
      return;
    }

    try {
      await TripStore.instance.startAssignedTrip(
        trip: trip,
        odometer: odometer,
        odometerPhoto: photo,
      );
      if (!context.mounted) return;
      context.go('/trip-navigation');
    } catch (error) {
      if (!context.mounted) return;
      final tripStarted = TripStore.instance.activeTrip?.id == trip.id;
      if (tripStarted) {
        // Trip started on backend even if GPS failed — open navigation.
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

  Future<void> _completeTrip(BuildContext context, ActiveTrip trip) async {
    final controller = TextEditingController();
    XFile? endOdometerPhoto;

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('Complete Trip'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Enter the final vehicle odometer reading in km.'),
              const SizedBox(height: 12),
              TextField(
                controller: controller,
                autofocus: true,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                decoration: const InputDecoration(
                  labelText: 'Ending Odometer (km)',
                  border: OutlineInputBorder(),
                ),
              ),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () async {
                  try {
                    final photo = await ImagePicker().pickImage(
                      source: ImageSource.camera,
                      imageQuality: 85,
                    );
                    if (photo != null) {
                      setDialogState(() => endOdometerPhoto = photo);
                    }
                  } catch (error) {
                    if (!ctx.mounted) return;
                    ScaffoldMessenger.of(ctx).showSnackBar(
                      SnackBar(
                        content: Text('Could not select photo: $error'),
                      ),
                    );
                  }
                },
                icon: const Icon(Icons.camera_alt_outlined),
                label: Text(
                  endOdometerPhoto == null
                      ? 'Add odometer photo (optional)'
                      : 'Change odometer photo',
                ),
              ),
              if (endOdometerPhoto != null)
                Text(
                  'Photo selected: ${endOdometerPhoto!.name}',
                  style: const TextStyle(color: Colors.black54),
                ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialogContext, {
                'odometer': controller.text.trim(),
                'photo': endOdometerPhoto,
              }),
              child: const Text('Complete Trip'),
            ),
          ],
        ),
      ),
    );

    if (result == null || !context.mounted) return;

    final endOdometer = double.tryParse(result['odometer'] as String);
    final photo = result['photo'] as XFile?;

    if (endOdometer == null || endOdometer < trip.odometer) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Enter a valid reading of at least ${trip.odometer} km.',
          ),
        ),
      );
      return;
    }

    try {
      await TripStore.instance.completeTrip(endOdometer, odometerPhoto: photo);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Trip completed successfully')),
      );
    } catch (error) {
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Could not complete trip: ${AuthService.errorMessage(error)}',
          ),
        ),
      );
    }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Header – DelMoc branding
// ═══════════════════════════════════════════════════════════════════════════════

class _DelMocHeader extends StatefulWidget {
  const _DelMocHeader({
    required this.onNotificationsTap,
    required this.onProfileTap,
    required this.onLogout,
  });

  final VoidCallback onNotificationsTap;
  final VoidCallback onProfileTap;
  final VoidCallback onLogout;

  @override
  State<_DelMocHeader> createState() => _DelMocHeaderState();
}

class _DelMocHeaderState extends State<_DelMocHeader> {
  int _unreadCount = 0;
  String _driverName = 'Driver';
  // Org branding (set by admin via /settings/organization)
  String? _orgLogoUrl;
  String _orgName = 'FleetTrack';
  String _orgTagline = 'Fleet Management';

  @override
  void initState() {
    super.initState();
    _fetchNotificationCount();
    _fetchProfile();
    _fetchOrgBranding();
  }

  Future<void> _fetchNotificationCount() async {
    try {
      final response = await AuthService.client.get('/notifications');
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      setState(() {
        _unreadCount =
            int.tryParse(data['unreadCount']?.toString() ?? '') ?? 0;
      });
    } catch (_) {}
  }

  Future<void> _fetchProfile() async {
    try {
      final response = await AuthService.client.get('/profile/me');
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      final name = data['name']?.toString() ?? data['fullName']?.toString();
      if (name != null && name.isNotEmpty) {
        final first = name.split(' ').first;
        setState(() => _driverName = first);
      }
    } catch (_) {}
  }

  /// Fetches org logo/name set by admin in /settings/organization.
  /// If not configured the default truck icon + app name is shown.
  Future<void> _fetchOrgBranding() async {
    try {
      final response =
          await AuthService.client.get('/settings/organization');
      final data = Map<String, dynamic>.from(response.data as Map);
      if (!mounted) return;
      setState(() {
        _orgLogoUrl = data['logoUrl']?.toString();
        _orgName = data['name']?.toString() ?? 'FleetTrack';
        _orgTagline = data['tagline']?.toString() ?? 'Fleet Management';
      });
    } catch (_) {
      // No branding configured – defaults stay
    }
  }

  Widget _defaultLogoIcon() {
    return Container(
      width: 40,
      height: 40,
      decoration: BoxDecoration(
        color: _yellow,
        borderRadius: BorderRadius.circular(8),
      ),
      child: const Icon(Icons.local_shipping, color: Colors.white, size: 22),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      color: Colors.white,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      child: Row(
        children: [
          // ── Org logo / default truck icon ────────────────────────────
          Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              // Logo: network image if admin has set one, else default icon
              ClipRRect(
                borderRadius: BorderRadius.circular(8),
                child: _orgLogoUrl != null
                    ? Image.network(
                        _orgLogoUrl!,
                        width: 40,
                        height: 40,
                        fit: BoxFit.contain,
                        errorBuilder: (_, e, s) => _defaultLogoIcon(),
                      )
                    : _defaultLogoIcon(),
              ),
              const SizedBox(width: 8),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _orgName,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w900,
                      color: _textDark,
                    ),
                  ),
                  Text(
                    _orgTagline,
                    style: const TextStyle(fontSize: 9, color: Colors.black54),
                  ),
                ],
              ),
            ],
          ),
          const Spacer(),
          // Notifications
          GestureDetector(
            onTap: widget.onNotificationsTap,
            child: Stack(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: const Color(0xFFF5F5F5),
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: const Icon(
                    Icons.notifications_outlined,
                    size: 22,
                    color: _textDark,
                  ),
                ),
                if (_unreadCount > 0)
                  Positioned(
                    top: 4,
                    right: 4,
                    child: Container(
                      width: 16,
                      height: 16,
                      decoration: const BoxDecoration(
                        color: Colors.red,
                        shape: BoxShape.circle,
                      ),
                      child: Center(
                        child: Text(
                          _unreadCount > 9 ? '9+' : '$_unreadCount',
                          style: const TextStyle(
                            fontSize: 9,
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(width: 10),
          // Profile
          GestureDetector(
            onTap: () => showModalBottomSheet(
              context: context,
              builder: (_) => SafeArea(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    ListTile(
                      leading: const Icon(Icons.person_outline),
                      title: const Text('My Profile'),
                      onTap: () {
                        Navigator.pop(context);
                        widget.onProfileTap();
                      },
                    ),
                    ListTile(
                      leading: const Icon(Icons.logout, color: Colors.red),
                      title: const Text(
                        'Logout',
                        style: TextStyle(color: Colors.red),
                      ),
                      onTap: () {
                        Navigator.pop(context);
                        widget.onLogout();
                      },
                    ),
                  ],
                ),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                CircleAvatar(
                  radius: 18,
                  backgroundColor: _yellow.withValues(alpha: 0.2),
                  child: Text(
                    _driverName.isNotEmpty ? _driverName[0].toUpperCase() : 'D',
                    style: const TextStyle(
                      color: _textDark,
                      fontWeight: FontWeight.bold,
                      fontSize: 15,
                    ),
                  ),
                ),
                const SizedBox(width: 6),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      _driverName,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 13,
                        color: _textDark,
                      ),
                    ),
                    const Text(
                      'Driver',
                      style: TextStyle(
                        fontSize: 11,
                        color: _yellow,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ],
                ),
                const Icon(Icons.arrow_drop_down, color: Colors.black45),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Vehicle card
// ═══════════════════════════════════════════════════════════════════════════════

class _VehicleCard extends StatelessWidget {
  const _VehicleCard({required this.trip});
  final ActiveTrip trip;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            // Truck icon in yellow box
            Container(
              width: 56,
              height: 56,
              decoration: BoxDecoration(
                color: _yellow,
                borderRadius: BorderRadius.circular(14),
              ),
              child: const Icon(
                Icons.local_shipping,
                color: Colors.white,
                size: 30,
              ),
            ),
            const SizedBox(width: 14),
            // Vehicle name + plate
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    trip.vehicle,
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                      color: _textDark,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    trip.tripNumber,
                    style: const TextStyle(
                      fontSize: 13,
                      color: Colors.black54,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 10),
            // Status badge
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
              decoration: BoxDecoration(
                color: const Color(0xFFE8F8EF),
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: _green.withValues(alpha: 0.4)),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.check_circle, color: _green, size: 15),
                  const SizedBox(width: 4),
                  const Text(
                    'On Track',
                    style: TextStyle(
                      color: Color(0xFF1E8A4A),
                      fontWeight: FontWeight.w700,
                      fontSize: 13,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// Mileage Card  –  latest trip avg and total trip avg from /reports/driver-summary
// ═══════════════════════════════════════════════════════════════════════════════

double? _toDouble(dynamic value) =>
    value == null ? null : double.tryParse(value.toString());

class _MileageData {
  const _MileageData({
    this.totalKmPerLiter,
    this.totalTrips = 0,
    this.latestKmPerLiter,
    this.latestTripNumber,
    this.latestDistanceKm,
    this.latestLiters,
  });

  final double? totalKmPerLiter;
  final int totalTrips;
  final double? latestKmPerLiter;
  final String? latestTripNumber;
  final double? latestDistanceKm;
  final double? latestLiters;
}

class _MileageGaugeCard extends StatefulWidget {
  const _MileageGaugeCard();

  @override
  State<_MileageGaugeCard> createState() => _MileageGaugeCardState();
}

class _MileageGaugeCardState extends State<_MileageGaugeCard> {
  late Future<_MileageData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load();
  }

  Future<_MileageData> _load() async {
    try {
      final response = await AuthService.client.get('/reports/driver-summary');
      final d = Map<String, dynamic>.from(response.data as Map);
      final latest = d['latestFuelTrip'] is Map
          ? Map<String, dynamic>.from(d['latestFuelTrip'] as Map)
          : null;
      return _MileageData(
        totalKmPerLiter: _toDouble(d['fuelEfficiencyKmPerLiter']),
        totalTrips: (d['completedTrips'] as num?)?.toInt() ?? 0,
        latestKmPerLiter: _toDouble(latest?['kmPerLiter']),
        latestTripNumber: latest?['tripNumber']?.toString(),
        latestDistanceKm: _toDouble(latest?['distanceKm']),
        latestLiters: _toDouble(latest?['fuelLiters']),
      );
    } catch (_) {
      return const _MileageData();
    }
  }

  @override
  Widget build(BuildContext context) {
    return FutureBuilder<_MileageData>(
      future: _future,
      builder: (context, snap) {
        final loading = snap.connectionState == ConnectionState.waiting;
        final data = snap.data ?? const _MileageData();

        final latestCaption = data.latestTripNumber == null
            ? 'No approved fuel entries yet'
            : '${data.latestTripNumber} · '
                '${(data.latestDistanceKm ?? 0).toStringAsFixed(0)} km · '
                '${(data.latestLiters ?? 0).toStringAsFixed(1)} L';
        final totalCaption = data.totalKmPerLiter == null
            ? 'No approved fuel entries yet'
            : 'Across ${data.totalTrips} completed trips';

        return Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(16),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.06),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          padding: const EdgeInsets.all(14),
          child: loading
              ? const SizedBox(
                  height: 120,
                  child: Center(child: CircularProgressIndicator()),
                )
              : Row(
                  children: [
                    Expanded(
                      child: _MileageTile(
                        title: 'Latest trip avg',
                        kmPerLiter: data.latestKmPerLiter,
                        caption: latestCaption,
                        icon: Icons.route_outlined,
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _MileageTile(
                        title: 'Total trip avg',
                        kmPerLiter: data.totalKmPerLiter,
                        caption: totalCaption,
                        icon: Icons.bar_chart,
                      ),
                    ),
                  ],
                ),
        );
      },
    );
  }
}

class _MileageTile extends StatelessWidget {
  const _MileageTile({
    required this.title,
    required this.kmPerLiter,
    required this.caption,
    required this.icon,
  });

  final String title;
  final double? kmPerLiter;
  final String caption;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: const Color(0xFFF8F8F8),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 16, color: const Color(0xFF3B63B8)),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  title,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: Colors.black54,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(
                kmPerLiter == null ? '—' : kmPerLiter!.toStringAsFixed(2),
                style: const TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w900,
                  color: _textDark,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
              const SizedBox(width: 4),
              const Text(
                'km/L',
                style: TextStyle(fontSize: 12, color: Colors.black54),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            caption,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 11, color: Colors.black54),
          ),
        ],
      ),
    );
  }
}


// ═══════════════════════════════════════════════════════════════════════════════
// Current Trip card  –  dark themed
// ═══════════════════════════════════════════════════════════════════════════════

class _CurrentTripCard extends StatelessWidget {
  const _CurrentTripCard({
    required this.trip,
    required this.onNavigate,
    required this.onUpdateFuel,
    required this.onAddExpenses,
    required this.onEndTrip,
  });

  final ActiveTrip trip;
  final VoidCallback onNavigate;
  final VoidCallback onUpdateFuel;
  final VoidCallback onAddExpenses;
  final VoidCallback onEndTrip;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: _darkCard,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Padding(
        padding: const EdgeInsets.all(18),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            // Header row
            Row(
              children: [
                const Icon(Icons.location_on_outlined,
                    color: Colors.white70, size: 18),
                const SizedBox(width: 6),
                const Text(
                  'Current Trip',
                  style: TextStyle(
                    color: Colors.white,
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const Spacer(),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: _yellow,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Text(
                    trip.tripNumber,
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: _textDark,
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            // Route row
            Row(
              children: [
                Expanded(
                  child: Row(
                    children: [
                      Container(
                        width: 10,
                        height: 10,
                        decoration: const BoxDecoration(
                          color: _green,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          trip.source,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                      const Padding(
                        padding: EdgeInsets.symmetric(horizontal: 6),
                        child: Icon(
                          Icons.arrow_forward,
                          color: Colors.white54,
                          size: 16,
                        ),
                      ),
                      const Icon(
                        Icons.location_on,
                        color: Colors.red,
                        size: 18,
                      ),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          trip.destination,
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                          ),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            // Details
            _tripDetail(
              Icons.play_arrow_outlined,
              'Trip Status',
              'Started',
              valueColor: _green,
            ),
            _tripDetail(
              Icons.speed_outlined,
              'Start KM',
              '${trip.odometer.toStringAsFixed(0)} km',
            ),
            _tripDetail(
              Icons.access_time_outlined,
              'Started At',
              TimeOfDay.fromDateTime(trip.startedAt).format(context),
            ),
            const SizedBox(height: 4),
            // GPS resume button if needed
            AnimatedBuilder(
              animation: TripStore.instance,
              builder: (context, _) {
                if (TripStore.instance.isTracking) return const SizedBox();
                return Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: OutlinedButton.icon(
                    style: OutlinedButton.styleFrom(
                      foregroundColor: Colors.white70,
                      side: const BorderSide(color: Colors.white24),
                    ),
                    onPressed: () async {
                      try {
                        await TripStore.instance.resumeTracking();
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('GPS tracking resumed')),
                        );
                      } catch (error) {
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text('Could not resume: $error'),
                          ),
                        );
                      }
                    },
                    icon: const Icon(Icons.my_location, size: 16),
                    label: const Text('Resume GPS Tracking'),
                  ),
                );
              },
            ),
            // Navigate button – full width, prominent
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: ElevatedButton.icon(
                style: ElevatedButton.styleFrom(
                  backgroundColor: const Color(0xFF176B5B),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                onPressed: onNavigate,
                icon: const Icon(Icons.navigation, size: 18),
                label: const Text(
                  'Open Navigation',
                  style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                ),
              ),
            ),
            TripUpdateReportButton(tripId: trip.id),
            const SizedBox(height: 10),
            // Action buttons
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: _yellow,
                      foregroundColor: _textDark,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    onPressed: onUpdateFuel,
                    icon: const Icon(Icons.local_gas_station, size: 16),
                    label: const Text(
                      'Fuel',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.white,
                      foregroundColor: _textDark,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    onPressed: onAddExpenses,
                    icon: const Icon(Icons.receipt_long_outlined, size: 16),
                    label: const Text(
                      'Expenses',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.black87,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                        side: const BorderSide(color: Colors.white24),
                      ),
                    ),
                    onPressed: onEndTrip,
                    icon: const Icon(Icons.flag_outlined, size: 16),
                    label: const Text(
                      'End Trip',
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _tripDetail(IconData icon, String label, String value,
      {Color? valueColor}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        children: [
          Icon(icon, size: 15, color: Colors.white54),
          const SizedBox(width: 8),
          Text(
            label,
            style: const TextStyle(color: Colors.white54, fontSize: 13),
          ),
          const Spacer(),
          Text(
            value,
            style: TextStyle(
              color: valueColor ?? Colors.white,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Pending trips list
// ═══════════════════════════════════════════════════════════════════════════════

class _PendingTripsList extends StatelessWidget {
  const _PendingTripsList({required this.trips, required this.onStart});
  final List<PendingTrip> trips;
  final void Function(PendingTrip) onStart;

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            const Expanded(
              child: Text(
                'Trips Assigned to You',
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.bold,
                  color: _textDark,
                ),
              ),
            ),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: _yellow.withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Text(
                '${trips.length} pending',
                style: const TextStyle(
                  color: _textDark,
                  fontWeight: FontWeight.w600,
                  fontSize: 12,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        ...trips.map(
          (t) => Container(
            margin: const EdgeInsets.only(bottom: 10),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(14),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.05),
                  blurRadius: 6,
                ),
              ],
            ),
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Icon(
                        Icons.assignment_outlined,
                        color: _yellow,
                        size: 18,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          t.tripNumber,
                          style: const TextStyle(
                            fontWeight: FontWeight.bold,
                            fontSize: 15,
                            color: _textDark,
                          ),
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: const Color(0xFFFFF8E1),
                          borderRadius: BorderRadius.circular(8),
                        ),
                        child: const Text(
                          'Assigned',
                          style: TextStyle(
                            fontSize: 11,
                            color: Color(0xFFB8860B),
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    '${t.source} → ${t.destination}',
                    style: const TextStyle(
                      color: Colors.black54,
                      fontSize: 13,
                    ),
                  ),
                  Text(
                    'Vehicle: ${t.vehicle}  ·  ODO: ${t.currentOdometer.toStringAsFixed(0)} km',
                    style: const TextStyle(
                      color: Colors.black45,
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    width: double.infinity,
                    child: ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: _yellow,
                        foregroundColor: _textDark,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      onPressed: () => onStart(t),
                      icon: const Icon(Icons.play_arrow, size: 16),
                      label: const Text(
                        'View & Start Trip',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// No trip placeholder
// ═══════════════════════════════════════════════════════════════════════════════

class _NoTripCard extends StatelessWidget {
  const _NoTripCard({required this.onCreateTrip});
  final VoidCallback onCreateTrip;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          children: [
            Container(
              width: 60,
              height: 60,
              decoration: BoxDecoration(
                color: _yellow.withValues(alpha: 0.15),
                shape: BoxShape.circle,
              ),
              child: const Icon(
                Icons.local_shipping_outlined,
                color: _yellow,
                size: 32,
              ),
            ),
            const SizedBox(height: 14),
            const Text(
              'No Active Trip',
              style: TextStyle(
                fontSize: 18,
                fontWeight: FontWeight.w800,
                color: _textDark,
              ),
            ),
            const SizedBox(height: 6),
            const Text(
              'You have no active trips right now.',
              style: TextStyle(color: Colors.black54, fontSize: 13),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 18),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: _yellow,
                foregroundColor: _textDark,
                padding: const EdgeInsets.symmetric(
                  horizontal: 24,
                  vertical: 12,
                ),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
              onPressed: onCreateTrip,
              icon: const Icon(Icons.add),
              label: const Text(
                'Create Trip',
                style: TextStyle(fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Quick links row: Salary, Advance, Trip History, Performance
// ═══════════════════════════════════════════════════════════════════════════════

class _QuickLinksRow extends StatefulWidget {
  const _QuickLinksRow({
    required this.onSalary,
    required this.onHistory,
    required this.onReport,
    required this.onAttendance,
  });
  final VoidCallback onSalary;
  final VoidCallback onHistory;
  final VoidCallback onReport;
  final VoidCallback onAttendance;

  @override
  State<_QuickLinksRow> createState() => _QuickLinksRowState();
}

class _QuickLinksRowState extends State<_QuickLinksRow> {
  double? _salary;
  double? _advance;

  @override
  void initState() {
    super.initState();
    _fetchPayroll();
  }

  Future<void> _fetchPayroll() async {
    try {
      final responses = await Future.wait([
        AuthService.client.get('/payroll/me'),
        AuthService.client.get('/payroll/advances'),
      ]);

      // Latest salary statement net pay
      final statements = responses[0].data as List? ?? [];
      double salary = 0;
      if (statements.isNotEmpty) {
        final latest = Map<String, dynamic>.from(statements.first as Map);
        salary = double.tryParse(
              latest['netPay']?.toString() ?? latest['amount']?.toString() ?? '',
            ) ??
            0;
      }

      // Sum of approved/pending advances
      final advances = responses[1].data as List? ?? [];
      double advance = 0;
      for (final item in advances) {
        final a = Map<String, dynamic>.from(item as Map);
        final status = a['status']?.toString().toLowerCase() ?? '';
        if (status == 'approved' || status == 'pending') {
          advance += double.tryParse(a['amount']?.toString() ?? '') ?? 0;
        }
      }

      if (!mounted) return;
      setState(() {
        _salary = salary;
        _advance = advance;
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Row(
          children: [
            _QuickLink(
              icon: Icons.payments_outlined,
              title: 'My Salary\n(This Month)',
              value: _salary == null ? '...' : '₹${_salary!.toStringAsFixed(0)}',
              onTap: widget.onSalary,
            ),
            const SizedBox(width: 10),
            _QuickLink(
              icon: Icons.account_balance_wallet_outlined,
              title: 'Advance\nTaken',
              value: _advance == null ? '...' : '₹${_advance!.toStringAsFixed(0)}',
              onTap: widget.onSalary,
            ),
          ],
        ),
        const SizedBox(height: 10),
        Row(
          children: [
            _QuickLink(
              icon: Icons.calendar_today_outlined,
              title: 'Attendance\n& Leave',
              value: null,
              onTap: widget.onAttendance,
            ),
            const SizedBox(width: 10),
            _QuickLink(
              icon: Icons.history,
              title: 'Trip\nHistory',
              value: null,
              onTap: widget.onHistory,
            ),
          ],
        ),
      ],
    );
  }
}

class _QuickLink extends StatelessWidget {
  const _QuickLink({
    required this.icon,
    required this.title,
    required this.value,
    required this.onTap,
  });
  final IconData icon;
  final String title;
  final String? value;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: 0.05),
                blurRadius: 6,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 18, color: _yellow),
              const SizedBox(height: 6),
              Text(
                title,
                style: const TextStyle(
                  fontSize: 10,
                  color: Colors.black54,
                  height: 1.3,
                ),
              ),
              if (value != null) ...[
                const SizedBox(height: 4),
                Text(
                  value!,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w800,
                    color: _textDark,
                  ),
                ),
              ],
              const SizedBox(height: 2),
              Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: const [
                  Icon(
                    Icons.arrow_forward_ios,
                    size: 10,
                    color: Colors.black38,
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

