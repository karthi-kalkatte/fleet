import 'dart:math' as math;
import 'package:material_ui/material_ui.dart';

/// A reusable half-circle speedometer gauge.
///
/// Paint a coloured arc (red → amber → green) from [min] to [max],
/// with a needle pointing to [value].  Wrap in a [CustomPaint] and
/// supply your own child to draw the centre label.
class GaugePainter extends CustomPainter {
  const GaugePainter({
    required this.value,
    required this.min,
    required this.max,
    this.trackColor = const Color(0xFFEEEEEE),
    this.trackWidth = 14.0,
    this.needleColor = const Color(0xFF1A1A2E),
  });

  final double value;
  final double min;
  final double max;
  final Color trackColor;
  final double trackWidth;
  final Color needleColor;

  static const _startAngle = math.pi;
  static const _sweepAngle = math.pi;

  @override
  void paint(Canvas canvas, Size size) {
    final cx = size.width / 2;
    final cy = size.height * 0.78;
    final r = math.min(cx, cy) * 0.90;

    // ── Background track ──────────────────────────────────────────────
    final trackPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = trackWidth
      ..strokeCap = StrokeCap.round
      ..color = trackColor;

    canvas.drawArc(
      Rect.fromCircle(center: Offset(cx, cy), radius: r),
      _startAngle,
      _sweepAngle,
      false,
      trackPaint,
    );

    // ── Coloured gradient arc ─────────────────────────────────────────
    final clamped = value.clamp(min, max);
    final fraction = max > min ? (clamped - min) / (max - min) : 0.0;

    final gradientPaint = Paint()
      ..style = PaintingStyle.stroke
      ..strokeWidth = trackWidth
      ..strokeCap = StrokeCap.round
      ..shader = SweepGradient(
        startAngle: _startAngle,
        endAngle: _startAngle + _sweepAngle,
        colors: const [
          Color(0xFFE53935), // red
          Color(0xFFFFB300), // amber
          Color(0xFF43A047), // green
        ],
      ).createShader(Rect.fromCircle(center: Offset(cx, cy), radius: r));

    canvas.drawArc(
      Rect.fromCircle(center: Offset(cx, cy), radius: r),
      _startAngle,
      _sweepAngle * fraction,
      false,
      gradientPaint,
    );

    // ── Tick marks ────────────────────────────────────────────────────
    final tickPaint = Paint()
      ..color = Colors.black26
      ..strokeWidth = 1.5
      ..strokeCap = StrokeCap.round;

    for (int i = 0; i <= 10; i++) {
      final tickAngle = _startAngle + _sweepAngle * (i / 10);
      final inner = r - trackWidth * 0.9;
      final outer = r + trackWidth * 0.5;
      canvas.drawLine(
        Offset(cx + inner * math.cos(tickAngle), cy + inner * math.sin(tickAngle)),
        Offset(cx + outer * math.cos(tickAngle), cy + outer * math.sin(tickAngle)),
        tickPaint,
      );
    }

    // ── Needle ────────────────────────────────────────────────────────
    final needleAngle = _startAngle + _sweepAngle * fraction;
    final needleLen = r * 0.72;
    canvas.drawLine(
      Offset(cx, cy),
      Offset(cx + needleLen * math.cos(needleAngle),
             cy + needleLen * math.sin(needleAngle)),
      Paint()
        ..color = needleColor
        ..strokeWidth = 2.5
        ..strokeCap = StrokeCap.round,
    );

    // ── Centre hub ────────────────────────────────────────────────────
    canvas.drawCircle(Offset(cx, cy), 7, Paint()..color = needleColor);
    canvas.drawCircle(Offset(cx, cy), 4, Paint()..color = Colors.white);
  }

  @override
  bool shouldRepaint(GaugePainter old) =>
      old.value != value || old.min != min || old.max != max;
}
