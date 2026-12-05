import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../shared/widgets/app_bottom_nav.dart';

// ─── Fuel entry screen ────────────────────────────────────────────────────────

class FuelScreen extends StatefulWidget {
  const FuelScreen({super.key});

  @override
  State<FuelScreen> createState() => _FuelScreenState();
}

class _FuelScreenState extends State<FuelScreen> {
  List<Map<String, dynamic>> _entries = [];
  List<Map<String, dynamic>> _trips = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final responses = await Future.wait([
        AuthService.client.get('/fuel/entries/mine'),
        AuthService.client.get('/trips'),
      ]);
      if (!mounted) return;
      setState(() {
        _entries = (responses[0].data as List)
            .map((item) => Map<String, dynamic>.from(item as Map))
            .toList();
        _trips = (responses[1].data as List)
            .map((item) => Map<String, dynamic>.from(item as Map))
            .toList();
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

  Future<void> _openEntryDialog() async {
    final availableTrips = _trips
        .where(
          (t) =>
              t['status'] == 'IN_PROGRESS' || t['status'] == 'COMPLETED',
        )
        .toList();
    if (availableTrips.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Fuel can be recorded only for an active or completed trip.',
          ),
        ),
      );
      return;
    }

    final saved = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _FuelEntryDialog(availableTrips: availableTrips),
    );

    if (saved == true && mounted) {
      await _load();
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Fuel entry submitted for verification.')),
      );
    }
  }

  Future<void> _openReceipt(String entryId) async {
    try {
      final r = await AuthService.client
          .get('/fuel/entries/$entryId/receipt-url');
      final data = Map<String, dynamic>.from(r.data as Map);
      final opened = await launchUrl(
        Uri.parse(data['downloadUrl'] as String),
        mode: LaunchMode.externalApplication,
      );
      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not open the receipt.')),
        );
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(AuthService.errorMessage(error))),
        );
      }
    }
  }

  String _date(dynamic value) {
    final d = DateTime.tryParse(value?.toString() ?? '')?.toLocal();
    if (d == null) return '—';
    return '${d.day.toString().padLeft(2, '0')}/'
        '${d.month.toString().padLeft(2, '0')}/${d.year}';
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Fuel & refuelling'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openEntryDialog,
        icon: const Icon(Icons.local_gas_station),
        label: const Text('Add fuel'),
      ),
      bottomNavigationBar: const AppBottomNav(currentTab: AppTab.fuel),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
              ? Center(
                  child: Padding(
                    padding: const EdgeInsets.all(24),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(_error!, textAlign: TextAlign.center),
                        const SizedBox(height: 12),
                        FilledButton(
                            onPressed: _load, child: const Text('Retry')),
                      ],
                    ),
                  ),
                )
              : _entries.isEmpty
                  ? const Center(child: Text('No fuel entries yet'))
                  : RefreshIndicator(
                      onRefresh: _load,
                      child: ListView.builder(
                        physics: const AlwaysScrollableScrollPhysics(),
                        padding:
                            const EdgeInsets.fromLTRB(16, 16, 16, 90),
                        itemCount: _entries.length,
                        itemBuilder: (context, i) {
                          final entry = _entries[i];
                          final trip = entry['trip'] is Map
                              ? Map<String, dynamic>.from(
                                  entry['trip'] as Map)
                              : <String, dynamic>{};
                          final vehicle = entry['vehicle'] is Map
                              ? Map<String, dynamic>.from(
                                  entry['vehicle'] as Map)
                              : <String, dynamic>{};
                          return Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: ListTile(
                              isThreeLine:
                                  entry['rejectionReason'] != null,
                              leading:
                                  const Icon(Icons.local_gas_station),
                              title: Text(
                                '${entry['volumeLiters']} L  ·  '
                                '₹${entry['totalCost']}',
                              ),
                              subtitle: Text(
                                '${trip['tripNumber'] ?? 'Trip'} · '
                                '${vehicle['registrationNumber'] ?? 'Vehicle'} · '
                                '${_date(entry['createdAt'])}'
                                '${entry['rejectionReason'] == null ? '' : '\n${entry['rejectionReason']}'}',
                              ),
                              trailing: entry['receiptKey'] == null
                                  ? _StatusChip(
                                      entry['status']?.toString() ??
                                          'PENDING')
                                  : GestureDetector(
                                      onTap: () => _openReceipt(
                                          entry['id'] as String),
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          const Icon(
                                            Icons.receipt_long_outlined,
                                            size: 18,
                                          ),
                                          _StatusChip(
                                            entry['status']?.toString() ??
                                                'PENDING',
                                          ),
                                        ],
                                      ),
                                    ),
                            ),
                          );
                        },
                      ),
                    ),
    );
  }
}

// ─── Status chip ──────────────────────────────────────────────────────────────

class _StatusChip extends StatelessWidget {
  const _StatusChip(this.status);
  final String status;

  @override
  Widget build(BuildContext context) {
    final Color bg;
    final Color fg;
    switch (status) {
      case 'APPROVED':
        bg = Colors.green.shade50;
        fg = Colors.green.shade800;
        break;
      case 'REJECTED':
        bg = Colors.red.shade50;
        fg = Colors.red.shade800;
        break;
      default:
        bg = Colors.amber.shade50;
        fg = Colors.amber.shade900;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        status,
        style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: fg),
      ),
    );
  }
}

// ─── Fuel entry dialog ────────────────────────────────────────────────────────

enum _Step { scan, form }

class _FuelEntryDialog extends StatefulWidget {
  const _FuelEntryDialog({required this.availableTrips});
  final List<Map<String, dynamic>> availableTrips;

  @override
  State<_FuelEntryDialog> createState() => _FuelEntryDialogState();
}

class _FuelEntryDialogState extends State<_FuelEntryDialog> {
  _Step _step = _Step.scan;
  bool _scanning = false;
  bool _saving = false;

  // Receipt captured from camera/gallery
  XFile? _receiptImage;
  Uint8List? _receiptThumb;
  // Key returned by backend after OCR upload (reused at submit)
  String? _receiptKey;

  final _litersCtrl = TextEditingController();
  final _priceCtrl = TextEditingController();
  final _odometerCtrl = TextEditingController();
  final _stationCtrl = TextEditingController();

  late String _tripId;
  bool _fullTank = false;
  String? _formError;

  // Which fields were auto-filled by OCR
  final _autoFilled = <String>{};
  // Did OCR succeed but extract nothing useful?
  bool _ocrRanButEmpty = false;

  static const _primaryGreen = Color(0xFF176B5B);

  @override
  void initState() {
    super.initState();
    final active = widget.availableTrips.firstWhere(
      (t) => t['status'] == 'IN_PROGRESS',
      orElse: () => widget.availableTrips.first,
    );
    _tripId = active['id'] as String;
  }

  @override
  void dispose() {
    _litersCtrl.dispose();
    _priceCtrl.dispose();
    _odometerCtrl.dispose();
    _stationCtrl.dispose();
    super.dispose();
  }

  // ── Receipt capture ─────────────────────────────────────────────────────────

  Future<void> _capture(ImageSource source) async {
    final XFile? image = await ImagePicker().pickImage(
      source: source,
      imageQuality: 88,
      maxWidth: 1800,
    );
    if (image == null || !mounted) return;

    final bytes = await image.readAsBytes();

    setState(() {
      _scanning = true;
      _formError = null;
      _ocrRanButEmpty = false;
    });

    try {
      final formData = FormData.fromMap({
        'receipt': MultipartFile.fromBytes(
          bytes,
          filename: image.name.isNotEmpty ? image.name : 'receipt.jpg',
          contentType: DioMediaType.parse(
            image.name.toLowerCase().endsWith('.png')
                ? 'image/png'
                : 'image/jpeg',
          ),
        ),
        'tripId': _tripId,
      });

      final response = await AuthService.client.post(
        '/fuel/scan-receipt',
        data: formData,
      );

      final data = Map<String, dynamic>.from(response.data as Map);
      final filled = <String>{};

      if (data['volumeLiters'] != null) {
        _litersCtrl.text =
            (data['volumeLiters'] as num).toStringAsFixed(2);
        filled.add('liters');
      }
      if (data['unitPrice'] != null) {
        _priceCtrl.text =
            (data['unitPrice'] as num).toStringAsFixed(2);
        filled.add('price');
      }
      if (data['fuelStation'] != null &&
          (data['fuelStation'] as String).isNotEmpty) {
        _stationCtrl.text = data['fuelStation'] as String;
        filled.add('station');
      }
      if (data['receiptKey'] != null) {
        _receiptKey = data['receiptKey'] as String;
      }

      setState(() {
        _receiptImage = image;
        _receiptThumb = bytes;
        _autoFilled.addAll(filled);
        _ocrRanButEmpty = filled.isEmpty;
        _scanning = false;
        _step = _Step.form;
      });

      if (filled.isEmpty && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            backgroundColor: Colors.orange.shade700,
            duration: const Duration(seconds: 5),
            content: const Text(
              "Couldn't read the receipt clearly. "
              'Please fill in the fields manually.',
            ),
            action: SnackBarAction(
              label: 'Retry scan',
              textColor: Colors.white,
              onPressed: () => _showSourceSheet(),
            ),
          ),
        );
      }
    } catch (_) {
      if (!mounted) return;
      // OCR endpoint failed — still let driver enter manually
      setState(() {
        _receiptImage = image;
        _receiptThumb = bytes;
        _scanning = false;
        _step = _Step.form;
      });
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: Colors.red.shade700,
          duration: const Duration(seconds: 6),
          content: const Text(
            'Receipt scan failed. Upload a clearer photo or enter details manually.',
          ),
          action: SnackBarAction(
            label: 'Retry',
            textColor: Colors.white,
            onPressed: () => _showSourceSheet(),
          ),
        ),
      );
    }
  }

  Future<void> _showSourceSheet() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const SizedBox(height: 8),
            Container(
              width: 36,
              height: 4,
              decoration: BoxDecoration(
                color: Colors.black12,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 16),
            ListTile(
              leading: Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: _primaryGreen.withOpacity(0.1),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.camera_alt, color: _primaryGreen),
              ),
              title: const Text('Take a photo',
                  style: TextStyle(fontWeight: FontWeight.w600)),
              subtitle: const Text('Point camera at the receipt'),
              onTap: () => Navigator.pop(ctx, ImageSource.camera),
            ),
            ListTile(
              leading: Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  color: Colors.blue.shade50,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(Icons.photo_library_outlined,
                    color: Colors.blue.shade700),
              ),
              title: const Text('Choose from gallery',
                  style: TextStyle(fontWeight: FontWeight.w600)),
              subtitle: const Text('Select a saved receipt photo'),
              onTap: () => Navigator.pop(ctx, ImageSource.gallery),
            ),
            const SizedBox(height: 8),
          ],
        ),
      ),
    );
    if (source == null || !mounted) return;
    await _capture(source);
  }

  // ── Submission ───────────────────────────────────────────────────────────────

  Future<void> _submit() async {
    final volume = double.tryParse(_litersCtrl.text.trim());
    final rate = double.tryParse(_priceCtrl.text.trim());
    final odometer = double.tryParse(_odometerCtrl.text.trim());

    if (volume == null || volume <= 0) {
      setState(() => _formError = 'Enter a valid number of litres.');
      return;
    }
    if (rate == null || rate <= 0) {
      setState(() => _formError = 'Enter a valid rate per litre.');
      return;
    }
    if (odometer == null || odometer < 0) {
      setState(() => _formError = 'Enter the odometer reading.');
      return;
    }

    setState(() {
      _saving = true;
      _formError = null;
    });

    try {
      // If we have an image but no key (OCR endpoint didn't store it),
      // upload receipt separately now.
      String? key = _receiptKey;
      if (_receiptImage != null && key == null) {
        try {
          final bytes = _receiptThumb ?? await _receiptImage!.readAsBytes();
          final fd = FormData.fromMap({
            'receipt': MultipartFile.fromBytes(
              bytes,
              filename: _receiptImage!.name.isNotEmpty
                  ? _receiptImage!.name
                  : 'receipt.jpg',
            ),
            'tripId': _tripId,
          });
          final r = await AuthService.client
              .post('/fuel/receipts/upload', data: fd);
          key = (r.data as Map)['receiptKey'] as String?;
        } catch (_) {
          // Receipt upload failure is non-fatal; submit without it.
        }
      }

      await AuthService.client.post(
        '/fuel/entries',
        data: {
          'tripId': _tripId,
          'volumeLiters': volume,
          'unitPrice': rate,
          'odometer': odometer,
          'fuelStation': _stationCtrl.text.trim(),
          'isFullTank': _fullTank,
          if (key != null) 'receiptKey': key,
        },
      );

      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (mounted) {
        setState(() => _formError = AuthService.errorMessage(error));
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  // ── Build ────────────────────────────────────────────────────────────────────

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
      titlePadding:
          const EdgeInsets.fromLTRB(20, 20, 20, 0),
      contentPadding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
      title: Row(
        children: [
          const Icon(Icons.local_gas_station, size: 20),
          const SizedBox(width: 8),
          const Expanded(
            child: Text('Add fuel entry',
                style: TextStyle(fontSize: 17)),
          ),
          if (_step == _Step.form && _receiptImage != null)
            Container(
              padding:
                  const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: Colors.green.shade100,
                borderRadius: BorderRadius.circular(99),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.check_circle,
                      size: 12, color: Colors.green.shade700),
                  const SizedBox(width: 3),
                  Text(
                    'Receipt scanned',
                    style: TextStyle(
                        fontSize: 11,
                        color: Colors.green.shade700,
                        fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
        ],
      ),
      content: SingleChildScrollView(
        child: _step == _Step.scan
            ? _buildScanStep()
            : _buildFormStep(),
      ),
      actions: [
        if (_step == _Step.form)
          TextButton(
            onPressed: _saving ? null : () => Navigator.pop(context),
            child: const Text('Cancel'),
          ),
        if (_step == _Step.scan)
          TextButton(
            onPressed: _scanning
                ? null
                : () => setState(() => _step = _Step.form),
            child: const Text('Enter manually'),
          ),
        if (_step == _Step.form)
          FilledButton(
            onPressed: _saving ? null : _submit,
            child: Text(_saving ? 'Saving…' : 'Submit'),
          ),
      ],
    );
  }

  // ── Scan step ────────────────────────────────────────────────────────────────

  Widget _buildScanStep() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const SizedBox(height: 8),
        if (_scanning) ...[
          const SizedBox(height: 24),
          const CircularProgressIndicator(),
          const SizedBox(height: 16),
          const Text(
            'Reading receipt…',
            style: TextStyle(fontSize: 14, color: Colors.black54),
          ),
          const SizedBox(height: 24),
        ] else ...[
          // Receipt illustration
          Container(
            width: double.infinity,
            padding: const EdgeInsets.symmetric(vertical: 28),
            decoration: BoxDecoration(
              color: const Color(0xFFF0F7F5),
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              children: [
                Container(
                  width: 64,
                  height: 64,
                  decoration: BoxDecoration(
                    color: _primaryGreen.withOpacity(0.12),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(
                    Icons.receipt_long,
                    color: _primaryGreen,
                    size: 34,
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  'Scan your fuel receipt',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF111A18),
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  "We'll read litres, rate and date automatically.",
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 13, color: Colors.black45),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          // Camera button
          SizedBox(
            width: double.infinity,
            child: FilledButton.icon(
              style: FilledButton.styleFrom(
                backgroundColor: _primaryGreen,
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14)),
              ),
              onPressed: () => _capture(ImageSource.camera),
              icon: const Icon(Icons.camera_alt, size: 20),
              label: const Text(
                'Take a photo',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
              ),
            ),
          ),
          const SizedBox(height: 10),
          // Gallery button
          SizedBox(
            width: double.infinity,
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                padding: const EdgeInsets.symmetric(vertical: 14),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14)),
              ),
              onPressed: () => _capture(ImageSource.gallery),
              icon: const Icon(Icons.photo_library_outlined, size: 20),
              label: const Text(
                'Choose from gallery',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
      ],
    );
  }

  // ── Form step ─────────────────────────────────────────────────────────────────

  Widget _buildFormStep() {
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        // Receipt thumbnail / change receipt
        if (_receiptImage != null)
          _ReceiptBanner(
            thumb: _receiptThumb,
            autoFilledCount: _autoFilled.length,
            ocrFailed: _ocrRanButEmpty,
            onRetakeTap: _showSourceSheet,
          )
        else
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                minimumSize: const Size.fromHeight(44),
                shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(10)),
              ),
              onPressed: _showSourceSheet,
              icon: const Icon(Icons.camera_alt_outlined, size: 18),
              label: const Text('Scan receipt (optional)'),
            ),
          ),
        const SizedBox(height: 4),

        // Trip selector
        InputDecorator(
          decoration: const InputDecoration(
            labelText: 'Trip',
            contentPadding:
                EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          ),
          child: DropdownButtonHideUnderline(
            child: DropdownButton<String>(
              value: _tripId,
              isExpanded: true,
              items: widget.availableTrips.map((trip) {
                final v = trip['vehicle'] is Map
                    ? Map<String, dynamic>.from(trip['vehicle'] as Map)
                    : <String, dynamic>{};
                return DropdownMenuItem(
                  value: trip['id'] as String,
                  child: Text(
                    '${trip['tripNumber']} · ${v['registrationNumber'] ?? 'Vehicle'}',
                    overflow: TextOverflow.ellipsis,
                  ),
                );
              }).toList(),
              onChanged: _saving
                  ? null
                  : (v) {
                      if (v != null) setState(() => _tripId = v);
                    },
            ),
          ),
        ),
        const SizedBox(height: 12),

        // Litres
        _AutoField(
          controller: _litersCtrl,
          label: 'Litres',
          suffix: 'L',
          isAuto: _autoFilled.contains('liters'),
          keyboardType:
              const TextInputType.numberWithOptions(decimal: true),
          enabled: !_saving,
        ),
        const SizedBox(height: 12),

        // Rate per litre
        _AutoField(
          controller: _priceCtrl,
          label: 'Rate per litre',
          prefix: '₹ ',
          isAuto: _autoFilled.contains('price'),
          keyboardType:
              const TextInputType.numberWithOptions(decimal: true),
          enabled: !_saving,
        ),
        const SizedBox(height: 12),

        // Odometer
        TextField(
          controller: _odometerCtrl,
          enabled: !_saving,
          keyboardType:
              const TextInputType.numberWithOptions(decimal: true),
          decoration: const InputDecoration(
            labelText: 'Odometer at refuelling',
            suffixText: 'km',
          ),
        ),
        const SizedBox(height: 12),

        // Station
        _AutoField(
          controller: _stationCtrl,
          label: 'Fuel station (optional)',
          isAuto: _autoFilled.contains('station'),
          maxLength: 200,
          enabled: !_saving,
        ),
        const SizedBox(height: 4),

        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          value: _fullTank,
          title: const Text('Filled the tank completely'),
          onChanged:
              _saving ? null : (v) => setState(() => _fullTank = v ?? false),
        ),

        if (_formError != null)
          Padding(
            padding: const EdgeInsets.only(top: 6, bottom: 4),
            child: Row(
              children: [
                const Icon(Icons.error_outline,
                    color: Colors.red, size: 16),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    _formError!,
                    style: const TextStyle(color: Colors.red, fontSize: 13),
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

// ─── Receipt banner ───────────────────────────────────────────────────────────

class _ReceiptBanner extends StatelessWidget {
  const _ReceiptBanner({
    required this.thumb,
    required this.autoFilledCount,
    required this.ocrFailed,
    required this.onRetakeTap,
  });

  final Uint8List? thumb;
  final int autoFilledCount;
  final bool ocrFailed;
  final VoidCallback onRetakeTap;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: ocrFailed
            ? Colors.orange.shade50
            : Colors.green.shade50,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(
          color: ocrFailed
              ? Colors.orange.shade200
              : Colors.green.shade200,
        ),
      ),
      child: Row(
        children: [
          if (thumb != null)
            ClipRRect(
              borderRadius: BorderRadius.circular(8),
              child: Image.memory(
                thumb!,
                width: 48,
                height: 48,
                fit: BoxFit.cover,
              ),
            )
          else
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.receipt_long, size: 24),
            ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  ocrFailed
                      ? 'Receipt uploaded — please fill manually'
                      : '$autoFilledCount field${autoFilledCount == 1 ? '' : 's'} auto-filled from receipt',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w600,
                    color: ocrFailed
                        ? Colors.orange.shade800
                        : Colors.green.shade800,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Check and correct if needed',
                  style: TextStyle(
                      fontSize: 11, color: Colors.grey.shade600),
                ),
              ],
            ),
          ),
          TextButton(
            style: TextButton.styleFrom(
              padding:
                  const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              minimumSize: Size.zero,
              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
            ),
            onPressed: onRetakeTap,
            child: const Text('Retake', style: TextStyle(fontSize: 12)),
          ),
        ],
      ),
    );
  }
}

// ─── Auto-filled text field ───────────────────────────────────────────────────

class _AutoField extends StatelessWidget {
  const _AutoField({
    required this.controller,
    required this.label,
    required this.isAuto,
    this.suffix,
    this.prefix,
    this.maxLength,
    this.keyboardType,
    this.enabled = true,
  });

  final TextEditingController controller;
  final String label;
  final bool isAuto;
  final String? suffix;
  final String? prefix;
  final int? maxLength;
  final TextInputType? keyboardType;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        TextField(
          controller: controller,
          enabled: enabled,
          keyboardType: keyboardType,
          maxLength: maxLength,
          decoration: InputDecoration(
            labelText: label,
            suffixText: suffix,
            prefixText: prefix,
            // Extra right padding so the chip doesn't overlap text
            contentPadding: isAuto
                ? const EdgeInsets.fromLTRB(12, 16, 68, 16)
                : null,
          ),
        ),
        if (isAuto)
          Positioned(
            top: 10,
            right: 10,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
              decoration: BoxDecoration(
                color: Colors.green.shade100,
                borderRadius: BorderRadius.circular(99),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.auto_fix_high,
                      size: 10, color: Colors.green.shade700),
                  const SizedBox(width: 3),
                  Text(
                    'auto',
                    style: TextStyle(
                        fontSize: 10,
                        color: Colors.green.shade700,
                        fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}
