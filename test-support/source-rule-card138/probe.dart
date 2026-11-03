// Flutter framework blocks below are copied unchanged from the Source Kernel.
// Explicit host adapters: widget/lifecycle, tween decoration value, scheduler,
// sRGB channels, shape equality, Curve base, and Simulation base. No renderer.
import 'dart:convert';
import 'dart:io';
import 'dart:collection';
double clampDouble(double v,double a,double b)=>v.clamp(a,b);
String objectRuntimeType(Object o,String fallback)=>fallback;
class Offset { final double dx,dy; const Offset(this.dx,this.dy); }
abstract class Curve { const Curve(); double transform(double t)=>t==0||t==1?t:transformInternal(t); double transformInternal(double t); }
class Linear extends Curve { const Linear(); @override double transformInternal(double t)=>t; }
class Tolerance { final double time=1e-3; }
abstract class Simulation { final tolerance=Tolerance(); double x(double t);double dx(double t);bool isDone(double t); }
const emphasized=ThreePointCubic(Offset(0.05,0),Offset(0.133333,0.06),Offset(0.166666,0.4),Offset(0.208333,0.82),Offset(0.25,1));
class Controller {
 Duration duration=Duration(milliseconds:220);double value=0;_InterpolationSimulation? simulation;
 void forward({required double from}) {value=from;simulation=duration==Duration.zero?null:_InterpolationSimulation(from,1,duration,const Linear(),1);if(simulation==null)value=1;}
 void sample(double milliseconds){if(simulation!=null){value=simulation!.x(milliseconds/1000);if(simulation!.isDone(milliseconds/1000))simulation=null;}}
 bool get running=>simulation!=null;
}
class CurvedAnimation { final Controller parent;final Curve curve;CurvedAnimation({required this.parent,required this.curve});double get value=>curve.transform(parent.value);void dispose(){} }
class Widget { final Duration duration;final Curve curve;final Map<String,dynamic> target;Widget(this.target,this.duration,this.curve); }
class State<T> {late T widget;void didUpdateWidget(T oldWidget){} }
bool eq(dynamic a,dynamic b)=>jsonEncode(a)==jsonEncode(b);
class Tween<T> {
 dynamic begin,end;Tween(dynamic target):begin=target;
 dynamic evaluate(CurvedAnimation a) {
 final t=a.value;if(t==0)return begin;if(t==1)return end;
 List<double> channel(String k)=>List.generate(4,(i)=>((begin[k][i] as num)*(1-t)+(end[k][i] as num)*t).clamp(0,1).toDouble());
 return {'color':channel('color'),'border':channel('border'),'radius':begin['radius']*(1-t)+end['radius']*t};
 }
}
typedef TweenConstructor<T extends Object> = Tween<T> Function(T targetValue);
class DecorationTarget extends MapBase<String,dynamic> {
 final Map<String,dynamic> data;DecorationTarget(this.data);
 @override dynamic operator[](Object? key)=>data[key];@override void operator[]=(String key,dynamic v)=>data[key]=v;
 @override Iterable<String> get keys=>data.keys;@override void clear()=>data.clear();@override dynamic remove(Object? key)=>data.remove(key);
 @override bool operator==(Object other)=>other is Map && eq(data,other);@override int get hashCode=>jsonEncode(data).hashCode;
}
class Probe<T extends Widget> extends State<T> {
 final controller=Controller();late CurvedAnimation _animation;Tween<dynamic>? tween;
 Probe(T w){widget=w;_animation=_createCurve();_constructTweens();}
 void forEachTween(Tween<dynamic>? Function(Tween<dynamic>?,dynamic,TweenConstructor<dynamic>) visitor){tween=visitor(tween,DecorationTarget(widget.target),(t)=>Tween<dynamic>(t));}
 void didUpdateTweens(){}
 void update(T w){final old=widget;widget=w;didUpdateWidget(old);}
 Map<String,dynamic> get snapshot=>{'decoration':tween!.evaluate(_animation),'value':controller.value,'running':controller.running};
void didUpdateWidget(T oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.curve != oldWidget.curve) {
      _animation.dispose();
      _animation = _createCurve();
    }
    controller.duration = widget.duration;
    if (_constructTweens()) {
      forEachTween((
        Tween<dynamic>? tween,
        dynamic targetValue,
        TweenConstructor<dynamic> constructor,
      ) {
        return tween
          ?..begin = tween.evaluate(_animation)
          ..end = targetValue;
      });
      controller.forward(from: 0.0);
      didUpdateTweens();
    }
  }
CurvedAnimation _createCurve() {
    return CurvedAnimation(parent: controller, curve: widget.curve);
  }
bool _constructTweens() {
    var shouldStartAnimation = false;
    forEachTween((
      Tween<dynamic>? tween,
      dynamic targetValue,
      TweenConstructor<dynamic> constructor,
    ) {
      if (targetValue != null) {
        tween ??= constructor(targetValue);
        if (targetValue != (tween.end ?? tween.begin)) {
          shouldStartAnimation = true;
        } else {
          tween.end ??= tween.begin;
        }
      } else {
        tween = null;
      }
      return tween;
    });
    return shouldStartAnimation;
  }
}
class Cubic extends Curve {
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
}
class ThreePointCubic extends Curve {
  /// Creates two cubic curves that share a common control point.
  ///
  /// Rather than creating a new instance, consider using one of the common
  /// three-point cubic curves in [Curves].
  ///
  /// The arguments correspond to the control points for the two curves,
  /// including the [midpoint], but do not include the two implied end points at
  /// (0,0) and (1,1), which are fixed.
  const ThreePointCubic(this.a1, this.b1, this.midpoint, this.a2, this.b2);

  /// The coordinates of the first control point of the first curve.
  ///
  /// The line through the point (0, 0) and this control point is tangent to the
  /// curve at the point (0, 0).
  final Offset a1;

  /// The coordinates of the second control point of the first curve.
  ///
  /// The line through the [midpoint] and this control point is tangent to the
  /// curve approaching the [midpoint].
  final Offset b1;

  /// The coordinates of the middle shared point.
  ///
  /// The curve will go through this point. If the control points surrounding
  /// this middle point ([b1], and [a2]) are not colinear with this point, then
  /// the curve's derivative will have a discontinuity (a cusp) at this point.
  final Offset midpoint;

  /// The coordinates of the first control point of the second curve.
  ///
  /// The line through the [midpoint] and this control point is tangent to the
  /// curve approaching the [midpoint].
  final Offset a2;

  /// The coordinates of the second control point of the second curve.
  ///
  /// The line through the point (1, 1) and this control point is tangent to the
  /// curve at (1, 1).
  final Offset b2;

  @override
  double transformInternal(double t) {
    final bool firstCurve = t < midpoint.dx;
    final double scaleX = firstCurve ? midpoint.dx : 1.0 - midpoint.dx;
    final double scaleY = firstCurve ? midpoint.dy : 1.0 - midpoint.dy;
    final double scaledT = (t - (firstCurve ? 0.0 : midpoint.dx)) / scaleX;
    if (firstCurve) {
      return Cubic(
            a1.dx / scaleX,
            a1.dy / scaleY,
            b1.dx / scaleX,
            b1.dy / scaleY,
          ).transform(scaledT) *
          scaleY;
    } else {
      return Cubic(
                (a2.dx - midpoint.dx) / scaleX,
                (a2.dy - midpoint.dy) / scaleY,
                (b2.dx - midpoint.dx) / scaleX,
                (b2.dy - midpoint.dy) / scaleY,
              ).transform(scaledT) *
              scaleY +
          midpoint.dy;
    }
  }

  @override
  String toString() {
    return '${objectRuntimeType(this, 'ThreePointCubic($a1, $b1, $midpoint, $a2, $b2)')} ';
  }
}
class _InterpolationSimulation extends Simulation {
  _InterpolationSimulation(this._begin, this._end, Duration duration, this._curve, double scale)
    : assert(duration.inMicroseconds > 0),
      _durationInSeconds = (duration.inMicroseconds * scale) / Duration.microsecondsPerSecond;

  final double _durationInSeconds;
  final double _begin;
  final double _end;
  final Curve _curve;

  @override
  double x(double timeInSeconds) {
    final double t = clampDouble(timeInSeconds / _durationInSeconds, 0.0, 1.0);
    return switch (t) {
      0.0 => _begin,
      1.0 => _end,
      _ => _begin + (_end - _begin) * _curve.transform(t),
    };
  }

  @override
  double dx(double timeInSeconds) {
    final double epsilon = tolerance.time;
    return (x(timeInSeconds + epsilon) - x(timeInSeconds - epsilon)) / (2 * epsilon);
  }

  @override
  bool isDone(double timeInSeconds) => timeInSeconds > _durationInSeconds;
}
void main(List<String> args){
 final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){
  final probe=Probe<Widget>(Widget(Map<String,dynamic>.from(c['initial']),Duration(milliseconds:220),c['emphasized']?emphasized:const Linear()));
  final snapshots=[probe.snapshot];
  for(final op in c['steps']){
   if(op['kind']=='update')probe.update(Widget(Map<String,dynamic>.from(op['target']),Duration(milliseconds:op['duration']),c['emphasized']?emphasized:const Linear()));
   else if(op['kind']=='sample')probe.controller.sample((op['elapsed'] as num).toDouble());
   snapshots.add(probe.snapshot);
  }
  results.add({'id':c['id'],'snapshots':snapshots});
 }
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');
}
