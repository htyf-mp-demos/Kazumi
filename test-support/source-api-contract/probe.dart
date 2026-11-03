import 'dart:convert';
import 'dart:io';
import 'package:kazumi/services/plugin/api_rule_strategy.dart';
import 'package:kazumi/plugins/api_rule_config.dart';
Object? attempt(Object? Function() work) {try{return {'value':work()};}catch(e){return {'error':e.toString()};}}
void main(List<String> args) {
 final input=jsonDecode(File(args[0]).readAsStringSync()) as Map;
 const engine=ApiRuleStrategy();
 final paths=[for(final c in input['paths']) {'id':c['id'],'expression':c['expression'],'validation':attempt(()=>RestrictedJsonPath.validate(c['expression'])),'read':attempt(()=>RestrictedJsonPath.read(c['document'],c['expression']))}];
 final requests=[for(final c in input['requests']) {'id':c['id'],'result':attempt((){final p=engine.prepareRequest(ApiRequestConfig.fromJson(Map<String,dynamic>.from(c['config'])),Map<String,Object?>.from(c['variables']));return {'method':p.method,'url':p.url,'headers':p.headers,'query':p.query,'bodyType':p.bodyType,'body':p.body,'includeCookies':p.includeCookies};})}];
 final json=[for(final c in input['json']) {'id':c['id'],'text':c['text'],'result':attempt((){try{final value=jsonDecode(c['text']);return {'jsonValue':value is double && !value.isFinite ? {'nonFinite':value.toString()} : value};}on FormatException catch(e){return {'jsonError':{'message':e.message,'offset':e.offset,'display':e.toString()}};}})}];
 File(args[1]).writeAsStringSync(const JsonEncoder.withIndent('  ').convert({'paths':paths,'requests':requests,'json':json}));
}
