import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'source.dart';part 'centers.dart';
// Explicit vector-recording adapters: no Flutter engine, fonts or raster.
class Offset { const Offset(this.dx,this.dy);static const zero=Offset(0,0);final double dx,dy;Offset operator-(Offset o)=>Offset(dx-o.dx,dy-o.dy);Offset operator+(Offset o)=>Offset(dx+o.dx,dy+o.dy);List<double> get json=>[dx,dy]; }
class Size { const Size(this.width,this.height);final double width,height;bool get isEmpty=>width<=0||height<=0; }
class Rect { const Rect.fromLTWH(this.left,this.top,this.width,this.height);final double left,top,width,height;double get right=>left+width;double get bottom=>top+height;Offset get center=>Offset(left+width/2,top+height/2);List<double> get json=>[left,top,width,height]; }
class Radius { const Radius.circular(this.value);final double value; }
class RRect { RRect.fromRectAndRadius(this.rect,this.radius);final Rect rect;final Radius radius; }
class Path {final commands=[];void lineTo(double x,double y)=>commands.add(['line',x,y]);void close()=>commands.add(['close']);void addRRect(RRect r)=>commands.add(['rrect',...r.rect.json,r.radius.value]); }
enum PaintingStyle { fill,stroke }
class Color {Color(this.name);final String name; }
class Paint {Color? color;double strokeWidth=0;PaintingStyle style=PaintingStyle.fill; }
class Canvas {
  final commands=[];double x=0,y=0,sx=1,sy=1;final stack=<List<double>>[];
  void save(){stack.add([x,y,sx,sy]);commands.add(['save']);}
  void restore(){final old=stack.removeLast();x=old[0];y=old[1];sx=old[2];sy=old[3];commands.add(['restore']);}
  void translate(double dx,double dy){x+=dx*sx;y+=dy*sy;commands.add(['translate',dx,dy]);}
  void scale(double dx,double dy){sx*=dx;sy*=dy;commands.add(['scale',dx,dy]);}
  void drawPath(Path path,Paint p)=>commands.add(['path',p.style.name,p.color?.name,p.strokeWidth,List.from(path.commands)]);
  void text(TextPainter p,Offset at)=>commands.add(['text',x+at.dx*sx,y+at.dy*sy]);
}
class TextPainter {TextPainter(this.width,this.height);final double width,height;void paint(Canvas canvas,Offset at)=>canvas.text(this,at); }
class RenderBox {RenderBox(this.origin);final Offset origin;Offset localToGlobal(Offset at)=>origin+at; }
class Track {bool get isRounded=>true;}
class ThumbShape {Size getPreferredSize(bool enabled,bool discrete)=>const Size(20,20);}
class SliderTheme {final rangeTrackShape=Track(),rangeThumbShape=ThumbShape();}
double clampDouble(double value,double low,double high)=>value.clamp(low,high);
class CenterAdapter {
  double width=300,startVisualPosition=0,endVisualPosition=1;
  bool get isDiscrete=>true;bool get isEnabled=>true;
  final _sliderTheme=SliderTheme();Offset _startThumbCenter=Offset.zero,_endThumbCenter=Offset.zero;
  Rect get trackRect=>Rect.fromLTWH(math.min(24,width-24),22,(width-48).abs(),4);
}
double number(dynamic value)=>(value as num).toDouble();
void main(List<String>args){
  final rows=jsonDecode(File(args.single).readAsStringSync())as List;
  final output=rows.map((raw){
    final r=raw as Map<String,dynamic>,painter=_RectangularSliderValueIndicatorPathPainter();
    final label=TextPainter(number(r['labelWidth']),number(r['labelHeight']));
    final box=RenderBox(Offset(number(r['originX']),number(r['originY']))),center=Offset(number(r['centerX']),number(r['centerY']));
    final size=Size(number(r['viewportWidth']),number(r['viewportHeight']));
    final scale=number(r['scale']),textScale=number(r['textScale']);
    final preferred=painter.getPreferredSize(label,textScale);
    final shift=painter.getHorizontalShift(parentBox:box,center:center,labelPainter:label,textScaleFactor:textScale,sizeWithOverflow:size,scale:scale);
    final canvas=Canvas();painter.paint(parentBox:box,canvas:canvas,center:center,scale:scale,labelPainter:label,textScaleFactor:textScale,sizeWithOverflow:size,backgroundPaintColor:Color('background'),strokePaintColor:r['stroke']?Color('stroke'):null);
    final c=RefCenters();c.width=number(r['controlWidth']);c.startVisualPosition=number(r['start']);c.endVisualPosition=number(r['end']);c.paintCenters();
    return {'name':r['name'],'preferred':[preferred.width,preferred.height],'shift':shift,'commands':canvas.commands,'centers':[c._startThumbCenter.json,c._endThumbCenter.json]};
  }).toList();stdout.write(jsonEncode(output));
}
