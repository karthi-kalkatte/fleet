import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';
import 'package:go_router/go_router.dart';

import '../../auth/providers/auth_provider.dart';
import '../providers/trip_store.dart';

// --- Location picker widget ---------------------------------------------------

class _LocationPicker extends StatefulWidget {
  const _LocationPicker({
    required this.controller,
    required this.label,
    required this.hint,
    required this.icon,
    required this.savedLocations,
  });

  final TextEditingController controller;
  final String label;
  final String hint;
  final IconData icon;
  final List<String> savedLocations;

  @override
  State<_LocationPicker> createState() => _LocationPickerState();
}

class _LocationPickerState extends State<_LocationPicker> {
  bool _customMode = false;

  Future<void> _openPicker() async {
    final result = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => _LocationSheet(
        savedLocations: widget.savedLocations,
        current: widget.controller.text,
      ),
    );
    if (result == null) return;
    if (result == '__custom__') {
      setState(() => _customMode = true);
      widget.controller.clear();
    } else {
      setState(() => _customMode = false);
      widget.controller.text = result;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(widget.label, style: const TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        if (!_customMode)
          GestureDetector(
            onTap: _openPicker,
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 15),
              decoration: BoxDecoration(
                border: Border.all(color: Colors.grey.shade400),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Row(
                children: [
                  Icon(widget.icon, color: Colors.grey.shade600, size: 20),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Text(
                      widget.controller.text.isEmpty ? widget.hint : widget.controller.text,
                      style: TextStyle(
                        color: widget.controller.text.isEmpty
                            ? Colors.grey.shade500
                            : theme.textTheme.bodyLarge?.color,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  Icon(Icons.expand_more, color: Colors.grey.shade500),
                ],
              ),
            ),
          )
        else ...[
          TextFormField(
            controller: widget.controller,
            autofocus: true,
            decoration: InputDecoration(
              hintText: widget.hint,
              prefixIcon: Icon(widget.icon),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
              suffixIcon: TextButton(
                onPressed: () {
                  setState(() => _customMode = false);
                  widget.controller.clear();
                },
                child: const Text('Pick from list'),
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _LocationSheet extends StatefulWidget {
  const _LocationSheet({required this.savedLocations, required this.current});
  final List<String> savedLocations;
  final String current;

  @override
  State<_LocationSheet> createState() => _LocationSheetState();
}

class _LocationSheetState extends State<_LocationSheet> {
  late final TextEditingController _search = TextEditingController();
  List<String> _filtered = [];

  @override
  void initState() {
    super.initState();
    _filtered = widget.savedLocations;
    _search.addListener(_onSearch);
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  void _onSearch() {
    final q = _search.text.trim().toLowerCase();
    setState(() {
      _filtered = q.isEmpty
          ? widget.savedLocations
          : widget.savedLocations.where((l) => l.toLowerCase().contains(q)).toList();
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.6,
      maxChildSize: 0.9,
      builder: (ctx, scroll) => Column(
        children: [
          Container(
            margin: const EdgeInsets.symmetric(vertical: 10),
            width: 36,
            height: 4,
            decoration: BoxDecoration(
              color: Colors.grey.shade300,
              borderRadius: BorderRadius.circular(2),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
            child: Text('Select location',
                style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: TextField(
              controller: _search,
              autofocus: true,
              decoration: InputDecoration(
                hintText: 'Search…',
                prefixIcon: const Icon(Icons.search),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                isDense: true,
              ),
            ),
          ),
          const SizedBox(height: 8),
          Expanded(
            child: ListView(
              controller: scroll,
              children: [
                if (_filtered.isEmpty && _search.text.isEmpty)
                  const Padding(
                    padding: EdgeInsets.all(24),
                    child: Text('No saved locations. Ask your manager to add some.',
                        textAlign: TextAlign.center),
                  )
                else if (_filtered.isEmpty)
                  Padding(
                    padding: const EdgeInsets.all(24),
                    child: Text('No match for "${_search.text}"',
                        textAlign: TextAlign.center),
                  )
                else
                  ..._filtered.map(
                    (loc) => ListTile(
                      leading: const Icon(Icons.location_on_outlined),
                      title: Text(loc),
                      selected: loc == widget.current,
                      onTap: () => Navigator.pop(context, loc),
                    ),
                  ),
                const Divider(),
                ListTile(
                  leading: const Icon(Icons.edit_outlined),
                  title: const Text('Enter manually'),
                  subtitle: const Text('Type a custom location'),
                  onTap: () => Navigator.pop(context, '__custom__'),
                ),
                const SizedBox(height: 20),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

// --- Create trip screen -------------------------------------------------------

class CreateTripScreen extends StatefulWidget {
  const CreateTripScreen({super.key});

  @override
  State<CreateTripScreen> createState() => _CreateTripScreenState();
}

class _CreateTripScreenState extends State<CreateTripScreen> {
  final _formKey = GlobalKey<FormState>();
  final _sourceController = TextEditingController();
  final _destinationController = TextEditingController();
  final _odometerController = TextEditingController();

  List<VehicleOption> _vehicles = [];
  VehicleOption? _selectedVehicle;
  List<String> _savedLocations = [];
  XFile? _startOdometerPhoto;
  bool _loadingVehicles = true;
  bool _submitting = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadVehicles();
    _loadLocations();
  }

  @override
  void dispose() {
    _sourceController.dispose();
    _destinationController.dispose();
    _odometerController.dispose();
    super.dispose();
  }

  Future<void> _loadVehicles() async {
    try {
      final vehicles = await TripStore.instance.getAvailableVehicles();

      if (!mounted) return;

      setState(() {
        _vehicles = vehicles;
        _selectedVehicle = vehicles.isNotEmpty ? vehicles.first : null;
        _loadingVehicles = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _loadingVehicles = false;
        _error = AuthService.errorMessage(error);
      });
    }
  }

  Future<void> _loadLocations() async {
    try {
      final locs = await AuthService.client.get<List<dynamic>>('/locations');
      if (!mounted) return;
      final names = (locs.data ?? [])
          .whereType<Map<String, dynamic>>()
          .map((m) => m['name'] as String)
          .toList();
      setState(() => _savedLocations = names);
    } catch (_) {
      // Locations are optional — silently ignore failures
    }
  }

  Future<void> _pickStartOdometerPhoto() async {
    try {
      final photo = await ImagePicker().pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
      );

      if (!mounted || photo == null) return;

      setState(() {
        _startOdometerPhoto = photo;
        _error = null;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = 'Could not select photo: $error');
    }
  }

  Future<void> _startTrip() async {
    if (!_formKey.currentState!.validate()) return;

    final vehicle = _selectedVehicle;
    if (vehicle == null) {
      setState(() => _error = 'No available vehicle selected');
      return;
    }

    final odometer = double.tryParse(_odometerController.text.trim());

    if (odometer == null || odometer < vehicle.currentOdometer) {
      setState(() {
        _error =
            'Odometer must be at least ${vehicle.currentOdometer.toStringAsFixed(1)} km';
      });
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await TripStore.instance.startTrip(
        source: _sourceController.text.trim(),
        destination: _destinationController.text.trim(),
        vehicle: vehicle,
        odometer: odometer,
        odometerPhoto: _startOdometerPhoto,
      );

      if (!mounted) return;
      context.go('/trip-navigation');
    } catch (error) {
      if (!mounted) return;

      if (TripStore.instance.activeTrip != null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Trip started, but GPS tracking could not start.',
            ),
          ),
        );
        context.go('/trip-navigation');
        return;
      }

      setState(() {
        _error = AuthService.errorMessage(error);
        _submitting = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Create Trip')),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Form(
            key: _formKey,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Trip Information',
                  style: TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                Text(
                  'Enter your journey details to get started.',
                  style: TextStyle(color: Colors.grey.shade600),
                ),
                const SizedBox(height: 24),
                _LocationPicker(
                  controller: _sourceController,
                  label: 'Starting Location',
                  hint: 'Select or enter source location',
                  icon: Icons.my_location,
                  savedLocations: _savedLocations,
                ),
                const SizedBox(height: 16),
                _LocationPicker(
                  controller: _destinationController,
                  label: 'Destination',
                  hint: 'Select or enter destination',
                  icon: Icons.location_on_outlined,
                  savedLocations: _savedLocations,
                ),
                const SizedBox(height: 16),
                const Text(
                  'Vehicle',
                  style: TextStyle(fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                if (_loadingVehicles)
                  const LinearProgressIndicator()
                else if (_vehicles.isEmpty)
                  const Text('No available vehicles. Contact your manager.')
                else
                  DropdownButtonFormField<String>(
                    initialValue: _selectedVehicle?.id,
                    isExpanded: true,
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.local_shipping_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                    ),
                    items: _vehicles.map((vehicle) {
                      return DropdownMenuItem(
                        value: vehicle.id,
                        child: Text(
                          '${vehicle.registrationNumber} '
                          '${vehicle.make} ${vehicle.model}',
                          overflow: TextOverflow.ellipsis,
                        ),
                      );
                    }).toList(),
                    onChanged: (id) {
                      setState(() {
                        _selectedVehicle = _vehicles.firstWhere(
                          (vehicle) => vehicle.id == id,
                        );
                      });
                    },
                    validator: (value) =>
                        value == null ? 'Select a vehicle' : null,
                  ),
                const SizedBox(height: 16),
                _buildField(
                  controller: _odometerController,
                  label: 'Starting Odometer (km)',
                  hint: 'Enter current odometer reading',
                  icon: Icons.speed,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: _submitting ? null : _pickStartOdometerPhoto,
                  icon: const Icon(Icons.camera_alt_outlined),
                  label: Text(
                    _startOdometerPhoto == null
                        ? 'Add odometer photo (optional)'
                        : 'Change odometer photo',
                  ),
                ),
                if (_startOdometerPhoto != null)
                  Text(
                    'Photo selected: ${_startOdometerPhoto!.name}',
                    style: TextStyle(color: Colors.grey.shade600),
                  ),
                if (_selectedVehicle != null) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Vehicle last recorded odometer: '
                    '${_selectedVehicle!.currentOdometer.toStringAsFixed(1)} km',
                    style: TextStyle(color: Colors.grey.shade600),
                  ),
                ],
                if (_error != null) ...[
                  const SizedBox(height: 16),
                  Text(_error!, style: const TextStyle(color: Colors.red)),
                ],
                const SizedBox(height: 32),
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: FilledButton.icon(
                    onPressed:
                        _submitting || _loadingVehicles || _vehicles.isEmpty
                        ? null
                        : _startTrip,
                    icon: _submitting
                        ? const SizedBox(
                            width: 18,
                            height: 18,
                            child: CircularProgressIndicator(strokeWidth: 2),
                          )
                        : const Icon(Icons.play_arrow),
                    label: Text(_submitting ? 'Starting...' : 'Start Trip'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildField({
    required TextEditingController controller,
    required String label,
    required String hint,
    required IconData icon,
    TextInputType keyboardType = TextInputType.text,
  }) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        TextFormField(
          controller: controller,
          keyboardType: keyboardType,
          validator: (value) {
            if (value == null || value.trim().isEmpty) {
              return 'Please enter $label';
            }
            return null;
          },
          decoration: InputDecoration(
            hintText: hint,
            prefixIcon: Icon(icon),
            border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          ),
        ),
      ],
    );
  }
}
