import 'dart:convert';import 'dart:io';import 'dart:math';
part 'history_sync.dart';
part 'history_module.dart';
part 'bangumi_tag.dart';
part 'item.dart';
Map stable(HistorySyncSnapshot value) => value.toJson()..['generatedAt']=0;
Map run(Map row) {
  try {
    switch(row['kind']) {
      case 'utf8':
        return {'ok':true,'decoded':utf8.decode((row['bytes'] as List).cast<int>(),allowMalformed:row['tolerate']==true)};
      case 'lines':
        final events=HistorySyncCodec.eventsFromJsonLines(row['content']);
        return {'ok':true,'events':events.map((e)=>e.toJson()).toList(),'encoded':HistorySyncCodec.eventsToJsonLines(events),'versions':events.map((e)=>e.version).toList()};
      case 'history':
        final history=HistorySyncCodec.historyFromJson(Map<String,dynamic>.from(row['value']));
        return {'ok':true,'history':HistorySyncCodec.historyToJson(history),'key':history.key,'snapshot':stable(HistorySyncSnapshot.fromHistories([history]))};
      case 'snapshot':
        final snapshot=HistorySyncSnapshot.fromJson(Map<String,dynamic>.from(row['value']));
        return {'ok':true,'snapshot':stable(HistorySyncState.fromSnapshot(snapshot).toSnapshot())};
      case 'merge':
        final snapshot=HistorySyncSnapshot.fromJson(Map<String,dynamic>.from(row['snapshot']??{'generatedAt':0}));
        final events=(row['events'] as List).map((e)=>HistorySyncEvent.fromJson(Map<String,dynamic>.from(e))).toList();
        if(row['mode']=='direct') return {'ok':true,'snapshot':stable(HistorySyncMerger.merge(snapshot:snapshot,events:events))};
        final merger=HistorySyncStreamMerger(snapshot)..addAll(events);
        return {'ok':true,'snapshot':stable(merger.snapshot())};
      default:throw StateError('Unknown fixture');
    }
  } catch(e) {return {'ok':false,'error':e.runtimeType.toString()};}
}
void main(List<String>args) {
 final rows=jsonDecode(File(args.single).readAsStringSync()) as List;
 stdout.write(jsonEncode(rows.map((r)=>run(r)).toList()));
}
