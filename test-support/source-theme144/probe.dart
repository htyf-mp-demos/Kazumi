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
enum ColorSpace{sRGB,extendedSRGB}
class Color{final double r,g,b,a;final ColorSpace colorSpace;const Color.from({required double red,required double green,required double blue,required double alpha,this.colorSpace=ColorSpace.sRGB}):r=red,g=green,b=blue,a=alpha;
 factory Color.hex(String h)=>Color.from(red:int.parse(h.substring(1,3),radix:16)/255,green:int.parse(h.substring(3,5),radix:16)/255,blue:int.parse(h.substring(5,7),radix:16)/255,alpha:1);
 Color withValues({required ColorSpace colorSpace})=>throw UnsupportedError('mixed color spaces are outside this probe');
 List<double> get rgba=>[r,g,b,a];String get hex=>'#${(toARGB32()&0xffffff).toRadixString(16).padLeft(6,'0')}';
static int _floatToInt8(double x) {
    return (x * 255.0).round().clamp(0, 255);
  }
int toARGB32() {
    return _floatToInt8(a) << 24 |
        _floatToInt8(r) << 16 |
        _floatToInt8(g) << 8 |
        _floatToInt8(b) << 0;
  }
static Color? lerp(Color? x, Color? y, double t) {
    assert(x?.colorSpace != ColorSpace.extendedSRGB);
    assert(y?.colorSpace != ColorSpace.extendedSRGB);
    if (y == null) {
      if (x == null) {
        return null;
      } else {
        return _scaleAlpha(x, 1.0 - t);
      }
    } else {
      if (x == null) {
        return _scaleAlpha(y, t);
      } else {
        final Color a;
        final Color b;
        final ColorSpace resultColorSpace;
        if (x.colorSpace == y.colorSpace) {
          a = x;
          b = y;
          resultColorSpace = x.colorSpace;
        } else {
          resultColorSpace = _widerColorSpace(x.colorSpace, y.colorSpace);
          a = x.withValues(colorSpace: resultColorSpace);
          b = y.withValues(colorSpace: resultColorSpace);
        }
        return Color.from(
          alpha: clampDouble(_lerpDouble(a.a, b.a, t), 0, 1),
          red: clampDouble(_lerpDouble(a.r, b.r, t), 0, 1),
          green: clampDouble(_lerpDouble(a.g, b.g, t), 0, 1),
          blue: clampDouble(_lerpDouble(a.b, b.b, t), 0, 1),
          colorSpace: resultColorSpace,
        );
      }
    }
  }
}
ColorSpace _widerColorSpace(ColorSpace a,ColorSpace b)=>throw UnsupportedError('mixed color spaces');Color _scaleAlpha(Color c,double t)=>throw UnsupportedError('nullable color branch is outside this probe');
double _lerpDouble(double a, double b, double t) {
  // This doesn't match _lerpInt to preserve specific behaviors when dealing
  // with infinity and nan.
  return a * (1.0 - t) + b * t;
}
enum Brightness{light,dark}
class ColorScheme{final Brightness brightness;final Color? primary;final Color? onPrimary;final Color? primaryContainer;final Color? onPrimaryContainer;final Color? primaryFixed;final Color? primaryFixedDim;final Color? onPrimaryFixed;final Color? onPrimaryFixedVariant;final Color? secondary;final Color? onSecondary;final Color? secondaryContainer;final Color? onSecondaryContainer;final Color? secondaryFixed;final Color? secondaryFixedDim;final Color? onSecondaryFixed;final Color? onSecondaryFixedVariant;final Color? tertiary;final Color? onTertiary;final Color? tertiaryContainer;final Color? onTertiaryContainer;final Color? tertiaryFixed;final Color? tertiaryFixedDim;final Color? onTertiaryFixed;final Color? onTertiaryFixedVariant;final Color? error;final Color? onError;final Color? errorContainer;final Color? onErrorContainer;final Color? surface;final Color? onSurface;final Color? surfaceDim;final Color? surfaceBright;final Color? surfaceContainerLowest;final Color? surfaceContainerLow;final Color? surfaceContainer;final Color? surfaceContainerHigh;final Color? surfaceContainerHighest;final Color? onSurfaceVariant;final Color? outline;final Color? outlineVariant;final Color? shadow;final Color? scrim;final Color? inverseSurface;final Color? onInverseSurface;final Color? inversePrimary;final Color? surfaceTint;final Color? background;final Color? onBackground;final Color? surfaceVariant;ColorScheme({required this.brightness,required this.primary,required this.onPrimary,required this.primaryContainer,required this.onPrimaryContainer,required this.primaryFixed,required this.primaryFixedDim,required this.onPrimaryFixed,required this.onPrimaryFixedVariant,required this.secondary,required this.onSecondary,required this.secondaryContainer,required this.onSecondaryContainer,required this.secondaryFixed,required this.secondaryFixedDim,required this.onSecondaryFixed,required this.onSecondaryFixedVariant,required this.tertiary,required this.onTertiary,required this.tertiaryContainer,required this.onTertiaryContainer,required this.tertiaryFixed,required this.tertiaryFixedDim,required this.onTertiaryFixed,required this.onTertiaryFixedVariant,required this.error,required this.onError,required this.errorContainer,required this.onErrorContainer,required this.surface,required this.onSurface,required this.surfaceDim,required this.surfaceBright,required this.surfaceContainerLowest,required this.surfaceContainerLow,required this.surfaceContainer,required this.surfaceContainerHigh,required this.surfaceContainerHighest,required this.onSurfaceVariant,required this.outline,required this.outlineVariant,required this.shadow,required this.scrim,required this.inverseSurface,required this.onInverseSurface,required this.inversePrimary,required this.surfaceTint,required this.background,required this.onBackground,required this.surfaceVariant});
static ColorScheme lerp(ColorScheme a, ColorScheme b, double t) {
    if (identical(a, b)) {
      return a;
    }
    return ColorScheme(
      brightness: t < 0.5 ? a.brightness : b.brightness,
      primary: Color.lerp(a.primary, b.primary, t)!,
      onPrimary: Color.lerp(a.onPrimary, b.onPrimary, t)!,
      primaryContainer: Color.lerp(a.primaryContainer, b.primaryContainer, t),
      onPrimaryContainer: Color.lerp(a.onPrimaryContainer, b.onPrimaryContainer, t),
      primaryFixed: Color.lerp(a.primaryFixed, b.primaryFixed, t),
      primaryFixedDim: Color.lerp(a.primaryFixedDim, b.primaryFixedDim, t),
      onPrimaryFixed: Color.lerp(a.onPrimaryFixed, b.onPrimaryFixed, t),
      onPrimaryFixedVariant: Color.lerp(a.onPrimaryFixedVariant, b.onPrimaryFixedVariant, t),
      secondary: Color.lerp(a.secondary, b.secondary, t)!,
      onSecondary: Color.lerp(a.onSecondary, b.onSecondary, t)!,
      secondaryContainer: Color.lerp(a.secondaryContainer, b.secondaryContainer, t),
      onSecondaryContainer: Color.lerp(a.onSecondaryContainer, b.onSecondaryContainer, t),
      secondaryFixed: Color.lerp(a.secondaryFixed, b.secondaryFixed, t),
      secondaryFixedDim: Color.lerp(a.secondaryFixedDim, b.secondaryFixedDim, t),
      onSecondaryFixed: Color.lerp(a.onSecondaryFixed, b.onSecondaryFixed, t),
      onSecondaryFixedVariant: Color.lerp(a.onSecondaryFixedVariant, b.onSecondaryFixedVariant, t),
      tertiary: Color.lerp(a.tertiary, b.tertiary, t),
      onTertiary: Color.lerp(a.onTertiary, b.onTertiary, t),
      tertiaryContainer: Color.lerp(a.tertiaryContainer, b.tertiaryContainer, t),
      onTertiaryContainer: Color.lerp(a.onTertiaryContainer, b.onTertiaryContainer, t),
      tertiaryFixed: Color.lerp(a.tertiaryFixed, b.tertiaryFixed, t),
      tertiaryFixedDim: Color.lerp(a.tertiaryFixedDim, b.tertiaryFixedDim, t),
      onTertiaryFixed: Color.lerp(a.onTertiaryFixed, b.onTertiaryFixed, t),
      onTertiaryFixedVariant: Color.lerp(a.onTertiaryFixedVariant, b.onTertiaryFixedVariant, t),
      error: Color.lerp(a.error, b.error, t)!,
      onError: Color.lerp(a.onError, b.onError, t)!,
      errorContainer: Color.lerp(a.errorContainer, b.errorContainer, t),
      onErrorContainer: Color.lerp(a.onErrorContainer, b.onErrorContainer, t),
      surface: Color.lerp(a.surface, b.surface, t)!,
      onSurface: Color.lerp(a.onSurface, b.onSurface, t)!,
      surfaceDim: Color.lerp(a.surfaceDim, b.surfaceDim, t),
      surfaceBright: Color.lerp(a.surfaceBright, b.surfaceBright, t),
      surfaceContainerLowest: Color.lerp(a.surfaceContainerLowest, b.surfaceContainerLowest, t),
      surfaceContainerLow: Color.lerp(a.surfaceContainerLow, b.surfaceContainerLow, t),
      surfaceContainer: Color.lerp(a.surfaceContainer, b.surfaceContainer, t),
      surfaceContainerHigh: Color.lerp(a.surfaceContainerHigh, b.surfaceContainerHigh, t),
      surfaceContainerHighest: Color.lerp(a.surfaceContainerHighest, b.surfaceContainerHighest, t),
      onSurfaceVariant: Color.lerp(a.onSurfaceVariant, b.onSurfaceVariant, t),
      outline: Color.lerp(a.outline, b.outline, t),
      outlineVariant: Color.lerp(a.outlineVariant, b.outlineVariant, t),
      shadow: Color.lerp(a.shadow, b.shadow, t),
      scrim: Color.lerp(a.scrim, b.scrim, t),
      inverseSurface: Color.lerp(a.inverseSurface, b.inverseSurface, t),
      onInverseSurface: Color.lerp(a.onInverseSurface, b.onInverseSurface, t),
      inversePrimary: Color.lerp(a.inversePrimary, b.inversePrimary, t),
      surfaceTint: Color.lerp(a.surfaceTint, b.surfaceTint, t),
      // DEPRECATED (newest deprecations at the bottom)
      background: Color.lerp(a.background, b.background, t),
      onBackground: Color.lerp(a.onBackground, b.onBackground, t),
      surfaceVariant: Color.lerp(a.surfaceVariant, b.surfaceVariant, t),
    );
  }
}
class Target{final ColorScheme scheme;final Color background;final bool fontToken;final String identity;Target(this.scheme,this.background,this.fontToken,this.identity);
 factory Target.json(Map<String,dynamic> v)=>Target(ColorScheme(brightness:v['dark']?Brightness.dark:Brightness.light,primary:Color.hex(v['scheme']['primary']),onPrimary:Color.hex(v['scheme']['onPrimary']),primaryContainer:Color.hex(v['scheme']['primaryContainer']),onPrimaryContainer:Color.hex(v['scheme']['onPrimaryContainer']),primaryFixed:Color.hex(v['scheme']['primaryFixed']),primaryFixedDim:Color.hex(v['scheme']['primaryFixedDim']),onPrimaryFixed:Color.hex(v['scheme']['onPrimaryFixed']),onPrimaryFixedVariant:Color.hex(v['scheme']['onPrimaryFixedVariant']),secondary:Color.hex(v['scheme']['secondary']),onSecondary:Color.hex(v['scheme']['onSecondary']),secondaryContainer:Color.hex(v['scheme']['secondaryContainer']),onSecondaryContainer:Color.hex(v['scheme']['onSecondaryContainer']),secondaryFixed:Color.hex(v['scheme']['secondaryFixed']),secondaryFixedDim:Color.hex(v['scheme']['secondaryFixedDim']),onSecondaryFixed:Color.hex(v['scheme']['onSecondaryFixed']),onSecondaryFixedVariant:Color.hex(v['scheme']['onSecondaryFixedVariant']),tertiary:Color.hex(v['scheme']['tertiary']),onTertiary:Color.hex(v['scheme']['onTertiary']),tertiaryContainer:Color.hex(v['scheme']['tertiaryContainer']),onTertiaryContainer:Color.hex(v['scheme']['onTertiaryContainer']),tertiaryFixed:Color.hex(v['scheme']['tertiaryFixed']),tertiaryFixedDim:Color.hex(v['scheme']['tertiaryFixedDim']),onTertiaryFixed:Color.hex(v['scheme']['onTertiaryFixed']),onTertiaryFixedVariant:Color.hex(v['scheme']['onTertiaryFixedVariant']),error:Color.hex(v['scheme']['error']),onError:Color.hex(v['scheme']['onError']),errorContainer:Color.hex(v['scheme']['errorContainer']),onErrorContainer:Color.hex(v['scheme']['onErrorContainer']),surface:Color.hex(v['scheme']['surface']),onSurface:Color.hex(v['scheme']['onSurface']),surfaceDim:Color.hex(v['scheme']['surfaceDim']),surfaceBright:Color.hex(v['scheme']['surfaceBright']),surfaceContainerLowest:Color.hex(v['scheme']['surfaceContainerLowest']),surfaceContainerLow:Color.hex(v['scheme']['surfaceContainerLow']),surfaceContainer:Color.hex(v['scheme']['surfaceContainer']),surfaceContainerHigh:Color.hex(v['scheme']['surfaceContainerHigh']),surfaceContainerHighest:Color.hex(v['scheme']['surfaceContainerHighest']),onSurfaceVariant:Color.hex(v['scheme']['onSurfaceVariant']),outline:Color.hex(v['scheme']['outline']),outlineVariant:Color.hex(v['scheme']['outlineVariant']),shadow:Color.hex(v['scheme']['shadow']),scrim:Color.hex(v['scheme']['scrim']),inverseSurface:Color.hex(v['scheme']['inverseSurface']),onInverseSurface:Color.hex(v['scheme']['onInverseSurface']),inversePrimary:Color.hex(v['scheme']['inversePrimary']),surfaceTint:Color.hex(v['scheme']['surfaceTint']),background:Color.hex(v['scheme']['background']),onBackground:Color.hex(v['scheme']['onBackground']),surfaceVariant:Color.hex(v['scheme']['surfaceVariant'])),Color.hex(v['palette']['background']),v['fontToken'],jsonEncode([v['scheme'],v['palette']['background'],v['dark'],v['fontToken']]));
 static Target lerp(Target a,Target b,double t)=>Target(ColorScheme.lerp(a.scheme,b.scheme,t),Color.lerp(a.background,b.background,t)!,t<0.5?a.fontToken:b.fontToken,'interpolated');
 Map<String,Color> get roles=>{'background':background,'surface':scheme.surfaceContainerLow!,'surfaceLowest':scheme.surfaceContainerLowest!,'surfaceContainer':scheme.surfaceContainer!,'surfaceElevated':scheme.surfaceContainerHigh!,'surfaceMuted':scheme.surfaceContainerHigh!,'surfaceHighest':scheme.surfaceContainerHighest!,'primary':scheme.primary!,'secondary':scheme.secondary!,'primaryPressed':scheme.primaryContainer!,'primarySoft':scheme.primaryContainer!,'onPrimary':scheme.onPrimary!,'onSecondary':scheme.onSecondary!,'onPrimaryContainer':scheme.onPrimaryContainer!,'secondaryContainer':scheme.secondaryContainer!,'onSecondaryContainer':scheme.onSecondaryContainer!,'tertiaryContainer':scheme.tertiaryContainer!,'onTertiaryContainer':scheme.onTertiaryContainer!,'text':scheme.onSurface!,'textSecondary':scheme.onSurfaceVariant!,'textTertiary':scheme.onSurfaceVariant!,'border':scheme.outlineVariant!,'outline':scheme.outline!,'divider':scheme.outlineVariant!,'danger':scheme.error!,'onError':scheme.onError!,'errorContainer':scheme.errorContainer!,'onErrorContainer':scheme.onErrorContainer!,'inverseSurface':scheme.inverseSurface!,'inverseOnSurface':scheme.onInverseSurface!,'inversePrimary':scheme.inversePrimary!,'successBg':scheme.primaryContainer!,'warningBg':scheme.tertiaryContainer!,'infoBg':scheme.secondaryContainer!};
 Map<String,dynamic> get raw=>{'roles':roles.map((k,v)=>MapEntry(k,v.rgba)),'dark':scheme.brightness==Brightness.dark,'fontToken':fontToken};
 Map<String,dynamic> get palette=>{...roles.map((k,v)=>MapEntry(k,v.hex)),'cardOverlay':'rgba(0,0,0,0.68)','scrim':'rgba(0,0,0,0.42)','scrollbarThumb':scheme.brightness==Brightness.dark?'#ffffff80':'#00000059'};
 @override bool operator==(Object o)=>o is Target&&identity==o.identity;@override int get hashCode=>identity.hashCode;
}
class Tween<T>{Target? begin,end;Tween(Target value):begin=value;Target evaluate(CurvedAnimation a){final t=a.value;if(t==0)return begin!;if(t==1)return end!;return Target.lerp(begin!,end!,t);}}
typedef TweenConstructor<T extends Object>=Tween<T> Function(T value);
class Widget{final Target target;final Curve curve=const Linear();final duration=const Duration(milliseconds:200);Widget(this.target);}
class State<T>{late T widget;void didUpdateWidget(T oldWidget){} }
class Probe<T extends Widget> extends State<T>{late final AnimationController controller;late CurvedAnimation _animation;Tween<dynamic>? tween;Probe(T w){widget=w;controller=AnimationController(duration:w.duration,vsync:this);_animation=_createCurve();_constructTweens();}void forEachTween(Tween<dynamic>? Function(Tween<dynamic>?,dynamic,TweenConstructor<dynamic>) visitor){tween=visitor(tween,widget.target,(t)=>Tween<dynamic>(t));}void didUpdateTweens(){}void update(T next){final old=widget;widget=next;didUpdateWidget(old);}Map<String,dynamic> get snapshot=>{'value':tween!.evaluate(_animation).raw,'palette':tween!.evaluate(_animation).palette,'progress':controller.value,'running':controller.running};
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
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];for(final c in cases){now=0;controllers.clear();reduced=c['reduced'];final p=Probe<Widget>(Widget(Target.json(c['initial']))),snapshots=[p.snapshot];for(final step in c['steps']){if(step['kind']=='update'){reduced=step['reduced'];p.update(Widget(Target.json(step['target'])));}else{now=(step['time'] as num).toDouble();for(final controller in controllers){controller.sample();}}snapshots.add(p.snapshot);}results.add({'id':c['id'],'snapshots':snapshots});}File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');}
