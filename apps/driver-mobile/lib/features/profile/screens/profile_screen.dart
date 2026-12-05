import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/providers/auth_provider.dart';

const _documentTypes = <String, String>{
  'PROFILE_PHOTO': 'Profile photo',
  'DRIVING_LICENSE': 'Driving licence',
  'IDENTITY': 'Identity document',
  'ADDRESS_PROOF': 'Address proof',
  'OTHER': 'Other',
};

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _licenseController = TextEditingController();
  final _emergencyController = TextEditingController();
  final _addressController = TextEditingController();
  Map<String, dynamic>? _profile;
  String? _profilePhotoUrl;
  bool _loading = true;
  bool _savingRequest = false;
  bool _uploading = false;
  String _documentType = 'DRIVING_LICENSE';
  DateTime? _documentExpiry;
  DateTime? _licenseExpiry;
  String? _error;
  String? _message;

  @override
  void initState() {
    super.initState();
    _loadProfile();
  }

  @override
  void dispose() {
    _nameController.dispose();
    _phoneController.dispose();
    _licenseController.dispose();
    _emergencyController.dispose();
    _addressController.dispose();
    super.dispose();
  }

  Future<void> _loadProfile() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final response = await AuthService.client.get('/drivers/me');
      final profile = Map<String, dynamic>.from(response.data as Map);
      final documents = profile['documents'] is List
          ? profile['documents'] as List
          : const [];

      Map<String, dynamic>? approvedPhoto;
      for (final item in documents) {
        if (item is Map &&
            item['type'] == 'PROFILE_PHOTO' &&
            item['status'] == 'APPROVED') {
          approvedPhoto = Map<String, dynamic>.from(item);
          break;
        }
      }

      String? photoUrl;
      final photoId = approvedPhoto?['id']?.toString();
      if (photoId != null) {
        try {
          final photoResponse = await AuthService.client.get(
            '/drivers/me/documents/$photoId/download-url',
          );
          final photoData = Map<String, dynamic>.from(
            photoResponse.data as Map,
          );
          photoUrl = photoData['downloadUrl']?.toString();
        } catch (_) {
          // Profile remains usable if the photo URL cannot be retrieved.
        }
      }

      if (!mounted) return;
      setState(() {
        _profile = profile;
        _profilePhotoUrl = photoUrl;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = AuthService.errorMessage(error);
        _loading = false;
      });
    }
  }

  Future<void> _chooseProfilePhoto(ImageSource source) async {
    try {
      final image = await ImagePicker().pickImage(
        source: source,
        imageQuality: 85,
        maxWidth: 1600,
      );
      if (image == null || !mounted) return;

      final bytes = await image.readAsBytes();
      if (bytes.isEmpty || bytes.length > 10 * 1024 * 1024) {
        setState(() => _error = 'Choose a photo smaller than 10 MB.');
        return;
      }

      final extension = image.name.split('.').last.toLowerCase();
      final contentType = switch (extension) {
        'jpg' || 'jpeg' => 'image/jpeg',
        'png' => 'image/png',
        'webp' => 'image/webp',
        _ => null,
      };
      if (contentType == null) {
        setState(() => _error = 'Choose a JPG, PNG or WebP photo.');
        return;
      }

      setState(() {
        _uploading = true;
        _error = null;
        _message = null;
      });

      final signedResponse = await AuthService.client.post(
        '/drivers/me/documents/upload-url',
        data: {'contentType': contentType, 'sizeBytes': bytes.length},
      );
      final signed = Map<String, dynamic>.from(signedResponse.data as Map);

      await Dio().put<void>(
        signed['uploadUrl'] as String,
        data: bytes,
        options: Options(
          contentType: contentType,
          headers: {'Content-Length': '${bytes.length}'},
        ),
      );

      await AuthService.client.post(
        '/drivers/me/documents',
        data: {
          'type': 'PROFILE_PHOTO',
          'fileName': image.name,
          'contentType': contentType,
          'sizeBytes': bytes.length,
          'storageKey': signed['storageKey'],
        },
      );

      await _loadProfile();
      if (mounted) {
        setState(() => _message = 'Profile photo submitted for admin review.');
      }
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _showProfilePhotoOptions() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.camera_alt_outlined),
              title: const Text('Take a photo'),
              onTap: () => Navigator.pop(context, ImageSource.camera),
            ),
            ListTile(
              leading: const Icon(Icons.photo_library_outlined),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.pop(context, ImageSource.gallery),
            ),
          ],
        ),
      ),
    );

    if (source != null && mounted) {
      await _chooseProfilePhoto(source);
    }
  }

  Future<void> _submitProfileRequest() async {
    final changes = <String, String>{
      if (_nameController.text.trim().isNotEmpty)
        'name': _nameController.text.trim(),
      if (_phoneController.text.trim().isNotEmpty)
        'phone': _phoneController.text.trim(),
      if (_licenseController.text.trim().isNotEmpty)
        'licenseNumber': _licenseController.text.trim(),
      if (_licenseExpiry != null)
        'licenseExpiry':
            '${_licenseExpiry!.year}-${_licenseExpiry!.month.toString().padLeft(2, '0')}-${_licenseExpiry!.day.toString().padLeft(2, '0')}',
      if (_emergencyController.text.trim().isNotEmpty)
        'emergencyContact': _emergencyController.text.trim(),
      if (_addressController.text.trim().isNotEmpty)
        'address': _addressController.text.trim(),
    };
    final licenseNumber = _licenseController.text.trim();
    if (licenseNumber.isNotEmpty &&
        !RegExp(r'^[A-Za-z0-9/-]{1,30}$').hasMatch(licenseNumber)) {
      setState(() => _error = 'Enter a valid licence number.');
      return;
    }
    if (changes.isEmpty) {
      setState(() => _error = 'Enter at least one change to submit.');
      return;
    }

    setState(() {
      _savingRequest = true;
      _error = null;
      _message = null;
    });
    try {
      await AuthService.client.post(
        '/drivers/me/profile-change-requests',
        data: changes,
      );
      _nameController.clear();
      _phoneController.clear();
      _licenseController.clear();
      _licenseExpiry = null;
      _emergencyController.clear();
      _addressController.clear();
      await _loadProfile();
      if (mounted) {
        setState(() => _message = 'Change request submitted for review.');
      }
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _savingRequest = false);
    }
  }

  Future<void> _uploadDocument() async {
    final files = await FilePicker.pickFiles(
      type: FileType.custom,
      allowedExtensions: const ['jpg', 'jpeg', 'png', 'webp', 'pdf'],
    );
    if (files.isEmpty) return;

    final file = files.single;
    final Uint8List bytes = await file.readAsBytes();
    if (bytes.isEmpty) {
      setState(() => _error = 'Could not read the selected file.');
      return;
    }

    final extension = file.extension?.toLowerCase();
    final contentType = switch (extension) {
      'jpg' || 'jpeg' => 'image/jpeg',
      'png' => 'image/png',
      'webp' => 'image/webp',
      'pdf' => 'application/pdf',
      _ => null,
    };
    if (contentType == null ||
        (_documentType == 'PROFILE_PHOTO' &&
            !contentType.startsWith('image/'))) {
      setState(
        () => _error = 'Choose a supported file for this document type.',
      );
      return;
    }
    if (bytes.length > 10 * 1024 * 1024) {
      setState(() => _error = 'Documents must be 10 MB or smaller.');
      return;
    }

    setState(() {
      _uploading = true;
      _error = null;
      _message = null;
    });
    try {
      final signedResponse = await AuthService.client.post(
        '/drivers/me/documents/upload-url',
        data: {'contentType': contentType, 'sizeBytes': bytes.length},
      );
      final signed = Map<String, dynamic>.from(signedResponse.data as Map);
      await Dio().put<void>(
        signed['uploadUrl'] as String,
        data: bytes,
        options: Options(
          contentType: contentType,
          headers: {'Content-Length': '${bytes.length}'},
        ),
      );
      await AuthService.client.post(
        '/drivers/me/documents',
        data: {
          'type': _documentType,
          'fileName': file.name,
          'contentType': contentType,
          'sizeBytes': bytes.length,
          'storageKey': signed['storageKey'],
          if (_documentExpiry != null)
            'expiresAt': _documentExpiry!.toUtc().toIso8601String(),
        },
      );
      await _loadProfile();
      if (mounted) setState(() => _message = 'Document uploaded for review.');
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _openDocument(String documentId) async {
    try {
      final response = await AuthService.client.get(
        '/drivers/me/documents/$documentId/download-url',
      );
      final data = Map<String, dynamic>.from(response.data as Map);
      final launched = await launchUrl(
        Uri.parse(data['downloadUrl'] as String),
        mode: LaunchMode.externalApplication,
      );
      if (!launched && mounted) {
        setState(() => _error = 'Could not open this document.');
      }
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    }
  }

  Future<void> _chooseExpiry() async {
    final selected = await showDatePicker(
      context: context,
      initialDate: _documentExpiry ?? DateTime.now(),
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365 * 30)),
    );
    if (selected != null) setState(() => _documentExpiry = selected);
  }

  Future<void> _chooseLicenseExpiry() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final selected = await showDatePicker(
      context: context,
      initialDate: _licenseExpiry ?? today.add(const Duration(days: 365)),
      firstDate: today,
      lastDate: today.add(const Duration(days: 365 * 30)),
    );
    if (selected != null && mounted) {
      setState(() => _licenseExpiry = selected);
    }
  }

  String _date(dynamic value) {
    final date = DateTime.tryParse(value?.toString() ?? '');
    if (date == null) return 'Date unavailable';
    return '${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')}/${date.year}';
  }

  String _statusLabel(dynamic value) =>
      (value?.toString() ?? 'PENDING').replaceAll('_', ' ');

  @override
  Widget build(BuildContext context) {
    final profile = _profile;
    final user = profile?['user'] is Map
        ? Map<String, dynamic>.from(profile!['user'] as Map)
        : <String, dynamic>{};
    final documents = profile?['documents'] is List
        ? (profile!['documents'] as List)
              .map((item) => Map<String, dynamic>.from(item as Map))
              .toList()
        : <Map<String, dynamic>>[];
    final requests = profile?['profileChangeRequests'] is List
        ? (profile!['profileChangeRequests'] as List)
              .map((item) => Map<String, dynamic>.from(item as Map))
              .toList()
        : <Map<String, dynamic>>[];

    return Scaffold(
      appBar: AppBar(title: const Text('My profile')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadProfile,
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) _notice(_error!, isError: true),
                  if (_message != null) _notice(_message!, isError: false),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Center(
                            child: Column(
                              children: [
                                CircleAvatar(
                                  radius: 44,
                                  backgroundColor: Theme.of(context)
                                      .colorScheme
                                      .surfaceContainerHighest,
                                  backgroundImage: _profilePhotoUrl == null
                                      ? null
                                      : NetworkImage(_profilePhotoUrl!),
                                  child: _profilePhotoUrl == null
                                      ? const Icon(Icons.person, size: 44)
                                      : null,
                                ),
                                const SizedBox(height: 8),
                                OutlinedButton.icon(
                                  onPressed: _uploading
                                      ? null
                                      : _showProfilePhotoOptions,
                                  icon: const Icon(Icons.camera_alt_outlined),
                                  label: const Text('Update profile photo'),
                                ),
                                const Text(
                                  'Photo appears after admin approval.',
                                  style: TextStyle(
                                    fontSize: 12,
                                    color: Colors.black54,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 14),
                          Text(
                            user['name']?.toString() ?? 'Driver',
                            style: const TextStyle(
                              fontSize: 21,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 8),
                          _profileLine('Phone', user['phone']),
                          _profileLine(
                            'Employee code',
                            profile?['employeeCode'],
                          ),
                          _profileLine('Licence', profile?['licenseNumber']),
                          _profileLine(
                            'Licence expiry',
                            _date(profile?['licenseExpiry']),
                          ),
                          _profileLine(
                            'Emergency contact',
                            profile?['emergencyContact'],
                          ),
                          _profileLine('Address', profile?['address']),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 18),
                  Text(
                    'Documents',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 8),
                  if (documents.isEmpty)
                    const Card(
                      child: ListTile(
                        title: Text('No documents submitted yet.'),
                      ),
                    ),
                  ...documents.map((document) {
                    final id = document['id']?.toString();
                    return Card(
                      child: ListTile(
                        leading: const Icon(Icons.description_outlined),
                        title: Text(
                          document['fileName']?.toString() ?? 'Document',
                        ),
                        subtitle: Text(
                          '${_documentTypes[document['type']] ?? document['type']} · ${_statusLabel(document['status'])}'
                          '${document['expiresAt'] == null ? '' : ' · Expires ${_date(document['expiresAt'])}'}'
                          '${document['rejectionReason'] == null ? '' : '\n${document['rejectionReason']}'}',
                        ),
                        isThreeLine: document['rejectionReason'] != null,
                        trailing: id == null
                            ? null
                            : IconButton(
                                tooltip: 'Open document',
                                onPressed: () => _openDocument(id),
                                icon: const Icon(Icons.open_in_new),
                              ),
                      ),
                    );
                  }),
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _documentType,
                    decoration: const InputDecoration(
                      labelText: 'Document type',
                    ),
                    items: _documentTypes.entries
                        .map(
                          (entry) => DropdownMenuItem(
                            value: entry.key,
                            child: Text(entry.value),
                          ),
                        )
                        .toList(),
                    onChanged: _uploading
                        ? null
                        : (value) {
                            if (value != null) {
                              setState(() => _documentType = value);
                            }
                          },
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: _uploading ? null : _chooseExpiry,
                    icon: const Icon(Icons.event),
                    label: Text(
                      _documentExpiry == null
                          ? 'Add expiry date (optional)'
                          : 'Expires ${_date(_documentExpiry!.toIso8601String())}',
                    ),
                  ),
                  const SizedBox(height: 8),
                  FilledButton.icon(
                    onPressed: _uploading ? null : _uploadDocument,
                    icon: _uploading
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.upload_file),
                    label: Text(
                      _uploading ? 'Uploading...' : 'Upload document',
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'Request profile changes',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Changes are applied after an admin approves your request.',
                  ),
                  const SizedBox(height: 8),
                  _requestField(_nameController, 'New name'),
                  _requestField(
                    _phoneController,
                    'New phone number',
                    keyboardType: TextInputType.phone,
                  ),
                  _requestField(
                    _licenseController,
                    'New driving licence number',
                  ),
                  OutlinedButton.icon(
                    onPressed: _savingRequest ? null : _chooseLicenseExpiry,
                    icon: const Icon(Icons.event),
                    label: Text(
                      _licenseExpiry == null
                          ? 'Choose new licence expiry date'
                          : 'New licence expiry: ${_date(_licenseExpiry!.toIso8601String())}',
                    ),
                  ),
                  if (_licenseExpiry != null)
                    TextButton(
                      onPressed: _savingRequest
                          ? null
                          : () => setState(() => _licenseExpiry = null),
                      child: const Text('Clear selected expiry date'),
                    ),
                  _requestField(_emergencyController, 'Emergency contact'),
                  _requestField(_addressController, 'Address', maxLines: 3),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: _savingRequest ? null : _submitProfileRequest,
                    child: Text(
                      _savingRequest
                          ? 'Submitting...'
                          : 'Submit change request',
                    ),
                  ),
                  const SizedBox(height: 24),
                  Text(
                    'Request history',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  const SizedBox(height: 8),
                  if (requests.isEmpty)
                    const Card(
                      child: ListTile(
                        title: Text('No profile change requests.'),
                      ),
                    ),
                  ...requests.map((request) {
                    final changes = request['requestedChanges'] is Map
                        ? Map<String, dynamic>.from(
                            request['requestedChanges'] as Map,
                          )
                        : <String, dynamic>{};
                    return Card(
                      child: ListTile(
                        title: Text(
                          '${_statusLabel(request['status'])} · ${_date(request['createdAt'])}',
                        ),
                        subtitle: Text(
                          changes.entries
                              .map((entry) => '${entry.key}: ${entry.value}')
                              .join('\n'),
                        ),
                      ),
                    );
                  }),
                ],
              ),
            ),
    );
  }

  Widget _notice(String text, {required bool isError}) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Material(
      color: isError ? Colors.red.shade50 : Colors.green.shade50,
      borderRadius: BorderRadius.circular(10),
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Text(
          text,
          style: TextStyle(
            color: isError ? Colors.red.shade800 : Colors.green.shade800,
          ),
        ),
      ),
    ),
  );

  Widget _profileLine(String label, dynamic value) => Padding(
    padding: const EdgeInsets.only(top: 7),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 145,
          child: Text(label, style: const TextStyle(color: Colors.black54)),
        ),
        Expanded(
          child: Text(
            value?.toString().isNotEmpty == true
                ? value.toString()
                : 'Not provided',
          ),
        ),
      ],
    ),
  );

  Widget _requestField(
    TextEditingController controller,
    String label, {
    TextInputType? keyboardType,
    int maxLines = 1,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 10),
    child: TextField(
      controller: controller,
      keyboardType: keyboardType,
      maxLines: maxLines,
      decoration: InputDecoration(labelText: label),
    ),
  );
}
