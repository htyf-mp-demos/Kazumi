import 'dart:convert';
import 'dart:io';
part 'merger.dart';part 'type.dart';part 'remote-type.dart';part 'mapper.dart';part 'priority.dart';
// Explicit storage/remote DTO adapters, Source merge code is unchanged.
class BangumiItem {BangumiItem(this.id,this.marker);final int id;final String marker;}
class CollectedBangumi {CollectedBangumi(this.bangumiItem,this.time,this.type);final BangumiItem bangumiItem;final DateTime time;final int type;}
class BangumiCollection {BangumiCollection(this.bangumiId,this.type,this.updatedAt,this.marker);final int bangumiId;final BangumiCollectionType type;final DateTime updatedAt;final String marker;BangumiItem toBangumiItem()=>BangumiItem(bangumiId,marker);}
class CollectedBangumiChange {CollectedBangumiChange(this.id,this.timestamp,this.bangumiID,this.type,this.action);final int id,bangumiID,type,action;final DateTime timestamp;}
void main(List<String>args){final cases=jsonDecode(File(args.single).readAsStringSync()) as List;final output=cases.map((raw){final local=(raw['local'] as List).map((r)=>CollectedBangumi(BangumiItem(r['id'],r['marker']),DateTime.fromMillisecondsSinceEpoch(r['time']),r['type'])).toList();final remote=(raw['remote'] as List).map((r)=>BangumiCollection(r['id'],BangumiCollectionType.fromValue(r['type']),DateTime.fromMillisecondsSinceEpoch(r['time']),r['marker'])).toList();final priority={'local':BangumiSyncPriority.localFirst,'remote':BangumiSyncPriority.bangumiFirst,'newest':BangumiSyncPriority.timeFirst}[raw['priority']]!;
final p=CollectSyncMerger.planBangumi(localCollectibles:local,remoteCollections:remote,priority:priority);
List upload(List<BangumiUploadMutation> rows)=>[for(final r in rows){'id':r.bangumiId,'type':r.type}];
List localRows(List<BangumiLocalMutation> rows)=>[for(final r in rows){'id':r.collectible.bangumiItem.id,'type':r.collectible.type,'time':r.collectible.time.millisecondsSinceEpoch,'marker':r.collectible.bangumiItem.marker,'action':r.changeAction}];
return {'localOnly':upload(p.localOnlyUploads),'remoteOnly':localRows(p.remoteOnlyPuts),'uploads':upload(p.conflictUploads),'updates':localRows(p.conflictLocalUpdates),'total':p.totalOperations};}).toList();stdout.write(jsonEncode(output));}
