import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../auth/providers/auth_provider.dart';
import '../services/trip_update_service.dart';

const _updateTypes = <(String, String)>[
  ('WAITING_FOR_FUEL', 'Waiting for fuel'),
  ('WAITING_FOR_LOAD', 'Waiting for load'),
  ('WAITING_FOR_UNLOAD', 'Waiting for unload'),
  ('TRIP_DELAYED', 'Trip delayed'),
  ('ADDITIONAL_DETAILS', 'Additional details'),
  ('BREAKDOWN', 'Breakdown'),
  ('ACCIDENT', 'Accident'),
  ('ROUTE_DIVERSION', 'Route diversion'),
  ('DELIVERY_ISSUE', 'Delivery issue'),
];

class TripUpdateReportButton extends StatelessWidget {
  const TripUpdateReportButton({super.key, required this.tripId});

  final String tripId;

  Future<void> _openDialog(BuildContext context) {
    return showDialog<void>(
      context: context,
      builder: (dialogContext) => _TripUpdateReportDialog(tripId: tripId),
    );
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      child: OutlinedButton.icon(
        onPressed: () => _openDialog(context),
        icon: const Icon(Icons.campaign_outlined),
        label: const Text('Report Trip Update'),
      ),
    );
  }
}

class _TripUpdateReportDialog extends StatefulWidget {
  const _TripUpdateReportDialog({required this.tripId});

  final String tripId;

  @override
  State<_TripUpdateReportDialog> createState() =>
      _TripUpdateReportDialogState();
}

class _TripUpdateReportDialogState extends State<_TripUpdateReportDialog> {
  final _descriptionController = TextEditingController();
  String _selectedType = _updateTypes.first.$1;
  XFile? _photo;
  bool _submitting = false;
  bool _submitted = false;
  String? _error;

  @override
  void dispose() {
    _descriptionController.dispose();
    super.dispose();
  }

  Future<void> _pickPhoto() async {
    try {
      final selected = await ImagePicker().pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
      );
      if (mounted && selected != null) {
        setState(() => _photo = selected);
      }
    } catch (exception) {
      if (mounted) {
        setState(() => _error = 'Could not select photo: $exception');
      }
    }
  }

  Future<void> _submit() async {
    final description = _descriptionController.text.trim();
    if (description.isEmpty) {
      setState(() => _error = 'Enter details for this update.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await TripUpdateService.submit(
        tripId: widget.tripId,
        type: _selectedType,
        description: description,
        photo: _photo,
      );
      if (mounted) {
        setState(() {
          _submitting = false;
          _submitted = true;
        });
      }
    } catch (exception) {
      debugPrint('Trip update submission failed: $exception');
      if (mounted) {
        setState(() {
          _submitting = false;
          _error =
              'Could not send update: ${AuthService.errorMessage(exception)}';
        });
      }
    }
  }

  Widget _buildForm() {
    return SingleChildScrollView(
      key: const ValueKey('trip-update-form'),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          InputDecorator(
            decoration: const InputDecoration(
              labelText: 'Update type',
              border: OutlineInputBorder(),
              contentPadding: EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 4,
              ),
            ),
            child: DropdownButtonHideUnderline(
              child: DropdownButton<String>(
                value: _selectedType,
                isExpanded: true,
                items: _updateTypes
                    .map(
                      (item) => DropdownMenuItem(
                        value: item.$1,
                        child: Text(item.$2),
                      ),
                    )
                    .toList(),
                onChanged: _submitting
                    ? null
                    : (value) {
                        if (value != null) {
                          setState(() => _selectedType = value);
                        }
                      },
              ),
            ),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _descriptionController,
            enabled: !_submitting,
            minLines: 3,
            maxLines: 5,
            maxLength: 2000,
            decoration: const InputDecoration(
              labelText: 'Additional details',
              hintText: 'Reason, location, expected wait, or delay explanation',
              border: OutlineInputBorder(),
            ),
          ),
          OutlinedButton.icon(
            onPressed: _submitting ? null : _pickPhoto,
            icon: const Icon(Icons.camera_alt_outlined),
            label: Text(
              _photo == null ? 'Add photo (optional)' : 'Change photo',
            ),
          ),
          if (_photo != null)
            Padding(
              padding: const EdgeInsets.only(top: 4),
              child: Text(
                'Photo: ${_photo!.name}',
                style: const TextStyle(color: Colors.black54),
              ),
            ),
          if (_error != null) ...[
            const SizedBox(height: 12),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.red.shade50,
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.error_outline, color: Colors.red.shade700),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _error!,
                      style: TextStyle(color: Colors.red.shade800),
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildSuccess() {
    final updateLabel = _updateTypes
        .firstWhere((item) => item.$1 == _selectedType)
        .$2;

    return SingleChildScrollView(
      key: const ValueKey('trip-update-success'),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(
              color: const Color(0xFF176B5B).withValues(alpha: 0.1),
              shape: BoxShape.circle,
            ),
            child: const Icon(
              Icons.check_circle_outline,
              color: Color(0xFF176B5B),
              size: 38,
            ),
          ),
          const SizedBox(height: 16),
          const Text(
            'Your manager has been notified.',
            textAlign: TextAlign.center,
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16),
          ),
          const SizedBox(height: 6),
          const Text(
            'This update is saved in the trip timeline.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Colors.black54),
          ),
          const SizedBox(height: 18),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xFFF3F7F6),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  updateLabel,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 6),
                Text(
                  _descriptionController.text.trim(),
                  style: const TextStyle(color: Colors.black87),
                ),
                if (_photo != null) ...[
                  const SizedBox(height: 8),
                  const Text(
                    'Photo attached',
                    style: TextStyle(color: Colors.black54, fontSize: 12),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !_submitting,
      child: AlertDialog(
        title: Text(_submitted ? 'Update sent' : 'Report Trip Update'),
        content: AnimatedSwitcher(
          duration: const Duration(milliseconds: 180),
          child: _submitted ? _buildSuccess() : _buildForm(),
        ),
        actions: [
          if (_submitted)
            FilledButton.icon(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.check),
              label: const Text('Done'),
            )
          else ...[
            TextButton(
              onPressed: _submitting ? null : () => Navigator.pop(context),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: _submitting ? null : _submit,
              child: _submitting
                  ? const SizedBox(
                      height: 18,
                      width: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Send update'),
            ),
          ],
        ],
      ),
    );
  }
}
