import 'dart:async';import 'dart:convert';import 'dart:io';import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:kazumi/services/plugin/api_rule_strategy.dart';
import 'package:kazumi/services/plugin/rule_engine_models.dart';
import 'package:kazumi/plugins/api_rule_config.dart';
import 'package:kazumi/request/clients/plugin_site_client.dart';
import 'package:kazumi/request/core/dio_factory.dart';
import 'package:kazumi/plugins/anti_crawler_config.dart';
abstract interface class RuleRequestExecutor {
  Future<String> execute(
    PreparedRuleRequest request,
    RuleExecutionConfig config, {
    CancelToken? cancelToken,
  });
}

class _DefaultRuleRequestExecutor implements RuleRequestExecutor {
  @override
  Future<String> execute(
    PreparedRuleRequest request,
    RuleExecutionConfig config, {
    CancelToken? cancelToken,
  }) async {
    final cookieHeader = request.includeCookies
        ? await _cookieHeaderFor(config.pluginName, request.url)
        : '';
    final verifiedUserAgent = cookieHeader.isNotEmpty
        ? PluginCookieManager.instance.userAgentFor(config.pluginName)
        : null;
    // Header names are lowercased so a rule-supplied 'User-Agent' collides
    // with ours instead of being sent as a second, conflicting header.
    final headers = <String, dynamic>{
      'referer': '${config.baseUrl}/',
      if (cookieHeader.isNotEmpty) 'cookie': cookieHeader,
      for (final entry in request.headers.entries)
        entry.key.toLowerCase(): entry.value,
      // Clearance cookies are bound to the User-Agent they were issued to,
      // so the verified UA overrides the rule's own; sending a different one
      // would make the site serve the challenge page again.
      if (verifiedUserAgent != null) 'user-agent': verifiedUserAgent,
    };
    if (request.method == 'POST') {
      switch (request.bodyType) {
        case ApiBodyType.json:
          headers.putIfAbsent('content-type', () => 'application/json');
          break;
        case ApiBodyType.form:
          headers.putIfAbsent(
            'content-type',
            () => 'application/x-www-form-urlencoded',
          );
          break;
      }
    }
    return PluginSiteClient.instance.requestText(
      request.url,
      method: request.method,
      headers: headers,
      queryParameters: request.query,
      data: request.method == 'POST' ? request.body : null,
      cancelToken: cancelToken,
    );
  }

  Future<String> _cookieHeaderFor(String pluginName, String url) async {
    final uri = Uri.tryParse(url);
    if (uri == null) return '';
    try {
      final cookies =
          await PluginCookieManager.instance.loadForRequest(pluginName, uri);
      return cookies
          .map((cookie) => '${cookie.name}=${cookie.value}')
          .join('; ');
    } catch (_) {
      return '';
    }
  }
}
class CaptureAdapter implements HttpClientAdapter {
  Map<String,Object?>? captured;
  @override Future<ResponseBody> fetch(RequestOptions o,Stream<Uint8List>? stream,Future<void>? cancel)async {
    final bytes=<int>[];if(stream!=null)await for(final part in stream){bytes.addAll(part);}
    captured={'url':o.uri.toString(),'method':o.method,'headers':o.headers.map((k,v)=>MapEntry(k.toLowerCase(),v is List?v.map((x)=>x.toString()).toList():v.toString())),'body':utf8.decode(bytes)};
    return ResponseBody.fromString('{}',200,headers:{'content-type':['application/json']});
  }
  @override void close({bool force=false}){}
}
class PluginCookieManager {
 static final instance=PluginCookieManager();List<Cookie> cookies=[];String? agent;
 Future<List<Cookie>> loadForRequest(String name,Uri uri)async=>cookies;
 String? userAgentFor(String name)=>agent;
}
class DeferredAdapter implements HttpClientAdapter {
 final entered=Completer<void>(),response=Completer<ResponseBody>();int calls=0;
 @override Future<ResponseBody> fetch(RequestOptions o,Stream<Uint8List>?stream,Future<void>?cancel){calls++;entered.complete();return response.future;}
 @override void close({bool force=false}){}
}
Future<void> main(List<String>args)async {
 final input=jsonDecode(File(args[0]).readAsStringSync()) as Map;
 const api=ApiRuleStrategy();final results=<Object?>[];
 for(final c in input['requests']) {
  final adapter=CaptureAdapter();final wire=args.length>2&&args[2]=='wire';DioFactory.pluginDio=Dio(BaseOptions(headers:{'user-agent':'SourceFixtureUA/132','accept-language':'zh-CN'},validateStatus:(s)=>s!=null&&s>=200&&s<300));if(!wire)DioFactory.pluginDio.httpClientAdapter=adapter;
  PluginCookieManager.instance.cookies=[for(final entry in (c['cookies'] as Map? ?? {}).entries)Cookie(entry.key,entry.value)];PluginCookieManager.instance.agent=c['agent'];
  try {
   final request=api.prepareRequest(ApiRequestConfig.fromJson(Map<String,dynamic>.from(c['config'])),Map<String,Object?>.from(c['variables']??{}));
   final response=await _DefaultRuleRequestExecutor().execute(request,RuleExecutionConfig(pluginName:'fixture',baseUrl:c['baseUrl']??'https://fixture.test',searchUrl:'',searchList:'',searchName:'',searchResult:'',chapterRoads:'',chapterResult:'',usePost:false,searchMode:RuleMode.api,chapterMode:RuleMode.api,searchApiConfig:ApiSearchConfig(),chapterApiConfig:ApiChapterConfig(),antiCrawlerConfig:AntiCrawlerConfig.fromJson({})));
   results.add({'id':c['id'],'kind':'request','value':wire?{'response':response}:adapter.captured});
  } catch(e) {results.add({'id':c['id'],'kind':'request','error':e.toString()});}
  DioFactory.pluginDio.close();
 }
 for(final c in input['cancellations']??[]) {
  final adapter=DeferredAdapter(),cancel=CancelToken();DioFactory.pluginDio=Dio()..httpClientAdapter=adapter;
  final config=RuleExecutionConfig(pluginName:'fixture',baseUrl:'https://fixture.test',searchUrl:'',searchList:'',searchName:'',searchResult:'',chapterRoads:'',chapterResult:'',usePost:false,searchMode:RuleMode.api,chapterMode:RuleMode.api,searchApiConfig:ApiSearchConfig(),chapterApiConfig:ApiChapterConfig(),antiCrawlerConfig:AntiCrawlerConfig.fromJson({}));
  if(c['id']=='before-request')cancel.cancel();
  final request=_DefaultRuleRequestExecutor().execute(PreparedRuleRequest(method:'GET',url:'https://fixture.test'),config,cancelToken:cancel);
  if(c['id']=='during-request'){await adapter.entered.future;cancel.cancel();}
  bool cancelled=false;try{await request;}catch(e){cancelled=e is DioException&&e.type==DioExceptionType.cancel;}
  adapter.response.complete(ResponseBody.fromString('{}',200));await Future<void>.delayed(Duration.zero);
  results.add({'id':c['id'],'kind':'cancel','value':{'adapterCalls':adapter.calls,'cancelled':cancelled}});DioFactory.pluginDio.close();
 }
 for(final c in input['responses']) {
  try {
   if(c['kind']=='search') {
    final result=api.parseSearch(c['raw'],ApiSearchConfig.fromJson(Map<String,dynamic>.from(c['config'])));
    results.add({'id':c['id'],'kind':'search','value':{'items':[for(final row in result.items){'name':row.name,'src':row.src}],'fragments':result.matchedFragments,'diagnostics':result.diagnostics}});
   } else if(c['kind']=='chapter') {
    final result=api.parseChapters(c['raw'],ApiChapterConfig.fromJson(Map<String,dynamic>.from(c['config'])),source:c['source']??'source',baseUrl:c['baseUrl']??'https://fixture.test');
    results.add({'id':c['id'],'kind':'chapter','value':{'roads':[for(final road in result.roads){'name':road.name,'data':road.data,'identifier':road.identifier}],'diagnostics':result.diagnostics}});
   } else {
    final found=RestrictedJsonPath.read(jsonDecode(c['raw']),c['path']);
    results.add({'id':c['id'],'kind':'path','value':{'json':jsonEncode(found),'texts':[for(final x in found)x.toString()]}});
   }
  } catch(e){results.add({'id':c['id'],'kind':c['kind'],'error':e.toString()});}
 }
 File(args[1]).writeAsStringSync(jsonEncode(results));
}
