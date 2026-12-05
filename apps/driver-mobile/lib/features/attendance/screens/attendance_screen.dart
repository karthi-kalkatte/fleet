import 'package:material_ui/material_ui.dart';

import '../../auth/providers/auth_provider.dart';
import '../../../shared/widgets/app_bottom_nav.dart';

class AttendanceScreen extends StatefulWidget {
  const AttendanceScreen({super.key});

  @override
  State<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends State<AttendanceScreen> {
  final _reasonController = TextEditingController();
  late DateTime _leaveStart;
  late DateTime _leaveEnd;
  Map<String, dynamic>? _today;
  List<Map<String, dynamic>> _history = [];
  List<Map<String, dynamic>> _leaveRequests = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    final tomorrow = DateTime.now().add(const Duration(days: 1));
    _leaveStart = DateTime(tomorrow.year, tomorrow.month, tomorrow.day);
    _leaveEnd = _leaveStart;
    _load();
  }

  @override
  void dispose() {
    _reasonController.dispose();
    super.dispose();
  }

  Map<String, dynamic>? _map(dynamic value) {
    if (value == null) return null;
    if (value is! Map) {
      throw const FormatException('Unexpected attendance response.');
    }
    return Map<String, dynamic>.from(value);
  }

  List<Map<String, dynamic>> _rows(dynamic value) {
    if (value is! List) {
      throw const FormatException('Unexpected attendance history response.');
    }
    return value.map((item) => Map<String, dynamic>.from(item as Map)).toList();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final responses = await Future.wait([
        AuthService.client.get(
          '/attendance/me',
          queryParameters: {
            'timezoneOffsetMinutes': DateTime.now().timeZoneOffset.inMinutes,
          },
        ),
        AuthService.client.get('/attendance/leaves/mine'),
      ]);
      final summary = _map(responses[0].data);
      if (!mounted) return;
      setState(() {
        _today = _map(summary?['today']);
        _history = _rows(summary?['history']);
        _leaveRequests = _rows(responses[1].data);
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

  Future<void> _recordShift(String action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AuthService.client.post(
        '/attendance/$action',
        data: action == 'check-in'
            ? {'timezoneOffsetMinutes': DateTime.now().timeZoneOffset.inMinutes}
            : null,
      );
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            action == 'check-in'
                ? 'Shift check-in recorded.'
                : 'Shift checked out.',
          ),
        ),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDate({required bool start}) async {
    final initial = start ? _leaveStart : _leaveEnd;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365 * 2)),
    );
    if (picked == null || !mounted) return;
    setState(() {
      if (start) {
        _leaveStart = picked;
        if (_leaveEnd.isBefore(picked)) _leaveEnd = picked;
      } else {
        _leaveEnd = picked;
      }
    });
  }

  String _date(DateTime value) =>
      '${value.year.toString().padLeft(4, '0')}-'
      '${value.month.toString().padLeft(2, '0')}-'
      '${value.day.toString().padLeft(2, '0')}';

  String _displayDate(dynamic value) {
    final parsed = DateTime.tryParse(value?.toString() ?? '');
    if (parsed == null) return '—';
    final local = parsed.toLocal();
    return '${local.day.toString().padLeft(2, '0')}/'
        '${local.month.toString().padLeft(2, '0')}/${local.year}';
  }

  String _time(dynamic value) {
    final parsed = DateTime.tryParse(value?.toString() ?? '');
    if (parsed == null) return '—';
    return TimeOfDay.fromDateTime(parsed.toLocal()).format(context);
  }

  String _duration(Map<String, dynamic> record) {
    final start = DateTime.tryParse(record['checkInAt']?.toString() ?? '');
    final end =
        DateTime.tryParse(record['checkOutAt']?.toString() ?? '') ??
        (start == null ? null : DateTime.now());
    if (start == null) return 'No shift time recorded';
    if (end == null) return 'No shift time recorded';
    final minutes = end.difference(start).inMinutes;
    if (minutes < 0) return 'Invalid shift duration';
    final duration = '${minutes ~/ 60}h ${minutes % 60}m';
    return record['checkOutAt'] == null
        ? '$duration worked · shift in progress'
        : '$duration worked';
  }

  Future<void> _submitLeaveRequest() async {
    final reason = _reasonController.text.trim();
    if (reason.length < 2) {
      setState(() => _error = 'Enter a reason for the leave request.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AuthService.client.post(
        '/attendance/leaves',
        data: {
          'startDate': _date(_leaveStart),
          'endDate': _date(_leaveEnd),
          'reason': reason,
          'timezoneOffsetMinutes': DateTime.now().timeZoneOffset.inMinutes,
        },
      );
      _reasonController.clear();
      await _load();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Leave request submitted for review.')),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final status = _today?['status']?.toString();
    final checkInAt = _today?['checkInAt'];
    final checkOutAt = _today?['checkOutAt'];
    final isPending = status == null || status == 'PENDING';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Attendance & leave'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      bottomNavigationBar: const AppBottomNav(currentTab: AppTab.attendance),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  if (_error != null) ...[
                    Card(
                      color: Colors.red.shade50,
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Text(
                          _error!,
                          style: TextStyle(color: Colors.red.shade900),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Today’s shift',
                            style: TextStyle(
                              fontSize: 20,
                              fontWeight: FontWeight.bold,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text('Status: ${status ?? 'NOT STARTED'}'),
                          if (checkInAt != null)
                            Text('Checked in: ${_time(checkInAt)}'),
                          if (checkOutAt != null)
                            Text('Checked out: ${_time(checkOutAt)}'),
                          if (_today != null) Text(_duration(_today!)),
                          const SizedBox(height: 14),
                          if (isPending && checkInAt == null)
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                onPressed: _busy
                                    ? null
                                    : () => _recordShift('check-in'),
                                icon: const Icon(Icons.login),
                                label: const Text('Check in'),
                              ),
                            )
                          else if (isPending && checkOutAt == null)
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                onPressed: _busy
                                    ? null
                                    : () => _recordShift('check-out'),
                                icon: const Icon(Icons.logout),
                                label: const Text('Check out'),
                              ),
                            )
                          else
                            const Text(
                              'Your attendance status is finalized by a manager.',
                              style: TextStyle(color: Colors.black54),
                            ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 16),
                  _sectionTitle('This month'),
                  if (_history.isEmpty)
                    const Card(
                      child: Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('No attendance history for this month.'),
                      ),
                    )
                  else
                    ..._history.map(
                      (record) => Card(
                        child: ListTile(
                          title: Text(_displayDate(record['attendanceDate'])),
                          subtitle: Text(
                            '${record['checkInAt'] == null ? '—' : _time(record['checkInAt'])}'
                            ' → '
                            '${record['checkOutAt'] == null ? '—' : _time(record['checkOutAt'])}'
                            ' · ${_duration(record)}',
                          ),
                          trailing: Text(
                            record['status']?.toString() ?? 'PENDING',
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ),
                      ),
                    ),
                  const SizedBox(height: 8),
                  _sectionTitle('Request leave'),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: _busy
                                      ? null
                                      : () => _pickDate(start: true),
                                  child: Text('From ${_date(_leaveStart)}'),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: OutlinedButton(
                                  onPressed: _busy
                                      ? null
                                      : () => _pickDate(start: false),
                                  child: Text('To ${_date(_leaveEnd)}'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _reasonController,
                            maxLength: 500,
                            minLines: 2,
                            maxLines: 4,
                            decoration: const InputDecoration(
                              labelText: 'Reason',
                              border: OutlineInputBorder(),
                            ),
                          ),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              onPressed: _busy ? null : _submitLeaveRequest,
                              child: Text(
                                _busy
                                    ? 'Please wait...'
                                    : 'Submit leave request',
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  _sectionTitle('Leave request history'),
                  if (_leaveRequests.isEmpty)
                    const Card(
                      child: Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('No leave requests yet.'),
                      ),
                    )
                  else
                    ..._leaveRequests.map(
                      (request) => Card(
                        child: ListTile(
                          title: Text(
                            '${_displayDate(request['startDate'])} – ${_displayDate(request['endDate'])}',
                          ),
                          subtitle: Text(
                            '${request['reason']}'
                            '${request['reviewReason'] == null ? '' : '\n${request['reviewReason']}'}',
                          ),
                          isThreeLine: request['reviewReason'] != null,
                          trailing: Text(
                            request['status']?.toString() ?? 'PENDING',
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
    );
  }

  Widget _sectionTitle(String title) => Padding(
    padding: const EdgeInsets.fromLTRB(2, 8, 2, 4),
    child: Text(
      title,
      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
    ),
  );
}
