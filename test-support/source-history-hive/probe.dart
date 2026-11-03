import 'dart:convert';import 'dart:io';import 'dart:math';import 'dart:math' as math;import 'dart:typed_data';import 'dart:collection';
part 'binary-binary_reader.dart';
part 'binary-binary_writer.dart';
part 'binary-binary_reader_impl.dart';
part 'binary-binary_writer_impl.dart';
part 'binary-frame.dart';
part 'binary-frame_helper.dart';
part 'crypto-crc32.dart';
part 'crypto-hive_cipher.dart';
part 'hive_error.dart';
part 'registry-type_adapter.dart';
part 'registry-type_registry.dart';
part 'registry-type_registry_impl.dart';
part 'adapters-date_time_adapter.dart';
part 'adapters-big_int_adapter.dart';
part 'adapters-duration_adapter.dart';
part 'adapters-ignored_type_adapter.dart';
part 'util-extensions.dart';
part 'box-default_key_comparator.dart';
part 'bangumi_item.g.dart';
part 'bangumi_tag.g.dart';
part 'collect_module.g.dart';
part 'collect_change_module.g.dart';
part 'merge-collect_sync_merger.dart';
part 'merge-collect_type.dart';
part 'merge-collect_type_mapper.dart';
part 'merge-bangumi_collection_type.dart';
part 'merge-sync_priority.dart';
part 'adapters.dart';
part 'history_module.dart';
part 'history_module.g.dart';
part 'history_sync.dart';
Object? parse(dynamic v){if(v is List)return v.map(parse).toList();if(v is! Map)return v;switch(v['kind']){case 'int':return int.parse(v['value']);case 'double':return double.parse(v['value'].toString());case 'date':return v['legacy']==true?DateTimeWithoutTZ.fromMillisecondsSinceEpoch(v['millis']):DateTime.fromMillisecondsSinceEpoch(v['millis'],isUtc:v['utc']==true);case 'strings':return (v['values'] as List).cast<String>();case 'ints':return (v['values'] as List).map((n)=>int.parse(n.toString())).toList();case 'bytes':return Uint8List.fromList((v['values'] as List).cast<int>());case 'map':return {for(final e in v['entries'] as List)parse(e[0]):parse(e[1])};case 'tag':return BangumiTag(name:v['name'],count:v['count']??0,totalCount:v['totalCount']??0);case 'item':return BangumiItem(id:v['id'],type:v['type']??2,name:v['name']??'',nameCn:v['nameCn']??'',summary:v['summary']??'',airDate:v['airDate']??'',airWeekday:v['airWeekday']??0,rank:v['rank']??0,images:Map<String,String>.from(v['images']??{}),tags:(v['tags'] as List? ??[]).map((t)=>parse(t) as BangumiTag).toList(),alias:(v['aliases'] as List? ??[]).cast<String>(),ratingScore:(v['ratingScore']??0).toDouble(),votes:v['votes']??0,votesCount:(v['votesCount'] as List? ??[]).cast<int>(),info:v['info']??'');case 'collect':return CollectedBangumi(parse(v['item']) as BangumiItem,parse(v['time']) as DateTime,v['type']);case 'change':return CollectedBangumiChange(v['id'],v['bangumiID'],v['action'],v['type'],v['timestamp']);}throw StateError('Invalid fixture');}
dynamic normalized(dynamic v){if(v is History)return {'kind':'history','value':HistorySyncCodec.historyToJson(v)};if(v is DateTime)return {'kind':'date','millis':v.millisecondsSinceEpoch,'utc':v.isUtc};if(v is BangumiTag)return {'kind':'tag','name':v.name,'count':v.count,'totalCount':v.totalCount};if(v is BangumiItem)return {'kind':'item','id':v.id,'type':v.type,'name':v.name,'nameCn':v.nameCn,'summary':v.summary,'airDate':v.airDate,'airWeekday':v.airWeekday,'rank':v.rank,'images':v.images,'tags':v.tags.map(normalized).toList(),'aliases':v.alias,'ratingScore':v.ratingScore,'votes':v.votes,'votesCount':v.votesCount,'info':v.info};if(v is CollectedBangumi)return {'kind':'collect','item':normalized(v.bangumiItem),'time':normalized(v.time),'type':v.type};if(v is CollectedBangumiChange)return {'kind':'change','id':v.id,'bangumiID':v.bangumiID,'action':v.action,'type':v.type,'timestamp':v.timestamp};if(v is int)return {'kind':'int','value':v.toString()};if(v is double)return {'kind':'double','value':v.toString()};if(v is Uint8List)return {'kind':'bytes','values':v.toList()};if(v is List)return v.map(normalized).toList();if(v is Map)return {'kind':'map','entries':v.entries.map((e)=>[normalized(e.key),normalized(e.value)]).toList()};return v;}
void rawWrite(BinaryWriterImpl writer,dynamic value){if(value is Map&&value['kind']=='raw'){writer.writeTypeId(value['type']);writer.writeByte((value['fields']as List).length);for(final f in value['fields']){writer.writeByte(f[0]);rawWrite(writer,f[1]);}}else if(value is Map&&value['kind']=='map'){writer.writeTypeId(11);writer.writeUint32((value['entries']as List).length);for(final entry in value['entries']){rawWrite(writer,entry[0]);rawWrite(writer,entry[1]);}}else{writer.write(parse(value));}}
Map run(Map row,TypeRegistryImpl registry){if(row['kind']=='merge'){final result=CollectSyncMerger.mergeWebDav(localCollectibles:(row['local']as List).map((v)=>parse(v)as CollectedBangumi).toList(),localChanges:(row['localChanges']as List).map((v)=>parse(v)as CollectedBangumiChange).toList(),remoteCollectibles:(row['remote']as List).map((v)=>parse(v)as CollectedBangumi).toList(),remoteChanges:(row['remoteChanges']as List).map((v)=>parse(v)as CollectedBangumiChange).toList());return {'items':result.collectibles.map(normalized).toList(),'changes':result.changes.map(normalized).toList()};}String? encoded;try{Uint8List bytes;if(row.containsKey('bytes')){bytes=base64Decode(row['bytes']);}else{final writer=BinaryWriterImpl(registry);for(final r in row['frames']){if(r['deleted']==true){writer.writeFrame(Frame.deleted(r['key']));}else if(r['value']is Map&&r['value']['kind']=='raw'){final w=BinaryWriterImpl(registry);rawWrite(w,r['value']);writer.writeFrame(Frame(r['key'],w.toBytes()),verbatim:true);}else{writer.writeFrame(Frame(r['key'],parse(r['value'])));}}bytes=writer.toBytes();encoded=base64Encode(bytes);}final store=Keystore();final offset=FrameHelper().framesFromBytes(bytes,store,registry,null,null);if(offset!=-1)throw StateError('Corrupt bytes');return {'ok':true,if(encoded!=null)'encoded':encoded,'values':store.sorted.map((f)=>{'key':f.key,'value':normalized(f.value)}).toList()};}catch(e){return {'ok':false,if(encoded!=null)'encoded':encoded,'error':e.runtimeType.toString()};}}
void main(List<String>args){final registry=TypeRegistryImpl()..registerAdapter(HistoryAdapter())..registerAdapter(ProgressAdapter())..registerAdapter(BangumiItemAdapter())..registerAdapter(BangumiTagAdapter())..registerAdapter(CollectedBangumiAdapter())..registerAdapter(CollectedBangumiChangeAdapter());final cases=jsonDecode(File(args.single).readAsStringSync())as List;stdout.write(jsonEncode(cases.map((r)=>run(r,registry)).toList()));}
