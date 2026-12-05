import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';

import '../../auth/providers/auth_provider.dart';

class ReceiptUploadService {
  static const _mimeTypes = {
    'jpg': 'image/jpeg',
    'jpeg': 'image/jpeg',
    'png': 'image/png',
    'webp': 'image/webp',
    'pdf': 'application/pdf',
  };

  static Future<String> upload(
    PlatformFile file,
    String tripId, {
    void Function(int sent, int total)? onSendProgress,
  }) async {
    final bytes = await file.readAsBytes();
    if (bytes.isEmpty) {
      throw Exception('Could not read the selected receipt file.');
    }
    if (bytes.length > 10 * 1024 * 1024) {
      throw Exception('Receipt must be 10 MB or smaller.');
    }

    final contentType = _mimeTypes[file.extension?.toLowerCase()];
    if (contentType == null) {
      throw Exception('Unsupported receipt format.');
    }

    final response = await AuthService.client.post(
      '/expenses/receipts/presign',
      data: {
        'tripId': tripId,
        'contentType': contentType,
        'sizeBytes': bytes.length,
      },
    );
    final data = Map<String, dynamic>.from(response.data as Map);

    // Keep the FleetTrack bearer token out of requests to object storage.
    await Dio().put<void>(
      data['uploadUrl'] as String,
      data: bytes,
      options: Options(
        headers: Map<String, dynamic>.from(data['headers'] as Map),
        contentType: contentType,
        receiveTimeout: const Duration(seconds: 60),
        sendTimeout: const Duration(seconds: 120),
      ),
      onSendProgress: onSendProgress,
    );

    return data['receiptKey'] as String;
  }
}
