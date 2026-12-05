import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';
import 'package:file_picker/file_picker.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/providers/auth_provider.dart';
import '../services/receipt_upload_service.dart';
import '../../../shared/widgets/app_bottom_nav.dart';

class ExpensesScreen extends StatefulWidget {
  const ExpensesScreen({super.key});

  @override
  State<ExpensesScreen> createState() => _ExpensesScreenState();
}

class _ExpensesScreenState extends State<ExpensesScreen> {
  // FUEL is intentionally excluded — use the dedicated Fuel screen (with OCR scanning).
  static const categories = <String, String>{
    'TOLL': 'Toll',
    'FOOD': 'Food',
    'DRIVER_ADVANCE': 'Driver advance',
    'REPAIR': 'Repair',
    'MAINTENANCE': 'Maintenance',
    'LOADING': 'Loading',
    'UNLOADING': 'Unloading',
    'PARKING': 'Parking',
    'OTHER': 'Other',
  };

  List<Map<String, dynamic>> _expenses = [];
  List<Map<String, dynamic>> _trips = [];
  bool _loading = true;
  bool _submitting = false;
  double? _uploadProgress;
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
      final results = await Future.wait([
        AuthService.client.get('/expenses'),
        AuthService.client.get('/trips'),
      ]);

      final expenses = (results[0].data as List)
          .map((item) => Map<String, dynamic>.from(item as Map))
          .toList();

      final trips = (results[1].data as List)
          .map((item) => Map<String, dynamic>.from(item as Map))
          .where(
            (trip) =>
                trip['status'] == 'IN_PROGRESS' ||
                trip['status'] == 'COMPLETED',
          )
          .toList();

      if (!mounted) return;

      setState(() {
        _expenses = expenses;
        _trips = trips;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load expenses: $error';
        _loading = false;
      });
    }
  }

  Future<String> _uploadReceipt(PlatformFile file, String tripId) async {
    return ReceiptUploadService.upload(
      file,
      tripId,
      onSendProgress: (sent, total) {
        if (mounted && total > 0) {
          setState(() => _uploadProgress = sent / total);
        }
      },
    );
  }

  Future<void> _openReceipt(String expenseId) async {
    try {
      final response = await AuthService.client.get(
        '/expenses/$expenseId/receipt-url',
      );
      final data = Map<String, dynamic>.from(response.data as Map);
      final url = Uri.parse(data['downloadUrl'] as String);

      final opened = await launchUrl(url, mode: LaunchMode.externalApplication);

      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not open the receipt.')),
        );
      }
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Could not open receipt: $error')));
    }
  }

  Future<void> _openExpenseForm() async {
    if (_trips.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'No active trips found. Expenses can only be added to trips in progress or pending approval.',
          ),
        ),
      );
      return;
    }

    final amountController = TextEditingController();
    final descriptionController = TextEditingController();

    final activeTrip = _trips.where((t) => t['status'] == 'IN_PROGRESS');
    String? selectedTripId = activeTrip.isNotEmpty
        ? activeTrip.first['id'] as String
        : _trips.first['id'] as String;

    String selectedCategory = 'TOLL';
    String? validationError;
    PlatformFile? selectedReceipt;

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (dialogContext) {
        return StatefulBuilder(
          builder: (context, setDialogState) {
            return AlertDialog(
              title: const Text('Submit Expense'),
              content: SingleChildScrollView(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    InputDecorator(
                      decoration: const InputDecoration(
                        labelText: 'Trip',
                        border: OutlineInputBorder(),
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 4,
                        ),
                      ),
                      child: DropdownButtonHideUnderline(
                        child: DropdownButton<String>(
                          value: selectedTripId,
                          isExpanded: true,
                          items: _trips.map((trip) {
                            final number = trip['tripNumber'] ?? 'Trip';
                            final from = trip['startLocation'] ?? '';
                            final to = trip['endLocation'] ?? '';
                            return DropdownMenuItem(
                              value: trip['id'] as String,
                              child: Text(
                                '$number · $from → $to',
                                overflow: TextOverflow.ellipsis,
                              ),
                            );
                          }).toList(),
                          onChanged: (value) {
                            setDialogState(() => selectedTripId = value);
                          },
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    InputDecorator(
                      decoration: const InputDecoration(
                        labelText: 'Expense category',
                        border: OutlineInputBorder(),
                        contentPadding: EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 4,
                        ),
                      ),
                      child: DropdownButtonHideUnderline(
                        child: DropdownButton<String>(
                          value: selectedCategory,
                          isExpanded: true,
                          items: categories.entries
                              .map(
                                (entry) => DropdownMenuItem(
                                  value: entry.key,
                                  child: Text(entry.value),
                                ),
                              )
                              .toList(),
                          onChanged: (value) {
                            if (value != null) {
                              setDialogState(() => selectedCategory = value);
                            }
                          },
                        ),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: amountController,
                      keyboardType: const TextInputType.numberWithOptions(
                        decimal: true,
                      ),
                      decoration: const InputDecoration(
                        labelText: 'Amount (INR)',
                        prefixText: '₹ ',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextField(
                      controller: descriptionController,
                      maxLines: 3,
                      maxLength: 1000,
                      decoration: const InputDecoration(
                        labelText: 'Description (optional)',
                        hintText: 'Add expense details',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    if (validationError != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        validationError!,
                        style: const TextStyle(color: Colors.red),
                      ),
                    ],
                    const SizedBox(height: 8),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final file = await FilePicker.pickFile(
                          type: FileType.custom,
                          allowedExtensions: [
                            'jpg',
                            'jpeg',
                            'png',
                            'webp',
                            'pdf',
                          ],
                        );

                        if (file == null) return;

                        final fileSize = await file.length() ?? 0;
                        if (fileSize > 10 * 1024 * 1024) {
                          setDialogState(() {
                            validationError =
                                'Receipt must be 10 MB or smaller.';
                          });
                          return;
                        }

                        setDialogState(() {
                          selectedReceipt = file;
                          validationError = null;
                        });
                      },
                      icon: const Icon(Icons.attach_file),
                      label: Text(
                        selectedReceipt == null
                            ? 'Attach receipt (optional)'
                            : 'Change receipt',
                      ),
                    ),
                    if (selectedReceipt != null) ...[
                      const SizedBox(height: 6),
                      Text(
                        selectedReceipt!.name,
                        style: const TextStyle(
                          fontSize: 12,
                          color: Colors.black54,
                        ),
                      ),
                    ],
                    const SizedBox(height: 4),
                    const Text(
                      'JPEG, PNG, WebP or PDF · Maximum 10 MB',
                      style: TextStyle(fontSize: 12, color: Colors.black54),
                    ),
                  ],
                ),
              ),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialogContext),
                  child: const Text('Cancel'),
                ),
                FilledButton(
                  onPressed: () {
                    if (selectedTripId == null) {
                      setDialogState(() => validationError = 'Select a trip.');
                      return;
                    }
                    final amount = double.tryParse(amountController.text.trim());
                    if (amount == null || !amount.isFinite || amount <= 0) {
                      setDialogState(
                        () => validationError = 'Enter a valid amount greater than zero.',
                      );
                      return;
                    }
                    Navigator.pop(dialogContext, {
                      'tripId': selectedTripId,
                      'category': selectedCategory,
                      'amount': amount,
                      'description': descriptionController.text.trim(),
                    });
                  },
                  child: const Text('Submit'),
                ),
              ],
            );
          },
        );
      },
    );

    if (result == null || !mounted) return;

    setState(() {
      _submitting = true;
      _uploadProgress = selectedReceipt == null ? null : 0;
    });

    try {
      if (selectedReceipt != null) {
        final receiptKey = await _uploadReceipt(
          selectedReceipt!,
          result['tripId'] as String,
        );
        result['receiptKey'] = receiptKey;
      }

      await AuthService.client.post('/expenses', data: result);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Expense submitted successfully')),
      );
      await _load();
    } catch (error) {
      if (!mounted) return;

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            'Could not submit: ${AuthService.errorMessage(error)}',
          ),
        ),
      );
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
          _uploadProgress = null;
        });
      }
    }
  }

  String _categoryName(String? category) {
    return categories[category] ?? category ?? 'Expense';
  }

  Color _statusColor(String? status) {
    switch (status) {
      case 'APPROVED':
        return Colors.green;
      case 'REJECTED':
        return Colors.red;
      default:
        return Colors.orange;
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Expenses'),
        bottom: _uploadProgress == null
            ? null
            : PreferredSize(
                preferredSize: const Size.fromHeight(4),
                child: LinearProgressIndicator(value: _uploadProgress),
              ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _submitting ? null : _openExpenseForm,
        icon: _submitting
            ? const SizedBox(
                width: 18,
                height: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : const Icon(Icons.add),
        label: const Text('Add Expense'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? _ErrorView(message: _error!, onRetry: _load)
          : RefreshIndicator(
              onRefresh: _load,
              child: _expenses.isEmpty
                  ? ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.all(32),
                      children: const [
                        SizedBox(height: 100),
                        Icon(
                          Icons.receipt_long_outlined,
                          size: 64,
                          color: Colors.black38,
                        ),
                        SizedBox(height: 16),
                        Center(
                          child: Text(
                            'No expenses yet',
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                        ),
                        SizedBox(height: 8),
                        Center(
                          child: Text(
                            'Your submitted expenses will appear here.',
                            textAlign: TextAlign.center,
                          ),
                        ),
                      ],
                    )
                  : ListView.separated(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
                      itemCount: _expenses.length,
                      separatorBuilder: (_, index) =>
                          const SizedBox(height: 10),
                      itemBuilder: (context, index) {
                        final expense = _expenses[index];
                        final trip = expense['trip'] is Map
                            ? Map<String, dynamic>.from(expense['trip'] as Map)
                            : <String, dynamic>{};
                        final status = expense['status'] as String?;
                        final amount = expense['amount'];
                        final createdAt = DateTime.tryParse(
                          expense['createdAt']?.toString() ?? '',
                        );
                        final rejectionReason = expense['rejectionReason']
                            ?.toString();

                        return Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    const Icon(
                                      Icons.receipt_long,
                                      color: Color(0xFF176B5B),
                                    ),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Text(
                                        _categoryName(
                                          expense['category'] as String?,
                                        ),
                                        style: const TextStyle(
                                          fontSize: 17,
                                          fontWeight: FontWeight.bold,
                                        ),
                                      ),
                                    ),
                                    Text(
                                      '₹${amount ?? '0'}',
                                      style: const TextStyle(
                                        fontSize: 17,
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  'Trip: ${trip['tripNumber'] ?? 'Unknown'}',
                                  style: const TextStyle(color: Colors.black54),
                                ),
                                if ((expense['description'] as String?)
                                        ?.isNotEmpty ==
                                    true) ...[
                                  const SizedBox(height: 6),
                                  Text(expense['description'] as String),
                                ],
                                if (createdAt != null) ...[
                                  const SizedBox(height: 6),
                                  Text(
                                    '${createdAt.toLocal()}'.split('.').first,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: Colors.black54,
                                    ),
                                  ),
                                ],
                                if (expense['receiptUrl'] != null) ...[
                                  const SizedBox(height: 8),
                                  TextButton.icon(
                                    onPressed: () =>
                                        _openReceipt(expense['id'] as String),
                                    icon: const Icon(
                                      Icons.picture_as_pdf_outlined,
                                    ),
                                    label: const Text('View receipt'),
                                  ),
                                ],
                                const SizedBox(height: 12),
                                Row(
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 10,
                                        vertical: 5,
                                      ),
                                      decoration: BoxDecoration(
                                        color: _statusColor(status)
                                            .withValues(alpha: 0.12),
                                        borderRadius: BorderRadius.circular(20),
                                      ),
                                      child: Text(
                                        status ?? 'PENDING',
                                        style: TextStyle(
                                          color: _statusColor(status),
                                          fontWeight: FontWeight.w600,
                                          fontSize: 12,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                                if (status == 'REJECTED' &&
                                    rejectionReason != null &&
                                    rejectionReason.isNotEmpty) ...[
                                  const SizedBox(height: 10),
                                  Text(
                                    'Reason: $rejectionReason',
                                    style: const TextStyle(color: Colors.red),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        );
                      },
                    ),
            ),
      bottomNavigationBar: const AppBottomNav(currentTab: AppTab.more),
    );
  }
}

class _ErrorView extends StatelessWidget {
  const _ErrorView({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_off, size: 48),
            const SizedBox(height: 12),
            Text(message, textAlign: TextAlign.center),
            const SizedBox(height: 16),
            FilledButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh),
              label: const Text('Retry'),
            ),
          ],
        ),
      ),
    );
  }
}
