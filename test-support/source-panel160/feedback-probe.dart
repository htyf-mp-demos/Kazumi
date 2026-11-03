import 'dart:math' as math;import 'dart:convert';import 'dart:io';
class Color{final double opacity;const Color(this.opacity);Color withValues({double? alpha})=>Color(alpha??opacity);Color withOpacity(double a)=>Color((255*a).round()/255);}class Colors{static const black=Color(1);static const white=Color(1);}
class Size{final double width,height;const Size(this.width,this.height);bool get isEmpty=>width<=0||height<=0;}
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static Offset? lerp(Offset?a,Offset?b,double t)=>Offset(lerpDouble(a!.dx,b!.dx,t)!,lerpDouble(a.dy,b.dy,t)!);}
// dart:ui boundary adapter; known official engine weighted-sum arithmetic, not a pinned engine raster run.
double? lerpDouble(num?a,num?b,double t){if(a==b)return a?.toDouble();a??=0;b??=0;return a*(1-t)+b*t;}
class Rect{final double left,top,right,bottom;Rect.fromLTRB(this.left,this.top,this.right,this.bottom);double get shortestSide=>math.min(right-left,bottom-top);}
enum PaintingStyle{stroke,fill}enum StrokeCap{round,butt}class Paint{Color color=Colors.white;PaintingStyle style=PaintingStyle.fill;StrokeCap strokeCap=StrokeCap.butt;double strokeWidth=0;}
class Path{final ops=<dynamic>[];void moveTo(double x,double y)=>ops.add(['M',x,y]);void lineTo(double x,double y)=>ops.add(['L',x,y]);void cubicTo(double a,double b,double c,double d,double e,double f)=>ops.add(['C',a,b,c,d,e,f]);void close()=>ops.add(['Z']);}
class Canvas{final paths=<dynamic>[];final transforms=<dynamic>[];void scale(double x,double y)=>transforms.add(['scale',x,y]);void rotate(double v)=>transforms.add(['rotate',v]);void translate(double x,double y)=>transforms.add(['translate',x,y]);void drawPath(Path path,Paint p)=>paths.add({'ops':path.ops,'alpha':p.color.opacity,'stroke':p.strokeWidth,'cap':p.strokeCap.name,'style':p.style.name});}
class Animation<T>{final T value;Animation(this.value);}class CustomPainter{const CustomPainter({Object? repaint});void paint(Canvas canvas,Size size){}bool shouldRepaint(covariant CustomPainter old)=>false;bool? hitTest(Offset p)=>null;bool shouldRebuildSemantics(CustomPainter old)=>false;SemanticsBuilderCallback? get semanticsBuilder=>null;}typedef SemanticsBuilderCallback=Object Function();double clampDouble(double v,double min,double max)=>v.clamp(min,max);
abstract class Curve{const Curve();double transform(double t)=>t==0||t==1?t:transformInternal(t);double transformInternal(double t);}String objectRuntimeType(Object a,String name)=>name;class Curves{static const easeOut=Cubic(0,0,.58,1);static const easeOutCubic=Cubic(.215,.61,.355,1);}class Cubic extends Curve {
  /// Creates a cubic curve.
  ///
  /// Rather than creating a new instance, consider using one of the common
  /// cubic curves in [Curves].
  const Cubic(this.a, this.b, this.c, this.d);

  /// The x coordinate of the first control point.
  ///
  /// The line through the point (0, 0) and the first control point is tangent
  /// to the curve at the point (0, 0).
  final double a;

  /// The y coordinate of the first control point.
  ///
  /// The line through the point (0, 0) and the first control point is tangent
  /// to the curve at the point (0, 0).
  final double b;

  /// The x coordinate of the second control point.
  ///
  /// The line through the point (1, 1) and the second control point is tangent
  /// to the curve at the point (1, 1).
  final double c;

  /// The y coordinate of the second control point.
  ///
  /// The line through the point (1, 1) and the second control point is tangent
  /// to the curve at the point (1, 1).
  final double d;

  static const double _cubicErrorBound = 0.001;

  double _evaluateCubic(double a, double b, double m) {
    return 3 * a * (1 - m) * (1 - m) * m + 3 * b * (1 - m) * m * m + m * m * m;
  }

  @override
  double transformInternal(double t) {
    if (t.isNaN) {
      throw ArgumentError.value(t, 't', 'must not be NaN');
    }
    if (t <= 0.0) {
      return 0.0;
    }
    if (t >= 1.0) {
      return 1.0;
    }
    var start = 0.0;
    var end = 1.0;
    while (true) {
      final double midpoint = (start + end) / 2;
      final double estimate = _evaluateCubic(a, c, midpoint);
      if ((t - estimate).abs() < _cubicErrorBound) {
        return _evaluateCubic(b, d, midpoint);
      }
      if (estimate < t) {
        start = midpoint;
      } else {
        end = midpoint;
      }
    }
  }

  @override
  String toString() {
    return '${objectRuntimeType(this, 'Cubic')}(${a.toStringAsFixed(2)}, ${b.toStringAsFixed(2)}, ${c.toStringAsFixed(2)}, ${d.toStringAsFixed(2)})';
  }
}class BuildContext{}class Widget{const Widget({Object? key});}abstract class StatelessWidget extends Widget{const StatelessWidget({super.key});Widget build(BuildContext context);}class IgnorePointer extends Widget{final Widget child;IgnorePointer({required this.child});}class AnimatedBuilder extends Widget{final Widget Function(BuildContext,Widget?) builder;AnimatedBuilder({required Object animation,required this.builder});}class SizedBox extends Widget{const SizedBox.shrink();}enum StackFit{expand}class Stack extends Widget{final List<Widget> children;Stack({required this.children,StackFit? fit});}class ColoredBox extends Widget{final Color color;ColoredBox({required this.color});}class CustomPaint extends Widget{final CustomPainter painter;CustomPaint({required this.painter});}
class PlayerScreenshotFeedbackOverlay extends StatelessWidget {
  const PlayerScreenshotFeedbackOverlay({
    super.key,
    required this.animation,
  });

  final Animation<double> animation;

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: AnimatedBuilder(
        animation: animation,
        builder: (context, child) {
          final value = animation.value;
          if (value == 0.0) {
            return const SizedBox.shrink();
          }

          final dimOpacity =
              0.12 * _pulse(value, begin: 0.0, peak: 0.18, end: 0.62);
          final frameOpacity = 0.90 *
              _interval(value, begin: 0.0, end: 0.14, curve: Curves.easeOut) *
              (1 -
                  _interval(
                    value,
                    begin: 0.58,
                    end: 1.0,
                    curve: Curves.easeOutCubic,
                  ));
          final frameProgress = _interval(
            value,
            begin: 0.0,
            end: 0.68,
            curve: Curves.easeOutCubic,
          );

          return Stack(
            fit: StackFit.expand,
            children: [
              ColoredBox(
                color: Colors.black.withValues(alpha: dimOpacity),
              ),
              CustomPaint(
                painter: _ScreenshotFramePainter(
                  opacity: frameOpacity,
                  progress: frameProgress,
                ),
              ),
            ],
          );
        },
      ),
    );
  }

  static double _interval(
    double value, {
    required double begin,
    required double end,
    required Curve curve,
  }) {
    if (value <= begin) {
      return 0.0;
    }
    if (value >= end) {
      return 1.0;
    }
    return curve.transform((value - begin) / (end - begin));
  }

  static double _pulse(
    double value, {
    required double begin,
    required double peak,
    required double end,
  }) {
    if (value <= begin || value >= end) {
      return 0.0;
    }
    if (value <= peak) {
      return _interval(
        value,
        begin: begin,
        end: peak,
        curve: Curves.easeOutCubic,
      );
    }
    return 1 -
        _interval(
          value,
          begin: peak,
          end: end,
          curve: Curves.easeOutCubic,
        );
  }
}

class _ScreenshotFramePainter extends CustomPainter {
  const _ScreenshotFramePainter({
    required this.opacity,
    required this.progress,
  });

  final double opacity;
  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    if (opacity <= 0.0 || size.isEmpty) {
      return;
    }

    final horizontalInset = size.width * (0.055 + 0.025 * progress);
    final verticalInset = size.height * (0.075 + 0.030 * progress);
    final rect = Rect.fromLTRB(
      horizontalInset,
      verticalInset,
      size.width - horizontalInset,
      size.height - verticalInset,
    );

    final cornerLength =
        (rect.shortestSide * 0.12).clamp(22.0, 54.0).toDouble();
    final strokeWidth = (1.4 + 0.8 * (1 - progress)).clamp(1.4, 2.2);
    final paint = Paint()
      ..color = Colors.white.withValues(alpha: opacity)
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round
      ..strokeWidth = strokeWidth;

    final path = Path()
      ..moveTo(rect.left, rect.top + cornerLength)
      ..lineTo(rect.left, rect.top)
      ..lineTo(rect.left + cornerLength, rect.top)
      ..moveTo(rect.right - cornerLength, rect.top)
      ..lineTo(rect.right, rect.top)
      ..lineTo(rect.right, rect.top + cornerLength)
      ..moveTo(rect.right, rect.bottom - cornerLength)
      ..lineTo(rect.right, rect.bottom)
      ..lineTo(rect.right - cornerLength, rect.bottom)
      ..moveTo(rect.left + cornerLength, rect.bottom)
      ..lineTo(rect.left, rect.bottom)
      ..lineTo(rect.left, rect.bottom - cornerLength);

    canvas.drawPath(path, paint);
  }

  @override
  bool shouldRepaint(_ScreenshotFramePainter oldDelegate) {
    return oldDelegate.opacity != opacity || oldDelegate.progress != progress;
  }
}
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final out=<dynamic>[];for(final c in cases){final root=PlayerScreenshotFeedbackOverlay(animation:Animation((c['value'] as num).toDouble())).build(BuildContext()) as IgnorePointer;final child=(root.child as AnimatedBuilder).builder(BuildContext(),null);final canvas=Canvas();double dim=0,alpha=0,progress=0;if(child is Stack){dim=(child.children[0] as ColoredBox).color.opacity;final painter=(child.children[1] as CustomPaint).painter as _ScreenshotFramePainter;alpha=painter.opacity;progress=painter.progress;painter.paint(canvas,Size((c['width'] as num).toDouble(),(c['height'] as num).toDouble()));}out.add({'id':c['id'],'dimOpacity':dim,'frameOpacity':alpha,'frameProgress':progress,'paths':canvas.paths});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} actual complete feedback widget/painter cases');}