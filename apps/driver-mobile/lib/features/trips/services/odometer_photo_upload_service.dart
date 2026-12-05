import 'package:dio/dio.dart';
import 'package:image_picker/image_picker.dart';

import '../../auth/providers/auth_provider.dart';

class OdometerPhotoUploadService {
  static const _maxBytes = 10 * 1024 * 1024;

  static const _mimeTypes = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'webp': 'image/webp',
  };

  static Future<String> upload({
    required XFile file,
    required String tripId,
    required String phase,
  }) async {
    if (phase != 'start' && phase != 'end') {
      throw ArgumentError.value(phase, 'phase');
    }

    final bytes = await file.readAsBytes();

    if (bytes.isEmpty) {
      throw Exception('Could not read the selected odometer photo.');
    }

    if (bytes.length > _maxBytes) {
      throw Exception('Odometer photo must be 10 MB or smaller.');
    }

    final extension = file.name.contains('.')
        ? file.name.split('.').last.toLowerCase()
        : file.path.split('.').last.toLowerCase();

    final contentType = _mimeTypes[extension];

    if (contentType == null) {
      throw Exception('Unsupported photo format. Use JPG, PNG, or WebP.');
    }

    final response = await AuthService.client.post(
      '/trips/$tripId/odometer-photo/presign',
      data: {
        'phase': phase,
        'contentType': contentType,
        'sizeBytes': bytes.length,
      },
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
