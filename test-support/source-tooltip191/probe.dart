import 'dart:io';import 'dart:convert';import 'dart:math' as math;import 'dart:typed_data';import 'vendor/vector_math/lib/vector_math_64.dart';
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static const zero=Offset(0,0);List<double> get json=>[dx,dy];}
class Size{final double width,height;const Size(this.width,this.height);Offset center(Offset o)=>Offset(o.dx+width/2,o.dy+height/2);}
class Widget{const Widget();}class SizedBox extends Widget{const SizedBox.shrink();}class BuildContext{}class Info{final Matrix4 childPaintTransform;final Size childSize;Info(this.childPaintTransform,this.childSize);}typedef OverlayChildLayoutInfo=Info;
class Config{final bool ignorePointer=true;final dynamic positionDelegate=null;Widget tooltipBuilder(dynamic context,dynamic animation)=>Widget();}class IgnorePointer extends Widget{IgnorePointer({dynamic ignoring,dynamic child});}class _ExclusiveMouseRegion extends Widget{_ExclusiveMouseRegion({dynamic onEnter,dynamic onExit,dynamic child});}
class _TooltipPositionDelegate{final Offset target;final Size targetSize;_TooltipPositionDelegate({required this.target,required this.targetSize,dynamic positionDelegate});}
_TooltipPositionDelegate? currentDelegate;
class CustomSingleChildLayout extends Widget{CustomSingleChildLayout({required _TooltipPositionDelegate delegate,dynamic child}){currentDelegate=delegate;}}
class Positioned{static Widget fill({dynamic bottom,required Widget child})=>child;}class MediaQuery{static dynamic maybeViewInsetsOf(dynamic context)=>null;}class SelectionContainer{static dynamic maybeOf(dynamic context)=>null;static Widget disabled({required Widget child})=>child;}
class MatrixUtils{
  static Offset transformPoint(Matrix4 transform, Offset point) {
    final Float64List storage = transform.storage;
    final double x = point.dx;
    final double y = point.dy;

    // Directly simulate the transform of the vector (x, y, 0, 1),
    // dropping the resulting Z coordinate, and normalizing only
    // if needed.

    final double rx = storage[0] * x + storage[4] * y + storage[12];
    final double ry = storage[1] * x + storage[5] * y + storage[13];
    final double rw = storage[3] * x + storage[7] * y + storage[15];
    if (rw == 1.0) {
      return Offset(rx, ry);
    } else {
      return Offset(rx / rw, ry / rw);
    }
  }
}
class Probe{final widget=Config();final _overlayAnimation=0;void _handleMouseEnter(dynamic e){}void _handleMouseExit(dynamic e){}
  Widget _buildTooltipOverlay(BuildContext context, OverlayChildLayoutInfo layoutInfo) {
    if (layoutInfo.childPaintTransform.determinant() == 0.0) {
      // The child is not visible.
      return const SizedBox.shrink();
    }
    final Offset target = MatrixUtils.transformPoint(
      layoutInfo.childPaintTransform,
      layoutInfo.childSize.center(Offset.zero),
    );

    // Keep the tooltip visible while the overlay child is hovered.
    final Widget tooltip = IgnorePointer(
      ignoring: widget.ignorePointer,
      child: _ExclusiveMouseRegion(
        onEnter: _handleMouseEnter,
        onExit: _handleMouseExit,
        child: widget.tooltipBuilder(context, _overlayAnimation),
      ),
    );

    final Widget overlayChild = Positioned.fill(
      bottom: MediaQuery.maybeViewInsetsOf(context)?.bottom ?? 0.0,
      child: CustomSingleChildLayout(
        delegate: _TooltipPositionDelegate(
          target: target,
          targetSize: layoutInfo.childSize,
          positionDelegate: widget.positionDelegate,
        ),
        child: tooltip,
      ),
    );

    return SelectionContainer.maybeOf(context) == null
        ? overlayChild
        : SelectionContainer.disabled(child: overlayChild);
  }
}
double clampDouble(double v,double a,double b)=>v.clamp(a,b);
Offset positionDependentBox({
  required Size size,
  required Size childSize,
  required Offset target,
  required bool preferBelow,
  double verticalOffset = 0.0,
  double margin = 10.0,
}) {
  // VERTICAL DIRECTION
  final bool fitsBelow = target.dy + verticalOffset + childSize.height <= size.height - margin;
  final bool fitsAbove = target.dy - verticalOffset - childSize.height >= margin;
  final tooltipBelow = fitsAbove == fitsBelow ? preferBelow : fitsBelow;
  final double y;
  if (tooltipBelow) {
    y = math.min(target.dy + verticalOffset, size.height - margin);
  } else {
    y = math.max(target.dy - verticalOffset - childSize.height, margin);
  }
  // HORIZONTAL DIRECTION
  final double flexibleSpace = size.width - childSize.width;
  final double x = flexibleSpace <= 2 * margin
      // If there's not enough horizontal space for margin + child, center the
      // child.
      ? flexibleSpace / 2.0
      : clampDouble(target.dx - childSize.width / 2, margin, flexibleSpace - margin);
  return Offset(x, y);
}
Matrix4 mat(List<dynamic> v)=>Matrix4.fromList(v.map((v)=>(v as num).toDouble()).toList());
Map measured(Offset p,double x,double y,{double width=0,double height=0})=>{'x':x,'y':y,'pageX':p.dx,'pageY':p.dy,'width':width,'height':height};
Map bounds(Matrix4 m,Size s){final points=[for(final p in [Offset.zero,Offset(s.width,0),Offset(s.width,s.height),Offset(0,s.height)])MatrixUtils.transformPoint(m,p)];final xs=points.map((p)=>p.dx),ys=points.map((p)=>p.dy);final x=xs.reduce(math.min),y=ys.reduce(math.min);return measured(Offset(x,y),0,0,width:xs.reduce(math.max)-x,height:ys.reduce(math.max)-y);}
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List,rows=[];for(final c in cases){final overlay=mat(c['overlay']),child=mat(c['child']),global=overlay*child,size=Size(402,800),button=Size(48,48);currentDelegate=null;Probe()._buildTooltipOverlay(BuildContext(),Info(child,button));final target=currentDelegate?.target;final position=target==null?null:positionDependentBox(size:size,childSize:Size(56,32),target:target,verticalOffset:24,preferBelow:true);final markers=<String,dynamic>{};
 final corners=[Offset.zero,Offset(size.width,0),Offset(size.width,size.height),Offset(0,size.height)];for(var i=0;i<4;i++){final p=corners[i];markers['root-$i']=measured(MatrixUtils.transformPoint(overlay,p),p.dx,p.dy);}
 for(final entry in {'center':Offset(24,24),'x':Offset(48,24),'y':Offset(24,48)}.entries){final p=entry.value;markers['anchor-${entry.key}']=measured(MatrixUtils.transformPoint(global,p),p.dx,p.dy);}
 rows.add({'id':c['id'],'unresolved':c['unresolved']??false,'target':target?.json,'position':position?.json,'visible':target!=null,'markers':markers,'overlayBounds':bounds(overlay,size),'anchorBounds':bounds(global,button)});
}File(args[1]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(rows)+'\n');}
