// Explicit host-object/SkParagraph boundary. Real CanvasKit raster evidence is
// recorded separately; this mock checks component binding and ownership only.
const paragraphs=[];
module.exports={
 Canvas:'MockCanvas',Paragraph:'MockParagraph',RoundedRect:'MockRoundedRect',
 TextAlign:{Left:0,Center:1,Right:2,Justify:3},__paragraphs:paragraphs,
 Skia:{Color:c=>c,ParagraphBuilder:{Make:style=>{
  const p={style,text:'',layout:()=>{},getMaxIntrinsicWidth:()=>28,getLongestLine:()=>28,getHeight:()=>20,getLineMetrics:()=>[{left:0,width:28,height:20,baseline:15}]};
  paragraphs.push(p);const b={addText:t=>{p.text=t;return b;},build:()=>p,dispose:()=>{}};return b;
 }}},
};
