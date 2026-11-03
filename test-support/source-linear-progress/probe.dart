import 'dart:convert';import 'dart:io';import 'dart:math' as math;
part 'source-painter.dart';
typedef Color=String;const double _kTrackGapRampDownThreshold=.01;
double clampDouble(double value,double min,double max)=>value.clamp(min,max).toDouble();
enum TextDirection{ltr,rtl}
class Offset{const Offset(this.dx,this.dy);final double dx,dy;}
class Size{const Size(this.width,this.height);final double width,height;}
class Rect{const Rect.fromLTRB(this.left,this.top,this.right,this.bottom);final double left,top,right,bottom;}
class BorderRadiusGeometry{BorderRadiusGeometry resolve(TextDirection d)=>this;RRect toRRect(Rect r)=>RRect(r,2);}
class RRect{RRect(this.rect,this.radius);final Rect rect;final double radius;}
class Paint{String color='';}
class Curve{const Curve();double transform(double x)=>0;}
class Canvas{final List<List<dynamic>>commands=[];void drawRRect(RRect r,Paint p)=>commands.add(['rrect',p.color,r.rect.left,r.rect.top,r.rect.right,r.rect.bottom,r.radius]);void drawRect(Rect r,Paint p)=>commands.add(['rect',p.color,r.left,r.top,r.right,r.bottom]);void drawCircle(Offset o,double radius,Paint p)=>commands.add(['circle',p.color,o.dx,o.dy,radius]);}
class PainterAdapter{double?value;double?trackGap=4,stopIndicatorRadius=2;Color trackColor='track',valueColor='active';Color?stopIndicatorColor='stop';BorderRadiusGeometry?indicatorBorderRadius=BorderRadiusGeometry();TextDirection textDirection=TextDirection.ltr;double animationValue=0;final line1Head=const Curve(),line1Tail=const Curve(),line2Head=const Curve(),line2Tail=const Curve();}
void main(List<String>args){final cases=jsonDecode(File(args.single).readAsStringSync())as List;final result=cases.map((r){final painter=SourcePainter()..value=(r['value']as num).toDouble();final c=Canvas();painter.paint(c,Size((r['width']as num).toDouble(),4));return c.commands;}).toList();stdout.write(jsonEncode(result));}
