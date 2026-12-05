import 'dart:convert';
import 'dart:typed_data';

import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../auth/providers/auth_provider.dart';

class SalaryScreen extends StatefulWidget {
  const SalaryScreen({super.key});

  @override
  State<SalaryScreen> createState() => _SalaryScreenState();
}

class _SalaryScreenState extends State<SalaryScreen> {
  List<Map<String, dynamic>> _statements = [];
  List<Map<String, dynamic>> _advances = [];
  List<Map<String, dynamic>> _advanceRequests = [];
  bool _loading = true;
  bool _busy = false;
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
        AuthService.client.get('/payroll/me'),
        AuthService.client.get('/payroll/advances'),
      ]);
      dynamic requestsData;
      try {
        final r = await AuthService.client.get('/payroll/advance-requests/me');
        requestsData = r.data;
      } catch (_) {
        requestsData = <dynamic>[];
      }
      if (!mounted) return;
      setState(() {
        _statements = (results[0].data as List)
            .map((item) => Map<String, dynamic>.from(item as Map))
            .toList();
        _advances = (results[1].data as List)
            .map((item) => Map<String, dynamic>.from(item as Map))
            .toList();
        _advanceRequests = requestsData is List
            ? (requestsData as List)
                .map((item) => Map<String, dynamic>.from(item as Map))
                .toList()
            : [];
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

  Future<void> _showRequestAdvanceDialog() async {
    final amountController = TextEditingController();
    final reasonController = TextEditingController();
    final formKey = GlobalKey<FormState>();

    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Request advance'),
        content: Form(
          key: formKey,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: amountController,
                keyboardType:
                    const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(
                  labelText: 'Amount (INR)',
                  prefixText: '₹ ',
                ),
                validator: (v) {
                  final n = double.tryParse(v ?? '');
                  if (n == null || n <= 0) return 'Enter a valid amount';
                  return null;
                },
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: reasonController,
                maxLines: 2,
                maxLength: 300,
                decoration: const InputDecoration(labelText: 'Reason'),
                validator: (v) =>
                    (v?.trim().isEmpty ?? true) ? 'Enter a reason' : null,
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              if (formKey.currentState?.validate() ?? false) {
                Navigator.pop(ctx, true);
              }
            },
            child: const Text('Submit request'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    setState(() => _busy = true);
    try {
      await AuthService.client.post('/payroll/advance-requests', data: {
        'amount': double.parse(amountController.text),
        'reason': reasonController.text.trim(),
      });
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
              'Advance request submitted. Admin will review and notify you.'),
        ),
      );
      await _load();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(AuthService.errorMessage(error)),
          backgroundColor: Colors.red,
        ),
      );
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _money(dynamic value) {
    final amount = double.tryParse(value?.toString() ?? '') ?? 0;
    return '₹${amount.toStringAsFixed(2)}';
  }

  String _periodLabel(Map<String, dynamic> period) {
    final year = period['year'];
    final month = period['month'];
    if (year is! int || month is! int || month < 1 || month > 12) {
      return 'Payroll statement';
    }
    final months = [
      '',
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${months[month]} $year';
  }

  String _csvCell(Object? value) {
    final text = value?.toString() ?? '';
    return '"${text.replaceAll('"', '""')}"';
  }

  Future<void> _downloadStatement(Map<String, dynamic> entry) async {
    final period = Map<String, dynamic>.from(entry['payrollPeriod'] as Map);
    final compensation = Map<String, dynamic>.from(
      entry['compensation'] as Map,
    );
    final payments = (entry['payments'] as List? ?? const [])
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
    final rows = <List<Object?>>[
      ['FleetTrack salary statement', _periodLabel(period)],
      ['Payroll status', period['status']],
      ['Pay basis', compensation['basis']],
      if (compensation['basis'] == 'KM_BASED') ...[
        ['Total KM', entry['totalKm']],
        ['Rate per KM', entry['kmRate']],
      ] else if (compensation['basis'] == 'MONTHLY') ...[
        ['Payable days', entry['payableDays']],
        ['Total days', entry['totalDays']],
      ],
      ['Basic salary', entry['baseAmount']],
      ['Allowance', entry['allowanceAmount']],
      ['Incentives', entry['incentiveAmount']],
      ['Bonus', entry['bonusAmount']],
      ['Other deductions', entry['deductionAmount']],
      ['Advance deducted', entry['advanceRepaymentAmount']],
      ['Net payable', entry['netAmount']],
      ['Payments', ''],
      ['Amount', 'Method', 'Reference', 'Paid at'],
      ...payments.map(
        (payment) => [
          payment['amount'],
          payment['method'],
          payment['reference'],
          payment['paidAt'],
        ],
      ),
    ];
    final csv = rows.map((row) => row.map(_csvCell).join(',')).join('\r\n');
    final result = await FilePicker.saveFile(
      fileName:
          'FleetTrack-${_periodLabel(period).replaceAll(' ', '')}-salary.csv',
      mimeType: 'text/csv',
      bytes: Uint8List.fromList(utf8.encode(csv)),
    );
    if (!mounted) return;
    if (result != null) {
      ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Salary statement saved')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final pendingRequests =
        _advanceRequests.where((r) => r['status'] == 'PENDING').length;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Salary & payments'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _busy ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _busy ? null : _showRequestAdvanceDialog,
        icon: const Icon(Icons.account_balance_wallet_outlined),
        label: const Text('Request advance'),
      ),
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
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 100),
                    children: [
                      if (_advanceRequests.isNotEmpty) ...[
                        Row(
                          children: [
                            Text(
                              'Advance requests',
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                            if (pendingRequests > 0) ...[
                              const SizedBox(width: 8),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                    horizontal: 8, vertical: 2),
                                decoration: BoxDecoration(
                                  color: Colors.amber.shade100,
                                  borderRadius: BorderRadius.circular(99),
                                ),
                                child: Text(
                                  '$pendingRequests pending',
                                  style: TextStyle(
                                      fontSize: 12,
                                      color: Colors.amber.shade900),
                                ),
                              ),
                            ],
                          ],
                        ),
                        const SizedBox(height: 8),
                        ..._advanceRequests.map(_advanceRequestCard),
                        const SizedBox(height: 24),
                      ],
                      Text(
                        'My salary statements',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 8),
                      if (_statements.isEmpty)
                        const Card(
                          child: ListTile(
                            title: Text('No salary statements available yet.'),
                          ),
                        ),
                      ..._statements.map(_statementCard),
                      const SizedBox(height: 24),
                      Text(
                        'Admin-recorded advances',
                        style: Theme.of(context).textTheme.titleLarge,
                      ),
                      const SizedBox(height: 8),
                      if (_advances.isEmpty)
                        const Card(
                          child: ListTile(title: Text('No advances recorded.')),
                        ),
                      ..._advances.map(_advanceCard),
                    ],
                  ),
                ),
    );
  }

  Widget _advanceRequestCard(Map<String, dynamic> req) {
    final status = req['status']?.toString() ?? 'PENDING';
    Color statusColor;
    switch (status) {
      case 'APPROVED':
        statusColor = Colors.green;
        break;
      case 'REJECTED':
        statusColor = Colors.red;
        break;
      default:
        statusColor = Colors.orange;
    }
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(Icons.account_balance_wallet_outlined,
            color: statusColor),
        title: Text(
          _money(req['amount']),
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(req['reason']?.toString() ?? ''),
            if (req['reviewNote'] != null)
              Text(
                'Note: ${req['reviewNote']}',
                style: const TextStyle(fontSize: 11),
              ),
          ],
        ),
        trailing: Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: statusColor.withOpacity(0.1),
            borderRadius: BorderRadius.circular(99),
          ),
          child: Text(
            status,
            style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.bold,
                color: statusColor),
          ),
        ),
        isThreeLine: req['reviewNote'] != null,
      ),
    );
  }

  Widget _statementCard(Map<String, dynamic> entry) {
    final period = entry['payrollPeriod'] is Map
        ? Map<String, dynamic>.from(entry['payrollPeriod'] as Map)
        : <String, dynamic>{};
    final payments = (entry['payments'] as List? ?? const [])
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
    final paid = payments.fold<double>(
      0,
      (sum, payment) =>
          sum + (double.tryParse(payment['amount']?.toString() ?? '') ?? 0),
    );
    final net =
        double.tryParse(entry['netAmount']?.toString() ?? '') ?? 0;
    final isCredited = net > 0 && paid >= net;
    final basis =
        (entry['salaryBasis'] ?? entry['compensation']?['basis'] ?? '')
            .toString();

    String basisLabel;
    if (basis == 'KM_BASED') {
      final km = entry['totalKm']?.toString() ?? '0';
      final rate = entry['kmRate']?.toString() ?? '0';
      basisLabel = '$km km × ₹$rate/km';
    } else if (basis == 'MONTHLY') {
      final payable = entry['payableDays']?.toString() ?? '—';
      final total = entry['totalDays']?.toString() ?? '30';
      basisLabel = '$payable/$total payable days';
    } else {
      basisLabel = basis.replaceAll('_', ' ');
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    _periodLabel(period),
                    style: const TextStyle(
                      fontSize: 17,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ),
                if (isCredited)
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(
                      color: Colors.green.shade100,
                      borderRadius: BorderRadius.circular(99),
                    ),
                    child: Text(
                      'CREDITED',
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.bold,
                        color: Colors.green.shade800,
                      ),
                    ),
                  )
                else
                  Text(
                    period['status']?.toString() ?? 'DRAFT',
                    style: TextStyle(fontSize: 12, color: Colors.grey.shade600),
                  ),
              ],
            ),
            if (basisLabel.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  basisLabel,
                  style: TextStyle(fontSize: 12, color: Colors.grey.shade500),
                ),
              ),
            const Divider(height: 24),
            _salaryRow('Basic salary', entry['baseAmount']),
            if (_pos(entry['allowanceAmount']) > 0)
              _salaryRow('Allowance', entry['allowanceAmount'],
                  isAddition: true),
            if (_pos(entry['incentiveAmount']) > 0)
              _salaryRow('Incentive', entry['incentiveAmount'],
                  isAddition: true),
            if (_pos(entry['bonusAmount']) > 0)
              _salaryRow('Bonus', entry['bonusAmount'], isAddition: true),
            if (_pos(entry['deductionAmount']) > 0)
              _salaryRow('Other deductions', entry['deductionAmount'],
                  isDeduction: true),
            if (_pos(entry['advanceRepaymentAmount']) > 0)
              _salaryRow('Advance deducted', entry['advanceRepaymentAmount'],
                  isDeduction: true),
            const Divider(height: 20),
            _salaryRow('Net payable', entry['netAmount'], bold: true),
            _salaryRow('Paid to date', paid, bold: true),
            if (payments.isNotEmpty) ...[
              const SizedBox(height: 12),
              const Text(
                'Payment history',
                style: TextStyle(fontWeight: FontWeight.w600),
              ),
              ...payments.map(
                (payment) => Padding(
                  padding: const EdgeInsets.only(top: 5),
                  child: Text(
                    '${_money(payment['amount'])} · ${(payment['method'] ?? '').toString().replaceAll('_', ' ')} · ${payment['reference']}',
                    style: const TextStyle(fontSize: 12),
                  ),
                ),
              ),
            ],
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () => _downloadStatement(entry),
              icon: const Icon(Icons.download_outlined),
              label: const Text('Download statement (CSV)'),
            ),
          ],
        ),
      ),
    );
  }

  double _pos(dynamic value) =>
      (double.tryParse(value?.toString() ?? '') ?? 0).clamp(0, double.infinity);

  Widget _advanceCard(Map<String, dynamic> advance) {
    final repayments = (advance['repayments'] as List? ?? const [])
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList();
    final repaid = repayments.fold<double>(
      0,
      (sum, repayment) =>
          sum + (double.tryParse(repayment['amount']?.toString() ?? '') ?? 0),
    );
    final amount = double.tryParse(advance['amount']?.toString() ?? '') ?? 0;
    final balance = amount - repaid;
    return Card(
      child: ListTile(
        leading: const Icon(Icons.account_balance_wallet_outlined),
        title: Text(
          _money(balance),
          style: const TextStyle(fontWeight: FontWeight.bold),
        ),
        subtitle: Text(
          '${advance['reason'] ?? 'Driver advance'} · Ref ${advance['reference'] ?? ''}',
        ),
        trailing: Text(
          balance <= 0 ? 'Fully\nrepaid' : 'Balance',
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 11,
            color: balance <= 0 ? Colors.green : Colors.orange.shade700,
          ),
        ),
      ),
    );
  }

  Widget _salaryRow(String label, dynamic amount,
      {bool bold = false, bool isAddition = false, bool isDeduction = false}) {
    final style = TextStyle(
      fontWeight: bold ? FontWeight.bold : FontWeight.normal,
      fontSize: bold ? 15 : 14,
    );
    Color? valueColor;
    String prefix = '';
    if (isAddition) {
      valueColor = Colors.green.shade700;
      prefix = '+ ';
    } else if (isDeduction) {
      valueColor = Colors.red.shade700;
      prefix = '− ';
    }
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(child: Text(label, style: style)),
          Text(
            '$prefix${_money(amount)}',
            style: style.copyWith(color: valueColor),
          ),
        ],
      ),
    );
  }
}
