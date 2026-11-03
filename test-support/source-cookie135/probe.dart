import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'package:kazumi/services/plugin/plugin_cookie_manager.dart';

Future<Map<String,Object?>> snapshot(String rule,String url) async {
  final manager=PluginCookieManager.instance;
  final uri=Uri.tryParse(url);
  final cookies=uri==null?[]:await manager.loadForRequest(rule,uri);
  return {'header':cookies.map((c)=>'${c.name}=${c.value}').join('; '),'ua':manager.userAgentFor(rule)};
}
Future<Map<String,Object?>> execute(Map<String,dynamic> scenario) async {
  final output=<Object?>[];
  for(final raw in scenario['actions']) {
    final a=Map<String,dynamic>.from(raw);
    switch(a['op']) {
      case 'save': await PluginCookieManager.instance.saveFromWebView(a['rule'],a['url'],a['cookie'],userAgent:a['ua']);break;
      case 'read': output.add(await snapshot(a['rule'],a['url']));break;
      // A fresh isolate executes the actual manager's new singleton, with no cookie/storage stub.
      case 'restart': output.add(await Isolate.run(()=>snapshot('rule','https://example.test/search')));break;
    }
  }
  return {'id':scenario['id'],'reads':output};
}
Future<void>main(List<String>args)async {
  final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;
  final out=<Object?>[];
  for(final c in cases)out.add(await Isolate.run(()=>execute(Map<String,dynamic>.from(c))));
  File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');
  stdout.writeln('Actual Source cookie manager with cookie_jar4.0.9: ${out.length} scenarios');
}
