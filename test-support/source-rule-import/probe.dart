import 'dart:convert';import 'dart:io';
part 'source-plugin-model.dart';part 'source-api-config.dart';part 'source-anti-config.dart';part 'source-import.dart';part 'source-encoding.dart';
class ApiEndpoints {static const int apiLevel=9;}
Map<String,dynamic> dto(Plugin p){final result=<String,dynamic>{'ok':true};try{result['encoded']=jsonEncode(p.toJson());}catch(e){result['encodeError']=e.toString();}try{result['requiresNewer']=p.requiresNewerClient;}catch(e){result['requiresError']=e.toString();}return result;}
Object? run(Map<String,dynamic> c){try{switch(c['kind']){
 case 'dto':return dto(Plugin.fromJson(Map<String,dynamic>.from(jsonDecode(c['text']))));
 case 'template':return dto(Plugin.fromTemplate());
 case 'decode':return {'ok':true,'text':kazumiBase64ToJson(c['text'])};
 case 'encode':return {'ok':true,'text':jsonToKazumiBase64(c['text'])};
 case 'import':final r=PluginImportParser.parse(c['text']);final result=<String,dynamic>{'ok':true,'duplicates':r.duplicateCount,'failures':r.failures};try{result['encoded']=jsonEncode([for(final p in r.plugins)p.toJson()]);}catch(e){result['encodeError']=e.toString();}return result;
}}catch(e){return {'ok':false,'error':e.toString()};}throw StateError('unknown case');}
Future<void> main()async{final cases=jsonDecode(await stdin.transform(utf8.decoder).join()) as List;stdout.write(jsonEncode([for(final c in cases)run(Map<String,dynamic>.from(c))]));}
