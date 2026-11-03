// Explicit rendering, color, ThemeData and property ports; framework classes below are unchanged.
import 'dart:io';import 'dart:convert';import 'dart:math' as math;
enum WidgetState{disabled,selected,pressed,hovered,focused}
class Color{final int argb;const Color(this.argb);Color withOpacity(double value)=>Color((argb&0x00ffffff)|((255*value).round()<<24));String get hex=>'#${(argb&0xffffff).toRadixString(16).padLeft(6,'0')}${(argb>>24).toRadixString(16).padLeft(2,'0')}';}
class Colors{static const transparent=Color(0);}
class ColorScheme{final Color onSurface,onSurfaceVariant,primary;ColorScheme(this.onSurface,this.onSurfaceVariant,this.primary);}
class BuildContext{final ColorScheme colors;BuildContext(this.colors);}
class Theme{final ColorScheme colorScheme;Theme(this.colorScheme);static Theme of(BuildContext c)=>Theme(c.colors);final materialTapTargetSize=MaterialTapTargetSize.padded;final splashFactory=InteractiveInkFeatureFactory();}
enum MaterialTapTargetSize{padded,shrinkWrap}
class InteractiveInkFeatureFactory{}
class VisualDensity{const VisualDensity();static const standard=VisualDensity();}
abstract class WidgetStateProperty<T>{const WidgetStateProperty();T resolve(Set<WidgetState> states);static WidgetStateProperty<T> resolveWith<T>(T Function(Set<WidgetState>) resolver)=>_Resolver<T>(resolver);}
class _Resolver<T> extends WidgetStateProperty<T>{final T Function(Set<WidgetState>) resolver;_Resolver(this.resolver);T resolve(Set<WidgetState> s)=>resolver(s);}
class MaterialStatePropertyAll<T> extends WidgetStateProperty<T>{final T value;const MaterialStatePropertyAll(this.value);T resolve(Set<WidgetState> s)=>value;}
class MouseCursor{}
class WidgetStateMouseCursor{static final adaptiveClickable=MaterialStatePropertyAll<MouseCursor?>(MouseCursor());}
class ButtonStyle{const ButtonStyle({Duration? animationDuration,bool? enableFeedback,Alignment? alignment});}
class EdgeInsetsGeometry{const EdgeInsetsGeometry();}
class EdgeInsets extends EdgeInsetsGeometry{final double value;const EdgeInsets.all(this.value);}
class OutlinedBorder{const OutlinedBorder();}
class StadiumBorder extends OutlinedBorder{const StadiumBorder();}
class BorderSide{}
const kThemeChangeDuration=Duration(milliseconds:200);
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static const zero=Offset(0,0);bool operator==(Object other)=>other is Offset&&dx==other.dx&&dy==other.dy;int get hashCode=>Object.hash(dx,dy);}
class Size{final double width,height;const Size(this.width,this.height);static const infinite=Size(double.infinity,double.infinity),zero=Size(0,0);Offset operator-(Size other)=>Offset(width-other.width,height-other.height);Offset center(Offset origin)=>Offset(origin.dx+width/2,origin.dy+height/2);}
class Alignment{const Alignment();static const center=Alignment();Offset alongOffset(Offset v)=>Offset(v.dx/2,v.dy/2);}
class BoxConstraints{final double maxWidth,maxHeight;const BoxConstraints({this.maxWidth=double.infinity,this.maxHeight=double.infinity});Size constrain(Size s)=>Size(math.min(maxWidth,s.width),math.min(maxHeight,s.height));}
class BoxParentData{Offset offset=Offset.zero;}
class TextBaseline{}
class RenderBox{Size size;BoxConstraints constraints;Object? parentData=BoxParentData();RenderBox(this.size):constraints=const BoxConstraints();double getMinIntrinsicWidth(double h)=>size.width;double getMaxIntrinsicWidth(double h)=>size.width;double getMinIntrinsicHeight(double w)=>size.height;double getMaxIntrinsicHeight(double w)=>size.height;Size getDryLayout(BoxConstraints c)=>c.constrain(size);double? getDryBaseline(BoxConstraints c,TextBaseline b)=>null;bool hitTest(BoxHitTestResult r,{required Offset position}){r.point=position;return true;}}
class RenderShiftedBox extends RenderBox{RenderBox? child;RenderShiftedBox(this.child):super(Size.zero);void markNeedsLayout(){}bool hitTest(BoxHitTestResult r,{required Offset position}){if(child==null)return false;final offset=(child!.parentData as BoxParentData).offset;final p=Offset(position.dx-offset.dx,position.dy-offset.dy);return p.dx>=0&&p.dy>=0&&p.dx<child!.size.width&&p.dy<child!.size.height?child!.hitTest(r,position:p):false;}}
typedef ChildLayouter=Size Function(RenderBox,BoxConstraints);
class ChildLayoutHelper{static Size dryLayoutChild(RenderBox child,BoxConstraints c)=>child.getDryLayout(c);static Size layoutChild(RenderBox child,BoxConstraints c){child.size=c.constrain(child.size);return child.size;}}
class BoxHitTestResult{Offset? point;bool addWithRawTransform({required Offset transform,required Offset position,required bool Function(BoxHitTestResult,Offset) hitTest})=>hitTest(this,transform);}
class MatrixUtils{static Offset forceToPoint(Offset center)=>center;}

class _IconButtonDefaultsM3 extends ButtonStyle {
  _IconButtonDefaultsM3(this.context, this.toggleable)
    : super(
        animationDuration: kThemeChangeDuration,
        enableFeedback: true,
        alignment: Alignment.center,
      );

  final BuildContext context;
  final bool toggleable;
  late final ColorScheme _colors = Theme.of(context).colorScheme;

  // No default text style

  @override
  WidgetStateProperty<Color?>? get backgroundColor =>
    const MaterialStatePropertyAll<Color?>(Colors.transparent);

  @override
  WidgetStateProperty<Color?>? get foregroundColor =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.disabled)) {
        return _colors.onSurface.withOpacity(0.38);
      }
      if (states.contains(WidgetState.selected)) {
        return _colors.primary;
      }
      return _colors.onSurfaceVariant;
    });

 @override
  WidgetStateProperty<Color?>? get overlayColor =>
    WidgetStateProperty.resolveWith((Set<WidgetState> states) {
      if (states.contains(WidgetState.selected)) {
        if (states.contains(WidgetState.pressed)) {
          return _colors.primary.withOpacity(0.1);
        }
        if (states.contains(WidgetState.hovered)) {
          return _colors.primary.withOpacity(0.08);
        }
        if (states.contains(WidgetState.focused)) {
          return _colors.primary.withOpacity(0.1);
        }
      }
      if (states.contains(WidgetState.pressed)) {
        return _colors.onSurfaceVariant.withOpacity(0.1);
      }
      if (states.contains(WidgetState.hovered)) {
        return _colors.onSurfaceVariant.withOpacity(0.08);
      }
      if (states.contains(WidgetState.focused)) {
        return _colors.onSurfaceVariant.withOpacity(0.1);
      }
      return Colors.transparent;
    });

  @override
  WidgetStateProperty<double>? get elevation =>
    const MaterialStatePropertyAll<double>(0.0);

  @override
  WidgetStateProperty<Color>? get shadowColor =>
    const MaterialStatePropertyAll<Color>(Colors.transparent);

  @override
  WidgetStateProperty<Color>? get surfaceTintColor =>
    const MaterialStatePropertyAll<Color>(Colors.transparent);

  @override
  WidgetStateProperty<EdgeInsetsGeometry>? get padding =>
    const MaterialStatePropertyAll<EdgeInsetsGeometry>(EdgeInsets.all(8.0));

  @override
  WidgetStateProperty<Size>? get minimumSize =>
    const MaterialStatePropertyAll<Size>(Size(40.0, 40.0));

  // No default fixedSize

  @override
  WidgetStateProperty<Size>? get maximumSize =>
    const MaterialStatePropertyAll<Size>(Size.infinite);

  @override
  WidgetStateProperty<double>? get iconSize =>
    const MaterialStatePropertyAll<double>(24.0);

  @override
  WidgetStateProperty<BorderSide?>? get side => null;

  @override
  WidgetStateProperty<OutlinedBorder>? get shape =>
    const MaterialStatePropertyAll<OutlinedBorder>(StadiumBorder());

  @override
  WidgetStateProperty<MouseCursor?>? get mouseCursor => WidgetStateMouseCursor.adaptiveClickable;

  @override
  VisualDensity? get visualDensity => VisualDensity.standard;

  @override
  MaterialTapTargetSize? get tapTargetSize => Theme.of(context).materialTapTargetSize;

  @override
  InteractiveInkFeatureFactory? get splashFactory => Theme.of(context).splashFactory;
}
class _RenderInputPadding extends RenderShiftedBox {
  _RenderInputPadding(this._minSize, [RenderBox? child]) : super(child);

  Size get minSize => _minSize;
  Size _minSize;
  set minSize(Size value) {
    if (_minSize == value) {
      return;
    }
    _minSize = value;
    markNeedsLayout();
  }

  @override
  double computeMinIntrinsicWidth(double height) {
    if (child != null) {
      return math.max(child!.getMinIntrinsicWidth(height), minSize.width);
    }
    return 0.0;
  }

  @override
  double computeMinIntrinsicHeight(double width) {
    if (child != null) {
      return math.max(child!.getMinIntrinsicHeight(width), minSize.height);
    }
    return 0.0;
  }

  @override
  double computeMaxIntrinsicWidth(double height) {
    if (child != null) {
      return math.max(child!.getMaxIntrinsicWidth(height), minSize.width);
    }
    return 0.0;
  }

  @override
  double computeMaxIntrinsicHeight(double width) {
    if (child != null) {
      return math.max(child!.getMaxIntrinsicHeight(width), minSize.height);
    }
    return 0.0;
  }

  Size _computeSize({required BoxConstraints constraints, required ChildLayouter layoutChild}) {
    if (child != null) {
      final Size childSize = layoutChild(child!, constraints);
      final double width = math.max(childSize.width, minSize.width);
      final double height = math.max(childSize.height, minSize.height);
      return constraints.constrain(Size(width, height));
    }
    return Size.zero;
  }

  @override
  Size computeDryLayout(BoxConstraints constraints) {
    return _computeSize(constraints: constraints, layoutChild: ChildLayoutHelper.dryLayoutChild);
  }

  @override
  double? computeDryBaseline(covariant BoxConstraints constraints, TextBaseline baseline) {
    final RenderBox? child = this.child;
    if (child == null) {
      return null;
    }
    final double? result = child.getDryBaseline(constraints, baseline);
    if (result == null) {
      return null;
    }
    final Size childSize = child.getDryLayout(constraints);
    return result +
        Alignment.center.alongOffset(getDryLayout(constraints) - childSize as Offset).dy;
  }

  @override
  void performLayout() {
    size = _computeSize(constraints: constraints, layoutChild: ChildLayoutHelper.layoutChild);
    if (child != null) {
      final childParentData = child!.parentData! as BoxParentData;
      childParentData.offset = Alignment.center.alongOffset(size - child!.size as Offset);
    }
  }

  @override
  bool hitTest(BoxHitTestResult result, {required Offset position}) {
    if (super.hitTest(result, position: position)) {
      return true;
    }
    final Offset center = child!.size.center(Offset.zero);
    return result.addWithRawTransform(
      transform: MatrixUtils.forceToPoint(center),
      position: center,
      hitTest: (BoxHitTestResult result, Offset position) {
        assert(position == center);
        return child!.hitTest(result, position: center);
      },
    );
  }
}

Color color(String value)=>Color(int.parse('ff${value.substring(1)}',radix:16));
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final output=[];
for(final c in cases){final states={for(final s in c['states'])WidgetState.values.byName(s)};final palette=c['palette'];final style=_IconButtonDefaultsM3(BuildContext(ColorScheme(color(palette['text']),color(palette['textSecondary']),color(palette['primary']))),false);final material=style.minimumSize!.resolve(states);final padding=style.padding!.resolve(states) as EdgeInsets;
 final child=RenderBox(material),hit=_RenderInputPadding(const Size(48,48),child);hit.constraints=const BoxConstraints();hit.performLayout();final parent=child.parentData as BoxParentData;final positions=[];
 for(final point in c['points']){final result=BoxHitTestResult();hit.hitTest(result,position:Offset((point[0] as num).toDouble(),(point[1] as num).toDouble()));positions.add([result.point!.dx,result.point!.dy]);}
 output.add({'id':c['id'],'foreground':style.foregroundColor!.resolve(states)!.hex,'overlay':style.overlayColor!.resolve(states)!.hex,'minimum':[material.width,material.height],'tapSize':[hit.size.width,hit.size.height],'materialOffset':[parent.offset.dx,parent.offset.dy],'padding':padding.value,'iconSize':style.iconSize!.resolve(states),'stadium':style.shape!.resolve(states) is StadiumBorder,'animationMs':kThemeChangeDuration.inMilliseconds,'positions':positions});}
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(output)}\n');}
