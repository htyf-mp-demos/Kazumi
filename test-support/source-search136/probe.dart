import 'dart:async';import 'dart:convert';import 'dart:io';import 'dart:isolate';
import 'package:kazumi/services/plugin/plugin_search_service.dart';
import 'package:kazumi/pages/info/info_controller.dart';
import 'package:kazumi/plugins/plugins_controller.dart';
import 'package:kazumi/plugins/plugins.dart';
import 'package:kazumi/modules/search/plugin_search_module.dart';
import 'package:kazumi/services/plugin/rule_engine_models.dart';
import 'package:kazumi/services/logging/logger.dart';
Future<Object>execute(Map<String,dynamic>c)async{
final info=InfoController(),plugins=PluginsController();plugins.pluginList.addAll([for(final n in c['names'])Plugin(n)]);
final service=PluginSearchService(infoController:info,pluginsController:plugins);final snapshots=<Object>[];final harvestResults=<bool>[];
for(final a in c['actions']){switch(a['op']){
case 'start':requestSeed=a['id'];unawaited(service.querySource(a['keyword'],a['name']));break;
case 'all':requestSeed=a['id'];unawaited(service.queryAllSource(a['keyword']));break;
case 'resolve':requests[a['id']]!.result.complete(PluginSearchResponse(pluginName:a['id'].split(':').last,data:[for(final i in a['data'])SearchItem(name:i['name'],src:i['src'])]));break;
case 'reject':Object error;switch(a['kind']){case 'captcha':error=CaptchaRequiredException(a['name']);break;case 'noResult':error=NoResultException(a['name']);break;case 'searchError':error=SearchErrorException(a['name']);break;default:error=StateError('fixture');}requests[a['id']]!.result.completeError(error);break;
case 'harvest':harvestResults.add(service.applyHarvestedSearchResult(a['name'],a['html']));break;
case 'rules':plugins.pluginList..clear()..addAll([for(final n in a['names'])Plugin(n)]);break;
case 'cancel':service.cancel();break;}
await Future<void>.delayed(Duration.zero);
final groups=<Object>[];for(final plugin in plugins.pluginList){final seen=<String>{};final data=<Object>[];for(final response in info.pluginSearchResponseList){if(response.pluginName!=plugin.name)continue;for(final i in response.data){if(seen.add(i.src))data.add({'name':i.name,'src':i.src});}}groups.add({'name':plugin.name,'status':(info.pluginSearchStatus[plugin.name]??PluginSearchStatus.pending).name,'data':data,'valid':plugins.validityTracker.isSearchValid(plugin.name)});}
snapshots.add({'groups':groups,'requests':{for(final e in requests.entries)e.key:{'keyword':e.value.keyword,'cancelled':e.value.token.cancelled}},'harvest':List<bool>.of(harvestResults),'logs':List.of(searchLogs)});
}return {'id':c['id'],'snapshots':snapshots};}
Future<void>main(List<String>args)async{final out=<Object>[];for(final c in jsonDecode(File(args[0]).readAsStringSync()))out.add(await Isolate.run(()=>execute(Map<String,dynamic>.from(c))));File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');stdout.writeln('Actual unchanged Source search service/validity/session: ${out.length} scenarios');}
