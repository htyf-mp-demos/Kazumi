import 'dart:convert';import 'dart:io';import 'source-state.dart';import 'source-repository.dart';import 'source-commit.dart';import 'adapters.dart' as adapter;
Future<Map<String,dynamic>> run(Map<String,dynamic> row)async{
 switch(row['kind']){
 case 'codec':try{var state=DanmakuShieldSyncState();for(final text in row['documents'] as List){state=state.merge(DanmakuShieldSyncState.decode(text));}return {'ok':true,'encoded':state.encode(),'rules':state.rules,'latest':state.latestTimestamp.toString()};}catch(_){return {'ok':false};}
 case 'repository':
  adapter.GStorage.settings={'id':'local','state':row['saved']??'','corrupt':''};adapter.GStorage.shieldList=adapter.RuleBox();for(final word in row['rules'] as List){adapter.GStorage.shieldList.data[word]=word;}
  final repository=DanmakuShieldRepository(),events=<String>[],steps=<Map<String,dynamic>>[];final subscription=repository.changes.listen((e)=>events.add(e.name));
  for(final raw in row['operations'] as List){final operation=raw as Map<String,dynamic>;adapter.DateTime.clock=operation['clock']??1000;dynamic changed;var ok=true;
   try{switch(operation['op']){case 'initialize':await repository.initialize();break;case 'set':changed=await repository.setRule(operation['rule'],deleted:operation['deleted']);break;case 'merge':await repository.mergeSyncState(DanmakuShieldSyncState.decode(operation['document']));break;}}catch(_){ok=false;}
   steps.add({'ok':ok,'changed':changed,'rules':repository.getRules(),'saved':adapter.GStorage.settings['state'],'corrupt':adapter.GStorage.settings['corrupt'],'events':[...events]});
  }
  await subscription.cancel();await repository.dispose();return {'steps':steps};
 case 'commit':
  final trace=<String>[],counts=<String,int>{};final files=<String,String>{if(row['temporary']==true)'tmp':'old-temp',if(row['destination']==true)'dest':'old-dest'};
  final faults=(row['faults']??{})as Map<String,dynamic>;
  void call(String key){trace.add(key);final count=(counts[key]??0)+1;counts[key]=count;if(((faults[key]??[])as List).contains(count))throw StateError('fault');}
  var ok=true;
  try{await const WebDavRemoteFileCommitter().replaceFile(sourceFilePath:'local',temporaryPath:'tmp',destinationPath:'dest',remove:(p)async{call('remove-'+p);files.remove(p);},uploadFromFile:(s,p)async{files[p]='partial';call('upload');files[p]='new';},rename:(a,b)async{call('rename');files[b]=files.remove(a)!;},exists:(p)async{call('exists-'+p);return files.containsKey(p);});}catch(_){ok=false;}
  return {'ok':ok,'trace':trace,'files':files};
 default:throw StateError('Unknown case');
 }
}
void main(List<String> args)async{final rows=jsonDecode(File(args.single).readAsStringSync())as List;final results=[];for(final row in rows){results.add(await run(Map<String,dynamic>.from(row)));}stdout.write(jsonEncode(results));}
