class AppConstants {
  static const String appName = 'FleetTrack';

  static const String apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3001/api/v1',
  );

  static const String accessTokenKey = 'fleettrack_access_token';
  static const String refreshTokenKey = 'fleettrack_refresh_token';
}
