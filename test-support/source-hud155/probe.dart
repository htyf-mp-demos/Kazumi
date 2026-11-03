import 'dart:async';import 'dart:io';import 'dart:convert';
class Widget{const Widget();}class BuildContext{}class StatefulWidget extends Widget{const StatefulWidget({Object? key});State createState()=>throw UnimplementedError();}
class State<W>{late W widget;bool mounted=true;void initState(){}void didUpdateWidget(W oldWidget){}Widget build(BuildContext c)=>throw UnimplementedError();}
typedef VoidCallback=void Function();typedef GestureDragUpdateCallback=void Function(DragUpdateDetails);typedef GestureDragEndCallback=void Function(DragEndDetails);typedef GestureDragCancelCallback=void Function();
class Offset{final double dx,dy;const Offset(this.dx,this.dy);static const zero=Offset(0,0);}class Size{final double width,height;const Size(this.width,this.height);}
class DragStartDetails{final Offset localPosition;DragStartDetails(this.localPosition);}class DragUpdateDetails{final Offset localPosition,delta;DragUpdateDetails(this.localPosition,this.delta);}class DragEndDetails{}
class BoxConstraints{final double maxWidth,maxHeight;BoxConstraints(this.maxWidth,this.maxHeight);}
class LayoutBuilder extends Widget{final Widget Function(BuildContext,BoxConstraints) builder;LayoutBuilder({required this.builder});}
enum HitTestBehavior{translucent}class Listener extends Widget{final void Function(Object) onPointerCancel;final Widget child;Listener({required HitTestBehavior behavior,required this.onPointerCancel,required this.child});}
class GestureDetector extends Widget{final void Function(DragStartDetails)? onHorizontalDragStart;final void Function(DragUpdateDetails)? onHorizontalDragUpdate;final void Function(DragEndDetails)? onHorizontalDragEnd;final GestureDragUpdateCallback? onVerticalDragUpdate;final GestureDragEndCallback? onVerticalDragEnd;final GestureDragCancelCallback? onVerticalDragCancel;GestureDetector({this.onHorizontalDragStart,this.onHorizontalDragUpdate,this.onHorizontalDragEnd,this.onVerticalDragUpdate,this.onVerticalDragEnd,this.onVerticalDragCancel});}
enum PlayerAdjustmentHudType{brightness,volume}
class PlayerAdjustmentHud{final bool visible;final PlayerAdjustmentHudType type;final double value;PlayerAdjustmentHud(this.visible,this.type,this.value);}
class PlayerSeekHud{final bool visible;final Duration currentPosition,playerPosition,duration;final int direction;final bool cancelPending;PlayerSeekHud(this.visible,this.currentPosition,this.playerPosition,this.duration,this.direction,this.cancelPending);}
class PlayerSpeedHud{final bool visible;final double speed;PlayerSpeedHud(this.visible,this.speed);}
typedef IconData=String;class Icons{static const brightness_low_rounded='brightnessLow',brightness_medium_rounded='brightnessMedium',brightness_high_rounded='brightnessHigh',volume_off_rounded='volumeOff',volume_down_rounded='volumeDown',volume_up_rounded='volumeUp';}
class Rect{final double left,top,right,bottom;const Rect.fromLTRB(this.left,this.top,this.right,this.bottom);factory Rect.fromLTWH(double x,double y,double w,double h)=>Rect.fromLTRB(x,y,x+w,y+h);double get width=>right-left;double get height=>bottom-top;List<double> get json=>[left,top,right,bottom];}
class Radius{final double value;const Radius.circular(this.value);}
class RRect{final Rect rect;final Radius topLeft,bottomLeft,topRight,bottomRight;RRect.fromRectAndCorners(this.rect,{required this.topLeft,required this.bottomLeft,required this.topRight,required this.bottomRight});}
class Color{final String name;const Color(this.name);}class Colors{static const transparent=Color('transparent');}class Paint{late Color color;}
class Canvas{final records=<dynamic>[];Rect? clip;void save(){}void clipRect(Rect r){clip=r;}void restore(){}void drawRRect(RRect r,Paint p){records.add({'clip':clip?.json,'rect':r.rect.json,'radii':[r.topLeft.value,r.topRight.value,r.bottomRight.value,r.bottomLeft.value],'color':p.color.name});}}
class PaintingContext{final Canvas canvas;PaintingContext(this.canvas);}class RenderBox{final Size size;RenderBox(this.size);}class SliderThemeData{final SliderComponentShape? thumbShape;final double? trackHeight;final Color? disabledActiveTrackColor,activeTrackColor,disabledInactiveTrackColor,inactiveTrackColor;SliderThemeData({this.thumbShape,this.trackHeight,this.disabledActiveTrackColor,this.activeTrackColor,this.disabledInactiveTrackColor,this.inactiveTrackColor});}
class SliderComponentShape{Size getPreferredSize(bool enabled,bool discrete)=>const Size(4,40);}class SliderTrackShape{const SliderTrackShape();Rect getPreferredRect({required RenderBox parentBox,Offset offset=Offset.zero,required SliderThemeData sliderTheme,bool isEnabled=false,bool isDiscrete=false})=>throw UnimplementedError();void paint(PaintingContext context,Offset offset,{required RenderBox parentBox,required SliderThemeData sliderTheme,required Animation<double> enableAnimation,required Offset thumbCenter,Offset? secondaryOffset,bool isEnabled=false,bool isDiscrete=false,required TextDirection textDirection}){}}
class Animation<T>{}class ColorTween{final Color? begin,end;ColorTween({this.begin,this.end});Color? evaluate(Animation<double> a)=>end;}enum TextDirection{ltr,rtl}
List<String> sink=[];class KazumiLogger{void w(String message,{Object? error}){sink.add('warn');}}
class Player{final int id;final Future<void> Function(Player,Duration) submit;Player(this.id,this.submit);Future<void> seek(Duration t)=>submit(this,t);}
class PlayerPlaybackController{Player? mediaPlayer;Duration currentPosition=const Duration(milliseconds:3000),duration=const Duration(milliseconds:10000);bool playerPlaying=true;bool isCurrentPlayer(Player p)=>identical(p,mediaPlayer);}
class PlayerDanmakuController{void clearAndInvalidateScheduledDanmakus(){sink.add('clear');}}

String durationToString(Duration duration) {
  String pad(int n) => n.toString().padLeft(2, '0');
  final hours = pad(duration.inHours % 24);
  final minutes = pad(duration.inMinutes % 60);
  final seconds = pad(duration.inSeconds % 60);
  if (hours == '00') {
    return '$minutes:$seconds';
  }
  return '$hours:$minutes:$seconds';
}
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

class _PlayerAdjustmentHudState extends State<PlayerAdjustmentHud> {
  late PlayerAdjustmentHudType _displayType;
  late double _displayValue;
  bool _snapProgressOnNextBuild = false;

  @override
  void initState() {
    super.initState();
    _displayType = widget.type;
    _displayValue = widget.value;
  }

  @override
  void didUpdateWidget(covariant PlayerAdjustmentHud oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.visible) {
      _displayType = widget.type;
      _displayValue = widget.value;
      if (!oldWidget.visible) {
        _snapProgressOnNextBuild = true;
      }
    }
  }

  double get _progress {
    return switch (_displayType) {
      PlayerAdjustmentHudType.brightness =>
        _displayValue.clamp(0.0, 1.0).toDouble(),
      PlayerAdjustmentHudType.volume =>
        (_displayValue / 100).clamp(0.0, 1.0).toDouble(),
    };
  }

  int get _percent => (_progress * 100).round();

  IconData get _icon {
    if (_displayType == PlayerAdjustmentHudType.brightness) {
      if (_percent <= 8) {
        return Icons.brightness_low_rounded;
      }
      if (_percent < 55) {
        return Icons.brightness_medium_rounded;
      }
      return Icons.brightness_high_rounded;
    }
    if (_percent <= 0) {
      return Icons.volume_off_rounded;
    }
    if (_percent < 45) {
      return Icons.volume_down_rounded;
    }
    return Icons.volume_up_rounded;
  }

}

class _PlayerSeekHudState extends State<PlayerSeekHud> {
  late Duration _displayCurrentPosition;
  late Duration _displayPlayerPosition;
  late Duration _displayDuration;
  late int _displayDirection;
  late bool _displayCancelPending;
  bool _snapProgressOnNextBuild = false;

  @override
  void initState() {
    super.initState();
    _displayCurrentPosition = widget.currentPosition;
    _displayPlayerPosition = widget.playerPosition;
    _displayDuration = widget.duration;
    _displayDirection = widget.direction;
    _displayCancelPending = widget.cancelPending;
  }

  @override
  void didUpdateWidget(covariant PlayerSeekHud oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.visible) {
      _displayCurrentPosition = widget.currentPosition;
      _displayPlayerPosition = widget.playerPosition;
      _displayDuration = widget.duration;
      _displayDirection = widget.direction;
      _displayCancelPending = widget.cancelPending;
      if (!oldWidget.visible) {
        _snapProgressOnNextBuild = true;
      }
    }
  }

  int get _effectiveDirection {
    final positionDirection =
        _displayCurrentPosition.compareTo(_displayPlayerPosition);
    if (positionDirection != 0) {
      return positionDirection;
    }
    return _displayDirection;
  }

  bool get _isForward => _effectiveDirection >= 0;

  String get _offsetText {
    final offsetMs = (_displayCurrentPosition.inMilliseconds -
            _displayPlayerPosition.inMilliseconds)
        .abs();
    final sign = _isForward ? '+' : '-';
    return '$sign${durationToString(Duration(milliseconds: offsetMs))}';
  }

  double get _progress {
    final durationMs = _displayDuration.inMilliseconds;
    if (durationMs <= 0) {
      return 0;
    }
    return (_displayCurrentPosition.inMilliseconds / durationMs)
        .clamp(0.0, 1.0)
        .toDouble();
  }

}

class _PlayerSpeedHudState extends State<PlayerSpeedHud> {
  late double _displaySpeed;

  @override
  void initState() {
    super.initState();
    _displaySpeed = widget.speed;
  }

  @override
  void didUpdateWidget(covariant PlayerSpeedHud oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.visible) {
      _displaySpeed = widget.speed;
    }
  }

  String get _speedText => '${_displaySpeed.toStringAsFixed(1)}x';

}

class _HudSliderTrackShape extends SliderTrackShape {
  const _HudSliderTrackShape({
    required this.outerRadius,
    required this.innerRadius,
    this.thumbGap = 10,
    this.edgeInset = 6,
  });

  final double outerRadius;
  final double innerRadius;
  final double thumbGap;
  final double edgeInset;

  Rect _baseTrackRect({
    required RenderBox parentBox,
    required Offset offset,
    required SliderThemeData sliderTheme,
    required bool isEnabled,
    required bool isDiscrete,
  }) {
    final thumbWidth =
        sliderTheme.thumbShape?.getPreferredSize(isEnabled, isDiscrete).width ??
            0;
    final trackHeight = sliderTheme.trackHeight ?? 0;
    final trackLeft = offset.dx + thumbWidth / 2;
    final trackTop = offset.dy + (parentBox.size.height - trackHeight) / 2;
    final trackWidth = parentBox.size.width - thumbWidth;
    return Rect.fromLTWH(trackLeft, trackTop, trackWidth, trackHeight);
  }

  @override
  Rect getPreferredRect({
    required RenderBox parentBox,
    Offset offset = Offset.zero,
    required SliderThemeData sliderTheme,
    bool isEnabled = false,
    bool isDiscrete = false,
  }) {
    final baseTrackRect = _baseTrackRect(
      parentBox: parentBox,
      offset: offset,
      sliderTheme: sliderTheme,
      isEnabled: isEnabled,
      isDiscrete: isDiscrete,
    );

    final safeInset = edgeInset.clamp(0.0, baseTrackRect.width / 2).toDouble();
    return Rect.fromLTRB(
      baseTrackRect.left + safeInset,
      baseTrackRect.top,
      baseTrackRect.right - safeInset,
      baseTrackRect.bottom,
    );
  }

  @override
  void paint(
    PaintingContext context,
    Offset offset, {
    required RenderBox parentBox,
    required SliderThemeData sliderTheme,
    required Animation<double> enableAnimation,
    required Offset thumbCenter,
    Offset? secondaryOffset,
    bool isEnabled = false,
    bool isDiscrete = false,
    required TextDirection textDirection,
  }) {
    final canvas = context.canvas;
    final baseTrackRect = _baseTrackRect(
      parentBox: parentBox,
      offset: offset,
      sliderTheme: sliderTheme,
      isEnabled: isEnabled,
      isDiscrete: isDiscrete,
    );
    final effectiveTrackRect = getPreferredRect(
      parentBox: parentBox,
      offset: offset,
      sliderTheme: sliderTheme,
      isEnabled: isEnabled,
      isDiscrete: isDiscrete,
    );

    final activeColor = ColorTween(
          begin: sliderTheme.disabledActiveTrackColor,
          end: sliderTheme.activeTrackColor,
        ).evaluate(enableAnimation) ??
        Colors.transparent;
    final inactiveColor = ColorTween(
          begin: sliderTheme.disabledInactiveTrackColor,
          end: sliderTheme.inactiveTrackColor,
        ).evaluate(enableAnimation) ??
        Colors.transparent;

    final thumbX = thumbCenter.dx.clamp(
      effectiveTrackRect.left,
      effectiveTrackRect.right,
    );
    var halfGap = thumbGap / 2;
    final leftRoom = thumbX - baseTrackRect.left;
    final rightRoom = baseTrackRect.right - thumbX;
    if (halfGap > leftRoom) {
      halfGap = leftRoom;
    }
    if (halfGap > rightRoom) {
      halfGap = rightRoom;
    }

    final leftEnd = (thumbX - halfGap).clamp(
      baseTrackRect.left,
      baseTrackRect.right,
    );
    final rightStart = (thumbX + halfGap).clamp(
      baseTrackRect.left,
      baseTrackRect.right,
    );

    final leftRect = Rect.fromLTRB(
      baseTrackRect.left,
      baseTrackRect.top,
      leftEnd,
      baseTrackRect.bottom,
    );
    final rightRect = Rect.fromLTRB(
      rightStart,
      baseTrackRect.top,
      baseTrackRect.right,
      baseTrackRect.bottom,
    );

    final leftColor =
        textDirection == TextDirection.ltr ? activeColor : inactiveColor;
    final rightColor =
        textDirection == TextDirection.ltr ? inactiveColor : activeColor;
    final hasLeftSegment = leftRect.width > 0;
    final hasRightSegment = rightRect.width > 0;

    if (hasLeftSegment) {
      _paintSegment(
        canvas: canvas,
        segmentRect: leftRect,
        color: leftColor,
        startRadius: outerRadius,
        endRadius: innerRadius,
        anchorToStart: true,
      );
    }

    if (hasRightSegment) {
      _paintSegment(
        canvas: canvas,
        segmentRect: rightRect,
        color: rightColor,
        startRadius: innerRadius,
        endRadius: outerRadius,
        anchorToStart: false,
      );
    }
  }

  void _paintSegment({
    required Canvas canvas,
    required Rect segmentRect,
    required Color color,
    required double startRadius,
    required double endRadius,
    required bool anchorToStart,
  }) {
    if (segmentRect.width <= 0) {
      return;
    }

    final minTemplateWidth = startRadius + endRadius;
    final templateWidth = segmentRect.width < minTemplateWidth
        ? minTemplateWidth
        : segmentRect.width;
    final templateRect = anchorToStart
        ? Rect.fromLTWH(
            segmentRect.left,
            segmentRect.top,
            templateWidth,
            segmentRect.height,
          )
        : Rect.fromLTWH(
            segmentRect.right - templateWidth,
            segmentRect.top,
            templateWidth,
            segmentRect.height,
          );

    canvas.save();
    canvas.clipRect(segmentRect);
    canvas.drawRRect(
      RRect.fromRectAndCorners(
        templateRect,
        topLeft: Radius.circular(startRadius),
        bottomLeft: Radius.circular(startRadius),
        topRight: Radius.circular(endRadius),
        bottomRight: Radius.circular(endRadius),
      ),
      Paint()..color = color,
    );
    canvas.restore();
  }
}

Future<void> drain()async{for(var i=0;i<20;i++){await Future<void>.delayed(Duration.zero);}}
Future<dynamic> runSeek(Map c)async{
 sink=[];final p=PlayerPlaybackController(),pendingSeek=<Completer<void>>[],pendingPause=<Completer<void>>[],results=<dynamic>[],snapshots=<dynamic>[];
 p.duration=Duration(milliseconds:c['duration']??10000);p.playerPlaying=c['playing']??true;
 Future<void> submit(Player player,Duration t)async{sink.add('seek:${player.id}:${t.inMilliseconds}');if(c['failSeek']==true)throw StateError('seek');if(c['deferSeek']==true){final f=Completer<void>();pendingSeek.add(f);await f.future;}}
 p.mediaPlayer=c['player']==false?null:Player(1,submit);
 final controller=PlayerSeekController(playback:p,danmaku:PlayerDanmakuController(),pause:({bool enableSync=true})async{sink.add('pause:$enableSync');p.playerPlaying=false;if(c['deferPause']==true){final f=Completer<void>();pendingPause.add(f);await f.future;}},play:({bool enableSync=true})async{sink.add('play:$enableSync');p.playerPlaying=true;},onSeekCompleted:(bool enableSync)async{sink.add('complete:$enableSync');if(c['failCompletion']==true)throw StateError('completion');});
 Future<bool>? previous;var index=0;
 Map snap()=>{'position':p.currentPosition.inMilliseconds,'playing':p.playerPlaying,'active':controller.hasActiveInteractiveSeek,'events':[...sink],'results':[...results]};snapshots.add(snap());
 for(final step in c['steps']){
  final i=index++;switch(step['op']){
   case 'seek':controller.seekTo(Duration(milliseconds:step['value'])).then((_){results.add({'step':i,'kind':'seek'});});break;
   case 'begin':controller.beginInteractiveSeek();break;
   case 'update':results.add({'step':i,'kind':'update','value':controller.updateInteractiveSeek(Duration(milliseconds:step['value']))});break;
   case 'finish':final f=controller.finishInteractiveSeek(cancelled:step['cancel']??false);final same=identical(f,previous);previous=f;f.then((v){results.add({'step':i,'kind':'finish','value':v,'samePrevious':same});});break;
   case 'invalidate':controller.invalidateInteractiveSeek();break;
   case 'replace':p.mediaPlayer=Player(2,submit);break;
   case 'resolvePause':if(pendingPause.isNotEmpty)pendingPause.removeAt(0).complete();break;
   case 'resolveSeek':if(pendingSeek.isNotEmpty)pendingSeek.removeAt(0).complete();break;
  }await drain();snapshots.add(snap());
 }return {'id':c['id'],'snapshots':snapshots};
}
dynamic runHud(Map c){
 Map props=Map.from(c['initial']);final snapshots=<dynamic>[];final kind=c['kind'];
 if(kind=='brightness'||kind=='volume'){
  PlayerAdjustmentHud widget()=>PlayerAdjustmentHud(props['visible']??false,kind=='brightness'?PlayerAdjustmentHudType.brightness:PlayerAdjustmentHudType.volume,(props['value'] as num).toDouble());
  final state=_PlayerAdjustmentHudState()..widget=widget();state.initState();
  Map snap()=>{'progress':state._progress,'percent':state._percent,'icon':state._icon,'value':state._displayValue};snapshots.add(snap());
  for(final step in c['steps']){props.addAll(step);final old=state.widget;state.widget=widget();state.didUpdateWidget(old);snapshots.add(snap());}
 }else if(kind=='speed'){
  PlayerSpeedHud widget()=>PlayerSpeedHud(props['visible']??false,(props['value'] as num).toDouble());final state=_PlayerSpeedHudState()..widget=widget();state.initState();Map snap()=>{'text':state._speedText};snapshots.add(snap());for(final step in c['steps']){props.addAll(step);final old=state.widget;state.widget=widget();state.didUpdateWidget(old);snapshots.add(snap());}
 }else{
  PlayerSeekHud widget()=>PlayerSeekHud(props['visible']??false,Duration(milliseconds:props['current']),Duration(milliseconds:props['player']),Duration(milliseconds:props['duration']),props['direction'],props['cancel']);final state=_PlayerSeekHudState()..widget=widget();state.initState();
  Map snap()=>{'current':state._displayCurrentPosition.inMilliseconds,'player':state._displayPlayerPosition.inMilliseconds,'duration':state._displayDuration.inMilliseconds,'direction':state._displayDirection,'cancel':state._displayCancelPending,'progress':state._progress,'forward':state._isForward,'offset':state._offsetText};snapshots.add(snap());for(final step in c['steps']){props.addAll(step);final old=state.widget;state.widget=widget();state.didUpdateWidget(old);snapshots.add(snap());}
 }return {'id':c['id'],'snapshots':snapshots};
}
dynamic runGeometry(Map c){final shape=_HudSliderTrackShape(outerRadius:12,innerRadius:2,thumbGap:12,edgeInset:6),parent=RenderBox(Size((c['width'] as num).toDouble(),(c['height'] as num).toDouble())),theme=SliderThemeData(thumbShape:SliderComponentShape(),trackHeight:32,activeTrackColor:const Color('active'),inactiveTrackColor:const Color('inactive')),canvas=Canvas();final rect=shape.getPreferredRect(parentBox:parent,sliderTheme:theme);final controllerValue=(c['progress'] as num).clamp(0,1).toDouble(); final double? _secondaryTrackValue=null; final textDirection=c['rtl']==true?TextDirection.rtl:TextDirection.ltr;
    final (double visualPosition, double? secondaryVisualPosition) = switch (textDirection) {
      TextDirection.rtl when _secondaryTrackValue == null => (1.0 - controllerValue, null),
      TextDirection.rtl => (1.0 - controllerValue, 1.0 - _secondaryTrackValue!),
      TextDirection.ltr => (controllerValue, _secondaryTrackValue),
    };
final x=rect.left+rect.width*visualPosition;shape.paint(PaintingContext(canvas),Offset.zero,parentBox:parent,sliderTheme:theme,enableAnimation:Animation<double>(),thumbCenter:Offset(x,20),textDirection:c['rtl']==true?TextDirection.rtl:TextDirection.ltr);return {'preferred':rect.json,'thumb':x,'paint':canvas.records};}
Future<void> main(List<String> args)async{final c=jsonDecode(File(args[0]).readAsStringSync());final seek=<dynamic>[];for(final x in c['seek']){seek.add(await runSeek(x));}final output={'hud':[for(final x in c['hud'])runHud(x)],'seek':seek,'geometry':[for(final x in c['geometry'])runGeometry(x)]};File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output['hud']!.length}hud/${seek.length}seek/${output['geometry']!.length}geometry original cases');}
