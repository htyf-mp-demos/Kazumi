// Explicit controller/widget/color/canvas adapters; unchanged Source blocks follow.
import 'dart:math' as math;
import 'dart:io';
import 'dart:convert';
double clampDouble(double v,double a,double b)=>v.clamp(a,b);
String objectRuntimeType(Object o,String fallback)=>fallback;
abstract class Curve{const Curve();double transform(double t)=>t==0||t==1?t:transformInternal(t);double transformInternal(double t);}
class _Linear extends Curve{const _Linear();@override double transformInternal(double t)=>t;}
class Curves{static const linear=_Linear();static const ease=Cubic(0.25,0.1,0.25,1);}
class Tolerance{final double time=1e-3;}
abstract class Simulation{final tolerance=Tolerance();double x(double t);double dx(double t);bool isDone(double t);}
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static const zero=Offset(0,0);double get distance=>math.sqrt(dx*dx+dy*dy);Offset operator-(Offset p)=>Offset(dx-p.dx,dy-p.dy);Rect operator&(Size s)=>Rect(dx,dy,s.width,s.height);static Offset? lerp(Offset a,Offset b,double t)=>Offset(a.dx+(b.dx-a.dx)*t,a.dy+(b.dy-a.dy)*t);}
class Size{final double width,height;const Size(this.width,this.height);Offset bottomRight(Offset p)=>Offset(p.dx+width,p.dy+height);Offset topRight(Offset p)=>Offset(p.dx+width,p.dy);Offset bottomLeft(Offset p)=>Offset(p.dx,p.dy+height);Offset center(Offset p)=>Offset(p.dx+width/2,p.dy+height/2);}
class Rect{final double x,y,w,h;Rect(this.x,this.y,this.w,this.h);Size get size=>Size(w,h);Offset get center=>Offset(x+w/2,y+h/2);}
class RenderBox{Size size;RenderBox(this.size);}
typedef RectCallback=Rect Function();
enum TextDirection{ltr,rtl}
class BorderRadius{const BorderRadius();static const zero=BorderRadius();}
class Color{final String rgb;final int alpha;Color(this.rgb,[this.alpha=255]);Color withAlpha(int a)=>Color(rgb,a);Color withOpacity(double v)=>withAlpha((v*255).round());String get hex=>rgb+alpha.toRadixString(16).padLeft(2,'0');}
class Paint{late Color color;}
class Canvas{Map<String,dynamic>? result;}
class Matrix4{}
class AnimationStatus{final bool isCompleted;const AnimationStatus(this.isCompleted);}
double now=0;bool reduced=false;final controllers=<AnimationController>[];
abstract class Animation<T>{T get value;}
abstract class Animatable<T>{T transform(double t);Animatable<T> chain(Animatable<double> parent)=>_Chain<T>(this,parent);}
class _Chain<T> extends Animatable<T>{final Animatable<T> child;final Animatable<double> parent;_Chain(this.child,this.parent);@override T transform(double t)=>child.transform(parent.transform(t));}
class Tween<T extends num> extends Animatable<double>{final T begin,end;Tween({required this.begin,required this.end});@override double transform(double t)=>begin+(end-begin)*t;}
class IntTween extends Animatable<int>{final int begin,end;IntTween({required this.begin,required this.end});@override int transform(double t)=>(begin+(end-begin)*t).round();}
class CurveTween extends Animatable<double>{final Curve curve;CurveTween({required this.curve});@override double transform(double t)=>curve.transform(t);}
class Driven<T> extends Animation<T>{final AnimationController parent;final Animatable<T> tween;Driven(this.parent,this.tween);@override T get value=>tween.transform(parent.value);}
class AnimationController{
 Duration duration;double _value=0,anchor=0;_InterpolationSimulation? simulation;bool disposed=false;
 final listeners=<void Function()>[],statuses=<void Function(AnimationStatus)>[];
 AnimationController({required this.duration,required dynamic vsync}){controllers.add(this);}
 double get value=>_value;set value(double v){simulation=null;_value=v;if(v==1){for(final cb in [...statuses]){cb(const AnimationStatus(true));}}}
 bool get isAnimating=>simulation!=null;
 void addListener(void Function() cb)=>listeners.add(cb);void addStatusListener(void Function(AnimationStatus) cb)=>statuses.add(cb);
 Animation<T> drive<T>(Animatable<T> tween)=>Driven<T>(this,tween);
 void forward()=>_start(1,null);
 void animateTo(double target,{required Duration duration})=>_start(target,duration);
 // Controller lifecycle is an explicit adapter. Duration multiplication and
 // remaining-fraction semantics mirror the independently recorded Source method.
 void _start(double target,Duration? explicit){
  final run=explicit??duration*(target-_value).abs();
  if(target==_value||run==Duration.zero){value=target;return;}
  anchor=now;simulation=_InterpolationSimulation(_value,target,run,const _Linear(),reduced?0.05:1);
 }
 void stop(){simulation=null;}void dispose(){disposed=true;simulation=null;}
 void sample(){if(disposed||simulation==null)return;final sim=simulation!;final elapsed=(now-anchor)/1000;_value=sim.x(elapsed);if(sim.isDone(elapsed)){simulation=null;for(final cb in [...statuses]){cb(const AnimationStatus(true));}}for(final cb in [...listeners]){cb();}}
}
class MaterialInkController{dynamic get vsync=>this;void markNeedsPaint(){}void addInkFeature(Object o){} }
class InteractiveInkFeatureFactory{const InteractiveInkFeatureFactory();}
class _InkRippleFactory extends InteractiveInkFeatureFactory{const _InkRippleFactory();}
class InteractiveInkFeature{final MaterialInkController controller;final RenderBox referenceBox;Color color;final dynamic customBorder,onRemoved;bool removed=false;InteractiveInkFeature({required this.controller,required this.referenceBox,required this.color,this.customBorder,this.onRemoved});void confirm(){}void cancel(){}void dispose(){removed=true;onRemoved?.call();}void paintFeature(Canvas canvas,Matrix4 transform){}void paintInkCircle({required Canvas canvas,required Matrix4 transform,required Paint paint,required Offset center,required TextDirection textDirection,required double radius,dynamic customBorder,required BorderRadius borderRadius,RectCallback? clipCallback}){canvas.result={'cx':center.dx,'cy':center.dy,'r':radius,'alpha':paint.color.alpha};}}
enum WidgetState{disabled,pressed,hovered,focused}
class WidgetStateProperty<T>{final T Function(Set<WidgetState>) resolve;WidgetStateProperty(this.resolve);static WidgetStateProperty<T> resolveWith<T>(T Function(Set<WidgetState>) cb)=>WidgetStateProperty<T>(cb);}
class ColorScheme{final Color onSurface,secondaryContainer,onSecondaryContainer,onSurfaceVariant;ColorScheme(Map p):onSurface=Color(p['text']),secondaryContainer=Color(p['secondaryContainer']),onSecondaryContainer=Color(p['onSecondaryContainer']),onSurfaceVariant=Color(p['textSecondary']);}
class Defaults{final ColorScheme _colors;Defaults(this._colors);
  @override
  WidgetStateProperty<Color?>? get backgroundColor =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.disabled)) {
        return _colors.onSurface.withOpacity(0.12);
      }
      return _colors.secondaryContainer;
    });
  @override
  WidgetStateProperty<Color?>? get foregroundColor =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.disabled)) {
        return _colors.onSurface.withOpacity(0.38);
      }
      return _colors.onSecondaryContainer;
    });
  @override
  WidgetStateProperty<Color?>? get overlayColor =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.pressed)) {
        return _colors.onSecondaryContainer.withOpacity(0.1);
      }
      if (states.contains(WidgetState.hovered)) {
        return _colors.onSecondaryContainer.withOpacity(0.08);
      }
      if (states.contains(WidgetState.focused)) {
        return _colors.onSecondaryContainer.withOpacity(0.1);
      }
      return null;
    });
  @override
  WidgetStateProperty<double>? get elevation =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.disabled)) {
        return 0.0;
      }
      if (states.contains(WidgetState.pressed)) {
        return 0.0;
      }
      if (states.contains(WidgetState.hovered)) {
        return 1.0;
      }
      if (states.contains(WidgetState.focused)) {
        return 0.0;
      }
      return 0.0;
    });
}

typedef VoidCallback=void Function();
class Widget{final Map<String,dynamic> _tree;const Widget(this._tree);Map<String,dynamic> get tree=>_tree;}
class StatelessWidget extends Widget{const StatelessWidget():super(const {});Widget build(BuildContext c)=>const Widget({});}
class BuildContext{final ColorScheme colors;BuildContext(this.colors);}
class Theme{final ColorScheme colorScheme;final textTheme=TextTheme();Theme(this.colorScheme);static Theme of(BuildContext c)=>Theme(c.colors);}
class TextTheme{final labelLarge=TextStyle();}
class TextStyle{final Color? color;TextStyle({this.color});TextStyle copyWith({required Color color})=>TextStyle(color:color);}
class EdgeInsets{final double x,y;const EdgeInsets.symmetric({double horizontal=0,double vertical=0}):x=horizontal,y=vertical;}
class Padding extends Widget{Padding({required EdgeInsets padding,required Widget child}):super({'type':'padding','padding':[padding.x,padding.y],'child':child.tree});}
enum MainAxisSize{min,max}
class Row extends Widget{Row({required MainAxisSize mainAxisSize,required List<Widget> children}):super({'type':'row','children':children.map((c)=>c.tree).toList()});}
class Icon extends Widget{Icon(String icon,{required double size,Color? color}):super({'type':'icon','name':icon,'size':size,'color':color?.hex});}
class Text extends Widget{Text(String text,{TextStyle? style}):super({'type':'text','label':text,'color':style?.color?.hex});}
class SizedBox extends Widget{final double width;const SizedBox({required this.width}):super(const {});@override Map<String,dynamic> get tree=>{'type':'gap','width':width};}
// Constant SizedBox/LoadingIndicator adapters preserve known ctor arguments.
class LoadingIndicator extends Widget{final double size;const LoadingIndicator({required this.size}):super(const {});@override Map<String,dynamic> get tree=>{'type':'loader','size':size};}
class Icons{static const check_rounded='check',add_rounded='add',sync_rounded='sync';}
class FilledButton extends Widget{FilledButton.tonal({required Map<String,dynamic> style,required VoidCallback? onPressed,required Widget child}):super({'type':'button','style':style,'enabled':onPressed!=null,'child':child.tree});static Map<String,dynamic> styleFrom({required Size minimumSize,required EdgeInsets padding})=>{'minimum':[minimumSize.width,minimumSize.height],'padding':[padding.x,padding.y]};}
enum PluginCatalogItemStatus{install,update,installed}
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
class Interval extends Curve {
  /// Creates an interval curve.
  const Interval(this.begin, this.end, {this.curve = Curves.linear});

  /// The largest value for which this interval is 0.0.
  ///
  /// From t=0.0 to t=[begin], the interval's value is 0.0.
  final double begin;

  /// The smallest value for which this interval is 1.0.
  ///
  /// From t=[end] to t=1.0, the interval's value is 1.0.
  final double end;

  /// The curve to apply between [begin] and [end].
  final Curve curve;

  @override
  double transformInternal(double t) {
    assert(begin >= 0.0);
    assert(begin <= 1.0);
    assert(end >= 0.0);
    assert(end <= 1.0);
    assert(end >= begin);
    t = clampDouble((t - begin) / (end - begin), 0.0, 1.0);
    if (t == 0.0 || t == 1.0) {
      return t;
    }
    return curve.transform(t);
  }

  @override
  String toString() {
    if (curve is! _Linear) {
      return '${objectRuntimeType(this, 'Interval')}($begin\u22EF$end)\u27A9$curve';
    }
    return '${objectRuntimeType(this, 'Interval')}($begin\u22EF$end)';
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
RectCallback? _getClipCallback(
  RenderBox referenceBox,
  bool containedInkWell,
  RectCallback? rectCallback,
) {
  if (rectCallback != null) {
    assert(containedInkWell);
    return rectCallback;
  }
  if (containedInkWell) {
    return () => Offset.zero & referenceBox.size;
  }
  return null;
}
double _getTargetRadius(
  RenderBox referenceBox,
  bool containedInkWell,
  RectCallback? rectCallback,
  Offset position,
) {
  final Size size = rectCallback != null ? rectCallback().size : referenceBox.size;
  final double d1 = size.bottomRight(Offset.zero).distance;
  final double d2 = (size.topRight(Offset.zero) - size.bottomLeft(Offset.zero)).distance;
  return math.max(d1, d2) / 2.0;
}
class InkRipple extends InteractiveInkFeature {
  /// Begin a ripple, centered at [position] relative to [referenceBox].
  ///
  /// The [controller] argument is typically obtained via
  /// `Material.of(context)`.
  ///
  /// If [containedInkWell] is true, then the ripple will be sized to fit
  /// the well rectangle, then clipped to it when drawn. The well
  /// rectangle is the box returned by [rectCallback], if provided, or
  /// otherwise is the bounds of the [referenceBox].
  ///
  /// If [containedInkWell] is false, then [rectCallback] should be null.
  /// The ink ripple is clipped only to the edges of the [Material].
  /// This is the default.
  ///
  /// When the ripple is removed, [onRemoved] will be called.
  InkRipple({
    required MaterialInkController controller,
    required super.referenceBox,
    required Offset position,
    required Color color,
    required TextDirection textDirection,
    bool containedInkWell = false,
    RectCallback? rectCallback,
    BorderRadius? borderRadius,
    super.customBorder,
    double? radius,
    super.onRemoved,
  }) : _position = position,
       _borderRadius = borderRadius ?? BorderRadius.zero,
       _textDirection = textDirection,
       _targetRadius =
           radius ?? _getTargetRadius(referenceBox, containedInkWell, rectCallback, position),
       _clipCallback = _getClipCallback(referenceBox, containedInkWell, rectCallback),
       super(controller: controller, color: color) {
    // Immediately begin fading-in the initial splash.
    _fadeInController = AnimationController(duration: _kFadeInDuration, vsync: controller.vsync)
      ..addListener(controller.markNeedsPaint)
      ..forward();
    _fadeIn = _fadeInController.drive(IntTween(begin: 0, end: color.alpha));

    // Controls the splash radius and its center. Starts upon confirm.
    _radiusController =
        AnimationController(duration: _kUnconfirmedRippleDuration, vsync: controller.vsync)
          ..addListener(controller.markNeedsPaint)
          ..forward();
    // Initial splash diameter is 60% of the target diameter, final
    // diameter is 10dps larger than the target diameter.
    _radius = _radiusController.drive(
      Tween<double>(begin: _targetRadius * 0.30, end: _targetRadius + 5.0).chain(_easeCurveTween),
    );

    // Controls the splash radius and its center. Starts upon confirm however its
    // Interval delays changes until the radius expansion has completed.
    _fadeOutController = AnimationController(duration: _kFadeOutDuration, vsync: controller.vsync)
      ..addListener(controller.markNeedsPaint)
      ..addStatusListener(_handleAlphaStatusChanged);
    _fadeOut = _fadeOutController.drive(
      IntTween(begin: color.alpha, end: 0).chain(_fadeOutIntervalTween),
    );

    controller.addInkFeature(this);
  }

  final Offset _position;
  final BorderRadius _borderRadius;
  final double _targetRadius;
  final RectCallback? _clipCallback;
  final TextDirection _textDirection;

  late Animation<double> _radius;
  late AnimationController _radiusController;

  late Animation<int> _fadeIn;
  late AnimationController _fadeInController;

  late Animation<int> _fadeOut;
  late AnimationController _fadeOutController;

  /// Used to specify this type of ink splash for an [InkWell], [InkResponse],
  /// material [Theme], or [ButtonStyle].
  static const InteractiveInkFeatureFactory splashFactory = _InkRippleFactory();

  static final Animatable<double> _easeCurveTween = CurveTween(curve: Curves.ease);
  static final Animatable<double> _fadeOutIntervalTween = CurveTween(
    curve: const Interval(_kFadeOutIntervalStart, 1.0),
  );

  @override
  void confirm() {
    _radiusController
      ..duration = _kRadiusDuration
      ..forward();
    // This confirm may have been preceded by a cancel.
    _fadeInController.forward();
    _fadeOutController.animateTo(1.0, duration: _kFadeOutDuration);
  }

  @override
  void cancel() {
    _fadeInController.stop();
    // Watch out: setting _fadeOutController's value to 1.0 will
    // trigger a call to _handleAlphaStatusChanged() which will
    // dispose _fadeOutController.
    final double fadeOutValue = 1.0 - _fadeInController.value;
    _fadeOutController.value = fadeOutValue;
    if (fadeOutValue < 1.0) {
      _fadeOutController.animateTo(1.0, duration: _kCancelDuration);
    }
  }

  void _handleAlphaStatusChanged(AnimationStatus status) {
    if (status.isCompleted) {
      dispose();
    }
  }

  @override
  void dispose() {
    _radiusController.dispose();
    _fadeInController.dispose();
    _fadeOutController.dispose();
    super.dispose();
  }

  @override
  void paintFeature(Canvas canvas, Matrix4 transform) {
    final int alpha = _fadeInController.isAnimating ? _fadeIn.value : _fadeOut.value;
    final paint = Paint()..color = color.withAlpha(alpha);
    final Rect? rect = _clipCallback?.call();
    // Splash moves to the center of the reference box.
    final Offset center = Offset.lerp(
      _position,
      rect != null ? rect.center : referenceBox.size.center(Offset.zero),
      Curves.ease.transform(_radiusController.value),
    )!;
    paintInkCircle(
      canvas: canvas,
      transform: transform,
      paint: paint,
      center: center,
      textDirection: _textDirection,
      radius: _radius.value,
      customBorder: customBorder,
      borderRadius: _borderRadius,
      clipCallback: _clipCallback,
    );
  }
}
class _CatalogRuleAction extends StatelessWidget {
  const _CatalogRuleAction({
    required this.status,
    required this.busy,
    required this.onPressed,
  });

  final PluginCatalogItemStatus status;
  final bool busy;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    if (!busy && status == PluginCatalogItemStatus.installed) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(Icons.check_rounded, size: 18, color: colors.onSurfaceVariant),
          const SizedBox(width: 6),
          Text('已安装',
              style: Theme.of(context)
                  .textTheme
                  .labelLarge
                  ?.copyWith(color: colors.onSurfaceVariant)),
        ]),
      );
    }
    final installing = status == PluginCatalogItemStatus.install;
    return FilledButton.tonal(
      style: FilledButton.styleFrom(
        minimumSize: const Size(108, 48),
        padding: const EdgeInsets.symmetric(horizontal: 16),
      ),
      onPressed: busy ? null : onPressed,
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        if (busy)
          const LoadingIndicator(size: 20)
        else
          Icon(installing ? Icons.add_rounded : Icons.sync_rounded, size: 18),
        const SizedBox(width: 6),
        Text(installing ? (busy ? '安装中' : '安装') : (busy ? '更新中' : '更新')),
      ]),
    );
  }
}
const Duration _kUnconfirmedRippleDuration=Duration(seconds:1),_kFadeInDuration=Duration(milliseconds:75),_kRadiusDuration=Duration(milliseconds:225),_kFadeOutDuration=Duration(milliseconds:375),_kCancelDuration=Duration(milliseconds:75);
const double _kFadeOutIntervalStart=225.0/375.0;
void main(List<String> args){
 final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){
  if(c['kind']=='ripple'){
   now=0;reduced=c['reduced'];controllers.clear();
   final ripple=InkRipple(controller:MaterialInkController(),referenceBox:RenderBox(Size((c['size'][0] as num).toDouble(),(c['size'][1] as num).toDouble())),position:Offset((c['position'][0] as num).toDouble(),(c['position'][1] as num).toDouble()),color:Color('#abcdef',c['alpha']),textDirection:TextDirection.ltr,containedInkWell:true);
   final snapshots=[];
   void snapshot(){final canvas=Canvas();ripple.paintFeature(canvas,Matrix4());snapshots.add({'disposed':ripple.removed,'paint':canvas.result,'clocks':[ripple._fadeInController.value,ripple._radiusController.value,ripple._fadeOutController.value],'running':[ripple._fadeInController.isAnimating,ripple._radiusController.isAnimating,ripple._fadeOutController.isAnimating]});}
   snapshot();
   for(final op in c['steps']){
    if(op['kind']=='sample'){now=(op['time'] as num).toDouble();for(final controller in [...controllers]){controller.sample();}}
    else if(op['kind']=='confirm')ripple.confirm();
    else if(op['kind']=='cancel')ripple.cancel();
    else if(op['kind']=='resize')ripple.referenceBox.size=Size((op['size'][0] as num).toDouble(),(op['size'][1] as num).toDouble());
    snapshot();
   }
   results.add({'id':c['id'],'snapshots':snapshots});
  }else{
   final colors=ColorScheme(c['palette']);
   if(c['kind']=='state'){
    final style=Defaults(colors);final states=(c['states'] as List).map((s)=>WidgetState.values.byName(s)).toSet();
    results.add({'id':c['id'],'state':{'background':style.backgroundColor!.resolve(states)!.hex,'foreground':style.foregroundColor!.resolve(states)!.hex,'overlay':style.overlayColor!.resolve(states)?.hex,'elevation':style.elevation!.resolve(states)}});
   }else{
    final action=_CatalogRuleAction(status:PluginCatalogItemStatus.values.byName(c['status']),busy:c['busy'],onPressed:(){}).build(BuildContext(colors));
    results.add({'id':c['id'],'tree':action.tree});
   }
  }
 }
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');
}
