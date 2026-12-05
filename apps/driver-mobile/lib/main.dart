import 'features/trips/providers/trip_store.dart';

import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import 'core/constants/app_constants.dart';
import 'core/theme/app_theme.dart';
import 'core/config/app_router.dart';
import 'features/auth/providers/auth_provider.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  final isAuthenticated = await AuthService().restoreSession();

  if (isAuthenticated) {
    try {
      await TripStore.instance.restoreActiveTrip();
    } catch (error) {
      debugPrint('Could not restore active trip: $error');
    }
  }

  final router = createAppRouter(isAuthenticated: isAuthenticated);

  runApp(FleetTrackApp(router: router));
}

class FleetTrackApp extends StatelessWidget {
  const FleetTrackApp({super.key, required this.router});

  final GoRouter router;

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: AppConstants.appName,
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      routerConfig: router,
    );
  }
}
