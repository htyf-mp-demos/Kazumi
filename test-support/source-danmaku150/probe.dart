import 'dart:io';import 'dart:convert';
import 'package:kazumi/modules/danmaku/danmaku_module.dart';
import 'package:kazumi/utils/danmaku.dart';
import 'package:kazumi/request/apis/danmaku_api.dart';
import 'package:kazumi/request/clients/danmaku_client.dart';
import 'package:kazumi/pages/player/controller/player_danmaku_controller.dart';
import 'package:kazumi/pages/download/download_controller.dart';
import 'package:kazumi/services/storage/storage.dart';
import 'package:canvas_danmaku/canvas_danmaku.dart' as canvas;
import 'episode_ref.dart';import 'cache_probe.dart';
Map<String,dynamic> entry(DanmakuEntry e)=>{'time':e.time.toString(),'type':e.type.toString(),'text':e.message,'source':e.source,'color':'#${((e.color.r*255).round()<<16|(e.color.g*255).round()<<8|(e.color.b*255).round()).toRadixString(16).padLeft(6,'0')}','raw':e.toJson()};
List<DanmakuEntry> entries(dynamic rows)=>[for(final row in rows)DanmakuEntry.fromJson(row)];
List<Map<String,dynamic>> snapshot(PlayerDanmakuController p)=>[for(final second in p.danDanmakus.entries){'second':second.key.toString(),'entries':second.value.map(entry).toList()}];
Future<void> main(List<String> args)async{
 final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[];
 for(final c in cases){
  final id=c['id'];DanmakuClient.fixtures={};DanmakuClient.trace=[];
  GStorage.values[SettingsKeys.danmakuChConvert]=c['conversion']??0;GStorage.values[SettingsKeys.danmakuDeduplication]=false;
  final download=DownloadController();final controller=PlayerDanmakuController(isLocalPlayback:()=>false,downloadController:download)..canvasController=canvas.DanmakuController();
  final value=<String,dynamic>{'id':id,'op':c['op']};
  try{
   switch(c['op']){
    case 'raw':
     DanmakuClient.fixtures['https://api.dandanplay.net/api/v2/comment/9']=c['raw'];
     value['entries']=(await DanmakuApi.getDanDanmakuByEpisodeID(9)).map(entry).toList();break;
    case 'match':
     DanmakuClient.fixtures['https://api.dandanplay.net/api/v2/bangumi/bgmtv/${c['bgm']}']=c['mapping'];
     final mapped=await DanmakuApi.getDanDanBangumiIDByBgmBangumiID(int.parse(c['bgm']));value['mapped']=mapped.toString();
     if(mapped!=0)DanmakuClient.fixtures['https://api.dandanplay.net/api/v2/comment/$mapped${int.parse(c['episode']).toString().padLeft(4,'0')}']=c['raw'];
     value['entries']=(await DanmakuApi.getDanDanmaku(mapped,int.parse(c['episode']))).map(entry).toList();break;
    case 'episode':
     final ref=c.containsKey('offlineEpisode')?EpisodeRef.offline(listIndex:c['listIndex'],roadIndex:c['roadIndex'],displayTitle:c['title'],pageUrl:'url',episodeNumber:int.parse(c['offlineEpisode']),originalRoadIndex:7):EpisodeRef.online(listIndex:c['listIndex'],roadIndex:c['roadIndex'],displayTitle:c['title'],pageUrl:'url');
     value['number']=ref.danmakuEpisodeNumber.toString();value['sortNumber']=ref.sortNumber?.toString();break;
    case 'batch':
     for(final b in c['batches']){GStorage.values[SettingsKeys.danmakuDeduplication]=b['dedup'];controller.addDanmakus(entries(b['comments']));}
     if(c.containsKey('afterDedup'))GStorage.values[SettingsKeys.danmakuDeduplication]=c['afterDedup'];break;
    case 'manual':
     DanmakuClient.fixtures['https://api.dandanplay.net/api/v2/comment/9']=c['raw'];value['hasDanmakus']=await controller.getDanDanmakuByEpisodeID(9);break;
    case 'cache':
     final dir=Directory.systemTemp.createTempSync('kazumi-danmaku150-cache-');try{File('${dir.path}/danmaku.json').writeAsStringSync(c['raw']);final cached=await CacheProbe().read(dir.path);value['cache']=cached==null?null:{'bangumiId':cached.danDanBangumiID.toString(),'entries':(cached.danmakus as List<DanmakuEntry>).map(entry).toList()};}finally{dir.deleteSync(recursive:true);}break;
    case 'cache-write':
     final dir=Directory.systemTemp.createTempSync('kazumi-danmaku150-cache-');try{await CacheProbe().write(dir.path,entries(c['comments']),int.parse(c['bangumi']));value['cacheText']=File('${dir.path}/danmaku.json').readAsStringSync();}finally{dir.deleteSync(recursive:true);}break;
   }
  }catch(error){value['error']=error.toString();value['errorType']=error.runtimeType.toString();}
  value['trace']=DanmakuClient.trace;
  if(c['op']=='batch'||c['op']=='manual'){value['seconds']=snapshot(controller);value['loading']=controller.danmakuLoading;}
  results.add(value);
 }
 File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(results)}\n');print(jsonEncode({'cases':results.length,'errors':results.where((r)=>r.containsKey('error')).length}));
}
