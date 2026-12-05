import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';

import '../../auth/providers/auth_provider.dart';

class TripUpdateService {
  static const _mimeTypes = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'webp': 'image/webp',
  };

  static Future<void> submit({
    required String tripId,
    required String type,
    required String description,
    XFile? photo,
  }) async {
    String? photoKey;
    if (photo != null) {
      photoKey = await _uploadPhoto(tripId, photo);
    }

    Position? position;
    try {
      position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(
          accuracy: LocationAccuracy.high,
          timeLimit: Duration(seconds: 8),
        ),
      );
    } catch (error) {
      debugPrint('Trip update GPS location unavailable: $error');
    }

    await AuthService.client.post(
      '/trips/$tripId/updates',
      data: {
        'type': type,
        'description': description.trim(),
        'latitude': position?.latitude,
        'longitude': position?.longitude,
        'photoKey': photoKey,
      },
    );
  }

  static Future<String> _uploadPhoto(String tripId, XFile photo) async {
    final bytes = await photo.readAsBytes();
    if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) {
      throw Exception('Photo must be between 1 byte and 10 MB.');
    }

    final extension = photo.name.contains('.')
        ? photo.name.split('.').last.toLowerCase()
        : photo.path.split('.').last.toLowerCase();
    final contentType = _mimeTypes[extension];
    if (contentType == null) {
      throw Exception('Use a JPG, PNG, or WebP photo.');
    }

    final response = await AuthService.client.post(
      '/trips/$tripId/updates/photo/presign',
      data: {'contentType': contentType, 'sizeBytes': bytes.length},
    );
    final data = Map<String, dynamic>.from(response.data as Map);
    await Dio().put<void>(
      data['uploadUrl'] as String,
      data: bytes,
      options: Options(
        headers: Map<String, dynamic>.from(data['headers'] as Map),
        contentType: contentType,
        receiveTimeout: const Duration(seconds: 60),
        sendTimeout: const Duration(seconds: 120),
      ),
    );
    return data['storageKey'] as String;
  }
}
