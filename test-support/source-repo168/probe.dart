import 'dart:async';import 'dart:convert';import 'dart:io';import 'dart:typed_data';
import 'package:dio/dio.dart';import 'package:kazumi/request/apis/plugin_catalog_api.dart';import 'package:kazumi/request/clients/rules_repo_client.dart';import 'package:kazumi/request/core/network_exception.dart';import 'package:kazumi/request/core/acceleration_interceptors.dart';import 'package:kazumi/services/network/rules_mirror.dart';
List<Map<String,dynamic>> rows(List<dynamic> items) => [for(final i in items){'name':i.name,'version':i.version,'author':i.author,'useNativePlayer':i.useNativePlayer,'lastUpdate':i.lastUpdate.toString(),'antiCrawlerEnabled':i.antiCrawlerEnabled}];
Map<String,dynamic> parse(Map<String,dynamic> c,String raw){final p=PluginCatalogApi.parsePluginList(raw),items=p.items.toList();if(c['sort']==true)items.sort((a,b)=>b.lastUpdate.compareTo(a.lastUpdate));return {'success':true,'items':rows(items),'skippedItems':p.skippedItems};}
class Capture implements HttpClientAdapter {RequestOptions? observed;Future<ResponseBody> fetch(RequestOptions options,Stream<Uint8List>? stream,Future<void>? cancel)async{observed=options;return ResponseBody.fromString('{}',200);}void close({bool force=false}){}}
Future<Map<String,dynamic>> run(Map<String,dynamic> c,String origin)async{final output=<String,dynamic>{'id':c['id'],'kind':c['kind']},watch=Stopwatch()..start();Dio? dio;Timer? timer;
 try{
 if(c['kind']=='parse'){output.addAll(parse(c,c['raw']));}
 else if(c['kind']=='mirror'){dio=Dio();final adapter=Capture();dio.httpClientAdapter=adapter;dio.interceptors.add(RulesMirrorInterceptor());await runZoned(()=>dio!.get(c['url']),zoneValues:{#mirror:RulesMirror.values.byName(c['mode'])});output.addAll({'success':true,'url':adapter.observed!.uri.toString(),'requiresEch':adapter.observed!.extra['ech']==true});}
 else{dio=Dio(BaseOptions(connectTimeout:Duration(seconds:12),receiveTimeout:Duration(seconds:12),headers:{'user-agent':'repo168-fixed-UA'},validateStatus:(s)=>s!=null&&s>=200&&s<300));final token=CancelToken(),warnings=<String>[];Response<dynamic>? observed;
 dio.interceptors.add(InterceptorsWrapper(onRequest:(o,h){o.path='$origin/${c['id']}?client=source';h.next(o);},onResponse:(o,h){observed=o;h.next(o);},onError:(o,h){observed=o.response;h.next(o);}));
 if(c['cancelMs']!=null)timer=Timer(Duration(milliseconds:c['cancelMs']),()=>token.cancel('fixture-cancel'));
 await runZoned(()async{if(c['cancelMs']!=null){final raw=await RulesRepoClient.instance.getText('$origin/${c['id']}?client=source',cancelToken:token);output.addAll(parse(c,raw));}else{final items=await PluginCatalogApi.getPluginList();output.addAll({'success':true,'items':rows(items),'warnings':warnings});}},zoneValues:{#dio:dio,#warnings:warnings});output['status']=observed?.statusCode;
 }
 }on NetworkException catch(e){output.addAll({'success':false,'errorType':e.type.name,'message':e.message,'text':e.toString(),'status':e.statusCode});}catch(e){output.addAll({'success':false,'errorType':e is FormatException?'format':e.runtimeType.toString(),'text':e.toString()});}
 finally{timer?.cancel();dio?.close(force:true);watch.stop();output['elapsedMs']=watch.elapsedMilliseconds;}
 stdout.writeln(jsonEncode({'event':'source-case','id':c['id'],'success':output['success'],'elapsedMs':output['elapsedMs']}));return output;
}
Future<void> main(List<String> args)async{final cases=(jsonDecode(File(args[1]).readAsStringSync())as List).cast<Map<String,dynamic>>();final immediate=<Map<String,dynamic>>[];for(final c in cases.where((c)=>c['kind']!='wire')){immediate.add(await run(c,args[0]));}final wires=await Future.wait(cases.where((c)=>c['kind']=='wire').map((c)=>run(c,args[0])));File(args[2]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert([...immediate,...wires])}\n');}
