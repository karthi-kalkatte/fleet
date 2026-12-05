import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import '../../../core/constants/app_constants.dart';

class AuthService {
  static const FlutterSecureStorage _storage = FlutterSecureStorage();

  static final Dio _dio = _createDio();
  static Future<String?>? _refreshFuture;

  static Dio _createDio() {
    final dio = Dio(
      BaseOptions(
        baseUrl: AppConstants.apiBaseUrl,
        connectTimeout: const Duration(seconds: 15),
        receiveTimeout: const Duration(seconds: 20),
        headers: {'Content-Type': 'application/json'},
      ),
    );

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await _storage.read(key: AppConstants.accessTokenKey);

          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }

          handler.next(options);
        },
        onError: (error, handler) async {
          final path = error.requestOptions.path;
          final alreadyRetried =
              error.requestOptions.extra['authRetry'] == true;
          final isAuthEndpoint =
              path.contains('/auth/otp/') ||
              path.endsWith('/auth/refresh') ||
              path.endsWith('/auth/logout');

          if (error.response?.statusCode != 401 ||
              alreadyRetried ||
              isAuthEndpoint) {
            handler.next(error);
            return;
          }

          try {
            final newToken = await _refreshAccessToken();

            if (newToken == null) {
              handler.next(error);
              return;
            }

            final original = error.requestOptions;
            final response = await _dio.request<dynamic>(
              original.path,
              data: original.data,
              queryParameters: original.queryParameters,
              options: Options(
                method: original.method,
                headers: {
                  ...original.headers,
                  'Authorization': 'Bearer $newToken',
                },
                extra: {...original.extra, 'authRetry': true},
                contentType: original.contentType,
                responseType: original.responseType,
              ),
            );

            handler.resolve(response);
          } catch (_) {
            await _clearTokens();
            handler.next(error);
          }
        },
      ),
    );

    return dio;
  }

  static Dio get client => _dio;

  static Future<String?> _refreshAccessToken() async {
    if (_refreshFuture != null) return _refreshFuture!;

    _refreshFuture = _performRefresh();

    try {
      return await _refreshFuture;
    } finally {
      _refreshFuture = null;
    }
  }

  static Future<String?> _performRefresh() async {
    final refreshToken = await _storage.read(key: AppConstants.refreshTokenKey);

    if (refreshToken == null || refreshToken.isEmpty) return null;

    try {
      // Use a separate Dio instance to prevent refresh recursion.
      final refreshDio = Dio(
        BaseOptions(
          baseUrl: AppConstants.apiBaseUrl,
          connectTimeout: const Duration(seconds: 15),
          receiveTimeout: const Duration(seconds: 20),
        ),
      );

      final response = await refreshDio.post(
        '/auth/refresh',
        data: {'refreshToken': refreshToken},
      );

      final data = Map<String, dynamic>.from(response.data as Map);
      final accessToken = data['accessToken'] as String?;
      final newRefreshToken = data['refreshToken'] as String?;

      if (accessToken == null || newRefreshToken == null) return null;

      await _storage.write(
        key: AppConstants.accessTokenKey,
        value: accessToken,
      );
      await _storage.write(
        key: AppConstants.refreshTokenKey,
        value: newRefreshToken,
      );

      return accessToken;
    } on DioException catch (error) {
      if (error.response?.statusCode == 401) {
        await _clearTokens();
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<void> requestOtp(String phone) async {
    await _dio.post('/auth/otp/request', data: {'phone': phone});
  }

  Future<void> verifyOtp(String phone, String otp) async {
    final response = await _dio.post(
      '/auth/otp/verify',
      data: {'phone': phone, 'otp': otp},
    );

    final data = Map<String, dynamic>.from(response.data as Map);
    final accessToken = data['accessToken'] as String?;
    final refreshToken = data['refreshToken'] as String?;

    if (accessToken == null || refreshToken == null) {
      throw const FormatException(
        'The server returned an invalid authentication response.',
      );
    }

    await _storage.write(key: AppConstants.accessTokenKey, value: accessToken);
    await _storage.write(
      key: AppConstants.refreshTokenKey,
      value: refreshToken,
    );
  }

  Future<bool> restoreSession() async {
    final refreshToken = await _storage.read(key: AppConstants.refreshTokenKey);

    if (refreshToken == null || refreshToken.isEmpty) {
      await _clearTokens();
      return false;
    }

    try {
      await _dio.get('/auth/me');
      return true;
    } on DioException catch (error) {
      if (error.response?.statusCode == 401) {
        await _clearTokens();
      }
      return false;
    } catch (_) {
      return false;
    }
  }

  Future<void> logout() async {
    final refreshToken = await _storage.read(key: AppConstants.refreshTokenKey);

    try {
      if (refreshToken != null && refreshToken.isNotEmpty) {
        await _dio.post('/auth/logout', data: {'refreshToken': refreshToken});
      }
    } finally {
      await _clearTokens();
    }
  }

  static Future<void> _clearTokens() async {
    await _storage.delete(key: AppConstants.accessTokenKey);
    await _storage.delete(key: AppConstants.refreshTokenKey);
  }

  static String errorMessage(Object error) {
    if (error is DioException) {
      final data = error.response?.data;

      if (data is Map && data['message'] != null) {
        final message = data['message'];
        if (message is List) return message.join('\n');
        return message.toString();
      }

      if (error.type == DioExceptionType.connectionTimeout ||
          error.type == DioExceptionType.connectionError) {
        return 'Cannot connect to FleetTrack. Check that the backend is running.';
      }

      return error.message ?? 'Request failed. Please try again.';
    }

    if (error is FormatException) return error.message;

    return 'Something went wrong. Please try again.';
  }
}
