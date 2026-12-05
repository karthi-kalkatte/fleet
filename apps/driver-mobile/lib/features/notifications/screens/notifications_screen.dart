import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<Map<String, dynamic>> _notifications = [];
  List<Map<String, dynamic>> _alerts = [];
  int _unreadCount = 0;
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Map<String, dynamic> _map(dynamic value) {
    if (value is! Map) {
      throw const FormatException('Unexpected notifications response.');
    }
    return Map<String, dynamic>.from(value);
  }

  List<Map<String, dynamic>> _rows(dynamic value) {
    if (value is! List) {
      throw const FormatException('Unexpected notifications list response.');
    }
    return value.map((item) => Map<String, dynamic>.from(item as Map)).toList();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final response = await AuthService.client.get('/notifications');
      final data = _map(response.data);
      if (!mounted) return;
      setState(() {
        _notifications = _rows(data['notifications']);
        _alerts = _rows(data['alerts']);
        _unreadCount = int.tryParse(data['unreadCount']?.toString() ?? '') ?? 0;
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

  Future<void> _markRead(String id) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AuthService.client.patch('/notifications/$id/read');
      await _load();
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _markAllRead() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await AuthService.client.patch('/notifications/read-all');
      await _load();
    } catch (error) {
      if (mounted) setState(() => _error = AuthService.errorMessage(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openNotification(Map<String, dynamic> notification) async {
    final id = notification['id']?.toString();
    final type = notification['type']?.toString() ?? '';
    final data = notification['data'] is Map
        ? Map<String, dynamic>.from(notification['data'] as Map)
        : <String, dynamic>{};
    final tripId = data['tripId']?.toString();

    try {
      if (id != null && notification['readAt'] == null) {
        await AuthService.client.patch('/notifications/$id/read');
      }

      if (!mounted) return;
      await _load();

      if (type == 'TRIP_ASSIGNED' &&
          tripId != null &&
          tripId.isNotEmpty &&
          mounted) {
        context.push('/trip-details', extra: {'id': tripId});
      } else if ((type == 'SALARY_CREDITED' ||
              type == 'ADVANCE_REQUEST_APPROVED' ||
              type == 'ADVANCE_REQUEST_REJECTED') &&
          mounted) {
        context.push('/salary');
      }
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = AuthService.errorMessage(error));
    }
  }

  IconData _notificationIcon(String type, bool isRead) {
    switch (type) {
      case 'SALARY_CREDITED':
        return Icons.payments_outlined;
      case 'ADVANCE_REQUEST_APPROVED':
        return Icons.check_circle_outline;
      case 'ADVANCE_REQUEST_REJECTED':
        return Icons.cancel_outlined;
      case 'TRIP_ASSIGNED':
        return Icons.local_shipping_outlined;
      default:
        return isRead ? Icons.notifications_none : Icons.notifications_active;
    }
  }

  Color _notificationColor(String type, bool isRead) {
    if (isRead) return Colors.black45;
    switch (type) {
      case 'SALARY_CREDITED':
        return Colors.green.shade700;
      case 'ADVANCE_REQUEST_APPROVED':
        return Colors.green.shade600;
      case 'ADVANCE_REQUEST_REJECTED':
        return Colors.red.shade600;
      default:
        return const Color(0xFF176B5B);
    }
  }

  String _date(dynamic value) {
    final date = DateTime.tryParse(value?.toString() ?? '');
    if (date == null) return '—';
    return date.toLocal().toString().substring(0, 16);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          IconButton(
            tooltip: 'Refresh',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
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
                  const Text(
                    'Active alerts',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                  ),
                  const SizedBox(height: 8),
                  if (_alerts.isEmpty)
                    const Card(
                      child: Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('No active alerts.'),
                      ),
                    )
                  else
                    ..._alerts.map(
                      (alert) => Card(
                        color: alert['severity'] == 'critical'
                            ? Colors.red.shade50
                            : Colors.amber.shade50,
                        child: ListTile(
                          leading: Icon(
                            alert['severity'] == 'critical'
                                ? Icons.error_outline
                                : Icons.warning_amber,
                          ),
                          title: Text(alert['title']?.toString() ?? 'Alert'),
                          subtitle: Text(alert['body']?.toString() ?? ''),
                        ),
                      ),
                    ),
                  const SizedBox(height: 16),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'Recent notifications · $_unreadCount unread',
                          style: const TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.bold,
                          ),
                        ),
                      ),
                      if (_unreadCount > 0)
                        TextButton(
                          onPressed: _busy ? null : _markAllRead,
                          child: const Text('Mark all read'),
                        ),
                    ],
                  ),
                  if (_notifications.isEmpty)
                    const Card(
                      child: Padding(
                        padding: EdgeInsets.all(16),
                        child: Text('No notifications yet.'),
                      ),
                    )
                  else
                    ..._notifications.map((notification) {
                      final isRead = notification['readAt'] != null;
                      final type =
                          notification['type']?.toString() ?? '';
                      return Card(
                        color: !isRead && type == 'SALARY_CREDITED'
                            ? Colors.green.shade50
                            : !isRead &&
                                    type == 'ADVANCE_REQUEST_APPROVED'
                                ? Colors.green.shade50
                                : !isRead &&
                                        type ==
                                            'ADVANCE_REQUEST_REJECTED'
                                    ? Colors.red.shade50
                                    : null,
                        child: ListTile(
                          onTap: _busy
                              ? null
                              : () => _openNotification(notification),
                          leading: Icon(
                            _notificationIcon(type, isRead),
                            color: _notificationColor(type, isRead),
                          ),
                          title: Text(
                            notification['title']?.toString() ??
                                'Notification',
                            style: TextStyle(
                              fontWeight: isRead
                                  ? FontWeight.normal
                                  : FontWeight.bold,
                            ),
                          ),
                          subtitle: Text(
                            '${notification['body'] ?? ''}\n${_date(notification['createdAt'])}',
                          ),
                          isThreeLine: true,
                          trailing: isRead
                              ? null
                              : IconButton(
                                  tooltip: 'Mark as read',
                                  onPressed: _busy
                                      ? null
                                      : () => _markRead(
                                            notification['id'].toString(),
                                          ),
                                  icon: const Icon(Icons.done),
                                ),
                        ),
                      );
                    }),
                ],
              ),
            ),
    );
  }
}
