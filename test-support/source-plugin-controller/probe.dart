import 'dart:async';import 'dart:collection';import 'dart:convert';import 'dart:io';import 'dart:math';
part 'adapters.dart';part 'source-controller.dart';part 'source-catalog-item.dart';part 'source-version.dart';part 'source-queue.dart';part 'source-single-flight.dart';part 'source-feedback.dart';
Future<Object?> run(Map<String,dynamic> c) async {
 if(c['kind']=='version'){final p=PluginsController();return p._remoteIsNewer(c['local'],c['remote']);}
 if(c['kind']=='name')return pluginNameKey(c['value']);
 if(c['kind']=='message'){final r=c['value'];return _batchUpdateMessage(PluginBatchUpdateResult(candidates:r['candidates'],updated:r['updated'],requiresNewerClient:r['requiresNewerClient'],failed:r['failed'],notNewer:r['notNewer']));}
 final writes=<Object?>[],errors=<String>[],downloads=<String>[],steps=<Object?>[];var catalogCalls=0,writeIndex=0;
 final p=PluginsController(catalogLoader:()async{catalogCalls++;if(c['catalogFailure']==true)throw StateError('catalog');return [for(final row in c['catalog']??[])PluginHTTPItem.fromJson(Map<String,dynamic>.from(row))];},pluginLoader:(name)async{downloads.add(name);final raw=c['payloads'][name];if(raw==null||raw=='error')throw StateError('download');return Plugin.fromJson(Map<String,dynamic>.from(raw));},pluginJsonWriter:(json)async{writeIndex++;writes.add(jsonDecode(json));if((c['failWrites']??[]).contains(writeIndex))throw StateError('disk');},errorReporter:(m,e,s){errors.add(m);});
 p.pluginList.addAll([for(final row in c['rules']??[])Plugin.fromJson(Map<String,dynamic>.from(row))]);
 if(c['refresh']==true){try{await p.refreshPluginCatalog();}catch(_){}}
 for(final op in c['operations']){try{switch(op['kind']){
 case 'startup':steps.add(await p.checkPluginUpdatesOnStartup(enabled:op['enabled']));
 case 'status':steps.add(p.pluginUpdateStatus(Plugin.fromJson(Map<String,dynamic>.from(op['rule']))).name);
 case 'single':steps.add((await p.tryUpdatePluginByName(op['name'])).name);
 case 'batch':final r=await p.tryUpdateAllPlugin(ensureCatalog:op['ensure']??true);steps.add({'candidates':r.candidates,'updated':r.updated,'requiresNewerClient':r.requiresNewerClient,'failed':r.failed,'notNewer':r.notNewer});
 case 'import':await p.updatePlugins([for(final row in op['rules'])Plugin.fromJson(Map<String,dynamic>.from(row))]);steps.add(null);
 case 'remove':await p.removePlugins(Set<String>.from(op['names']));steps.add(null);
 case 'reorder':await p.onReorder(op['from'],op['to']);steps.add(null);
 }}catch(_){steps.add('error');}}
 return {'steps':steps,'rules':[for(final r in p.pluginList)r.toJson()],'writes':writes,'errors':errors,'downloads':downloads,'catalogCalls':catalogCalls};
}
Future<void> main()async{final data=jsonDecode(await stdin.transform(utf8.decoder).join()) as List;final out=<Object?>[];for(final c in data)out.add(await run(Map<String,dynamic>.from(c)));stdout.write(jsonEncode(out));}
