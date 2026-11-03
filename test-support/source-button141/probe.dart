// Explicit widget/target/color/tween/controller lifecycle adapters; source blocks follow.
import 'dart:io';import 'dart:convert';
double now=0;bool reduced=false;final controllers=<AnimationController>[];
double clampDouble(double v,double a,double b)=>v.clamp(a,b);String objectRuntimeType(Object o,String fallback)=>fallback;
abstract class Curve{const Curve();double transform(double t)=>t==0||t==1?t:transformInternal(t);double transformInternal(double t);}
class Linear extends Curve{const Linear();@override double transformInternal(double t)=>t;}
class Curves{static const linear=Linear(),fast=Cubic(0.4,0,0.2,1);}
class Tolerance{final double time=1e-3;}
abstract class Simulation{final tolerance=Tolerance();double x(double t);double dx(double t);bool isDone(double t);}
class AnimationStatus{final bool isCompleted;const AnimationStatus(this.isCompleted);static const completed=AnimationStatus(true);}
class AnimationController{Duration duration;double _value=0,anchor=0;_InterpolationSimulation? sim;bool disposed=false;final listeners=<void Function(AnimationStatus)>[];
 AnimationController({required this.duration,required dynamic vsync}){controllers.add(this);}
 double get value=>_value;set value(double v){sim=null;_value=v;}
 bool get running=>sim!=null;
 void addStatusListener(void Function(AnimationStatus) cb)=>listeners.add(cb);
 void forward({double? from}){if(from!=null)value=from;final run=duration*(1-_value).abs();anchor=now;sim=run==Duration.zero?null:_InterpolationSimulation(_value,1,run,const Linear(),reduced?0.05:1);if(sim==null)_value=1;}
 void dispose(){sim=null;disposed=true;}
 void sample(){if(disposed||sim==null)return;final s=sim!,elapsed=(now-anchor)/1000;_value=s.x(elapsed);if(s.isDone(elapsed)){sim=null;for(final cb in [...listeners]){cb(const AnimationStatus(true));}}}
}
class CurvedAnimation{final AnimationController parent;final Curve curve;CurvedAnimation({required this.parent,required this.curve});double get value=>curve.transform(parent.value);void dispose(){} }
bool same(dynamic a,dynamic b)=>jsonEncode(a)==jsonEncode(b);
class Target{final dynamic value;final String token;Target(this.value,this.token);@override bool operator==(Object o)=>o is Target&&same(value,o.value)&&token==o.token;@override int get hashCode=>jsonEncode([value,token]).hashCode;}
class Tween<T>{dynamic begin,end;Tween(dynamic value):begin=value;dynamic evaluate(CurvedAnimation a){final t=a.value;if(t==0)return begin;if(t==1)return end;final av=(begin as Target).value,bv=(end as Target).value;final dynamic value=av is List?List.generate(av.length,(i)=>((av[i] as num)*(1-t)+(bv[i] as num)*t).clamp(0,1).toDouble()):(av as num)+(bv-av)*t;return Target(value,(end as Target).token);}}
typedef TweenConstructor<T extends Object>=Tween<T> Function(T value);
class Widget{final Target target;final Curve curve;final duration=const Duration(milliseconds:200);Widget(this.target,this.curve);}
class State<T>{late T widget;void didUpdateWidget(T oldWidget){} }
class Probe<T extends Widget> extends State<T>{late final AnimationController controller;late CurvedAnimation _animation;Tween<dynamic>? tween;Probe(T w){widget=w;controller=AnimationController(duration:w.duration,vsync:this);_animation=_createCurve();_constructTweens();}void forEachTween(Tween<dynamic>? Function(Tween<dynamic>?,dynamic,TweenConstructor<dynamic>) visitor){tween=visitor(tween,widget.target,(t)=>Tween<dynamic>(t));}void didUpdateTweens(){}void update(T next){final old=widget;widget=next;didUpdateWidget(old);}Map<String,dynamic> get snapshot=>{'value':(tween!.evaluate(_animation) as Target).value,'progress':controller.value,'running':controller.running};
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

class Color{final String hex;Color(String s):hex=s.length==7?s+'ff':s;int get value=>int.parse(hex.substring(1),radix:16);double get opacity=>int.parse(hex.substring(7),radix:16)/255;}
class Background{double? elevation;Color? backgroundColor;AnimationController? controller;bool request=false;void setState(void Function() callback){callback();request=true;}String build(double target,String color){double? resolvedElevation=target;Color? resolvedBackgroundColor=Color(color);Duration? resolvedAnimationDuration=const Duration(milliseconds:200);
if (resolvedAnimationDuration! > Duration.zero &&
        elevation != null &&
        backgroundColor != null &&
        elevation != resolvedElevation &&
        backgroundColor!.value != resolvedBackgroundColor!.value &&
        backgroundColor!.opacity == 1 &&
        resolvedBackgroundColor.opacity < 1 &&
        resolvedElevation == 0) {
      if (controller?.duration != resolvedAnimationDuration) {
        controller?.dispose();
        controller = AnimationController(duration: resolvedAnimationDuration, vsync: this)
          ..addStatusListener((AnimationStatus status) {
            if (status == AnimationStatus.completed) {
              setState(() {}); // Rebuild with the final background color.
            }
          });
      }
      resolvedBackgroundColor = backgroundColor; // Defer changing the background color.
      controller!.value = 0;
      controller!.forward();
    }
elevation=resolvedElevation;backgroundColor=resolvedBackgroundColor;return resolvedBackgroundColor!.hex;}}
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
List<double> rgba(String h)=>[for(var i=1;i<7;i+=2)int.parse(h.substring(i,i+2),radix:16)/255,h.length==9?int.parse(h.substring(7),radix:16)/255:1];
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){now=0;controllers.clear();reduced=c['reduced'];final snapshots=[];
 if(c['kind']=='motion'){
  final initial=c['initial'];final text=Probe<Widget>(Widget(Target(rgba(initial['color']),initial['textToken']),Curves.linear)),icon=Probe<Widget>(Widget(Target(rgba(initial['color']),initial['iconToken']),Curves.linear)),elevation=Probe<Widget>(Widget(Target((initial['elevation'] as num).toDouble(),''),Curves.fast));
  void snapshot()=>snapshots.add({'text':text.snapshot,'icon':icon.snapshot,'elevation':elevation.snapshot});snapshot();
  for(final op in c['steps']){if(op['kind']=='sample'){now=(op['time'] as num).toDouble();for(final controller in [...controllers]){controller.sample();}}
   else if(op['kind']=='update'){reduced=op['reduced'];text.update(Widget(Target(rgba(op['color']),op['textToken']),Curves.linear));icon.update(Widget(Target(rgba(op['color']),op['iconToken']),Curves.linear));elevation.update(Widget(Target((op['elevation'] as num).toDouble(),''),Curves.fast));}snapshot();}
 }else{final state=Background();String? rendered;void snapshot()=>snapshots.add({'color':rendered,'elevation':state.elevation,'requestedRebuild':state.request,'progress':state.controller?.value,'running':state.controller?.running??false});
  snapshot();for(final op in c['steps']){if(op['kind']=='build'){state.request=false;rendered=state.build((op['elevation'] as num).toDouble(),op['color']);}
   else{now=(op['time'] as num).toDouble();for(final controller in [...controllers]){controller.sample();}}snapshot();}
 }results.add({'id':c['id'],'snapshots':snapshots});}
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');}
