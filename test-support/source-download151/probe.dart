import 'dart:async';import 'dart:convert';import 'dart:io';
import 'package:kazumi/request/apis/danmaku_api.dart';import 'package:kazumi/request/clients/danmaku_client.dart';import 'package:kazumi/modules/danmaku/danmaku_module.dart';import 'package:kazumi/services/logging/logger.dart';
class DownloadStatus {
  static const int pending = 0;
  static const int resolving = 1;
  static const int downloading = 2;
  static const int completed = 3;
  static const int failed = 4;
  static const int paused = 5;
}
class Episode{final int status;final String downloadDirectory;Episode(this.status,this.downloadDirectory);}
class Record{final Map<int,Episode> episodes;Record(Episode e):episodes={7:e};}
class Repo{final List<dynamic> steps;final String directory;final bool writeError;final List<int> reads=[];int at=0;Repo(this.steps,this.directory,this.writeError);Record? getRecord(String key){reads.add(VTimer.now);final s=steps[(at++).clamp(0,steps.length-1)];if(s['state']=='removed')return null;return Record(Episode({'downloading':DownloadStatus.downloading,'complete':DownloadStatus.completed,'queued':DownloadStatus.pending,'paused':DownloadStatus.paused,'failed':DownloadStatus.failed}[s['state']]!,s['ready']?(writeError?'$directory/missing':directory):''));}}
class VTimer implements Timer{static int now=0;static final all=<VTimer>[];final int deadline;final void Function() fire;bool active=true;VTimer(Duration d,this.fire):deadline=now+d.inMilliseconds{all.add(this);}void cancel(){active=false;}bool get isActive=>active;int get tick=>active?0:1;static void advance(int time){now=time;for(final t in all.toList()){if(t.active&&t.deadline<=time){t.active=false;t.fire();}}}}
class SourceDownload151{final Repo _repository;SourceDownload151(this._repository);String _danmakuFilePath(String d)=>'$d/danmaku.json';
  void _fetchAndCacheDanmakuAsync(
      String recordKey, int bangumiId, int episodeNumber) {
    Future(() async {
      try {
        KazumiLogger().i(
            'DownloadController: fetching danmaku for episode $episodeNumber (async)');

        // 获取 DanDan 番剧 ID
        final danDanBangumiID =
            await DanmakuApi.getDanDanBangumiIDByBgmBangumiID(bangumiId);
        if (danDanBangumiID == 0) {
          KazumiLogger().w(
              'DownloadController: failed to get DanDan bangumiID for $bangumiId');
          return;
        }

        // 获取弹幕列表
        final danmakus =
            await DanmakuApi.getDanDanmaku(danDanBangumiID, episodeNumber);
        if (danmakus.isEmpty) {
          KazumiLogger().i(
              'DownloadController: no danmaku found for episode $episodeNumber');
          return;
        }

        // 等待 downloadDirectory 就绪（下载管理器处理任务后才设置）
        String downloadDirectory = '';
        for (int i = 0; i < 10; i++) {
          final record = _repository.getRecord(recordKey);
          final episode = record?.episodes[episodeNumber];
          if (episode == null) return;
          if (episode.status == DownloadStatus.failed ||
              episode.status == DownloadStatus.paused) {
            return;
          }
          if (episode.downloadDirectory.isNotEmpty) {
            downloadDirectory = episode.downloadDirectory;
            break;
          }
          await Future.delayed(const Duration(seconds: 3));
        }
        if (downloadDirectory.isEmpty) {
          KazumiLogger().w(
              'DownloadController: downloadDirectory not ready for episode $episodeNumber, skipping danmaku cache');
          return;
        }

        // 写入独立文件
        await _writeDanmakuToFile(downloadDirectory, danmakus, danDanBangumiID);

        KazumiLogger().i(
            'DownloadController: cached ${danmakus.length} danmakus for episode $episodeNumber');
      } catch (e) {
        // 弹幕获取失败不影响下载
        KazumiLogger()
            .w('DownloadController: failed to fetch danmaku', error: e);
      }
    });
  }

  Future<void> _writeDanmakuToFile(String downloadDirectory,
      List<DanmakuEntry> danmakus, int danDanBangumiID) async {
    if (downloadDirectory.isEmpty) return;
    final file = File(_danmakuFilePath(downloadDirectory));
    final wrapper = {
      'danDanBangumiID': danDanBangumiID,
      'danmakus': danmakus.map((d) => d.toJson()).toList(),
    };
    await file.writeAsString(jsonEncode(wrapper));
  }

void start()=>_fetchAndCacheDanmakuAsync('record',42,7);
}
Future<void> main(List<String> args)async{final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final out=<dynamic>[];for(final c in cases){final directory=Directory.systemTemp.createTempSync('kazumi-source151-');try{VTimer.now=0;VTimer.all.clear();KazumiLogger.events.clear();DanmakuClient.trace.clear();final id=c['mapping']??77;DanmakuClient.fixtures={'https://api.dandanplay.net/api/v2/bangumi/bgmtv/42':jsonEncode({'bangumi':{'animeId':id,'animeTitle':'source','episodes':[]},'errorCode':0,'errorMessage':'','success':true}),'https://api.dandanplay.net/api/v2/comment/770007':jsonEncode({'comments':c['empty']==true?[]:c['malformed']==true?[{'m':3,'p':'1,1,1,0'}]:[{'m':'','p':'-1.1,9,1,0'},{'m':'','p':'-1.1,9,1,0'}]})};final repo=Repo(c['steps'],directory.path,c['writeError']==true);runZoned(()=>SourceDownload151(repo).start(),zoneSpecification:ZoneSpecification(createTimer:(self,parent,zone,d,f)=>VTimer(d,zone.bindCallbackGuarded(f))));for(var time=0;time<=30000;time+=3000){VTimer.advance(time);for(var i=0;i<10;i++){await Future<void>.delayed(Duration.zero);}}final file=File('${directory.path}/danmaku.json');for(var i=0;i<500&&['ready-downloading','ready-complete','ready-queued','tenth-ready'].contains(c['id'])&&!KazumiLogger.events.any((s)=>s.startsWith('DownloadController: cached '));i++){await Future<void>.delayed(const Duration(milliseconds:1));}out.add({'id':c['id'],'reads':repo.reads,'timers':VTimer.all.map((t)=>t.deadline).toList(),'json':file.existsSync()?file.readAsStringSync():null,'requests':DanmakuClient.trace.toList(),'logs':KazumiLogger.events.map((s)=>s.replaceAll(directory.path,'/cache')).toList()});}finally{directory.deleteSync(recursive:true);}}File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} originalasyncmethod cases');}
