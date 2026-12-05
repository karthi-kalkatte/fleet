import 'package:go_router/go_router.dart';

import '../../features/trips/screens/create_trip_screen.dart';
import '../../features/trips/screens/trip_history_screen.dart';
import '../../features/trips/screens/trip_details_screen.dart';
import '../../features/trips/screens/trip_navigation_screen.dart';
import '../../features/auth/screens/login_screen.dart';
import '../../features/auth/screens/otp_screen.dart';
import '../../features/dashboard/dashboard_screen.dart';
import '../../features/expenses/screens/expenses_screen.dart';
import '../../features/profile/screens/profile_screen.dart';
import '../../features/payroll/screens/salary_screen.dart';
import '../../features/fuel/screens/fuel_screen.dart';
import '../../features/attendance/screens/attendance_screen.dart';
import '../../features/notifications/screens/notifications_screen.dart';
import '../../features/performance/screens/performance_screen.dart';

GoRouter createAppRouter({required bool isAuthenticated}) {
  return GoRouter(
    initialLocation: isAuthenticated ? '/dashboard' : '/login',
    routes: [
      GoRoute(path: '/login', builder: (context, state) => const LoginScreen()),
      GoRoute(
        path: '/verify-otp',
        builder: (context, state) =>
            OtpScreen(phone: state.uri.queryParameters['phone'] ?? ''),
      ),
      GoRoute(
        path: '/dashboard',
        builder: (context, state) => const DashboardScreen(),
      ),
      GoRoute(
        path: '/create-trip',
        builder: (context, state) => const CreateTripScreen(),
      ),
      GoRoute(
        path: '/trips',
        builder: (context, state) => const TripHistoryScreen(),
      ),
      GoRoute(
        path: '/trip-details',
        builder: (context, state) => TripDetailsScreen(
          trip: Map<String, dynamic>.from(state.extra as Map),
        ),
      ),
      GoRoute(
        path: '/expenses',
        builder: (context, state) => const ExpensesScreen(),
      ),
      GoRoute(
        path: '/profile',
        builder: (context, state) => const ProfileScreen(),
      ),
      GoRoute(
        path: '/salary',
        builder: (context, state) => const SalaryScreen(),
      ),
      GoRoute(
        path: '/trip-navigation',
        builder: (context, state) => const TripNavigationScreen(),
      ),
      GoRoute(path: '/fuel', builder: (context, state) => const FuelScreen()),
      GoRoute(
        path: '/attendance',
        builder: (context, state) => const AttendanceScreen(),
      ),
      GoRoute(
        path: '/notifications',
        builder: (context, state) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/performance',
        builder: (context, state) => const PerformanceScreen(),
      ),
    ],
  );
}
