import 'dart:convert';import 'dart:io';
List ops=[];Map current={};class Color{final int value;const Color(this.value);}class Colors{static const black=Color(0xff000000),green=Color(0xff4caf50);}enum PaintingStyle{fill,stroke}enum TextAlign{left}enum TextDirection{ltr}class FontWeight{static final values=List.generate(9,(i)=>i);}class Paint{Object? shader;Color color=Colors.black;PaintingStyle style=PaintingStyle.fill;double strokeWidth=0;}class Rect{final double left,top,right,bottom;Rect.fromLTRB(this.left,this.top,this.right,this.bottom);Rect.fromLTWH(double x,double y,double w,double h):this.fromLTRB(x,y,x+w,y+h);}class Offset{final double dx,dy;Offset(this.dx,this.dy);}class LinearGradient{const LinearGradient({required List<Color> colors});Object createShader(Rect r)=>Object();}
class ParagraphStyle{ParagraphStyle({Object?textAlign,Object?fontWeight,Object?textDirection,Object?maxLines,Object?fontFamily});}class TextStyle{TextStyle({Object?fontSize,Object?foreground,Object?fontFamily});}class ParagraphConstraints{const ParagraphConstraints({required double width});}class Paragraph{double get maxIntrinsicWidth=>(current['glyphWidth']as num).toDouble();double get height=>(current['glyphHeight']as num).toDouble();void layout(ParagraphConstraints c){}void dispose(){}}class ParagraphBuilder{ParagraphBuilder(ParagraphStyle s);ParagraphBuilder pushStyle(TextStyle s)=>this;ParagraphBuilder addText(String s)=>this;ParagraphBuilder pop()=>this;Paragraph build()=>Paragraph();}
class Image{final int width,height;Image(this.width,this.height);}class Picture{Image toImageSync(int w,int h)=>Image(w,h);void dispose(){}}class PictureRecorder{Picture endRecording()=>Picture();}class Canvas{Canvas(PictureRecorder p);void scale(double d)=>ops.add({'op':'scale','value':d});void drawParagraph(Paragraph p,Offset o)=>ops.add({'op':'paragraph','x':o.dx,'y':o.dy});void drawRect(Rect r,Paint p)=>ops.add({'op':'rect','bounds':[r.left,r.top,r.right,r.bottom],'color':p.color.value,'stroke':p.strokeWidth,'style':p.style.name});}
class DanmakuContentItem{bool selfSend=false,isColorful=false;int?count;String text='new';}

class DmUtils{static final Paint _selfSendPaint=Paint()..style=PaintingStyle.stroke..color=Colors.green;
  static Image recordDanmakuImage({
    required Paragraph contentParagraph,
    required DanmakuContentItem content,
    required double fontSize,
    required int fontWeight,
    required double strokeWidth,
    required double devicePixelRatio,
    String? fontFamily,
  }) {
    double w = contentParagraph.maxIntrinsicWidth + strokeWidth;
    double h = contentParagraph.height + strokeWidth;

    final offset = Offset(
      (strokeWidth / 2.0) + (content.selfSend ? 2.0 : 0.0),
      strokeWidth / 2.0,
    );

    final rec = PictureRecorder();
    final canvas = Canvas(rec)..scale(devicePixelRatio);

    if (strokeWidth != 0) {
      final builder = ParagraphBuilder(ParagraphStyle(
        textAlign: TextAlign.left,
        fontWeight: FontWeight.values[fontWeight],
        textDirection: TextDirection.ltr,
        maxLines: 1,
        fontFamily: fontFamily,
      ));
      final Paint strokePaint = Paint()
        ..shader = content.isColorful
            ? const LinearGradient(
                    colors: [Color(0xFFF2509E), Color(0xFF308BCD)])
                .createShader(Rect.fromLTWH(0, 0, w, h))
            : null
        ..style = PaintingStyle.stroke
        ..strokeWidth = strokeWidth;

      if (!content.isColorful) {
        strokePaint.color = Colors.black;
      }

      if (content.count case final count?) {
        builder
          ..pushStyle(TextStyle(
            fontSize: fontSize * 0.6,
            foreground: strokePaint,
            fontFamily: fontFamily,
          ))
          ..addText('($count)')
          ..pop();
      }

      builder
        ..pushStyle(TextStyle(
            fontSize: fontSize,
            foreground: strokePaint,
            fontFamily: fontFamily))
        ..addText(content.text);

      final strokeParagraph = builder.build()
        ..layout(const ParagraphConstraints(width: double.infinity));

      canvas.drawParagraph(strokeParagraph, offset);
      strokeParagraph.dispose();
    }

    canvas.drawParagraph(contentParagraph, offset);

    if (content.selfSend) {
      w += 4;
      canvas.drawRect(Rect.fromLTRB(0, 0, w, h), _selfSendPaint);
    }

    final pic = rec.endRecording();
    final img = pic.toImageSync(
      (w * devicePixelRatio).ceil(),
      (h * devicePixelRatio).ceil(),
    );
    pic.dispose();
    return img;
  }

}
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=[];for(final c in cases){current=c;ops=[];DmUtils._selfSendPaint.strokeWidth=(c['stroke']as num).toDouble();final image=DmUtils.recordDanmakuImage(contentParagraph:Paragraph(),content:DanmakuContentItem()..selfSend=c['selfSend'],fontSize:24,fontWeight:6,strokeWidth:(c['stroke']as num).toDouble(),devicePixelRatio:(c['dpr']as num).toDouble());out.add({'id':c['id'],'widthPixels':image.width,'heightPixels':image.height,'ops':[...ops]});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} complete original image painter cases');}