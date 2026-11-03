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
const double _barHeight=5,_thumbRadius=8,_thumbGlowRadius=18;class TextScaler{}class TextPainter{double width=0,height=0;void paint(Canvas c,Offset o){}void dispose(){}}TextPainter _layoutLabel(String s,TextScaler t)=>TextPainter();class _Track {
  const _Track({required this.width, required this.inset});

  final double width;
  final double inset;

  // A round cap reaches half the bar height past each end of the line.
  double get start => inset + _barHeight / 2;
  double get end => width - inset - _barHeight / 2;
  bool get isEmpty => end <= start;

  double xAt(double fraction) => start + (end - start) * fraction;

  double fractionAt(double dx) =>
      isEmpty ? 0 : ((dx - start) / (end - start)).clamp(0.0, 1.0);

  bool covers(double dx) => !isEmpty && dx >= inset && dx <= width - inset;
}class _ProgressPainter extends CustomPainter {
  const _ProgressPainter({
    required this.inset,
    required this.current,
    required this.buffered,
    required this.dragging,
    required this.color,
    required this.textScaler,
    required this.labels,
  });

  final double inset;
  final double current;
  final double buffered;
  final bool dragging;
  final Color color;
  final TextScaler textScaler;
  final ({String position, String total})? labels;

  @override
  void paint(Canvas canvas, Size size) {
    final track = _Track(width: size.width, inset: inset);
    final centerY = size.height / 2;
    if (!track.isEmpty) {
      final bar = Paint()
        ..strokeCap = StrokeCap.round
        ..strokeWidth = _barHeight;
      void drawBar(double fraction, Color barColor) => canvas.drawLine(
          Offset(track.start, centerY),
          Offset(track.xAt(fraction), centerY),
          bar..color = barColor);
      final faded = color.withValues(alpha: 0.24);
      drawBar(1, faded);
      drawBar(buffered, faded);
      drawBar(current, color);
      final thumb = Offset(track.xAt(current), centerY);
      if (dragging) {
        canvas.drawCircle(thumb, _thumbGlowRadius,
            Paint()..color = color.withValues(alpha: 80 / 255));
      }
      canvas.drawCircle(thumb, _thumbRadius, Paint()..color = color);
    }
    final labels = this.labels;
    if (labels != null) {
      _paintLabel(canvas, labels.position, 0, centerY);
      _paintLabel(canvas, labels.total, size.width, centerY, alignEnd: true);
    }
  }

  void _paintLabel(Canvas canvas, String text, double x, double centerY,
      {bool alignEnd = false}) {
    final painter = _layoutLabel(text, textScaler);
    painter.paint(canvas,
        Offset(alignEnd ? x - painter.width : x, centerY - painter.height / 2));
    painter.dispose();
  }

  @override
  bool shouldRepaint(_ProgressPainter oldDelegate) =>
      oldDelegate.inset != inset ||
      oldDelegate.current != current ||
      oldDelegate.buffered != buffered ||
      oldDelegate.dragging != dragging ||
      oldDelegate.color != color ||
      oldDelegate.textScaler != textScaler ||
      oldDelegate.labels != labels;
}void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=<dynamic>[];for(final c in cases){final canvas=Canvas();_ProgressPainter(inset:(c['inset']as num).toDouble(),current:(c['current']as num).toDouble(),buffered:(c['buffered']as num).toDouble(),dragging:c['dragging'],color:Colors.white,textScaler:TextScaler(),labels:null).paint(canvas,Size((c['width']as num).toDouble(),16));out.add({'id':c['id'],'paths':canvas.paths});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} original track/progress painter cases, labels=null');}