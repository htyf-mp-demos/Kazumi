import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:dio/dio.dart';
import 'package:dio/io.dart';
import 'package:kazumi/request/core/network_exception.dart';
import 'package:kazumi/request/clients/plugin_site_client.dart';

// Only this isolated case adapts the socket-open operation. Real loopback cases
// use unchanged dart:io HttpClient through the actual Dio IO adapter.
class DelayedOpenClient implements HttpClient {
  @override Duration? connectionTimeout;
  @override Future<HttpClientRequest> openUrl(String method, Uri url) async {
    await Future<void>.delayed(const Duration(seconds:13));
    return UnusedRequest();
  }
  @override void close({bool force=false}) {}
  @override dynamic noSuchMethod(Invocation i) => throw StateError('Unexpected mocked IO member: ${i.memberName}');
}
class UnusedRequest implements HttpClientRequest {
  @override dynamic noSuchMethod(Invocation i) => throw StateError('Timed-out request must not be used: ${i.memberName}');
}
Future<Map<String,dynamic>> run(Map<String,dynamic> c,String base) async {
 final watch=Stopwatch()..start(), token=CancelToken(); Timer? cancel;
 final dio=Dio(BaseOptions(connectTimeout:const Duration(seconds:12),receiveTimeout:const Duration(seconds:12),responseType:ResponseType.plain,validateStatus:(s)=>s!=null&&s>=200&&s<300));
 final fake=c['id']=='connection-open-delay';if(fake)dio.httpClientAdapter=IOHttpClientAdapter(createHttpClient:()=>DelayedOpenClient());
 return await runZoned(() async {
 final cancelMs=c['cancelMs'];if(cancelMs!=null)cancel=Timer(Duration(milliseconds:cancelMs),()=>token.cancel('fixture-cancel'));
 final result=<String,dynamic>{'id':c['id'],'ioBoundary':fake?'controlled-open Future; actual Dio timeout timer':'actual DartIO loopback HTTP'};
 Response<dynamic>? observed;
 dio.interceptors.add(InterceptorsWrapper(onResponse:(r,h){observed=r;h.next(r);},onError:(e,h){observed=e.response;h.next(e);}));
 try {
  final target='$base/${c['id']}?client=source';
  if(c['cookiePair']==true)await PluginSiteClient.instance.requestText('$target&phase=1',method:'GET',headers:{'X-Fixture':'idle166'});
  final text=await PluginSiteClient.instance.requestText('${target}${c['cookiePair']==true?'&phase=2':''}',method:c['method']??'GET',headers:{'Content-Type':c['requestContentType']??'application/x-www-form-urlencoded','X-Fixture':'idle166',...?c['requestHeaders'] as Map?},data:c['body'],cancelToken:token);
  result.addAll({'success':true,'status':observed?.statusCode,'body':text});
 }
 on NetworkException catch(mapped){final raw=mapped.rawError;result.addAll({'success':false,'dioType':raw is DioException?raw.type.name:null,'type':mapped.type.name,'message':mapped.message,'text':mapped.toString(),'status':mapped.statusCode,'body':raw is DioException?raw.response?.data:null,'rawErrorIsDio':raw is DioException});}
 catch(e,s){result.addAll({'unexpectedError':e.toString(),'stack':s.toString()});}
 finally {watch.stop();cancel?.cancel();dio.close(force:true);result['elapsedMs']=watch.elapsedMilliseconds;}
 stdout.writeln(jsonEncode({'event':'source-case','id':c['id'],'success':result['success'],'type':result['type'],'elapsedMs':result['elapsedMs']}));return result;
 },zoneValues:{#dio:dio});
}
Future<void> main(List<String> args) async {final cases=(jsonDecode(File(args[1]).readAsStringSync()) as List).cast<Map<String,dynamic>>();final results=await Future.wait(cases.map((c)=>run(c,args[0])));File(args[2]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(results)}\n');}
