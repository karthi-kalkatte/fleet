import 'package:material_ui/material_ui.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../shared/widgets/gauge_painter.dart';

// ─── Brand tokens (mirror dashboard) ──────────────────────────────────────────
const _yellow = Color(0xFFFFCC00);
const _darkCard = Color(0xFF1A1A2E);
const _textDark = Color(0xFF1A1A2E);
const _green = Color(0xFF34C759);
const _red = Color(0xFFE53935);
const _blue = Color(0xFF3B63B8);
const _bg = Color(0xFFF5F5F5);

// ─── Period options ────────────────────────────────────────────────────────────
enum _Period { thisMonth, lastMonth, allTime }

extension _PeriodLabel on _Period {
  String get label {
    switch (this) {
      case _Period.thisMonth:  return 'This Month';
      case _Period.lastMonth:  return 'Last Month';
      case _Period.allTime:    return 'All Time';
    }
  }

  String? get queryParam {
    switch (this) {
      case _Period.thisMonth:  return 'this_month';
      case _Period.lastMonth:  return 'last_month';
      case _Period.allTime:    return null;
    }
  }
}

class PerformanceScreen extends StatefulWidget {
  const PerformanceScreen({super.key});

  @override
  State<PerformanceScreen> createState() => _PerformanceScreenState();
}

class _PerformanceScreenState extends State<PerformanceScreen> {
  _Period _period = _Period.thisMonth;
  late Future<_PerformanceData> _future;

  @override
  void initState() {
    super.initState();
    _future = _load(_period);
  }

  void _selectPeriod(_Period p) {
    if (p == _period) return;
    setState(() {
      _period = p;
      _future = _load(p);
    });
  }

  Future<_PerformanceData> _load(_Period period) async {
    double num(dynamic v) => double.tryParse(v?.toString() ?? '') ?? 0;

    try {
      final Map<String, dynamic> params = {};
      if (period.queryParam != null) params['period'] = period.queryParam!;

      final summaryResp = await AuthService.client.get(
        '/reports/driver-summary',
        queryParameters: params.isNotEmpty ? params : null,
      );
      final tripsResp = await AuthService.client.get(
        '/trips',
        queryParameters: params.isNotEmpty ? params : null,
      );
      final orgResp = await AuthService.client.get('/settings/organization');

      final s = Map<String, dynamic>.from(summaryResp.data as Map);
      final allTrips = (tripsResp.data as List)
          .map((t) => Map<String, dynamic>.from(t as Map))
          .where((t) => t['status'] == 'COMPLETED')
          .toList();

      Map<String, dynamic>? orgData;
      try {
        orgData = Map<String, dynamic>.from(orgResp.data as Map);
      } catch (_) {}

      final target = num(
        orgData?['targetFuelEfficiency'] ?? s['targetFuelEfficiency'] ?? s['expectedMileage'] ?? 5.80,
      );

      // Build monthly breakdown from trips list
      final Map<String, _MonthStat> months = {};
      for (final trip in allTrips) {
        final raw = trip['endedAt']?.toString() ?? trip['startedAt']?.toString() ?? '';
        final date = DateTime.tryParse(raw)?.toLocal();
        if (date == null) continue;

        final key = '${date.year}-${date.month.toString().padLeft(2, '0')}';
        final label = _monthLabel(date.month, date.year);

        final dist = num(trip['distanceKm'] ?? trip['totalDistance'] ?? 0);
        final fuel = num(trip['fuelLiters'] ?? trip['totalFuelLiters'] ?? 0);

        months.update(
          key,
          (m) => _MonthStat(
            label: label,
            key: key,
            distanceKm: m.distanceKm + dist,
            fuelLiters: m.fuelLiters + fuel,
            trips: m.trips + 1,
          ),
          ifAbsent: () => _MonthStat(
            label: label,
            key: key,
            distanceKm: dist,
            fuelLiters: fuel,
            trips: 1,
          ),
        );
      }

      final monthList = months.values.toList()
        ..sort((a, b) => b.key.compareTo(a.key));

      // Per-trip fuel efficiency list (trips with both distance + fuel)
      final tripStats = allTrips.map((trip) {
        final dist = num(trip['distanceKm'] ?? trip['totalDistance'] ?? 0);
        final fuel = num(trip['fuelLiters'] ?? trip['totalFuelLiters'] ?? 0);
        final eff = fuel > 0 ? dist / fuel : 0.0;
        return _TripStat(
          tripNumber: trip['tripNumber']?.toString() ?? '—',
          from: trip['startLocation']?.toString() ?? '—',
          to: trip['endLocation']?.toString() ?? '—',
          date: _formatDate(trip['endedAt']?.toString() ?? trip['startedAt']?.toString()),
          efficiencyKmL: eff,
          distanceKm: dist,
          fuelLiters: fuel,
          vehicle: (trip['vehicle'] as Map?)?['registrationNumber']?.toString() ?? '—',
        );
      }).where((t) => t.efficiencyKmL > 0).toList()
        ..sort((a, b) => b.efficiencyKmL.compareTo(a.efficiencyKmL));

      return _PerformanceData(
        actual: num(s['fuelEfficiencyKmPerLiter']),
        target: target,
        monthly: num(s['monthlyAvgKmPerLiter'] ?? s['monthlyAverage'] ?? 0),
        completedTrips: num(s['completedTrips']),
        distanceKm: num(s['distanceKm']),
        approvedExpensePerTrip: s['approvedExpensePerTrip'] == null
            ? null
            : num(s['approvedExpensePerTrip']),
        fuelCostPerKm: s['fuelPurchaseCostPerKm'] == null
            ? null
            : num(s['fuelPurchaseCostPerKm']),
        months: monthList,
        trips: tripStats.take(20).toList(),
        orgName: orgData?['name']?.toString(),
      );
    } catch (error) {
      throw StateError(AuthService.errorMessage(error));
    }
  }

  static String _monthLabel(int month, int year) {
    const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
                   'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return '${names[month - 1]} $year';
  }

  static String _formatDate(String? raw) {
    if (raw == null) return '—';
    final date = DateTime.tryParse(raw)?.toLocal();
    if (date == null) return '—';
    return '${date.day.toString().padLeft(2, '0')}/'
        '${date.month.toString().padLeft(2, '0')}/'
        '${date.year}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: _bg,
      body: SafeArea(
        child: Column(
          children: [
            // ── Dark header ────────────────────────────────────────────
            _Header(period: _period, onPeriod: _selectPeriod),
            // ── Scrollable content ─────────────────────────────────────
            Expanded(
              child: FutureBuilder<_PerformanceData>(
                future: _future,
                builder: (context, snap) {
                  if (snap.connectionState == ConnectionState.waiting) {
                    return const Center(child: CircularProgressIndicator());
                  }
                  if (snap.hasError) {
                    return _ErrorView(
                      message: snap.error.toString().replaceFirst('Bad state: ', ''),
                      onRetry: () => setState(() => _future = _load(_period)),
                    );
                  }
                  final data = snap.data!;
                  return RefreshIndicator(
                    onRefresh: () async =>
                        setState(() => _future = _load(_period)),
                    child: ListView(
                      padding: const EdgeInsets.fromLTRB(16, 14, 16, 28),
                      children: [
                        _GaugeCard(data: data),
                        const SizedBox(height: 14),
                        _StatsGrid(data: data),
                        const SizedBox(height: 14),
                        if (data.months.isNotEmpty) ...[
                          _MonthlyBreakdown(months: data.months, target: data.target),
                          const SizedBox(height: 14),
                        ],
                        if (data.trips.isNotEmpty) ...[
                          _TripsList(trips: data.trips, target: data.target),
                        ],
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Header with back button + period selector
// ═══════════════════════════════════════════════════════════════════════════════

class _Header extends StatelessWidget {
  const _Header({required this.period, required this.onPeriod});
  final _Period period;
  final void Function(_Period) onPeriod;

  @override
  Widget build(BuildContext context) {
    return Container(
      color: _darkCard,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Title row
          Padding(
            padding: const EdgeInsets.fromLTRB(8, 8, 16, 0),
            child: Row(
              children: [
                IconButton(
                  icon: const Icon(Icons.arrow_back, color: Colors.white),
                  onPressed: () => Navigator.of(context).pop(),
                ),
                const Expanded(
                  child: Text(
                    'Performance Report',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                ),
                const Icon(Icons.bar_chart, color: _yellow, size: 24),
              ],
            ),
          ),
          // Period tabs
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
            child: Row(
              children: _Period.values.map((p) {
                final selected = p == period;
                return Expanded(
                  child: GestureDetector(
                    onTap: () => onPeriod(p),
                    child: AnimatedContainer(
                      duration: const Duration(milliseconds: 180),
                      margin: const EdgeInsets.only(right: 6),
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      decoration: BoxDecoration(
                        color: selected ? _yellow : Colors.white.withValues(alpha: 0.08),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Center(
                        child: Text(
                          p.label,
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: selected ? _textDark : Colors.white60,
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              }).toList(),
            ),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Gauge card – large version with min / max scale labels
// ═══════════════════════════════════════════════════════════════════════════════

class _GaugeCard extends StatelessWidget {
  const _GaugeCard({required this.data});
  final _PerformanceData data;

  @override
  Widget build(BuildContext context) {
    final pct = data.target > 0 ? (data.actual / data.target * 100) : 0.0;
    final diff = data.actual - data.target;
    final isGood = pct >= 100;
    final gaugeMax = data.target * 1.5 > 0 ? data.target * 1.5 : 10.0;

    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.07),
            blurRadius: 10,
            offset: const Offset(0, 3),
          ),
        ],
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: [
            // ── Gauge ──────────────────────────────────────────────────
            Row(
              crossAxisAlignment: CrossAxisAlignment.center,
              children: [
                _Stat(
                  label: 'Actual\nMileage',
                  value: data.actual.toStringAsFixed(2),
                  unit: 'KM/L',
                  valueColor: isGood ? const Color(0xFF1E8A4A) : _red,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    children: [
                      SizedBox(
                        height: 150,
                        child: Stack(
                          children: [
                            CustomPaint(
                              painter: GaugePainter(
                                value: data.actual,
                                min: 0,
                                max: gaugeMax,
                              ),
                              size: const Size(double.infinity, 150),
                            ),
                            // Centre label
                            Positioned.fill(
                              child: Align(
                                alignment: const Alignment(0, 0.4),
                                child: Column(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      data.actual.toStringAsFixed(2),
                                      style: const TextStyle(
                                        fontSize: 30,
                                        fontWeight: FontWeight.w900,
                                        color: _textDark,
                                      ),
                                    ),
                                    const Text(
                                      'KM/L',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: Colors.black45,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            // Min / Max scale
                            Positioned(
                              bottom: 0,
                              left: 10,
                              child: Text(
                                '0',
                                style: const TextStyle(
                                  fontSize: 10,
                                  color: Colors.black38,
                                ),
                              ),
                            ),
                            Positioned(
                              bottom: 0,
                              right: 10,
                              child: Text(
                                gaugeMax.toStringAsFixed(1),
                                style: const TextStyle(
                                  fontSize: 10,
                                  color: Colors.black38,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),
                      // Performance badge
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: isGood
                              ? const Color(0xFFE8F8EF)
                              : const Color(0xFFFFF3CD),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: Text(
                          isGood ? '✓  Good Performance' : '⚠  Below Target',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: isGood
                                ? const Color(0xFF1E8A4A)
                                : const Color(0xFFB8860B),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                _Stat(
                  label: 'Target\nMileage',
                  value: data.target.toStringAsFixed(2),
                  unit: 'KM/L',
                  align: TextAlign.right,
                ),
              ],
            ),
            const SizedBox(height: 16),
            // ── % of target banner ─────────────────────────────────────
            Container(
              decoration: BoxDecoration(
                color: isGood
                    ? const Color(0xFFE8F8EF)
                    : const Color(0xFFFFF3CD),
                borderRadius: BorderRadius.circular(12),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.bar_chart,
                    size: 16,
                    color: isGood
                        ? const Color(0xFF1E8A4A)
                        : const Color(0xFFB8860B),
                  ),
                  const SizedBox(width: 8),
                  Text(
                    '${pct.toStringAsFixed(0)}% of Target',
                    style: TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 14,
                      color: isGood
                          ? const Color(0xFF1E8A4A)
                          : const Color(0xFFB8860B),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Container(
                    width: 1,
                    height: 14,
                    color: Colors.black.withValues(alpha: 0.15),
                  ),
                  const SizedBox(width: 12),
                  Text(
                    '${diff >= 0 ? '+' : ''}${diff.toStringAsFixed(2)} '
                    '${diff >= 0 ? 'above' : 'below'} target',
                    style: TextStyle(
                      fontSize: 12,
                      color: isGood
                          ? const Color(0xFF1E8A4A)
                          : const Color(0xFFB8860B),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            // ── Monthly average row ────────────────────────────────────
            _MonthlyAverageBar(monthly: data.monthly, target: data.target),
          ],
        ),
      ),
    );
  }
}

class _MonthlyAverageBar extends StatelessWidget {
  const _MonthlyAverageBar({required this.monthly, required this.target});
  final double monthly;
  final double target;

  @override
  Widget build(BuildContext context) {
    final good = monthly >= target;
    return Container(
      decoration: BoxDecoration(
        color: const Color(0xFFF8F8F8),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: Colors.black.withValues(alpha: 0.06)),
      ),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      child: Row(
        children: [
          const Icon(Icons.show_chart, size: 18, color: _blue),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Monthly Average',
                style: TextStyle(fontSize: 11, color: Colors.black54),
              ),
              Text(
                '${monthly.toStringAsFixed(2)} KM/L',
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: _blue,
                ),
              ),
            ],
          ),
          const SizedBox(width: 14),
          Container(width: 1, height: 32, color: Colors.black12),
          const SizedBox(width: 14),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Target',
                style: TextStyle(fontSize: 11, color: Colors.black54),
              ),
              Text(
                '${target.toStringAsFixed(2)} KM/L',
                style: const TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: _textDark,
                ),
              ),
            ],
          ),
          const Spacer(),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
            decoration: BoxDecoration(
              color: good
                  ? const Color(0xFFE8F8EF)
                  : const Color(0xFFFFF3CD),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: good
                    ? _green.withValues(alpha: 0.4)
                    : _yellow.withValues(alpha: 0.6),
              ),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  good ? Icons.thumb_up_outlined : Icons.warning_amber_rounded,
                  size: 13,
                  color: good
                      ? const Color(0xFF1E8A4A)
                      : const Color(0xFFB8860B),
                ),
                const SizedBox(width: 4),
                Text(
                  good ? 'On Track!' : 'Keep it up!',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: good
                        ? const Color(0xFF1E8A4A)
                        : const Color(0xFFB8860B),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4-stat grid
// ═══════════════════════════════════════════════════════════════════════════════

class _StatsGrid extends StatelessWidget {
  const _StatsGrid({required this.data});
  final _PerformanceData data;

  @override
  Widget build(BuildContext context) {
    final tiles = [
      _GridTile(
        icon: Icons.local_shipping_outlined,
        label: 'Completed Trips',
        value: data.completedTrips.toStringAsFixed(0),
        color: _blue,
      ),
      _GridTile(
        icon: Icons.social_distance_outlined,
        label: 'Total Distance',
        value: '${_compact(data.distanceKm)} km',
        color: const Color(0xFF8B5CF6),
      ),
      _GridTile(
        icon: Icons.local_gas_station_outlined,
        label: 'Avg Efficiency',
        value: data.actual > 0
            ? '${data.actual.toStringAsFixed(2)} KM/L'
            : '—',
        color: const Color(0xFF1E8A4A),
      ),
      _GridTile(
        icon: Icons.attach_money_outlined,
        label: 'Fuel Cost / KM',
        value: data.fuelCostPerKm == null
            ? '—'
            : '₹${data.fuelCostPerKm!.toStringAsFixed(2)}',
        color: const Color(0xFFE67E22),
      ),
      _GridTile(
        icon: Icons.receipt_long_outlined,
        label: 'Expenses / Trip',
        value: data.approvedExpensePerTrip == null
            ? '—'
            : '₹${_compact(data.approvedExpensePerTrip!)}',
        color: const Color(0xFFE53935),
      ),
      _GridTile(
        icon: Icons.trending_up,
        label: 'vs Target',
        value: data.target > 0
            ? '${((data.actual / data.target) * 100).toStringAsFixed(0)}%'
            : '—',
        color: data.actual >= data.target ? _green : _red,
      ),
    ];

    return GridView.count(
      crossAxisCount: 3,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      crossAxisSpacing: 10,
      mainAxisSpacing: 10,
      childAspectRatio: 1.0,
      children: tiles,
    );
  }

  static String _compact(double v) {
    if (v >= 100000) return '${(v / 100000).toStringAsFixed(1)}L';
    if (v >= 1000)   return '${(v / 1000).toStringAsFixed(1)}K';
    return v.toStringAsFixed(0);
  }
}

class _GridTile extends StatelessWidget {
  const _GridTile({
    required this.icon,
    required this.label,
    required this.value,
    required this.color,
  });
  final IconData icon;
  final String label;
  final String value;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Container(
            width: 34,
            height: 34,
            decoration: BoxDecoration(
              color: color.withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, size: 18, color: color),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                value,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w900,
                  color: color,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 2),
              Text(
                label,
                style: const TextStyle(
                  fontSize: 10,
                  color: Colors.black45,
                  height: 1.2,
                ),
                maxLines: 2,
              ),
            ],
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Monthly breakdown table
// ═══════════════════════════════════════════════════════════════════════════════

class _MonthlyBreakdown extends StatelessWidget {
  const _MonthlyBreakdown({required this.months, required this.target});
  final List<_MonthStat> months;
  final double target;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.06),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          // Header
          Container(
            decoration: const BoxDecoration(
              color: _darkCard,
              borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
            ),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
            child: Row(
              children: [
                const Icon(Icons.calendar_month_outlined,
                    color: _yellow, size: 18),
                const SizedBox(width: 8),
                const Text(
                  'Monthly Breakdown',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w800,
                    fontSize: 15,
                  ),
                ),
              ],
            ),
          ),
          // Column headings
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 6),
            child: Row(
              children: const [
                Expanded(
                  flex: 3,
                  child: Text(
                    'Month',
                    style: TextStyle(
                      fontSize: 11,
                      color: Colors.black45,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
                Expanded(
                  flex: 2,
                  child: Text(
                    'Trips',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 11, color: Colors.black45, fontWeight: FontWeight.w600),
                  ),
                ),
                Expanded(
                  flex: 2,
                  child: Text(
                    'KM',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 11, color: Colors.black45, fontWeight: FontWeight.w600),
                  ),
                ),
                Expanded(
                  flex: 3,
                  child: Text(
                    'Efficiency',
                    textAlign: TextAlign.right,
                    style: TextStyle(fontSize: 11, color: Colors.black45, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
          const Divider(height: 1),
          ...months.take(6).toList().asMap().entries.map((entry) {
            final i = entry.key;
            final m = entry.value;
            final eff = m.fuelLiters > 0 ? m.distanceKm / m.fuelLiters : 0.0;
            final good = eff >= target && eff > 0;
            return Column(
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 18,
                    vertical: 12,
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        flex: 3,
                        child: Row(
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: BoxDecoration(
                                color: good ? _green : (eff > 0 ? _red : Colors.black26),
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              m.label,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: _textDark,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        flex: 2,
                        child: Text(
                          '${m.trips}',
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 13, color: Colors.black54),
                        ),
                      ),
                      Expanded(
                        flex: 2,
                        child: Text(
                          m.distanceKm >= 1000
                              ? '${(m.distanceKm / 1000).toStringAsFixed(1)}K'
                              : m.distanceKm.toStringAsFixed(0),
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 13, color: Colors.black54),
                        ),
                      ),
                      Expanded(
                        flex: 3,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            Text(
                              eff > 0 ? '${eff.toStringAsFixed(2)} KM/L' : '—',
                              textAlign: TextAlign.right,
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: eff > 0
                                    ? (good ? const Color(0xFF1E8A4A) : _red)
                                    : Colors.black38,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                if (i < months.take(6).length - 1)
                  const Divider(height: 1, indent: 18, endIndent: 18),
              ],
            );
          }),
          const SizedBox(height: 8),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Per-trip efficiency cards
// ═══════════════════════════════════════════════════════════════════════════════

class _TripsList extends StatefulWidget {
  const _TripsList({required this.trips, required this.target});
  final List<_TripStat> trips;
  final double target;

  @override
  State<_TripsList> createState() => _TripsListState();
}

class _TripsListState extends State<_TripsList> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final display = _expanded ? widget.trips : widget.trips.take(5).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Section header
        Row(
          children: [
            const Text(
              'Trip-wise Efficiency',
              style: TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: _textDark,
              ),
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(
                color: _yellow.withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Text(
                '${widget.trips.length} trips',
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  color: _textDark,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        ...display.asMap().entries.map((e) {
          return _TripEfficiencyCard(
            trip: e.value,
            rank: e.key + 1,
            target: widget.target,
          );
        }),
        if (widget.trips.length > 5) ...[
          const SizedBox(height: 6),
          GestureDetector(
            onTap: () => setState(() => _expanded = !_expanded),
            child: Center(
              child: Text(
                _expanded
                    ? 'Show less'
                    : 'Show all ${widget.trips.length} trips',
                style: const TextStyle(
                  color: _blue,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _TripEfficiencyCard extends StatelessWidget {
  const _TripEfficiencyCard({
    required this.trip,
    required this.rank,
    required this.target,
  });
  final _TripStat trip;
  final int rank;
  final double target;

  @override
  Widget build(BuildContext context) {
    final good = trip.efficiencyKmL >= target;
    final pct = target > 0 ? (trip.efficiencyKmL / target).clamp(0.0, 1.5) : 0.0;

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 6,
            offset: const Offset(0, 2),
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
                // Rank badge
                Container(
                  width: 28,
                  height: 28,
                  decoration: BoxDecoration(
                    color: rank <= 3
                        ? _yellow.withValues(alpha: 0.2)
                        : const Color(0xFFF0F0F0),
                    shape: BoxShape.circle,
                  ),
                  child: Center(
                    child: Text(
                      '#$rank',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                        color: rank <= 3 ? _textDark : Colors.black45,
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        trip.tripNumber,
                        style: const TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                          color: _textDark,
                        ),
                      ),
                      Text(
                        '${trip.from} → ${trip.to}',
                        style: const TextStyle(
                          fontSize: 11,
                          color: Colors.black45,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                // Efficiency value
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(
                      '${trip.efficiencyKmL.toStringAsFixed(2)} KM/L',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w900,
                        color: good ? const Color(0xFF1E8A4A) : _red,
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 7,
                        vertical: 2,
                      ),
                      decoration: BoxDecoration(
                        color: good
                            ? const Color(0xFFE8F8EF)
                            : const Color(0xFFFFF3CD),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(
                        '${(pct * 100).toStringAsFixed(0)}%',
                        style: TextStyle(
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                          color: good
                              ? const Color(0xFF1E8A4A)
                              : const Color(0xFFB8860B),
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
            const SizedBox(height: 10),
            // Progress bar
            ClipRRect(
              borderRadius: BorderRadius.circular(4),
              child: LinearProgressIndicator(
                value: pct > 1.5 ? 1.5 : pct / 1.5,
                minHeight: 6,
                backgroundColor: Colors.black.withValues(alpha: 0.07),
                valueColor: AlwaysStoppedAnimation<Color>(
                  good ? _green : const Color(0xFFFFB300),
                ),
              ),
            ),
            const SizedBox(height: 8),
            // Details row
            Row(
              children: [
                _tripMeta(
                  Icons.social_distance_outlined,
                  '${trip.distanceKm.toStringAsFixed(0)} km',
                ),
                const SizedBox(width: 14),
                _tripMeta(
                  Icons.local_gas_station_outlined,
                  '${trip.fuelLiters.toStringAsFixed(1)} L',
                ),
                const SizedBox(width: 14),
                _tripMeta(Icons.directions_car_outlined, trip.vehicle),
                const Spacer(),
                Text(
                  trip.date,
                  style: const TextStyle(
                    fontSize: 11,
                    color: Colors.black38,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _tripMeta(IconData icon, String text) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 12, color: Colors.black38),
        const SizedBox(width: 3),
        Text(
          text,
          style: const TextStyle(fontSize: 11, color: Colors.black45),
        ),
      ],
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Error view
// ═══════════════════════════════════════════════════════════════════════════════

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.bar_chart_outlined, size: 54, color: Colors.black26),
            const SizedBox(height: 16),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(color: Colors.black54, fontSize: 14),
            ),
            const SizedBox(height: 20),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: _yellow,
                foregroundColor: _textDark,
              ),
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Helper widgets
// ═══════════════════════════════════════════════════════════════════════════════

class _Stat extends StatelessWidget {
  const _Stat({
    required this.label,
    required this.value,
    required this.unit,
    this.align = TextAlign.left,
    this.valueColor = _textDark,
  });
  final String label;
  final String value;
  final String unit;
  final TextAlign align;
  final Color valueColor;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: 72,
      child: Column(
        crossAxisAlignment: align == TextAlign.right
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            textAlign: align,
            style: const TextStyle(
              fontSize: 10,
              color: Colors.black45,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 6),
          Text(
            value,
            textAlign: align,
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w900,
              color: valueColor,
            ),
          ),
          Text(
            unit,
            textAlign: align,
            style: const TextStyle(fontSize: 10, color: Colors.black45),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// Data models
// ═══════════════════════════════════════════════════════════════════════════════

class _PerformanceData {
  const _PerformanceData({
    required this.actual,
    required this.target,
    required this.monthly,
    required this.completedTrips,
    required this.distanceKm,
    required this.approvedExpensePerTrip,
    required this.fuelCostPerKm,
    required this.months,
    required this.trips,
    this.orgName,
  });

  final double actual;
  final double target;
  final double monthly;
  final double completedTrips;
  final double distanceKm;
  final double? approvedExpensePerTrip;
  final double? fuelCostPerKm;
  final List<_MonthStat> months;
  final List<_TripStat> trips;
  final String? orgName;
}

class _MonthStat {
  const _MonthStat({
    required this.label,
    required this.key,
    required this.distanceKm,
    required this.fuelLiters,
    required this.trips,
  });

  final String label;
  final String key; // "YYYY-MM" for sorting
  final double distanceKm;
  final double fuelLiters;
  final int trips;
}

class _TripStat {
  const _TripStat({
    required this.tripNumber,
    required this.from,
    required this.to,
    required this.date,
    required this.efficiencyKmL,
    required this.distanceKm,
    required this.fuelLiters,
    required this.vehicle,
  });

  final String tripNumber;
  final String from;
  final String to;
  final String date;
  final double efficiencyKmL;
  final double distanceKm;
  final double fuelLiters;
  final String vehicle;
}
