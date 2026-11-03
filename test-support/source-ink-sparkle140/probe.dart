// Explicit controller/widget/color/canvas adapters; unchanged Source blocks follow.
import 'dart:math' as math;
import 'dart:io';
import 'dart:convert';
import 'ui.dart' as ui;
double clampDouble(double v,double a,double b)=>v.clamp(a,b);
String objectRuntimeType(Object o,String fallback)=>fallback;
abstract class Curve{const Curve();double transform(double t)=>t==0||t==1?t:transformInternal(t);double transformInternal(double t);}
class _Linear extends Curve{const _Linear();@override double transformInternal(double t)=>t;}
class Curves{static const linear=_Linear();static const ease=Cubic(0.25,0.1,0.25,1);static const fastOutSlowIn=Cubic(0.4,0,0.2,1);}
class Tolerance{final double time=1e-3;}
abstract class Simulation{final tolerance=Tolerance();double x(double t);double dx(double t);bool isDone(double t);}
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static const zero=Offset(0,0);double get distance=>math.sqrt(dx*dx+dy*dy);Offset operator-(Offset p)=>Offset(dx-p.dx,dy-p.dy);Rect operator&(Size s)=>Rect(dx,dy,s.width,s.height);static Offset? lerp(Offset a,Offset b,double t)=>Offset(a.dx+(b.dx-a.dx)*t,a.dy+(b.dy-a.dy)*t);}
class Size{final double width,height;const Size(this.width,this.height);Offset bottomRight(Offset p)=>Offset(p.dx+width,p.dy+height);Offset topRight(Offset p)=>Offset(p.dx+width,p.dy);Offset bottomLeft(Offset p)=>Offset(p.dx,p.dy+height);Offset center(Offset p)=>Offset(p.dx+width/2,p.dy+height/2);}
class Rect{final double x,y,w,h;Rect(this.x,this.y,this.w,this.h);Size get size=>Size(w,h);Offset get center=>Offset(x+w/2,y+h/2);}
class RenderBox{Size size;RenderBox(this.size);}
typedef RectCallback=Rect Function();
enum TextDirection{ltr,rtl}
class BorderRadius{const BorderRadius();static const zero=BorderRadius();dynamic get topLeft=>null;dynamic get topRight=>null;dynamic get bottomLeft=>null;dynamic get bottomRight=>null;}
class Color{final String rgb;final int alpha;Color(this.rgb,[this.alpha=255]);Color withAlpha(int a)=>Color(rgb,a);Color withOpacity(double v)=>withAlpha((v*255).round());int get red=>int.parse(rgb.substring(1,3),radix:16);int get green=>int.parse(rgb.substring(3,5),radix:16);int get blue=>int.parse(rgb.substring(5,7),radix:16);String get hex=>rgb+alpha.toRadixString(16).padLeft(2,'0');}
class Paint{late Color color;ui.FragmentShader? shader;}
class Canvas{Map<String,dynamic>? result;List<double>? uniforms;void save(){}void restore(){}void translate(double x,double y){}void transform(List<double> m){}void clipPath(dynamic p){}void clipRRect(dynamic p){}void clipRect(Rect r){}void drawRect(Rect r,Paint p){uniforms=p.shader!.values.toList();}void drawPaint(Paint p){uniforms=p.shader!.values.toList();}}
class Matrix4{final storage=<double>[];}
class MatrixUtils{static Offset? getAsTranslation(Matrix4 m)=>Offset.zero;}
class RRect{static RRect fromRectAndCorners(Rect r,{required dynamic topLeft,required dynamic topRight,required dynamic bottomLeft,required dynamic bottomRight})=>RRect();}
class AnimationStatus{final bool isCompleted;const AnimationStatus(this.isCompleted);}
double now=0;bool reduced=false;final controllers=<AnimationController>[];
abstract class Animation<T>{T get value;}
abstract class Animatable<T>{T transform(double t);Animatable<T> chain(Animatable<double> parent)=>_Chain<T>(this,parent);Animation<T> animate(Animation<double> parent)=>Driven<T>(parent,this);}
class _Chain<T> extends Animatable<T>{final Animatable<T> child;final Animatable<double> parent;_Chain(this.child,this.parent);@override T transform(double t)=>child.transform(parent.transform(t));}
class Tween<T> extends Animatable<T>{final T begin,end;Tween({required this.begin,required this.end});@override T transform(double t)=>t==0?begin:t==1?end:((begin as dynamic)+((end as dynamic)-(begin as dynamic))*t) as T;}
class IntTween extends Animatable<int>{final int begin,end;IntTween({required this.begin,required this.end});@override int transform(double t)=>(begin+(end-begin)*t).round();}
class CurveTween extends Animatable<double>{final Curve curve;CurveTween({required this.curve});@override double transform(double t)=>curve.transform(t);}
class Driven<T> extends Animation<T>{final Animation<double> parent;final Animatable<T> tween;Driven(this.parent,this.tween);@override T get value=>tween.transform(parent.value);}
class AnimationController extends Animation<double>{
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

class ShapeBorder{dynamic getOuterPath(Rect rect,{TextDirection? textDirection})=>null;}
class Vector2{final double x,y;Vector2.array(List<double> p):x=p[0],y=p[1];Vector2 operator+(Vector2 p)=>Vector2.array([x+p.x,y+p.y]);Vector2 operator-(Vector2 p)=>Vector2.array([x-p.x,y-p.y]);Vector2 operator*(double t)=>Vector2.array([x*t,y*t]);}
class ConstantTween<T> extends Animatable<T>{final T value;ConstantTween(this.value);@override T transform(double t)=>value;}
class _InkSparkleFactory extends InteractiveInkFeatureFactory{const _InkSparkleFactory();const _InkSparkleFactory.constantTurbulenceSeed();static const constantSeed=1337.0;static ui.FragmentProgram? _program;static void initializeShader(){} }
class InkSparkle extends InteractiveInkFeature {
  /// Begin a sparkly ripple effect, centered at [position] relative to
  /// [referenceBox].
  ///
  /// The [color] defines the color of the splash itself. The sparkles are
  /// always white.
  ///
  /// The [controller] argument is typically obtained via
  /// `Material.of(context)`.
  ///
  /// [textDirection] is used by [customBorder] if it is non-null. This allows
  /// the [customBorder]'s path to be properly defined if it was the path was
  /// expressed in terms of "start" and "end" instead of
  /// "left" and "right".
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
  /// Clipping can happen in 3 different ways:
  ///  1. If [customBorder] is provided, it is used to determine the path for
  ///     clipping.
  ///  2. If [customBorder] is null, and [borderRadius] is provided, then the
  ///     canvas is clipped by an [RRect] created from [borderRadius].
  ///  3. If [borderRadius] is the default [BorderRadius.zero], then the canvas
  ///     is clipped with [rectCallback].
  /// When the ripple is removed, [onRemoved] will be called.
  ///
  /// [turbulenceSeed] can be passed if a non random seed should be used for
  /// the turbulence and sparkles. By default, the seed is a random number
  /// between 0.0 and 1000.0.
  ///
  /// Turbulence is an input to the shader and helps to provides a more natural,
  ///  non-circular, "splash" effect.
  ///
  /// Sparkle randomization is also driven by the [turbulenceSeed]. Sparkles are
  /// identified in the shader as "noise", and the sparkles are derived from
  /// pseudorandom triangular noise.
  InkSparkle({
    required super.controller,
    required super.referenceBox,
    required super.color,
    required Offset position,
    required TextDirection textDirection,
    bool containedInkWell = true,
    RectCallback? rectCallback,
    BorderRadius? borderRadius,
    super.customBorder,
    double? radius,
    super.onRemoved,
    double? turbulenceSeed,
  }) : assert(containedInkWell || rectCallback == null),
       _color = color,
       _position = position,
       _borderRadius = borderRadius ?? BorderRadius.zero,
       _textDirection = textDirection,
       _targetRadius =
           (radius ?? _getTargetRadius(referenceBox, containedInkWell, rectCallback, position)) *
           _targetRadiusMultiplier,
       _clipCallback = _getClipCallback(referenceBox, containedInkWell, rectCallback) {
    // InkSparkle will not be painted until the async compilation completes.
    _InkSparkleFactory.initializeShader();
    controller.addInkFeature(this);

    // Immediately begin animating the ink.
    _animationController =
        AnimationController(duration: _animationDuration, vsync: controller.vsync)
          ..addListener(controller.markNeedsPaint)
          ..addStatusListener(_handleStatusChanged)
          ..forward();

    _radiusScale = TweenSequence<double>(<TweenSequenceItem<double>>[
      TweenSequenceItem<double>(tween: CurveTween(curve: Curves.fastOutSlowIn), weight: 75),
      TweenSequenceItem<double>(tween: ConstantTween<double>(1.0), weight: 25),
    ]).animate(_animationController);

    // Functionally equivalent to Android 12's SkSL:
    //`return mix(u_touch, u_resolution, saturate(in_radius_scale * 2.0))`
    final centerTween = Tween<Vector2>(
      begin: Vector2.array(<double>[_position.dx, _position.dy]),
      end: Vector2.array(<double>[referenceBox.size.width / 2, referenceBox.size.height / 2]),
    );
    final Animation<double> centerProgress = TweenSequence<double>(<TweenSequenceItem<double>>[
      TweenSequenceItem<double>(tween: Tween<double>(begin: 0.0, end: 1.0), weight: 50),
      TweenSequenceItem<double>(tween: ConstantTween<double>(1.0), weight: 50),
    ]).animate(_radiusScale);
    _center = centerTween.animate(centerProgress);

    _alpha = TweenSequence<double>(<TweenSequenceItem<double>>[
      TweenSequenceItem<double>(tween: Tween<double>(begin: 0.0, end: 1.0), weight: 13),
      TweenSequenceItem<double>(tween: ConstantTween<double>(1.0), weight: 27),
      TweenSequenceItem<double>(tween: Tween<double>(begin: 1.0, end: 0.0), weight: 60),
    ]).animate(_animationController);

    _sparkleAlpha = TweenSequence<double>(<TweenSequenceItem<double>>[
      TweenSequenceItem<double>(tween: Tween<double>(begin: 0.0, end: 1.0), weight: 13),
      TweenSequenceItem<double>(tween: ConstantTween<double>(1.0), weight: 27),
      TweenSequenceItem<double>(tween: Tween<double>(begin: 1.0, end: 0.0), weight: 50),
    ]).animate(_animationController);

    // Creates an element of randomness so that ink emanating from the same
    // pixel have slightly different rings and sparkles.
    assert(() {
      // In tests, randomness can cause flakes. So if a seed has not
      // already been specified (i.e. for the purpose of the test), set it to
      // the constant turbulence seed.
      turbulenceSeed ??= _InkSparkleFactory.constantSeed;
      return true;
    }());
    _turbulenceSeed = turbulenceSeed ?? math.Random().nextDouble() * 1000.0;
  }

  void _handleStatusChanged(AnimationStatus status) {
    if (status.isCompleted) {
      dispose();
    }
  }

  static const Duration _animationDuration = Duration(milliseconds: 617);
  static const double _targetRadiusMultiplier = 2.3;
  static const double _rotateRight = math.pi * 0.0078125;
  static const double _rotateLeft = -_rotateRight;
  static const double _noiseDensity = 2.1;

  late AnimationController _animationController;

  // The Android 12 version has these values calculated in the GLSL. They are
  // constant for every pixel in the animation, so the Flutter implementation
  // computes these animation values in software in order to simplify the shader
  // implementation and provide better performance on most devices.
  late Animation<Vector2> _center;
  late Animation<double> _radiusScale;
  late Animation<double> _alpha;
  late Animation<double> _sparkleAlpha;

  late double _turbulenceSeed;

  final Color _color;
  final Offset _position;
  final BorderRadius _borderRadius;
  final double _targetRadius;
  final RectCallback? _clipCallback;
  final TextDirection _textDirection;

  late final ui.FragmentShader _fragmentShader;
  bool _fragmentShaderInitialized = false;

  /// Used to specify this type of ink splash for an [InkWell], [InkResponse],
  /// material [Theme], or [ButtonStyle].
  ///
  /// Since no `turbulenceSeed` is passed, the effect will be random for
  /// subsequent presses in the same position.
  static const InteractiveInkFeatureFactory splashFactory = _InkSparkleFactory();

  /// Used to specify this type of ink splash for an [InkWell], [InkResponse],
  /// material [Theme], or [ButtonStyle].
  ///
  /// Since a `turbulenceSeed` is passed, the effect will not be random for
  /// subsequent presses in the same position. This can be used for testing.
  static const InteractiveInkFeatureFactory constantTurbulenceSeedSplashFactory =
      _InkSparkleFactory.constantTurbulenceSeed();

  @override
  void dispose() {
    _animationController.stop();
    _animationController.dispose();
    if (_fragmentShaderInitialized) {
      _fragmentShader.dispose();
    }
    super.dispose();
  }

  @override
  void paintFeature(Canvas canvas, Matrix4 transform) {
    assert(_animationController.isAnimating);

    // InkSparkle can only paint if its shader has been compiled.
    if (_InkSparkleFactory._program == null) {
      // Skipping paintFeature because the shader it relies on is not ready to
      // be used. InkSparkleFactory.initializeShader must complete
      // before InkSparkle can paint.
      return;
    }

    if (!_fragmentShaderInitialized) {
      _fragmentShader = _InkSparkleFactory._program!.fragmentShader();
      _fragmentShaderInitialized = true;
    }

    canvas.save();
    _transformCanvas(canvas: canvas, transform: transform);
    if (_clipCallback != null) {
      _clipCanvas(
        canvas: canvas,
        clipCallback: _clipCallback,
        textDirection: _textDirection,
        customBorder: customBorder,
        borderRadius: _borderRadius,
      );
    }

    _updateFragmentShader();

    final paint = Paint()..shader = _fragmentShader;
    if (_clipCallback != null) {
      canvas.drawRect(_clipCallback(), paint);
    } else {
      canvas.drawPaint(paint);
    }
    canvas.restore();
  }

  double get _width => referenceBox.size.width;
  double get _height => referenceBox.size.height;

  /// All double values for uniforms come from the Android 12 ripple
  /// implementation from the following files:
  /// - https://cs.android.com/android/platform/superproject/+/main:frameworks/base/graphics/java/android/graphics/drawable/RippleShader.java
  /// - https://cs.android.com/android/platform/superproject/+/main:frameworks/base/graphics/java/android/graphics/drawable/RippleDrawable.java
  /// - https://cs.android.com/android/platform/superproject/+/main:frameworks/base/graphics/java/android/graphics/drawable/RippleAnimationSession.java
  void _updateFragmentShader() {
    const turbulenceScale = 1.5;
    final double turbulencePhase = _turbulenceSeed + _radiusScale.value;
    final noisePhase = turbulencePhase;
    final double rotation1 = turbulencePhase * _rotateRight + 1.7 * math.pi;
    final double rotation2 = turbulencePhase * _rotateLeft + 2.0 * math.pi;
    final double rotation3 = turbulencePhase * _rotateRight + 2.75 * math.pi;

    _fragmentShader
      // uColor
      ..setFloat(0, _color.red / 255.0)
      ..setFloat(1, _color.green / 255.0)
      ..setFloat(2, _color.blue / 255.0)
      ..setFloat(3, _color.alpha / 255.0)
      // Composite 1 (u_alpha, u_sparkle_alpha, u_blur, u_radius_scale)
      ..setFloat(4, _alpha.value)
      ..setFloat(5, _sparkleAlpha.value)
      ..setFloat(6, 1.0)
      ..setFloat(7, _radiusScale.value)
      // uCenter
      ..setFloat(8, _center.value.x)
      ..setFloat(9, _center.value.y)
      // uMaxRadius
      ..setFloat(10, _targetRadius)
      // uResolutionScale
      ..setFloat(11, 1.0 / _width)
      ..setFloat(12, 1.0 / _height)
      // uNoiseScale
      ..setFloat(13, _noiseDensity / _width)
      ..setFloat(14, _noiseDensity / _height)
      // uNoisePhase
      ..setFloat(15, noisePhase / 1000.0)
      // uCircle1
      ..setFloat(
        16,
        turbulenceScale * 0.5 + (turbulencePhase * 0.01 * math.cos(turbulenceScale * 0.55)),
      )
      ..setFloat(
        17,
        turbulenceScale * 0.5 + (turbulencePhase * 0.01 * math.sin(turbulenceScale * 0.55)),
      )
      // uCircle2
      ..setFloat(
        18,
        turbulenceScale * 0.2 + (turbulencePhase * -0.0066 * math.cos(turbulenceScale * 0.45)),
      )
      ..setFloat(
        19,
        turbulenceScale * 0.2 + (turbulencePhase * -0.0066 * math.sin(turbulenceScale * 0.45)),
      )
      // uCircle3
      ..setFloat(
        20,
        turbulenceScale + (turbulencePhase * -0.0066 * math.cos(turbulenceScale * 0.35)),
      )
      ..setFloat(
        21,
        turbulenceScale + (turbulencePhase * -0.0066 * math.sin(turbulenceScale * 0.35)),
      )
      // uRotation1
      ..setFloat(22, math.cos(rotation1))
      ..setFloat(23, math.sin(rotation1))
      // uRotation2
      ..setFloat(24, math.cos(rotation2))
      ..setFloat(25, math.sin(rotation2))
      // uRotation3
      ..setFloat(26, math.cos(rotation3))
      ..setFloat(27, math.sin(rotation3));
  }

  /// Transforms the canvas for an ink feature to be painted on the [canvas].
  ///
  /// This should be called before painting ink features that do not use
  /// [paintInkCircle].
  ///
  /// The [transform] argument is the [Matrix4] transform that typically
  /// shifts the coordinate space of the canvas to the space in which
  /// the ink feature is to be painted.
  ///
  /// For examples on how the function is used, see [InkSparkle] and [paintInkCircle].
  void _transformCanvas({required Canvas canvas, required Matrix4 transform}) {
    final Offset? originOffset = MatrixUtils.getAsTranslation(transform);
    if (originOffset == null) {
      canvas.transform(transform.storage);
    } else {
      canvas.translate(originOffset.dx, originOffset.dy);
    }
  }

  /// Clips the canvas for an ink feature to be painted on the [canvas].
  ///
  /// This should be called before painting ink features with [paintFeature]
  /// that do not use [paintInkCircle].
  ///
  /// The [clipCallback] is the callback used to obtain the [Rect] used for clipping
  /// the ink effect.
  ///
  /// If [clipCallback] is null, no clipping is performed on the ink circle.
  ///
  /// The [textDirection] is used by [customBorder] if it is non-null. This
  /// allows the [customBorder]'s path to be properly defined if the path was
  /// expressed in terms of "start" and "end" instead of "left" and "right".
  ///
  /// For examples on how the function is used, see [InkSparkle].
  void _clipCanvas({
    required Canvas canvas,
    required RectCallback clipCallback,
    TextDirection? textDirection,
    ShapeBorder? customBorder,
    BorderRadius borderRadius = BorderRadius.zero,
  }) {
    final Rect rect = clipCallback();
    if (customBorder != null) {
      canvas.clipPath(customBorder.getOuterPath(rect, textDirection: textDirection));
    } else if (borderRadius != BorderRadius.zero) {
      canvas.clipRRect(
        RRect.fromRectAndCorners(
          rect,
          topLeft: borderRadius.topLeft,
          topRight: borderRadius.topRight,
          bottomLeft: borderRadius.bottomLeft,
          bottomRight: borderRadius.bottomRight,
        ),
      );
    } else {
      canvas.clipRect(rect);
    }
  }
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
class TweenSequence<T> extends Animatable<T> {
  /// Construct a TweenSequence.
  ///
  /// The [items] parameter must be a list of one or more [TweenSequenceItem]s.
  ///
  /// There's a small cost associated with building a [TweenSequence] so it's
  /// best to reuse one, rather than rebuilding it on every frame, when that's
  /// possible.
  TweenSequence(List<TweenSequenceItem<T>> items) : assert(items.isNotEmpty) {
    _items.addAll(items);

    var totalWeight = 0.0;
    for (final TweenSequenceItem<T> item in _items) {
      totalWeight += item.weight;
    }
    assert(totalWeight > 0.0);

    var start = 0.0;
    for (var i = 0; i < _items.length; i += 1) {
      final double end = i == _items.length - 1 ? 1.0 : start + _items[i].weight / totalWeight;
      _intervals.add(_Interval(start, end));
      start = end;
    }
  }

  final List<TweenSequenceItem<T>> _items = <TweenSequenceItem<T>>[];
  final List<_Interval> _intervals = <_Interval>[];

  T _evaluateAt(double t, int index) {
    final TweenSequenceItem<T> element = _items[index];
    final double tInterval = _intervals[index].value(t);
    return element.tween.transform(tInterval);
  }

  @override
  T transform(double t) {
    assert(t >= 0.0 && t <= 1.0);
    if (t == 1.0) {
      return _evaluateAt(t, _items.length - 1);
    }
    for (var index = 0; index < _items.length; index++) {
      if (_intervals[index].contains(t)) {
        return _evaluateAt(t, index);
      }
    }
    // Should be unreachable.
    throw StateError('TweenSequence.evaluate() could not find an interval for $t');
  }

  @override
  String toString() => 'TweenSequence(${_items.length} items)';
}
class TweenSequenceItem<T> {
  /// Construct a TweenSequenceItem.
  ///
  /// The [weight] must be greater than 0.0.
  const TweenSequenceItem({required this.tween, required this.weight}) : assert(weight > 0.0);

  /// Defines the value of the [TweenSequence] for the interval within the
  /// animation's duration indicated by [weight] and this item's position
  /// in the list of items.
  ///
  /// {@tool snippet}
  ///
  /// The value of this item can be "curved" by chaining it to a [CurveTween].
  /// For example to create a tween that eases from 0.0 to 10.0:
  ///
  /// ```dart
  /// Tween<double>(begin: 0.0, end: 10.0)
  ///   .chain(CurveTween(curve: Curves.ease))
  /// ```
  /// {@end-tool}
  final Animatable<T> tween;

  /// An arbitrary value that indicates the relative percentage of a
  /// [TweenSequence] animation's duration when [tween] will be used.
  ///
  /// The percentage for an individual item is the item's weight divided by the
  /// sum of all of the items' weights.
  final double weight;
}
class _Interval {
  const _Interval(this.start, this.end) : assert(end > start);

  final double start;
  final double end;

  bool contains(double t) => t >= start && t < end;

  double value(double t) => (t - start) / (end - start);

  @override
  String toString() => '<$start, $end>';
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
void main(List<String> args){
 final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){now=0;controllers.clear();reduced=c['reduced'];_InkSparkleFactory._program=c['shaderReady']?ui.FragmentProgram():null;
  final color=c['color'] as String;
  final ink=InkSparkle(controller:MaterialInkController(),referenceBox:RenderBox(Size((c['size'][0] as num).toDouble(),(c['size'][1] as num).toDouble())),position:Offset((c['position'][0] as num).toDouble(),(c['position'][1] as num).toDouble()),color:Color(color.substring(0,7),int.parse(color.substring(7),radix:16)),textDirection:TextDirection.ltr,turbulenceSeed:(c['seed'] as num).toDouble());
  final snapshots=[];
  void snapshot(){final canvas=Canvas();if(!ink.removed)ink.paintFeature(canvas,Matrix4());snapshots.add({'disposed':ink.removed,'value':ink._animationController.value,'running':ink._animationController.isAnimating,'uniforms':canvas.uniforms});}
  snapshot();for(final op in c['steps']){
   if(op['kind']=='sample'){now=(op['time'] as num).toDouble();for(final controller in [...controllers]){controller.sample();}}
   else if(op['kind']=='confirm')ink.confirm();else if(op['kind']=='cancel')ink.cancel();
   else if(op['kind']=='ready')_InkSparkleFactory._program=ui.FragmentProgram();
   else if(op['kind']=='resize')ink.referenceBox.size=Size((op['size'][0] as num).toDouble(),(op['size'][1] as num).toDouble());
   else if(op['kind']=='color')ink.color=Color(op['color']);
   snapshot();
  }results.add({'id':c['id'],'snapshots':snapshots});
 }
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');
}
