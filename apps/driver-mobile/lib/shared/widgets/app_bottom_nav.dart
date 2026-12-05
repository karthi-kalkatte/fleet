import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

// Tab index constants — used by every screen to declare which tab is active.
class AppTab {
  static const home = 0;
  static const trips = 1;
  static const fuel = 2;
  static const attendance = 3;
  static const more = 4;
}

const _yellow = Color(0xFFFFCC00);
const _darkCard = Color(0xFF1A1A2E);

/// Shared bottom navigation bar.  Pass [currentTab] using [AppTab] constants.
/// [onMore] is optional — when omitted the "More" tab opens the built-in sheet.
class AppBottomNav extends StatelessWidget {
  const AppBottomNav({
    super.key,
    required this.currentTab,
    this.onMore,
  });

  final int currentTab;
  final VoidCallback? onMore;

  void _navigate(BuildContext context, int tappedTab) {
    if (tappedTab == currentTab) return; // already here
    switch (tappedTab) {
      case AppTab.home:
        context.go('/dashboard');
        break;
      case AppTab.trips:
        context.go('/trips');
        break;
      case AppTab.fuel:
        context.go('/fuel');
        break;
      case AppTab.attendance:
        context.go('/attendance');
        break;
      case AppTab.more:
        if (onMore != null) {
          onMore!();
        } else {
          _showMoreSheet(context);
        }
        break;
    }
  }

  void _showMoreSheet(BuildContext context) {
    showModalBottomSheet(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 8),
            Container(
              width: 36, height: 4,
              decoration: BoxDecoration(
                color: Colors.black12, borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 8),
            ListTile(
              leading: const Icon(Icons.notifications_outlined),
              title: const Text('Notifications'),
              onTap: () { Navigator.pop(ctx); context.go('/notifications'); },
            ),
            ListTile(
              leading: const Icon(Icons.payments_outlined),
              title: const Text('My Salary'),
              onTap: () { Navigator.pop(ctx); context.go('/salary'); },
            ),
            ListTile(
              leading: const Icon(Icons.bar_chart),
              title: const Text('Performance'),
              onTap: () { Navigator.pop(ctx); context.go('/performance'); },
            ),
            ListTile(
              leading: const Icon(Icons.person_outline),
              title: const Text('Profile'),
              onTap: () { Navigator.pop(ctx); context.go('/profile'); },
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: const BoxDecoration(
        color: _darkCard,
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceAround,
            children: [
              _NavItem(
                icon: Icons.home,
                label: 'Home',
                selected: currentTab == AppTab.home,
                onTap: () => _navigate(context, AppTab.home),
              ),
              _NavItem(
                icon: Icons.list_alt_outlined,
                label: 'Trips',
                selected: currentTab == AppTab.trips,
                onTap: () => _navigate(context, AppTab.trips),
              ),
              _NavItem(
                icon: Icons.local_gas_station_outlined,
                label: 'Fuel',
                selected: currentTab == AppTab.fuel,
                onTap: () => _navigate(context, AppTab.fuel),
              ),
              _NavItem(
                icon: Icons.calendar_today_outlined,
                label: 'Attendance',
                selected: currentTab == AppTab.attendance,
                onTap: () => _navigate(context, AppTab.attendance),
              ),
              _NavItem(
                icon: Icons.more_horiz,
                label: 'More',
                selected: currentTab == AppTab.more,
                onTap: () => _navigate(context, AppTab.more),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _NavItem extends StatelessWidget {
  const _NavItem({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 24, color: selected ? _yellow : Colors.white54),
            const SizedBox(height: 3),
            Text(
              label,
              style: TextStyle(
                fontSize: 10,
                color: selected ? _yellow : Colors.white54,
                fontWeight: selected ? FontWeight.w700 : FontWeight.normal,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
