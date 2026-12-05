import 'package:flutter_test/flutter_test.dart';
import 'package:fleettrack_driver/main.dart';
import 'package:fleettrack_driver/core/config/app_router.dart';

void main() {
  testWidgets('FleetTrack login screen loads', (WidgetTester tester) async {
    final router = createAppRouter(isAuthenticated: false);

    await tester.pumpWidget(FleetTrackApp(router: router));
    await tester.pumpAndSettle();

    expect(find.text('FleetTrack'), findsOneWidget);
    expect(find.text('Welcome, Driver!'), findsOneWidget);
    expect(find.text('Continue'), findsOneWidget);
  });
}
