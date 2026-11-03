// Explicit widget/target/color/tween/controller lifecycle adapters; source blocks follow.
import 'dart:io';import 'dart:convert';import 'ui.dart' as ui;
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
 factory Color.fromARGB(int a,int r,int g,int b)=>Color.from(alpha:(a&255)/255,red:(r&255)/255,green:(g&255)/255,blue:(b&255)/255);
 int get value=>toARGB32();int get red=>(0x00ff0000 & value)>>16;int get green=>(0x0000ff00 & value)>>8;int get blue=>(0x000000ff & value)>>0;
bool operator ==(Object other) {
    if (identical(this, other)) {
      return true;
    }
    if (other.runtimeType != runtimeType) {
      return false;
    }
    return other is Color &&
        other.a == a &&
        other.r == r &&
        other.g == g &&
        other.b == b &&
        other.colorSpace == colorSpace;
  }
Color withAlpha(int a) {
    return Color.fromARGB(a, red, green, blue);
  }
Color withOpacity(double opacity) {
    assert(opacity >= 0.0 && opacity <= 1.0);
    return withAlpha((255.0 * opacity).round());
  }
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
// Explicit construction/constant-or-unused branch adapters. Unchanged source methods follow.
class FontWeight{final int value;const FontWeight(this.value);static FontWeight? lerp(FontWeight? a,FontWeight? b,double t){if(a==b)return a;throw UnsupportedError('nonconstant font weight');}}
class Paint{dynamic color;}
class DiagnosticsNode{}enum DiagnosticsTreeStyle{singleLine}class ErrorSpacer extends DiagnosticsNode{}class ErrorSummary extends DiagnosticsNode{ErrorSummary(String s);}class ErrorDescription extends DiagnosticsNode{ErrorDescription(String s);}class ErrorHint extends DiagnosticsNode{ErrorHint(String s);}class FlutterError{static Object fromParts(List<DiagnosticsNode> p)=>UnsupportedError('diagnostics-only assertion');}
const _kDefaultDebugLabel='unknown';dynamic lerpFontVariations(dynamic a,dynamic b,double t){if(a==null&&b==null)return null;throw UnsupportedError('variable fonts');}
bool listEquals<T>(dynamic a,dynamic b){if(a==null||b==null)return a==b;if(a.length!=b.length)return false;for(var i=0;i<a.length;i++)if(a[i]!=b[i])return false;return true;}
class TextStyle{final bool inherit;final dynamic color;final dynamic backgroundColor;final dynamic fontSize;final dynamic fontWeight;final dynamic fontStyle;final dynamic letterSpacing;final dynamic wordSpacing;final dynamic textBaseline;final dynamic height;final dynamic leadingDistribution;final dynamic locale;final dynamic foreground;final dynamic background;final dynamic shadows;final dynamic fontFeatures;final dynamic fontVariations;final dynamic decoration;final dynamic decorationColor;final dynamic decorationStyle;final dynamic decorationThickness;final dynamic debugLabel;final dynamic overflow;final String? _fontFamily,_package;final List<String>? _fontFamilyFallback;
 TextStyle({this.inherit=true,this.color,this.backgroundColor,this.fontSize,this.fontWeight,this.fontStyle,this.letterSpacing,this.wordSpacing,this.textBaseline,this.height,this.leadingDistribution,this.locale,this.foreground,this.background,this.shadows,this.fontFeatures,this.fontVariations,this.decoration,this.decorationColor,this.decorationStyle,this.decorationThickness,this.debugLabel,this.overflow,String? fontFamily,List<String>? fontFamilyFallback,String? package}):_fontFamily=fontFamily,_fontFamilyFallback=fontFamilyFallback,_package=package;
 String? get fontFamily=>_fontFamily;List<String>? get fontFamilyFallback=>_fontFamilyFallback;
 DiagnosticsNode toDiagnosticsNode({String? name,DiagnosticsTreeStyle? style})=>DiagnosticsNode();
 Map<String,dynamic> get raw=>{'fontFamily':fontFamily,'color':(color as Color).rgba,'fontSize':fontSize,'height':height,'letterSpacing':letterSpacing};Map<String,dynamic> get palette=>{'color':(color as Color).hex};
bool operator ==(Object other) {
    if (identical(this, other)) {
      return true;
    }
    if (other.runtimeType != runtimeType) {
      return false;
    }
    return other is TextStyle &&
        other.inherit == inherit &&
        other.color == color &&
        other.backgroundColor == backgroundColor &&
        other.fontSize == fontSize &&
        other.fontWeight == fontWeight &&
        other.fontStyle == fontStyle &&
        other.letterSpacing == letterSpacing &&
        other.wordSpacing == wordSpacing &&
        other.textBaseline == textBaseline &&
        other.height == height &&
        other.leadingDistribution == leadingDistribution &&
        other.locale == locale &&
        other.foreground == foreground &&
        other.background == background &&
        listEquals(other.shadows, shadows) &&
        listEquals(other.fontFeatures, fontFeatures) &&
        listEquals(other.fontVariations, fontVariations) &&
        other.decoration == decoration &&
        other.decorationColor == decorationColor &&
        other.decorationStyle == decorationStyle &&
        other.decorationThickness == decorationThickness &&
        other.fontFamily == fontFamily &&
        listEquals(other.fontFamilyFallback, fontFamilyFallback) &&
        other._package == _package &&
        other.overflow == overflow;
  }
static TextStyle? lerp(TextStyle? a, TextStyle? b, double t) {
    if (identical(a, b)) {
      return a;
    }
    String? lerpDebugLabel;
    assert(() {
      lerpDebugLabel =
          'lerp(${a?.debugLabel ?? _kDefaultDebugLabel} ⎯${t.toStringAsFixed(1)}→ ${b?.debugLabel ?? _kDefaultDebugLabel})';
      return true;
    }());

    if (a == null) {
      return TextStyle(
        inherit: b!.inherit,
        color: Color.lerp(null, b.color, t),
        backgroundColor: Color.lerp(null, b.backgroundColor, t),
        fontSize: t < 0.5 ? null : b.fontSize,
        fontWeight: FontWeight.lerp(null, b.fontWeight, t),
        fontStyle: t < 0.5 ? null : b.fontStyle,
        letterSpacing: t < 0.5 ? null : b.letterSpacing,
        wordSpacing: t < 0.5 ? null : b.wordSpacing,
        textBaseline: t < 0.5 ? null : b.textBaseline,
        height: t < 0.5 ? null : b.height,
        leadingDistribution: t < 0.5 ? null : b.leadingDistribution,
        locale: t < 0.5 ? null : b.locale,
        foreground: t < 0.5 ? null : b.foreground,
        background: t < 0.5 ? null : b.background,
        shadows: t < 0.5 ? null : b.shadows,
        fontFeatures: t < 0.5 ? null : b.fontFeatures,
        fontVariations: lerpFontVariations(null, b.fontVariations, t),
        decoration: t < 0.5 ? null : b.decoration,
        decorationColor: Color.lerp(null, b.decorationColor, t),
        decorationStyle: t < 0.5 ? null : b.decorationStyle,
        decorationThickness: t < 0.5 ? null : b.decorationThickness,
        debugLabel: lerpDebugLabel,
        fontFamily: t < 0.5 ? null : b._fontFamily,
        fontFamilyFallback: t < 0.5 ? null : b._fontFamilyFallback,
        package: t < 0.5 ? null : b._package,
        overflow: t < 0.5 ? null : b.overflow,
      );
    }

    if (b == null) {
      return TextStyle(
        inherit: a.inherit,
        color: Color.lerp(a.color, null, t),
        backgroundColor: Color.lerp(null, a.backgroundColor, t),
        fontSize: t < 0.5 ? a.fontSize : null,
        fontWeight: FontWeight.lerp(a.fontWeight, null, t),
        fontStyle: t < 0.5 ? a.fontStyle : null,
        letterSpacing: t < 0.5 ? a.letterSpacing : null,
        wordSpacing: t < 0.5 ? a.wordSpacing : null,
        textBaseline: t < 0.5 ? a.textBaseline : null,
        height: t < 0.5 ? a.height : null,
        leadingDistribution: t < 0.5 ? a.leadingDistribution : null,
        locale: t < 0.5 ? a.locale : null,
        foreground: t < 0.5 ? a.foreground : null,
        background: t < 0.5 ? a.background : null,
        shadows: t < 0.5 ? a.shadows : null,
        fontFeatures: t < 0.5 ? a.fontFeatures : null,
        fontVariations: lerpFontVariations(a.fontVariations, null, t),
        decoration: t < 0.5 ? a.decoration : null,
        decorationColor: Color.lerp(a.decorationColor, null, t),
        decorationStyle: t < 0.5 ? a.decorationStyle : null,
        decorationThickness: t < 0.5 ? a.decorationThickness : null,
        debugLabel: lerpDebugLabel,
        fontFamily: t < 0.5 ? a._fontFamily : null,
        fontFamilyFallback: t < 0.5 ? a._fontFamilyFallback : null,
        package: t < 0.5 ? a._package : null,
        overflow: t < 0.5 ? a.overflow : null,
      );
    }

    assert(() {
      if (a.inherit == b.inherit) {
        return true;
      }

      final nullFields = <String>[
        if (a.foreground == null && b.foreground == null && a.color == null && b.color == null)
          'color',
        if (a.background == null &&
            b.background == null &&
            a.backgroundColor == null &&
            b.backgroundColor == null)
          'backgroundColor',
        if (a.fontSize == null && b.fontSize == null) 'fontSize',
        if (a.letterSpacing == null && b.letterSpacing == null) 'letterSpacing',
        if (a.wordSpacing == null && b.wordSpacing == null) 'wordSpacing',
        if (a.height == null && b.height == null) 'height',
        if (a.decorationColor == null && b.decorationColor == null) 'decorationColor',
        if (a.decorationThickness == null && b.decorationThickness == null) 'decorationThickness',
      ];
      if (nullFields.isEmpty) {
        return true;
      }

      throw FlutterError.fromParts(<DiagnosticsNode>[
        ErrorSummary('Failed to interpolate TextStyles with different inherit values.'),
        ErrorSpacer(),
        ErrorDescription('The TextStyles being interpolated were:'),
        a.toDiagnosticsNode(name: 'from', style: DiagnosticsTreeStyle.singleLine),
        b.toDiagnosticsNode(name: 'to', style: DiagnosticsTreeStyle.singleLine),
        ErrorDescription(
          'The following fields are unspecified in both TextStyles:\n'
          '${nullFields.map((String name) => '"$name"').join(', ')}.\n'
          'When "inherit" changes during the transition, these fields may '
          'observe abrupt value changes as a result, causing "jump"s in the '
          'transition.',
        ),
        ErrorSpacer(),
        ErrorHint(
          'In general, TextStyle.lerp only works well when both TextStyles have '
          'the same "inherit" value, and specify the same fields.',
        ),
        ErrorHint(
          'If the TextStyles were directly created by you, consider bringing '
          'them to parity to ensure a smooth transition.',
        ),
        ErrorSpacer(),
        ErrorHint(
          'If one of the TextStyles being lerped is significantly more elaborate '
          'than the other, and has "inherited" set to false, it is often because '
          'it is merged with another TextStyle before being lerped. Comparing '
          'the "debugLabel"s of the two TextStyles may help identify if that was '
          'the case.',
        ),
        ErrorHint(
          'For example, you may see this error message when trying to lerp '
          'between "ThemeData()" and "Theme.of(context)". This is because '
          'TextStyles from "Theme.of(context)" are merged with TextStyles from '
          'another theme and thus are more elaborate than the TextStyles from '
          '"ThemeData()" (which is reflected in their "debugLabel"s -- '
          'TextStyles from "Theme.of(context)" should have labels in the form of '
          '"(<A TextStyle>).merge(<Another TextStyle>)"). It is recommended to '
          'only lerp ThemeData with matching TextStyles.',
        ),
      ]);
    }());

    return TextStyle(
      inherit: t < 0.5 ? a.inherit : b.inherit,
      color: a.foreground == null && b.foreground == null ? Color.lerp(a.color, b.color, t) : null,
      backgroundColor: a.background == null && b.background == null
          ? Color.lerp(a.backgroundColor, b.backgroundColor, t)
          : null,
      fontSize: ui.lerpDouble(a.fontSize ?? b.fontSize, b.fontSize ?? a.fontSize, t),
      fontWeight: FontWeight.lerp(a.fontWeight, b.fontWeight, t),
      fontStyle: t < 0.5 ? a.fontStyle : b.fontStyle,
      letterSpacing: ui.lerpDouble(
        a.letterSpacing ?? b.letterSpacing,
        b.letterSpacing ?? a.letterSpacing,
        t,
      ),
      wordSpacing: ui.lerpDouble(a.wordSpacing ?? b.wordSpacing, b.wordSpacing ?? a.wordSpacing, t),
      textBaseline: t < 0.5 ? a.textBaseline : b.textBaseline,
      height: ui.lerpDouble(a.height ?? b.height, b.height ?? a.height, t),
      leadingDistribution: t < 0.5 ? a.leadingDistribution : b.leadingDistribution,
      locale: t < 0.5 ? a.locale : b.locale,
      foreground: (a.foreground != null || b.foreground != null)
          ? t < 0.5
                ? a.foreground ?? (Paint()..color = a.color!)
                : b.foreground ?? (Paint()..color = b.color!)
          : null,
      background: (a.background != null || b.background != null)
          ? t < 0.5
                ? a.background ?? (Paint()..color = a.backgroundColor!)
                : b.background ?? (Paint()..color = b.backgroundColor!)
          : null,
      shadows: ui.Shadow.lerpList(a.shadows, b.shadows, t),
      fontFeatures: t < 0.5 ? a.fontFeatures : b.fontFeatures,
      fontVariations: lerpFontVariations(a.fontVariations, b.fontVariations, t),
      decoration: t < 0.5 ? a.decoration : b.decoration,
      decorationColor: Color.lerp(a.decorationColor, b.decorationColor, t),
      decorationStyle: t < 0.5 ? a.decorationStyle : b.decorationStyle,
      decorationThickness: ui.lerpDouble(
        a.decorationThickness ?? b.decorationThickness,
        b.decorationThickness ?? a.decorationThickness,
        t,
      ),
      debugLabel: lerpDebugLabel,
      fontFamily: t < 0.5 ? a._fontFamily : b._fontFamily,
      fontFamilyFallback: t < 0.5 ? a._fontFamilyFallback : b._fontFamilyFallback,
      package: t < 0.5 ? a._package : b._package,
      overflow: t < 0.5 ? a.overflow : b.overflow,
    );
  }
}
TextStyle labelStyle(bool system,Color color)=>TextStyle(fontFamily:system?'system':'MI_Sans_Regular',fontSize:14.0,height:20/14,letterSpacing:0.1,fontWeight:const FontWeight(500),color:color);

class Target{final ColorScheme scheme;final Color background;final bool fontToken;final String identity;Target(this.scheme,this.background,this.fontToken,this.identity,[this._label]);final TextStyle? _label;TextStyle get label=>_label??labelStyle(fontToken,scheme.onSurface!);
 factory Target.json(Map<String,dynamic> v)=>Target(ColorScheme(brightness:v['dark']?Brightness.dark:Brightness.light,primary:Color.hex(v['scheme']['primary']),onPrimary:Color.hex(v['scheme']['onPrimary']),primaryContainer:Color.hex(v['scheme']['primaryContainer']),onPrimaryContainer:Color.hex(v['scheme']['onPrimaryContainer']),primaryFixed:Color.hex(v['scheme']['primaryFixed']),primaryFixedDim:Color.hex(v['scheme']['primaryFixedDim']),onPrimaryFixed:Color.hex(v['scheme']['onPrimaryFixed']),onPrimaryFixedVariant:Color.hex(v['scheme']['onPrimaryFixedVariant']),secondary:Color.hex(v['scheme']['secondary']),onSecondary:Color.hex(v['scheme']['onSecondary']),secondaryContainer:Color.hex(v['scheme']['secondaryContainer']),onSecondaryContainer:Color.hex(v['scheme']['onSecondaryContainer']),secondaryFixed:Color.hex(v['scheme']['secondaryFixed']),secondaryFixedDim:Color.hex(v['scheme']['secondaryFixedDim']),onSecondaryFixed:Color.hex(v['scheme']['onSecondaryFixed']),onSecondaryFixedVariant:Color.hex(v['scheme']['onSecondaryFixedVariant']),tertiary:Color.hex(v['scheme']['tertiary']),onTertiary:Color.hex(v['scheme']['onTertiary']),tertiaryContainer:Color.hex(v['scheme']['tertiaryContainer']),onTertiaryContainer:Color.hex(v['scheme']['onTertiaryContainer']),tertiaryFixed:Color.hex(v['scheme']['tertiaryFixed']),tertiaryFixedDim:Color.hex(v['scheme']['tertiaryFixedDim']),onTertiaryFixed:Color.hex(v['scheme']['onTertiaryFixed']),onTertiaryFixedVariant:Color.hex(v['scheme']['onTertiaryFixedVariant']),error:Color.hex(v['scheme']['error']),onError:Color.hex(v['scheme']['onError']),errorContainer:Color.hex(v['scheme']['errorContainer']),onErrorContainer:Color.hex(v['scheme']['onErrorContainer']),surface:Color.hex(v['scheme']['surface']),onSurface:Color.hex(v['scheme']['onSurface']),surfaceDim:Color.hex(v['scheme']['surfaceDim']),surfaceBright:Color.hex(v['scheme']['surfaceBright']),surfaceContainerLowest:Color.hex(v['scheme']['surfaceContainerLowest']),surfaceContainerLow:Color.hex(v['scheme']['surfaceContainerLow']),surfaceContainer:Color.hex(v['scheme']['surfaceContainer']),surfaceContainerHigh:Color.hex(v['scheme']['surfaceContainerHigh']),surfaceContainerHighest:Color.hex(v['scheme']['surfaceContainerHighest']),onSurfaceVariant:Color.hex(v['scheme']['onSurfaceVariant']),outline:Color.hex(v['scheme']['outline']),outlineVariant:Color.hex(v['scheme']['outlineVariant']),shadow:Color.hex(v['scheme']['shadow']),scrim:Color.hex(v['scheme']['scrim']),inverseSurface:Color.hex(v['scheme']['inverseSurface']),onInverseSurface:Color.hex(v['scheme']['onInverseSurface']),inversePrimary:Color.hex(v['scheme']['inversePrimary']),surfaceTint:Color.hex(v['scheme']['surfaceTint']),background:Color.hex(v['scheme']['background']),onBackground:Color.hex(v['scheme']['onBackground']),surfaceVariant:Color.hex(v['scheme']['surfaceVariant'])),Color.hex(v['palette']['background']),v['fontToken'],jsonEncode([v['scheme'],v['palette']['background'],v['dark'],v['fontToken']]));
 static Target lerp(Target a,Target b,double t)=>Target(ColorScheme.lerp(a.scheme,b.scheme,t),Color.lerp(a.background,b.background,t)!,t<0.5?a.fontToken:b.fontToken,'interpolated',TextStyle.lerp(a.label,b.label,t));
 Map<String,Color> get roles=>{'background':background,'surface':scheme.surfaceContainerLow!,'surfaceLowest':scheme.surfaceContainerLowest!,'surfaceContainer':scheme.surfaceContainer!,'surfaceElevated':scheme.surfaceContainerHigh!,'surfaceMuted':scheme.surfaceContainerHigh!,'surfaceHighest':scheme.surfaceContainerHighest!,'primary':scheme.primary!,'secondary':scheme.secondary!,'primaryPressed':scheme.primaryContainer!,'primarySoft':scheme.primaryContainer!,'onPrimary':scheme.onPrimary!,'onSecondary':scheme.onSecondary!,'onPrimaryContainer':scheme.onPrimaryContainer!,'secondaryContainer':scheme.secondaryContainer!,'onSecondaryContainer':scheme.onSecondaryContainer!,'tertiaryContainer':scheme.tertiaryContainer!,'onTertiaryContainer':scheme.onTertiaryContainer!,'text':scheme.onSurface!,'textSecondary':scheme.onSurfaceVariant!,'textTertiary':scheme.onSurfaceVariant!,'border':scheme.outlineVariant!,'outline':scheme.outline!,'divider':scheme.outlineVariant!,'danger':scheme.error!,'onError':scheme.onError!,'errorContainer':scheme.errorContainer!,'onErrorContainer':scheme.onErrorContainer!,'inverseSurface':scheme.inverseSurface!,'inverseOnSurface':scheme.onInverseSurface!,'inversePrimary':scheme.inversePrimary!,'successBg':scheme.primaryContainer!,'warningBg':scheme.tertiaryContainer!,'infoBg':scheme.secondaryContainer!};
 Map<String,dynamic> get raw=>{'roles':roles.map((k,v)=>MapEntry(k,v.rgba)),'dark':scheme.brightness==Brightness.dark,'fontToken':label.fontFamily=='system'};
 Map<String,dynamic> get palette=>{...roles.map((k,v)=>MapEntry(k,v.hex)),'cardOverlay':'rgba(0,0,0,0.68)','scrim':'rgba(0,0,0,0.42)','scrollbarThumb':scheme.brightness==Brightness.dark?'#ffffff80':'#00000059'};
 @override bool operator==(Object o)=>o is Target&&identity==o.identity;@override int get hashCode=>identity.hashCode;
}
class Tween<T>{dynamic begin,end;Tween(dynamic value):begin=value;dynamic evaluate(CurvedAnimation a){final t=a.value;if(t==0)return begin!;if(t==1)return end!;return begin is Target?Target.lerp(begin!,end!,t):begin is BoxDecoration?BoxDecoration.lerp(begin!,end!,t):TextStyle.lerp(begin!,end!,t);}}
typedef TweenConstructor<T extends Object>=Tween<T> Function(T value);
class Widget{final dynamic target;final Curve curve;final Duration duration;Widget(this.target,[this.curve=const Linear(),this.duration=const Duration(milliseconds:200)]);}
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


class Offset{final double dx,dy;const Offset(this.dx,this.dy);}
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
const emphasized=ThreePointCubic(Offset(0.05,0),Offset(0.133333,0.06),Offset(0.166666,0.4),Offset(0.208333,0.82),Offset(0.25,1));
// Explicit uniform-radius/fixed2point border color adapters,not full geometry or renderer.
class BorderRadiusGeometry{final double value;const BorderRadiusGeometry(this.value);BorderRadiusGeometry add(BorderRadiusGeometry o)=>BorderRadiusGeometry(value+o.value);BorderRadiusGeometry subtract(BorderRadiusGeometry o)=>BorderRadiusGeometry(value-o.value);BorderRadiusGeometry operator*(double t)=>BorderRadiusGeometry(value*t);static BorderRadiusGeometry? lerp(BorderRadiusGeometry? a, BorderRadiusGeometry? b, double t) {
    if (identical(a, b)) {
      return a;
    }
    a ??= BorderRadius.zero;
    b ??= BorderRadius.zero;
    return a.add((b.subtract(a)) * t);
  } @override bool operator==(Object other)=>other is BorderRadiusGeometry&&other.value==value;@override int get hashCode=>value.hashCode;}
class BorderRadius extends BorderRadiusGeometry{const BorderRadius(double value):super(value);static const zero=BorderRadius(0);}

class BoxBorder{final Color color;BoxBorder(this.color);static BoxBorder? lerp(BoxBorder? a,BoxBorder? b,double t){if(a==null&&b==null)return null;if(a==null||b==null)throw UnsupportedError('nullable border');return BoxBorder(Color.lerp(a.color,b.color,t)!);}@override bool operator==(Object other)=>other is BoxBorder&&other.color==color;@override int get hashCode=>color.hashCode;}
class DecorationImage{static DecorationImage? lerp(DecorationImage? a,DecorationImage? b,double t){if(a==null&&b==null)return null;throw UnsupportedError('image');}}
class Gradient{static Gradient? lerp(Gradient? a,Gradient? b,double t){if(a==null&&b==null)return null;throw UnsupportedError('gradient');}}
class BoxShadow{static List<BoxShadow>? lerpList(List<BoxShadow>? a,List<BoxShadow>? b,double t){if(a==null&&b==null)return null;throw UnsupportedError('shadow');}}
enum BoxShape{rectangle,circle}
String rgbaHex(Color c){final argb=c.toARGB32();return '#${((argb<<8)&0xffffffff|((argb>>24)&255)).toRadixString(16).padLeft(8,'0')}';}
class BoxDecoration{final Color? color;final DecorationImage? image;final BoxBorder? border;final BorderRadiusGeometry? borderRadius;final List<BoxShadow>? boxShadow;final Gradient? gradient;final dynamic backgroundBlendMode;final BoxShape shape;
 BoxDecoration({this.color,this.image,this.border,this.borderRadius,this.boxShadow,this.gradient,this.backgroundBlendMode,this.shape=BoxShape.rectangle});BoxDecoration scale(double t)=>throw UnsupportedError('nullable decoration');
 Map<String,dynamic> get raw=>{'color':color!.rgba,'border':border?.color.rgba??[0.0,0.0,0.0,0.0],'radius':borderRadius!.value};Map<String,dynamic> get palette=>{'color':rgbaHex(color!),'border':border==null?'#00000000':rgbaHex(border!.color)};
static BoxDecoration? lerp(BoxDecoration? a, BoxDecoration? b, double t) {
    if (identical(a, b)) {
      return a;
    }
    if (a == null) {
      return b!.scale(t);
    }
    if (b == null) {
      return a.scale(1.0 - t);
    }
    if (t == 0.0) {
      return a;
    }
    if (t == 1.0) {
      return b;
    }
    return BoxDecoration(
      color: Color.lerp(a.color, b.color, t),
      image: DecorationImage.lerp(a.image, b.image, t),
      border: BoxBorder.lerp(a.border, b.border, t),
      borderRadius: BorderRadiusGeometry.lerp(a.borderRadius, b.borderRadius, t),
      boxShadow: BoxShadow.lerpList(a.boxShadow, b.boxShadow, t),
      gradient: Gradient.lerp(a.gradient, b.gradient, t),
      shape: t < 0.5 ? a.shape : b.shape,
    );
  }
bool operator ==(Object other) {
    if (identical(this, other)) {
      return true;
    }
    if (other.runtimeType != runtimeType) {
      return false;
    }
    return other is BoxDecoration &&
        other.color == color &&
        other.image == image &&
        other.border == border &&
        other.borderRadius == borderRadius &&
        listEquals<BoxShadow>(other.boxShadow, boxShadow) &&
        other.gradient == gradient &&
        other.backgroundBlendMode == backgroundBlendMode &&
        other.shape == shape;
  }
}
BoxDecoration outer(Target t,bool selected)=>BoxDecoration(color:selected?t.scheme.secondaryContainer:t.scheme.surfaceContainerLow,border:BoxBorder(selected?t.scheme.secondary!:const Color.from(red:0,green:0,blue:0,alpha:0)),borderRadius:BorderRadiusGeometry(selected?20:28));
BoxDecoration badge(Target t,bool selected,bool installed)=>BoxDecoration(color:selected||installed?t.scheme.secondaryContainer:t.scheme.primaryContainer,borderRadius:BorderRadiusGeometry(installed?24:16));

void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){now=0;controllers.clear();reduced=c['reduced'];bool selected=c['selected'],installed=c['installed'],visible=true;final root=Probe<Widget>(Widget(Target.json(c['initial'])));Target rootValue()=>root.tween!.evaluate(root._animation) as Target;Duration duration()=>Duration(milliseconds:reduced?0:220);
 var o=Probe<Widget>(Widget(outer(rootValue(),selected),emphasized,duration())),b=Probe<Widget>(Widget(badge(rootValue(),selected,installed),const Linear(),duration()));final snapshots=[];
 void capture()=>snapshots.add({'root':root.snapshot,'outer':o.snapshot,'badge':b.snapshot,'font':rootValue().label.fontFamily});capture();
 for(final step in c['steps']){if(step['kind']=='theme'){reduced=step['reduced'];root.update(Widget(Target.json(step['target'])));}else if(step['kind']=='selection'){selected=step['selected'];installed=step['installed'];}else if(step['kind']=='visible'){visible=step['value'];}else if(step['kind']=='mount'){o.controller.dispose();b.controller.dispose();o=Probe<Widget>(Widget(outer(rootValue(),selected),emphasized,duration()));b=Probe<Widget>(Widget(badge(rootValue(),selected,installed),const Linear(),duration()));}else{now=(step['time'] as num).toDouble();root.controller.sample();if(visible){o.controller.sample();b.controller.sample();}}
 o.update(Widget(outer(rootValue(),selected),emphasized,duration()));b.update(Widget(badge(rootValue(),selected,installed),const Linear(),duration()));capture();}
 results.add({'id':c['id'],'snapshots':snapshots});}
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');}
