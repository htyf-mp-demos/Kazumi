import 'dart:async';import 'dart:convert';import 'dart:io';
typedef VoidCallback=void Function();class BuildContext{}class Widget{const Widget();}class Color{const Color();}class Text extends Widget{final String text;const Text(this.text,{TextStyle? style});}class TextStyle{TextStyle({Color? color});}class Theme{static Theme of(BuildContext c)=>Theme();Theme get colorScheme=>this;Color get outline=>const Color();}
class InputDecoration{InputDecoration({FloatingLabelBehavior? floatingLabelBehavior,String? labelText});}enum FloatingLabelBehavior{never}class FilteringTextInputFormatter{static final digitsOnly=Object();}
class TextField extends Widget{final void Function(String) onChanged;TextField({required this.onChanged,List<Object>? inputFormatters,InputDecoration? decoration});}
class TextButton extends Widget{final VoidCallback onPressed;TextButton({required this.onPressed,required Widget child});}class AlertDialog extends Widget{final Widget content;final List<Widget> actions;AlertDialog({required Widget title,required this.content,required this.actions});}
List<dynamic> events=[];class KazumiDialog{static late AlertDialog dialog;static void show({required AlertDialog Function(BuildContext) builder}){dialog=builder(BuildContext());}static void dismiss(){events.add('dismiss');}}
class SettingsKeys{static const buttonSkipTime='buttonSkipTime';}class GStorage{static int value=80;static int getSetting(Object key)=>value;static void putSetting(Object key,int n){value=n;events.add('put:$n');}}
class KazumiLogger{void w(String message,{Object? error}){events.add('warn');}}
class Player{Future<void> seek(Duration value)async{events.add('seek:${value.inMilliseconds}');}}
class PlayerPlaybackController{int buttonSkipTime=80;Player? mediaPlayer=Player();Duration currentPosition=Duration.zero,duration=Duration.zero;bool playerPlaying=true;bool isCurrentPlayer(Player p)=>identical(mediaPlayer,p);}
class PlayerDanmakuController{void clearAndInvalidateScheduledDanmakus(){events.add('clear');}}

class AsyncSerialQueue {
  Future<void> _tail = Future.value();

  Future<T> run<T>(Future<T> Function() action) {
    final previous = _tail;
    final completer = Completer<T>();
    _tail = (() async {
      try {
        await previous;
      } catch (_) {}
      try {
        completer.complete(await action());
      } catch (error, stackTrace) {
        completer.completeError(error, stackTrace);
      }
    })();
    return completer.future;
  }
}

class _InteractiveSeekSession {
  _InteractiveSeekSession({
    required this.pauseCompleted,
    required this.initialPosition,
    required this.wasPlaying,
    required this.player,
  }) : target = initialPosition;

  final Future<void> pauseCompleted;
  final Duration initialPosition;
  final bool wasPlaying;
  final Player? player;
  Duration target;
  Future<bool>? completion;
}

class PlayerSeekController {
  PlayerSeekController({
    required PlayerPlaybackController playback,
    required PlayerDanmakuController danmaku,
    required Future<void> Function({bool enableSync}) pause,
    required Future<void> Function({bool enableSync}) play,
    required Future<void> Function(bool enableSync) onSeekCompleted,
  })  : _playback = playback,
        _danmaku = danmaku,
        _pause = pause,
        _play = play,
        _onSeekCompleted = onSeekCompleted;

  final PlayerPlaybackController _playback;
  final PlayerDanmakuController _danmaku;
  final Future<void> Function({bool enableSync}) _pause;
  final Future<void> Function({bool enableSync}) _play;
  final Future<void> Function(bool enableSync) _onSeekCompleted;

  final AsyncSerialQueue _seekQueue = AsyncSerialQueue();
  _InteractiveSeekSession? _interactiveSession;

  bool get hasActiveInteractiveSeek => _interactiveSession != null;

  Future<void> seekTo(
    Duration target, {
    bool enableSync = true,
  }) {
    final player = _playback.mediaPlayer;
    if (player == null) {
      return Future<void>.value();
    }

    final normalizedTarget = _normalize(target);
    _playback.currentPosition = normalizedTarget;
    _danmaku.clearAndInvalidateScheduledDanmakus();

    return _seekQueue.run(() async {
      if (!_playback.isCurrentPlayer(player)) {
        return;
      }
      try {
        await player.seek(normalizedTarget);
      } catch (_) {
        return;
      }
      if (!_playback.isCurrentPlayer(player)) {
        return;
      }
      try {
        await _onSeekCompleted(enableSync);
      } catch (e) {
        // Callers often drop this future; it must not complete with an error.
        KazumiLogger()
            .w('PlayerSeekController: seek completion failed', error: e);
      }
    });
  }

  Future<void> seekBy(
    Duration offset, {
    bool enableSync = true,
  }) =>
      seekTo(
        _playback.currentPosition + offset,
        enableSync: enableSync,
      );

  void beginInteractiveSeek() {
    final initialPosition = _playback.currentPosition;
    final previousSession = _interactiveSession;
    // Keep the original playing state across overlapping gestures.
    final wasPlaying = previousSession != null && _isCurrent(previousSession)
        ? previousSession.wasPlaying
        : _playback.playerPlaying;
    final player = _playback.mediaPlayer;
    _interactiveSession = _InteractiveSeekSession(
      pauseCompleted: _pause(enableSync: false),
      initialPosition: initialPosition,
      wasPlaying: wasPlaying,
      player: player,
    );
  }

  bool updateInteractiveSeek(Duration target) {
    final session = _interactiveSession;
    if (session == null || !_isCurrent(session) || session.completion != null) {
      return false;
    }
    session.target = _normalize(target);
    _playback.currentPosition = session.target;
    return true;
  }

  Future<bool> finishInteractiveSeek({bool cancelled = false}) {
    final session = _interactiveSession;
    if (session == null) {
      return Future<bool>.value(false);
    }
    return session.completion ??=
        _finishInteractiveSeek(session, cancelled: cancelled);
  }

  void invalidateInteractiveSeek() {
    _interactiveSession = null;
  }

  Future<bool> _finishInteractiveSeek(
    _InteractiveSeekSession session, {
    required bool cancelled,
  }) async {
    try {
      if (!_isCurrent(session)) {
        return false;
      }
      if (cancelled) {
        // Only the preview moved; cancellation needs no native seek.
        _playback.currentPosition = session.initialPosition;
      }
      await session.pauseCompleted;
      if (!_isCurrent(session)) {
        return false;
      }
      if (!cancelled) {
        await seekTo(session.target);
        if (!_isCurrent(session)) {
          return false;
        }
      }
      if (!cancelled || session.wasPlaying) {
        await _play(enableSync: false);
      }
      return _isCurrent(session);
    } finally {
      if (identical(_interactiveSession, session)) {
        _interactiveSession = null;
      }
    }
  }

  Duration _normalize(Duration target) {
    var milliseconds = target.inMilliseconds;
    if (milliseconds < 0) {
      milliseconds = 0;
    }
    final duration = _playback.duration;
    if (duration > Duration.zero && milliseconds > duration.inMilliseconds) {
      milliseconds = duration.inMilliseconds;
    }
    return Duration(milliseconds: milliseconds);
  }

  bool _isCurrent(_InteractiveSeekSession session) =>
      identical(_interactiveSession, session) &&
      identical(_playback.mediaPlayer, session.player);
}

class PlayerController{final playback=PlayerPlaybackController(); late final seeking=PlayerSeekController(playback:playback,danmaku:PlayerDanmakuController(),pause:({bool enableSync=true})async{},play:({bool enableSync=true})async{},onSeekCompleted:(bool enableSync)async{});Future<void> seekBy(Duration d)=>seeking.seekBy(d);
  void setButtonForwardTime(int time) {
    playback.buttonSkipTime = time;
    GStorage.putSetting(SettingsKeys.buttonSkipTime, time);
  }
}
class Probe{final playerController=PlayerController();final context=BuildContext();
  void _showForwardChange() {
    KazumiDialog.show(builder: (context) {
      var input = '';
      return AlertDialog(
        title: const Text('跳过秒数'),
        content: TextField(
          inputFormatters: [
            FilteringTextInputFormatter.digitsOnly,
          ],
          decoration: InputDecoration(
            floatingLabelBehavior: FloatingLabelBehavior.never,
            labelText: playerController.playback.buttonSkipTime.toString(),
          ),
          onChanged: (value) {
            input = value;
          },
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => KazumiDialog.dismiss(),
            child: Text(
              '取消',
              style: TextStyle(color: Theme.of(context).colorScheme.outline),
            ),
          ),
          TextButton(
            onPressed: () {
              if (input.isNotEmpty) {
                playerController.setButtonForwardTime(int.parse(input));
              }
              KazumiDialog.dismiss();
            },
            child: const Text('确定'),
          ),
        ],
      );
    });
  }
  Future<void> skipOP() async {
    await playerController.seekBy(
      Duration(seconds: playerController.playback.buttonSkipTime),
    );
  }
}
Future<void> main(List<String> args)async{final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final output=<dynamic>[];for(final c in cases){events=[];GStorage.value=c['initial'];final p=Probe();p.playerController.playback..buttonSkipTime=GStorage.getSetting(SettingsKeys.buttonSkipTime)..currentPosition=Duration(milliseconds:c['currentMs'])..duration=Duration(milliseconds:c['durationMs']);p._showForwardChange();final input=(c['raw'] as String).replaceAll(RegExp(r'[^0-9]'),'');(KazumiDialog.dialog.content as TextField).onChanged(input);String? error;try{(KazumiDialog.dialog.actions[1] as TextButton).onPressed();}catch(e){error=e.runtimeType.toString();}await p.skipOP();output.add({'id':c['id'],'input':input,'error':error,'currentSeconds':p.playerController.playback.buttonSkipTime.toString(),'storedSeconds':GStorage.value.toString(),'targetMs':p.playerController.playback.currentPosition.inMilliseconds.toString(),'events':[...events]});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output.length} original dialog/set/skip/seek cases');}