import 'dart:async';import 'dart:convert';import 'dart:io';import 'package:flutter/material.dart';import 'package:canvas_danmaku/canvas_danmaku.dart';import 'package:kazumi/modules/danmaku/danmaku_module.dart';import 'package:kazumi/pages/player/controller/player_danmaku_controller.dart';import 'package:kazumi/pages/download/download_controller.dart';import 'package:kazumi/services/storage/storage.dart';import 'package:kazumi/services/logging/logger.dart';
class VTimer implements Timer {static int now=0,serial=0;static final all=<VTimer>[];final void Function(Timer) fire;final int period;int due,sequence=serial++,count=0;bool active=true;VTimer(Duration d,this.fire,{bool periodic=false}):due=now+d.inMilliseconds,period=periodic?d.inMilliseconds:0{all.add(this);}void cancel(){active=false;}bool get isActive=>active;int get tick=>count;static void run(int until){while(true){final ready=all.where((t)=>t.active&&t.due<=until).toList()..sort((a,b)=>a.due==b.due?a.sequence.compareTo(b.sequence):a.due.compareTo(b.due));if(ready.isEmpty)break;final t=ready.first;now=t.due;t.count++;if(t.period>0){t.due+=t.period;}else{t.active=false;}t.fire(t);}now=until;}}
class Play {Duration currentPosition=Duration.zero;bool playerPlaying=true,playerBuffering=false,completed=false,resumedNearEnd=false;double playerVolume=100;Duration playerPosition=Duration.zero,playerDuration=Duration.zero;void applyExternalVolume(double v){}Future<void> restartFromBeginning()async{}}
class Panel {bool volumeSeeking=false,brightnessSeeking=true;double brightness=1;}
class PC {final Play playback=Play();final Panel panel=Panel();final PlayerDanmakuController danmaku;PC(this.danmaku);void syncPlaybackState(){}void setSyncPlayCurrentPosition(){}}
class VideoEpisodeSelection {final int episode,road;VideoEpisodeSelection({required this.episode,required this.road});}
class Road {List<int> data=[];}
class VP {dynamic currentHistoryIdentity;bool loading=true;final playbackEpisode=VideoEpisodeSelection(episode:1,road:0);final roadList=[Road()];dynamic resolveEpisode(dynamic s)=>null;}
class KazumiDialog {static void showToast({String? message}){}}
class ScreenBrightnessPlatform {static final instance=ScreenBrightnessPlatform();Future<double> get application async=>1;}
class Shield {List<String> shieldList=[];
  bool isDanmakuBlocked(String? danmaku) {
    if (danmaku == null || danmaku.isEmpty) return false;
    for (String item in shieldList) {
      if (item.isEmpty) continue;
      if (item.startsWith('/') && item.endsWith('/')) {
        if (item.length <= 2) continue;
        String pattern = item.substring(1, item.length - 1);
        try {
          if (RegExp(pattern).hasMatch(danmaku)) return true;
        } catch (_) {
          KazumiLogger()
              .e('Danmaku: invalid danmaku shield regex pattern: $pattern');
          continue;
        }
      } else {
        if (danmaku.contains(item)) return true;
      }
    }
    return false;
  }

}
class Item {final PC playerController;Item(this.playerController);final VP videoPageController=VP();dynamic historyController,widget;final Shield myController=Shield();Timer? playerTimer;bool mounted=true,autoPlayNext=false,_danmakuBiliBiliSource=true,_danmakuGamerSource=true,_danmakuDanDanSource=true,_danmakuColor=true;bool isDesktop()=>false;Future<void> _updateAndroidPIPActions()async{}void _syncAudioServiceState(){}
  bool _isDanmakuSourceEnabled(DanmakuEntry danmaku) {
    if (!_danmakuBiliBiliSource && danmaku.source.contains('BiliBili')) {
      return false;
    }
    if (!_danmakuGamerSource && danmaku.source.contains('Gamer')) {
      return false;
    }
    if (!_danmakuDanDanSource &&
        !(danmaku.source.contains('BiliBili') ||
            danmaku.source.contains('Gamer'))) {
      return false;
    }
    return true;
  }

  DanmakuItemType _danmakuItemType(DanmakuEntry danmaku) {
    if (danmaku.type == 4) {
      return DanmakuItemType.bottom;
    }
    if (danmaku.type == 5) {
      return DanmakuItemType.top;
    }
    return DanmakuItemType.scroll;
  }

  void _emitDanmakusForCurrentPosition() {
    if (playerController.playback.currentPosition.inMicroseconds == 0 ||
        playerController.playback.playerPlaying != true ||
        playerController.danmaku.danmakuOn != true) {
      return;
    }

    final danmakus = playerController.danmaku
        .danmakusForPlaybackPosition(playerController.playback.currentPosition);
    final danmakuCount = danmakus.length;
    for (final entry in danmakus.asMap().entries) {
      final idx = entry.key;
      final danmaku = entry.value;
      if (!_isDanmakuSourceEnabled(danmaku)) {
        continue;
      }

      final color = _danmakuColor ? danmaku.color : Colors.white;
      final delay = DanmakuTimeline.staggerDelayMilliseconds(
        index: idx,
        total: danmakuCount,
      );
      final scheduledDanmakuGeneration =
          playerController.danmaku.scheduledDanmakuGeneration;
      Future.delayed(Duration(milliseconds: delay), () {
        if (!mounted ||
            !playerController.playback.playerPlaying ||
            playerController.playback.playerBuffering ||
            !playerController.danmaku.danmakuOn ||
            playerController.danmaku.scheduledDanmakuGeneration !=
                scheduledDanmakuGeneration ||
            myController.isDanmakuBlocked(danmaku.message)) {
          return;
        }
        playerController.danmaku.canvasController.addDanmaku(
          DanmakuContentItem(
            danmaku.message,
            color: color,
            type: _danmakuItemType(danmaku),
          ),
        );
      });
    }
  }

  Timer getPlayerTimer() {
    return Timer.periodic(const Duration(seconds: 1), (timer) {
      playerController.syncPlaybackState();
      unawaited(_updateAndroidPIPActions());
      _syncAudioServiceState();
      _emitDanmakusForCurrentPosition();
      if (!playerController.panel.volumeSeeking) {
        if (isDesktop()) {
          playerController.playback
              .applyExternalVolume(playerController.playback.playerVolume);
        }
      }
      if (!isDesktop() && !playerController.panel.brightnessSeeking) {
        ScreenBrightnessPlatform.instance.application.then((value) {
          if (!mounted) return;
          playerController.panel.brightness = value;
        });
      }
      final historyIdentity = videoPageController.currentHistoryIdentity;
      if (playerController.playback.playerPlaying &&
          !videoPageController.loading &&
          historyIdentity != null &&
          historyIdentity.canRecord) {
        historyController.updateHistory(
          historyIdentity,
          playerController.playback.playerPosition,
          duration: playerController.playback.playerDuration,
        );
      }
      final playingSelection = videoPageController.playbackEpisode;
      final playingRoadData =
          videoPageController.roadList[playingSelection.road];
      if (playerController.playback.completed && !videoPageController.loading) {
        if (playerController.playback.resumedNearEnd) {
          // Replay stale near-end resumes instead of advancing to the next episode.
          unawaited(playerController.playback.restartFromBeginning());
        } else if (playingSelection.episode < playingRoadData.data.length &&
            autoPlayNext) {
          final nextSelection = VideoEpisodeSelection(
            episode: playingSelection.episode + 1,
            road: playingSelection.road,
          );
          // Let the controller report resolution failures without retrying every tick.
          final nextRef = videoPageController.resolveEpisode(nextSelection);
          if (nextRef != null) {
            KazumiDialog.showToast(message: '正在加载${nextRef.displayTitle}');
          }
          try {
            playerTimer!.cancel();
          } catch (_) {}
          widget.changeEpisode(playingSelection.episode + 1,
              currentRoad: playingSelection.road);
        }
      }
      playerController.setSyncPlayCurrentPosition();
    });
  }

  void _restartPlayerTimer() {
    playerTimer?.cancel();
    playerTimer = getPlayerTimer();
  }

void start(){playerTimer=getPlayerTimer();}
}
Future<void> main(List<String> args)async{final input=jsonDecode(File(args[0]).readAsStringSync());final times=<dynamic>[],staggers=<dynamic>[],schedules=<dynamic>[];for(final c in input['timeline']){try{final v=DanmakuTimeline.resolveSourceSecond(Duration(microseconds:int.parse(c['positionUs'])),double.parse(c['offset']));times.add({'id':c['id'],'second':v?.toString()});}catch(e){times.add({'id':c['id'],'error':e.runtimeType.toString()});}}for(final c in input['stagger']){staggers.add({'index':c['index'],'total':c['total'],'delay':DanmakuTimeline.staggerDelayMilliseconds(index:c['index'],total:c['total'])});}
for(final c in input['scheduler']){VTimer.now=0;VTimer.serial=0;VTimer.all.clear();GStorage.values[SettingsKeys.danmakuTimeOffset]=double.parse(c['offset']??'0');GStorage.values[SettingsKeys.danmakuDeduplication]=false;final controller=PlayerDanmakuController(isLocalPlayback:()=>false,downloadController:DownloadController());final canvas=DanmakuController();controller.canvasController=canvas;controller.setDanmakuEnabled(true);controller.addDanmakus(['first','second','third'].map((m)=>DanmakuEntry.fromJson({'m':m,'p':"${c['entrySecond']??2},5,16711680,BiliBili"})).toList());final pc=PC(controller);pc.playback.currentPosition=Duration(microseconds:int.parse(c['positionUs']));pc.playback.playerBuffering=c['buffer']==true;final item=Item(pc);final emitted=<dynamic>[],clears=<int>[];canvas.onAdd=(v){emitted.add({'at':VTimer.now,'text':v.message,'type':v.type.name,'color':(((v.color.r*255).round()<<16)|((v.color.g*255).round()<<8)|(v.color.b*255).round()).toRadixString(16).padLeft(6,'0')});};canvas.onClear=()=>clears.add(VTimer.now);
runZoned((){item.start();for(final a in c['actions']){Timer(Duration(milliseconds:a['at']),(){switch(a['kind']){case 'buffer':pc.playback.playerBuffering=a['value'];break;case 'playing':pc.playback.playerPlaying=a['value'];break;case 'shield':item.myController.shieldList=List<String>.from(a['value']);break;case 'source':item._danmakuBiliBiliSource=a['value'];break;case 'color':item._danmakuColor=a['value'];break;case 'seek':controller.clearAndInvalidateScheduledDanmakus();break;case 'clear':canvas.clear();break;case 'enabled':controller.setDanmakuEnabled(a['value']);break;case 'dispose':item.mounted=false;item.playerTimer?.cancel();break;case 'offset':GStorage.values[SettingsKeys.danmakuTimeOffset]=double.parse(a['value']);break;case 'entries':controller.danDanmakus.clear();break;}});}},zoneSpecification:ZoneSpecification(createTimer:(self,parent,zone,d,f)=>VTimer(d,(_)=>zone.runGuarded(f)),createPeriodicTimer:(self,parent,zone,d,f)=>VTimer(d,(t)=>zone.runUnaryGuarded(f,t),periodic:true)));
VTimer.run(c['until']);item.playerTimer?.cancel();schedules.add({'id':c['id'],'emitted':emitted,'clears':clears});}
File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert({'timeline':times,'stagger':staggers,'scheduler':schedules})}\n');print('${times.length}timeline/${staggers.length}stagger/${schedules.length}scheduler originalcases');}
