import 'dart:math' as math;import 'dart:convert';import 'dart:io';
class Color{final double opacity;const Color(this.opacity);Color withValues({double? alpha})=>Color(alpha??opacity);Color withOpacity(double a)=>Color((255*a).round()/255);}class Colors{static const black=Color(1);static const white=Color(1);}
class Size{final double width,height;const Size(this.width,this.height);bool get isEmpty=>width<=0||height<=0;double get shortestSide=>math.min(width,height);double get longestSide=>math.max(width,height);}
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static Offset? lerp(Offset?a,Offset?b,double t)=>Offset(lerpDouble(a!.dx,b!.dx,t)!,lerpDouble(a.dy,b.dy,t)!);}
// dart:ui boundary adapter; known official engine weighted-sum arithmetic, not a pinned engine raster run.
double? lerpDouble(num?a,num?b,double t){if(a==b)return a?.toDouble();a??=0;b??=0;return a*(1-t)+b*t;}
class Rect{final double left,top,right,bottom;Rect.fromLTRB(this.left,this.top,this.right,this.bottom);double get shortestSide=>math.min(right-left,bottom-top);}
enum PaintingStyle{stroke,fill}enum StrokeCap{round,butt}class Paint{Color color=Colors.white;PaintingStyle style=PaintingStyle.fill;StrokeCap strokeCap=StrokeCap.butt;double strokeWidth=0;}
class Path{final ops=<dynamic>[];void moveTo(double x,double y)=>ops.add(['M',x,y]);void lineTo(double x,double y)=>ops.add(['L',x,y]);void cubicTo(double a,double b,double c,double d,double e,double f)=>ops.add(['C',a,b,c,d,e,f]);void close()=>ops.add(['Z']);}
class Canvas{final paths=<dynamic>[];final transforms=<dynamic>[];void scale(double x,double y)=>transforms.add(['scale',x,y]);void rotate(double v)=>transforms.add(['rotate',v]);void translate(double x,double y)=>transforms.add(['translate',x,y]);void drawLine(Offset a,Offset b,Paint p)=>paths.add({'op':'line','from':[a.dx,a.dy],'to':[b.dx,b.dy],'alpha':p.color.opacity,'width':p.strokeWidth,'cap':p.strokeCap.name});void drawCircle(Offset c,double radius,Paint p)=>paths.add({'op':'circle','center':[c.dx,c.dy],'radius':radius,'alpha':p.color.opacity});void drawPath(Path path,Paint p)=>paths.add({'ops':path.ops,'alpha':p.color.opacity,'stroke':p.strokeWidth,'cap':p.strokeCap.name,'style':p.style.name});}
class Animation<T>{final T value;Animation(this.value);}class CustomPainter{const CustomPainter({Object? repaint});void paint(Canvas canvas,Size size){}bool shouldRepaint(covariant CustomPainter old)=>false;bool? hitTest(Offset p)=>null;bool shouldRebuildSemantics(CustomPainter old)=>false;SemanticsBuilderCallback? get semanticsBuilder=>null;}typedef SemanticsBuilderCallback=Object Function();double clampDouble(double v,double min,double max)=>v.clamp(min,max);
enum PlayerTimeLabelPlacement {
  aboveProgress,
  besideProgress,
  afterPlaybackButtons;

  static PlayerTimeLabelPlacement forViewport(Size viewport,
      {required bool desktop}) {
    if (desktop) return afterPlaybackButtons;
    final hasRoomForSideLabels = viewport.shortestSide >= 600 &&
        viewport.shortestSide / viewport.longestSide >= 9 / 16;
    return hasRoomForSideLabels ? besideProgress : aboveProgress;
  }
}void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert([for(final c in cases){'id':c['id'],'placement':PlayerTimeLabelPlacement.forViewport(Size((c['width']as num).toDouble(),(c['height']as num).toDouble()),desktop:c['desktop']).name}])}\n');print('${cases.length} original complete placement enum cases');}