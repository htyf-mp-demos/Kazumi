import 'dart:async';import 'dart:convert';import 'dart:io';import 'dart:typed_data';import 'package:dio/dio.dart';
import 'operations.dart' as helpers;
import 'package:kazumi/services/plugin/xpath_rule_strategy.dart';import 'package:kazumi/services/plugin/rule_engine_models.dart';import 'package:kazumi/plugins/api_rule_config.dart';import 'package:kazumi/request/clients/plugin_site_client.dart';import 'package:kazumi/request/core/dio_factory.dart';import 'package:kazumi/request/core/network_exception.dart';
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
class PluginCookieManager {static final instance=PluginCookieManager();List<Cookie>cookies=[];String?agent;Future<List<Cookie>>loadForRequest(String name,Uri uri)async=>cookies;String?userAgentFor(String name)=>agent;}
class Adapter implements HttpClientAdapter {Adapter(this.input);final Map input;Map?captured;Future<ResponseBody>fetch(RequestOptions o,Stream<Uint8List>?stream,Future<void>?cancel)async{final bytes=<int>[];if(stream!=null)await for(final part in stream)bytes.addAll(part);captured={'url':o.uri.toString(),'method':o.method,'headers':o.headers.map((k,v)=>MapEntry(k.toLowerCase(),v is List?v.map((x)=>x.toString()).join(', '):v.toString())),'body':utf8.decode(bytes)};return ResponseBody.fromString(input['response']??'<ok/>',input['status']??200,headers:{'content-type':['text/html'],...{for(final e in (input['responseHeaders']??{}).entries)e.key as String:(e.value as List).cast<String>()}});}void close({bool force=false}){}}
Future<void>main(List<String>args)async{final out=<Object>[];for(final c in jsonDecode(File(args[0]).readAsStringSync())){final adapter=Adapter(c);DioFactory.pluginDio=Dio(BaseOptions(validateStatus:(s)=>s!=null&&s>=200&&s<300))..httpClientAdapter=adapter;PluginCookieManager.instance..cookies=[for(final e in (c['cookies']??{}).entries)Cookie(e.key,e.value)]..agent=c['agent'];Object?error;try{final prepared=c['kind']=='search'?const XPathRuleStrategy().prepareSearchRequest(helpers.config(c),c['keyword']):c['kind']=='chapter'?const XPathRuleStrategy().prepareChapterRequest(helpers.config(c),c['raw']):PreparedRuleRequest(method:'GET',url:c['url'],headers:Map<String,dynamic>.from(c['headers']),includeCookies:true);await _DefaultRuleRequestExecutor().execute(prepared,helpers.config(c));}catch(e){error=e is NetworkException?{'text':e.toString(),'type':e.type.name,'statusCode':e.statusCode,'body':(e.rawError as DioException).response?.data}:e.toString();}out.add({'id':c['id'],'request':adapter.captured,if(error!=null)'error':error});DioFactory.pluginDio.close();}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');stdout.writeln('Actual Source executor/client/Dio wire cases: ${out.length}');}
