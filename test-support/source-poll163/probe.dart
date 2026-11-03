import 'dart:async' show unawaited,Completer;import 'dart:io';import 'dart:convert';
Map c={};List<dynamic>events=[];bool synced=false;late Completer<double> brightness;
bool isDesktop()=>c['desktop'];class Timer{late void Function(Timer) callback;bool cancelled=false;Timer.periodic(Duration interval,this.callback);void cancel(){cancelled=true;events.add('cancel');}void fire()=>callback(this);}
class Panel{bool get volumeSeeking=>c['volumeSeeking'];bool get brightnessSeeking=>c['brightnessSeeking'];set brightness(double v)=>events.add(['brightness',v]);}
class Playback{bool get playerPlaying=>c['playing'];Duration get playerPosition=>Duration(milliseconds:c['position']);Duration get playerDuration=>Duration(milliseconds:c['duration']);bool get completed=>synced&&c['completed'];bool get resumedNearEnd=>c['nearEnd'];double get playerVolume=>45;void applyExternalVolume(double v)=>events.add(['volume',v]);Future<void> restartFromBeginning()async{events.add('restart');}}
class Player{final panel=Panel(),playback=Playback();void syncPlaybackState(){events.add('sync');synced=true;}void setSyncPlayCurrentPosition()=>events.add('syncplay');}
class Identity{bool get canRecord=>c['canRecord'];}class History{void updateHistory(Identity identity,Duration position,{required Duration duration})=>events.add(['history',position.inMilliseconds,duration.inMilliseconds]);}
class VideoEpisodeSelection{final int episode,road;VideoEpisodeSelection({required this.episode,required this.road});}class Road{List<int> get data=>List.filled(c['roadLength'],0);}class Ref{String get displayTitle=>c['nextTitle'];}class Page{bool get loading=>c['loading'];Identity? get currentHistoryIdentity=>c['history']?Identity():null;VideoEpisodeSelection get playbackEpisode=>VideoEpisodeSelection(episode:c['episode'],road:0);List<Road>get roadList=>[Road()];Ref?resolveEpisode(VideoEpisodeSelection selection)=>c['nextTitle']==null?null:Ref();}
class Widget{void changeEpisode(int episode,{required int currentRoad})=>events.add(['change',episode,currentRoad]);}class KazumiDialog{static void showToast({required String message})=>events.add(['toast',message]);}class ScreenBrightnessPlatform{static final instance=ScreenBrightnessPlatform();Future<double>get application{events.add('read-brightness');return brightness.future;}}

class Probe{bool mounted=true;final playerController=Player(),videoPageController=Page(),historyController=History(),widget=Widget();Timer?playerTimer;bool get autoPlayNext=>c['autoNext'];Future<void>_updateAndroidPIPActions()async{events.add('pip');}void _syncAudioServiceState()=>events.add('audio');void _emitDanmakusForCurrentPosition()=>events.add('danmaku');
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
}
Future<void>main(List<String>args)async{final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=<dynamic>[];for(final item in cases){c=item;events=[];synced=false;brightness=Completer<double>();final owner=Probe();owner.playerTimer=owner.getPlayerTimer();owner.playerTimer!.fire();if(c['disposeBeforeBrightness']==true)owner.mounted=false;brightness.complete((c['brightness']as num).toDouble());await Future<void>.delayed(Duration.zero);out.add({'id':c['id'],'events':[...events],'cancelled':owner.playerTimer!.cancelled});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} complete original player timer callback cases');}