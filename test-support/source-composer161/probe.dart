import 'dart:async';import 'dart:io';import 'dart:convert';
List<dynamic> events=[];Map c={};late Probe owner;bool playing=true,active=true,route=true;int ticks=0;
class DateTime{static DateTime now()=>DateTime();int get millisecondsSinceEpoch=>1700;}
class Tick{int get value=>ticks;}class TimedShutdownService{Tick get expiryTicks=>Tick();}enum AppLifecycleState{resumed,paused}class WidgetsBinding{static final instance=WidgetsBinding();AppLifecycleState? get lifecycleState=>active?AppLifecycleState.resumed:AppLifecycleState.paused;}class ModalRoute{static ModalRoute? of(Object c)=>ModalRoute();bool get isCurrent=>route;}
class Focus{bool hasFocus=false;void unfocus(){events.add('unfocus');hasFocus=false;owner._onDanmakuEditFocusChanged();}}class KeyboardFocus{void requestFocus()=>events.add('keyboard');}class TextController{void clear()=>events.add('clear');}class Widget{final keyboardFocus=KeyboardFocus();}class KazumiDialog{static void showToast({required String message})=>events.add('toast:$message');}class SettingsKeys{static const pauseOnDanmakuEdit='pause';}class GStorage{static T getSetting<T>(String key)=>c['pauseOnEdit']as T;}
enum DanmakuDestination{chatRoom,remoteDanmaku}enum DanmakuItemType{scroll,top,bottom}class Colors{static const orange='#ff9800';}
class DanmakuContentItem{DanmakuContentItem(String text,{String color='#ffffff',bool selfSend=false,bool isColorful=false,DanmakuItemType type=DanmakuItemType.scroll,int?extra}){events.add({'text':text,'color':color,'selfSend':selfSend,'isColorful':isColorful,'type':type.name,'extra':extra});}}
class Canvas{void addDanmaku(DanmakuContentItem c){}}class Danmaku{List get danDanmakus=>c['data']?[1]:[];final canvasController=Canvas();}class SyncController{String?get username=>c['username'];}class Sync{bool get hasSession=>c['session'];String get syncplayRoom=>c['room'];SyncController?get syncplayController=>c.containsKey('username')?SyncController():null;}class Playback{bool get playing=>_playing();}bool _playing()=>playing;
class Player{final playback=Playback(),danmaku=Danmaku(),syncplay=Sync();Future<void> pause({required bool enableSync})async{events.add('pause');playing=false;}Future<void> play({required bool enableSync})async{events.add('play');playing=true;}Future<void> sendSyncPlayChatMessage(String s)async{events.add('chat:$s');}}
void during(){switch(c['during']){case'expiry':ticks++;break;case'background':active=false;break;case'covered':route=false;break;case'dispose':owner.mounted=false;break;}}
Future<DanmakuDestination?> showDanmakuDestinationSheet(Object context)async{events.add('sheet');during();return switch(c['destination']){'chatRoom'=>DanmakuDestination.chatRoom,'remoteDanmaku'=>DanmakuDestination.remoteDanmaku,_=>null};}

class Probe{final widget=Widget();final context=Object();final playerController=Player();final textFieldFocus=Focus();final textController=TextController();bool mounted=true;int? _danmakuPauseTick;bool _holdResumeForDestinationSheet=false;
  bool get _pausedByDanmakuEdit =>
      _danmakuPauseTick == TimedShutdownService().expiryTicks.value;  bool get _canResumeAfterDanmakuEdit =>
      _pausedByDanmakuEdit &&
      !_holdResumeForDestinationSheet &&
      (WidgetsBinding.instance.lifecycleState ?? AppLifecycleState.resumed) ==
          AppLifecycleState.resumed &&
      (ModalRoute.of(context)?.isCurrent ?? false);  Future<void> _submitDanmakuText(String message) async {
    _holdResumeForDestinationSheet = true;
    textFieldFocus.unfocus();

    if (message.trim().isEmpty) {
      KazumiDialog.showToast(message: '弹幕内容为空');
      _holdResumeForDestinationSheet = false;
      _onDanmakuEditFocusChanged();
      return;
    }

    final destination = await showDanmakuDestinationSheet(context);
    _holdResumeForDestinationSheet = false;
    if (!mounted) {
      return;
    }
    _onDanmakuEditFocusChanged();
    if (destination == null) {
      return;
    }

    widget.keyboardFocus.requestFocus();
    if (playerController.danmaku.danDanmakus.isEmpty) {
      KazumiDialog.showToast(message: '当前剧集不支持弹幕发送的说');
      return;
    }
    if (message.length > 100) {
      KazumiDialog.showToast(message: '弹幕内容过长');
      return;
    }

    if (destination == DanmakuDestination.chatRoom) {
      if (playerController.syncplay.syncplayRoom.isEmpty) {
        KazumiDialog.showToast(message: '你还没有加入一起看，无法发送聊天室弹幕');
        return;
      }

      final sender =
          playerController.syncplay.syncplayController?.username ?? '我';
      playerController.danmaku.canvasController.addDanmaku(
        DanmakuContentItem(
          '$sender：$message',
          color: Colors.orange,
          isColorful: true,
          type: DanmakuItemType.bottom,
          extra: DateTime.now().millisecondsSinceEpoch,
        ),
      );
      unawaited(playerController.sendSyncPlayChatMessage(message));
    } else {
      // This provider has no send API; display a local echo.
      playerController.danmaku.canvasController
          .addDanmaku(DanmakuContentItem(message, selfSend: true));
    }
    textController.clear();
  }  void _onDanmakuEditFocusChanged() {
    if (playerController.syncplay.hasSession) return;
    if (textFieldFocus.hasFocus) {
      if (GStorage.getSetting<bool>(SettingsKeys.pauseOnDanmakuEdit) &&
          playerController.playback.playing) {
        _danmakuPauseTick = TimedShutdownService().expiryTicks.value;
        unawaited(playerController.pause(enableSync: false));
      }
    } else if (_canResumeAfterDanmakuEdit) {
      _danmakuPauseTick = null;
      unawaited(playerController.play(enableSync: false));
    }
  }
}
Future<void> main(List<String>args)async{final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=<dynamic>[];for(final item in cases){c=item;events=[];playing=c['playing'];active=c['active'];route=c['route'];ticks=0;owner=Probe();if(c['focus']){owner.textFieldFocus.hasFocus=true;owner._onDanmakuEditFocusChanged();}if(c['mode']=='blur'||c['mode']=='outside'){during();if(c['mode']=='outside')events.add('consume:${owner.textFieldFocus.hasFocus&&owner._pausedByDanmakuEdit}');owner.textFieldFocus.unfocus();if(c['mode']=='outside')owner.widget.keyboardFocus.requestFocus();}else await owner._submitDanmakuText(c['message']);await Future<void>.delayed(Duration.zero);out.add({'id':c['id'],'events':[...events],'playing':playing,'ownsPause':owner._pausedByDanmakuEdit,'hasFocus':owner.textFieldFocus.hasFocus});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} complete original composer submit/focus/getter cases');}