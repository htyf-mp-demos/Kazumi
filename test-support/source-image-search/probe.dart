import 'dart:convert';
import 'dart:io';
import 'source-model.dart';
part 'source-helpers.dart';part 'source-layout.dart';
class Constraints { Constraints(this.maxWidth,this.maxHeight); final double maxWidth,maxHeight; }
class Window { Window(this.width,this.height);final double width,height; }
double number(dynamic value)=>(value as num).toDouble();
Map display(ResultItem result)=>{'title':_title(result),'episode':_episode(result.episode),'similarity':_similarity(result),'time':_timeRange(result),'videoValid':_parseHttpUrl(result.video??'')!=null};
void main(List<String>args){
 final rows=jsonDecode(File(args.single).readAsStringSync())as List;
 final output=rows.map((raw){
  final r=raw as Map<String,dynamic>;
  try {
   switch(r['kind']){
    case 'url': final uri=_parseHttpUrl(r['value']);return {'name':r['name'],'valid':uri!=null,'normalized':uri?.toString(),'host':uri?.host};
    case 'layout':return {'name':r['name'],'layout':sourceLayout(r)};
    case 'json':final result=ImageSearchItem.fromJson(jsonDecode(r['raw'])as Map<String,dynamic>);final sorted=[...?result.result]..sort((a,b)=>(b.similarity??0).compareTo(a.similarity??0));return {'name':r['name'],'ok':true,'error':result.error,'results':sorted.map(display).toList(),'order':sorted.map((r)=>r.filename).toList()};
    default:throw StateError('unknown case');
   }
  }catch(error){return {'name':r['name'],'ok':false};}
 }).toList();stdout.write(jsonEncode(output));
}
