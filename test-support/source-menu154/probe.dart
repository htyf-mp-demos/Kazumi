import 'dart:async';import 'dart:convert';import 'dart:io';
typedef VoidCallback=void Function();class Widget{const Widget();}class BuildContext{const BuildContext();}enum BoxFit{contain,cover,fill}
final events=<dynamic>[];class ValueNotifier<T>{T _value;int notifications=0;ValueNotifier(this._value);T get value=>_value;set value(T v){if(v!=_value){_value=v;notifications++;}}}
class KazumiDialogHandle<T>{bool isActive=false;bool dismissed=false;void Function()? cleanup;void dismiss(){if(dismissed)return;dismissed=true;isActive=false;events.add({'event':'dismiss'});cleanup?.call();}}
class Text extends Widget{final String data;const Text(this.data,{dynamic style});}class TextStyle{const TextStyle({dynamic color});}class Theme{static dynamic of(dynamic c)=>FakeTheme();}class FakeTheme{dynamic get colorScheme=>FakeColors();}class FakeColors{dynamic get outline=>'outline';}
class TextButton extends Widget{final VoidCallback onPressed;final Widget child;const TextButton({required this.onPressed,required this.child});}
class AlertDialog extends Widget{final Widget title,content;final List<Widget> actions;const AlertDialog({required this.title,required this.content,required this.actions});}
class KazumiDialog{static AlertDialog? expiry;static KazumiDialogHandle<void>? current;static dynamic show<T>({KazumiDialogHandle<T>? handle,bool clickMaskDismiss=true,required Widget Function(BuildContext) builder,VoidCallback? onDismiss}){final node=builder(const BuildContext());if(node is AlertDialog){expiry=node;current=handle as KazumiDialogHandle<void>?;handle?.isActive=true;handle?.cleanup=onDismiss;events.add({'event':'show-expiry','mask':clickMaskDismiss});}else{events.add({'event':'show-custom'});}return null;}static void showToast({required String message}){events.add({'event':'toast','message':message});}static void dismiss({dynamic context}){current?.dismiss();}}
class KazumiLogger{void e(String message,{dynamic error}){events.add({'event':'log','message':message});}}
class _CustomTimerDialog extends Widget{final VoidCallback? onExpired;const _CustomTimerDialog({this.onExpired});}

class VTimer implements Timer {static int now=0,serial=0;static final all=<VTimer>[];final void Function(Timer) fire;final int period;int due,sequence=serial++,count=0;bool active=true;VTimer(Duration d,this.fire,{bool periodic=false}):due=now+d.inMilliseconds,period=periodic?d.inMilliseconds:0{all.add(this);}void cancel(){active=false;}bool get isActive=>active;int get tick=>count;static void run(int until){while(true){final ready=all.where((t)=>t.active&&t.due<=until).toList()..sort((a,b)=>a.due==b.due?a.sequence.compareTo(b.sequence):a.due.compareTo(b.due));if(ready.isEmpty)break;final t=ready.first;now=t.due;t.count++;if(t.period>0){t.due+=t.period;}else{t.active=false;}t.fire(t);}now=until;}}
class TimedShutdownService {
  static final TimedShutdownService _instance =
      TimedShutdownService._internal();
  factory TimedShutdownService() => _instance;
  TimedShutdownService._internal();

  Timer? _shutdownTimer;
  int _remainingSeconds = 0;
  KazumiDialogHandle<void>? _expiryDialog;
  int _lastSetMinutes = 0;
  VoidCallback? _onExpiredCallback;

  final ValueNotifier<int> remainingSecondsNotifier = ValueNotifier<int>(0);

  /// Bumped every time the timer actually expires, so the mounted player panel
  /// can drop its resume ownership without the service holding a stale widget.
  final ValueNotifier<int> expiryTicks = ValueNotifier<int>(0);
  final ValueNotifier<int> setMinutesNotifier = ValueNotifier<int>(0);

  bool get isActive => _shutdownTimer != null && _shutdownTimer!.isActive;
  int get setMinutes => setMinutesNotifier.value;

  void start(int minutes, {VoidCallback? onExpired}) {
    cancel();
    if (minutes <= 0) return;

    _lastSetMinutes = minutes;
    _remainingSeconds = minutes * 60;
    remainingSecondsNotifier.value = _remainingSeconds;
    setMinutesNotifier.value = minutes;
    _onExpiredCallback = onExpired;
    _shutdownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (_remainingSeconds > 0) {
        _remainingSeconds--;
        remainingSecondsNotifier.value = _remainingSeconds;
      }

      if (_remainingSeconds <= 0) {
        timer.cancel();
        _shutdownTimer = null;
        _onTimerExpired();
      }
    });
  }

  void cancel() {
    _shutdownTimer?.cancel();
    _shutdownTimer = null;
    _remainingSeconds = 0;
    _onExpiredCallback = null;
    if (remainingSecondsNotifier.value != 0) {
      remainingSecondsNotifier.value = 0;
    }
    if (setMinutesNotifier.value != 0) {
      setMinutesNotifier.value = 0;
    }
    _expiryDialog?.dismiss();
    _expiryDialog = null;
  }

  void _onTimerExpired() {
    setMinutesNotifier.value = 0;
    expiryTicks.value++;
    try {
      _onExpiredCallback?.call();
    } catch (e) {
      KazumiLogger()
          .e('TimedShutdownService: onExpired callback failed', error: e);
    }

    _showTimerExpiredDialog();
  }

  void _showTimerExpiredDialog() {
    if (_expiryDialog?.isActive ?? false) return;
    final dialog = _expiryDialog = KazumiDialogHandle<void>();

    KazumiDialog.show<void>(
      handle: dialog,
      clickMaskDismiss: false,
      onDismiss: () {
        if (identical(_expiryDialog, dialog)) _expiryDialog = null;
      },
      builder: (context) {
        return AlertDialog(
          title: const Text('定时关闭'),
          content: const Text('定时时间已到，视频已暂停'),
          actions: [
            TextButton(
              onPressed: () {
                start(_lastSetMinutes, onExpired: _onExpiredCallback);
                KazumiDialog.showToast(message: '已重新开始 $_lastSetMinutes 分钟定时');
              },
              child: const Text('重复'),
            ),
            TextButton(
              onPressed: () {
                dialog.dismiss();
              },
              child: Text(
                '关闭',
                style: TextStyle(color: Theme.of(context).colorScheme.outline),
              ),
            ),
          ],
        );
      },
    );
  }

  String formatRemainingTime() {
    int totalSeconds = remainingSecondsNotifier.value;
    if (totalSeconds <= 0) return '00:00';
    final minutes = totalSeconds ~/ 60;
    final seconds = totalSeconds % 60;
    return '${minutes.toString().padLeft(2, '0')}:${seconds.toString().padLeft(2, '0')}';
  }

  String formatMinutesToDisplay(int totalMinutes) {
    final hours = totalMinutes ~/ 60;
    final minutes = totalMinutes % 60;
    if (hours > 0 && minutes > 0) {
      return '$hours 小时 $minutes 分钟';
    } else if (hours > 0) {
      return '$hours 小时';
    } else {
      return '$minutes 分钟';
    }
  }

  static void showCustomTimerDialog({
    VoidCallback? onExpired,
  }) {
    KazumiDialog.show(
      builder: (context) => _CustomTimerDialog(
        onExpired: onExpired,
      ),
    );
  }
}

class ConfirmModel{final dynamic context=null;late final _CustomTimerDialog widget;int _selectedHours=0,_selectedMinutes=0;ConfirmModel(VoidCallback f){widget=_CustomTimerDialog(onExpired:f);}
  void _confirm() {
    final totalMinutes = _selectedHours * 60 + _selectedMinutes;
    if (totalMinutes <= 0) {
      KazumiDialog.showToast(message: '请选择有效的时间');
      return;
    }
    KazumiDialog.dismiss(context: context);
    TimedShutdownService().start(totalMinutes, onExpired: widget.onExpired);
    KazumiDialog.showToast(
      message:
          '已设置 ${TimedShutdownService().formatMinutesToDisplay(totalMinutes)} 后定时关闭',
    );
  }
}
enum PlayerAspectRatio {
  automatic(
    storageValue: 1,
    label: '自动',
    fit: BoxFit.contain,
  ),
  crop(
    storageValue: 2,
    label: '裁切填充',
    fit: BoxFit.cover,
  ),
  stretch(
    storageValue: 3,
    label: '拉伸填充',
    fit: BoxFit.fill,
  ),
  ratio4x3(
    storageValue: 4,
    label: '4:3',
    fit: BoxFit.fill,
    frameAspectRatio: 4 / 3,
  );

  const PlayerAspectRatio({
    required this.storageValue,
    required this.label,
    required this.fit,
    this.frameAspectRatio,
  });

  final int storageValue;
  final String label;
  final BoxFit fit;
  final double? frameAspectRatio;

  static PlayerAspectRatio fromStorageValue(int value) {
    return PlayerAspectRatio.values.firstWhere(
      (mode) => mode.storageValue == value,
      orElse: () => PlayerAspectRatio.automatic,
    );
  }
}

enum SuperResolutionMode {
  off(
    storageValue: 1,
    label: '关闭',
    description: '默认禁用超分辨率',
  ),
  efficiency(
    storageValue: 2,
    label: '效率档',
    description: '默认启用基于Anime4K的超分辨率 (效率优先)',
  ),
  quality(
    storageValue: 3,
    label: '质量档',
    description: '默认启用基于Anime4K的超分辨率 (质量优先)',
  );

  const SuperResolutionMode({
    required this.storageValue,
    required this.label,
    required this.description,
  });

  final int storageValue;
  final String label;
  final String description;

  static SuperResolutionMode fromStorageValue(int value) {
    return SuperResolutionMode.values.firstWhere(
      (mode) => mode.storageValue == value,
      orElse: () => SuperResolutionMode.off,
    );
  }
}

const List<double> defaultPlaySpeedList = [
  0.25,
  0.5,
  0.75,
  1.0,
  1.25,
  1.5,
  1.75,
  2.0,
  2.25,
  2.5,
  2.75,
  3.0,
];
class KazumiMenuItem extends Widget{final VoidCallback? onPressed;final String label;final bool? selected;const KazumiMenuItem({required this.onPressed,required this.label,this.selected});}
class SubmenuButton extends Widget{final List<Widget> menuChildren;final Widget child;const SubmenuButton({required this.menuChildren,required this.child});}
class ValueListenableBuilder<T> extends Widget{final ValueNotifier<T> valueListenable;final Widget Function(BuildContext,T,Widget?) builder;const ValueListenableBuilder({required this.valueListenable,required this.builder});Widget build()=>builder(const BuildContext(),valueListenable.value,null);}
class Playback{double playerSpeed=1;SuperResolutionMode superResolutionMode=SuperResolutionMode.off;bool playing=true;}class Panel{PlayerAspectRatio aspectRatioMode=PlayerAspectRatio.automatic;}class PC{final panel=Panel(),playback=Playback();final videoUrl='https://source.invalid/video';void pause(){playback.playing=false;events.add({'event':'pause'});}void play(){playback.playing=true;events.add({'event':'play'});}void launchExternalPlayer(){events.add({'event':'destination','name':'external'});}}
class Plugin{final referer='https://source.invalid/';}class VP{final currentPlugin=Plugin();}class RemotePlay{static Completer<void>? pending;Future<void> castVideo(String video,String referer){events.add({'event':'cast','video':video,'referer':referer});pending=Completer<void>();return pending!.future;}}
class Callbacks{final PC controller;Callbacks(this.controller);void setPlaybackSpeed(double value){controller.playback.playerSpeed=value;}void handleSuperResolutionChange(SuperResolutionMode value){events.add({'event':'super-request','value':value.storageValue});}void showSyncPlayPanel(){events.add({'event':'destination','name':'sync'});}void showDanmakuSwitch(){events.add({'event':'destination','name':'source'});}void showVideoInfo(){events.add({'event':'destination','name':'info'});}void pauseForTimedShutdown(){controller.pause();}}
class MenuModel{final playerController=PC(),videoPageController=VP();late final widget=Callbacks(playerController);bool mounted=true;void _showDanmakuSettings(){events.add({'event':'destination','name':'settings'});}
  List<Widget> _choiceItems<T>(
    Iterable<T> values, {
    required String Function(T) label,
    required bool Function(T) selected,
    required void Function(T) onSelected,
  }) =>
      [
        for (final value in values)
          KazumiMenuItem(
            onPressed: () => onSelected(value),
            label: label(value),
            selected: selected(value),
          ),
      ];

  List<Widget> get _aspectRatioItems => _choiceItems(
        PlayerAspectRatio.values,
        label: (value) => value.label,
        selected: (value) => value == playerController.panel.aspectRatioMode,
        onSelected: (value) => playerController.panel.aspectRatioMode = value,
      );

  List<Widget> get _speedItems => _choiceItems(
        defaultPlaySpeedList,
        label: (value) => '${value}x',
        selected: (value) => value == playerController.playback.playerSpeed,
        onSelected: widget.setPlaybackSpeed,
      );

  List<Widget> get _superResolutionItems => _choiceItems(
        SuperResolutionMode.values,
        label: (value) => value.label,
        selected: (value) =>
            value == playerController.playback.superResolutionMode,
        onSelected: widget.handleSuperResolutionChange,
      );

  Widget get _syncPlayMenuItem => KazumiMenuItem(
        onPressed: widget.showSyncPlayPanel,
        label: '一起看',
      );

  Widget get _danmakuSettingsMenuItem => KazumiMenuItem(
        onPressed: _showDanmakuSettings,
        label: '弹幕设置',
      );

List<Widget> items(bool compact)=>[
                  if (compact) ...[
                    SubmenuButton(
                        menuChildren: _aspectRatioItems,
                        child: const Text('视频比例')),
                    SubmenuButton(
                        menuChildren: _speedItems, child: const Text('倍速')),
                    SubmenuButton(
                        menuChildren: _superResolutionItems,
                        child: const Text('超分辨率')),
                    _syncPlayMenuItem,
                  ],
                  KazumiMenuItem(
                    onPressed: widget.showDanmakuSwitch,
                    label: '弹幕切换',
                  ),
                  if (compact) _danmakuSettingsMenuItem,
                  KazumiMenuItem(
                    onPressed: widget.showVideoInfo,
                    label: '视频详情',
                  ),
                  KazumiMenuItem(
                    onPressed: () {
                      final needRestart = playerController.playback.playing;
                      playerController.pause();
                      RemotePlay()
                          .castVideo(playerController.videoUrl,
                              videoPageController.currentPlugin.referer)
                          .whenComplete(() {
                        if (mounted && needRestart) {
                          playerController.play();
                        }
                      });
                    },
                    label: '远程投屏',
                  ),
                  KazumiMenuItem(
                    onPressed: playerController.launchExternalPlayer,
                    label: '外部播放',
                  ),
                  SubmenuButton(
                    menuChildren: [
                      KazumiMenuItem(
                        onPressed: TimedShutdownService().cancel,
                        label: '不开启',
                        selected: !TimedShutdownService().isActive,
                      ),
                      for (final int minutes in [15, 30, 60])
                        KazumiMenuItem(
                          onPressed: () {
                            TimedShutdownService().start(minutes,
                                onExpired: widget.pauseForTimedShutdown);
                            KazumiDialog.showToast(
                                message:
                                    '已设置 ${TimedShutdownService().formatMinutesToDisplay(minutes)} 后定时关闭');
                          },
                          label: '$minutes 分钟',
                          selected:
                              TimedShutdownService().setMinutes == minutes,
                        ),
                      KazumiMenuItem(
                        onPressed: () {
                          TimedShutdownService.showCustomTimerDialog(
                            onExpired: widget.pauseForTimedShutdown,
                          );
                        },
                        label: '自定义',
                      ),
                    ],
                    child: ValueListenableBuilder<int>(
                      valueListenable:
                          TimedShutdownService().remainingSecondsNotifier,
                      builder: (context, remainingSeconds, _) => Text(
                        remainingSeconds > 0
                            ? "定时关闭 (${TimedShutdownService().formatRemainingTime()})"
                            : "定时关闭",
                      ),
                    ),
                  ),
                  if (!compact) _syncPlayMenuItem,
                ];
}
Map<String,dynamic> timerSnapshot(){final t=TimedShutdownService();return {'active':t.isActive,'remaining':t.remainingSecondsNotifier.value,'minutes':t.setMinutes,'ticks':t.expiryTicks.value,'formatted':t.formatRemainingTime(),'display':t.formatMinutesToDisplay(t._lastSetMinutes),'last':t._lastSetMinutes,'callback':t._onExpiredCallback!=null,'expiryActive':t._expiryDialog?.isActive??false,'notifications':[t.remainingSecondsNotifier.notifications,t.setMinutesNotifier.notifications,t.expiryTicks.notifications]};}
String label(Widget node)=>node is Text?node.data:label((node as ValueListenableBuilder).build());dynamic serialize(Widget node)=>node is KazumiMenuItem?{'label':node.label,'selected':node.selected}:{'label':label((node as SubmenuButton).child),'children':node.menuChildren.map(serialize).toList()};
void reset(){final t=TimedShutdownService();t.cancel();t._lastSetMinutes=0;t.expiryTicks.value=0;t.remainingSecondsNotifier.notifications=0;t.setMinutesNotifier.notifications=0;t.expiryTicks.notifications=0;VTimer.all.clear();VTimer.now=0;VTimer.serial=0;KazumiDialog.expiry=null;KazumiDialog.current=null;events.clear();}
Future<void> op(dynamic op,VoidCallback callback)async{final t=TimedShutdownService();if(op['start']!=null)t.start(op['start'],onExpired:callback);if(op['advance']!=null)VTimer.run(VTimer.now+(op['advance'] as int));if(op['cancel']==true)t.cancel();if(op['repeat']==true)(KazumiDialog.expiry!.actions[0] as TextButton).onPressed();if(op['close']==true)(KazumiDialog.expiry!.actions[1] as TextButton).onPressed();if(op['confirm']!=null){final c=ConfirmModel(callback).._selectedHours=op['confirm'][0].._selectedMinutes=op['confirm'][1];c._confirm();}await Future<void>.value();}
Future<void> main(List<String> args)async{final input=jsonDecode(File(args[0]).readAsStringSync());final timers=<dynamic>[],menus=<dynamic>[];await runZoned(()async{for(final c in input['timer']){reset();int expired=0;void callback(){expired++;events.add({'event':'expired-callback'});if(c['throwOnExpire']==true)throw StateError('callback');}final snapshots=<dynamic>[];void snap()=>snapshots.add({...timerSnapshot(),'expired':expired,'at':VTimer.now});snap();for(final command in c['ops']){await op(command,callback);snap();}timers.add({'id':c['id'],'snapshots':snapshots,'events':events.toList()});}
for(final c in input['menu']){reset();final m=MenuModel();m.playerController.playback.playerSpeed=(c['rate']??1).toDouble();m.playerController.panel.aspectRatioMode=PlayerAspectRatio.fromStorageValue(c['aspect']??1);m.playerController.playback.superResolutionMode=SuperResolutionMode.fromStorageValue(c['super']??1);m.playerController.playback.playing=c['playing']??true;final snapshots=<dynamic>[];void snap()=>snapshots.add({'items':m.items(c['compact']).map(serialize).toList(),'aspect':m.playerController.panel.aspectRatioMode.storageValue,'rate':m.playerController.playback.playerSpeed,'playing':m.playerController.playback.playing,'timer':timerSnapshot()});snap();for(final command in c['ops']){if(command['press']!=null){final labels=List<String>.from(command['press']);List<Widget> nodes=m.items(c['compact']);Widget? selected;for(final wanted in labels){selected=nodes.firstWhere((v)=>(v is KazumiMenuItem?v.label:label((v as SubmenuButton).child)).split(' (')[0]==wanted);if(selected is SubmenuButton)nodes=selected.menuChildren;}if(selected is KazumiMenuItem)selected.onPressed?.call();}if(command['unmount']==true)m.mounted=false;if(command['remoteComplete']==true){RemotePlay.pending!.complete();await Future<void>.value();await Future<void>.value();}await op(command,m.widget.pauseForTimedShutdown);snap();}menus.add({'id':c['id'],'snapshots':snapshots,'events':events.toList()});}},zoneSpecification:ZoneSpecification(createTimer:(self,parent,zone,d,f)=>VTimer(d,(_)=>zone.runGuarded(f)),createPeriodicTimer:(self,parent,zone,d,f)=>VTimer(d,(t)=>zone.runUnaryGuarded(f,t),periodic:true)));File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert({'timer':timers,'menu':menus})}\n');print('${timers.length}timer/${menus.length}menu original cases');}
