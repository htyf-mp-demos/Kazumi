import 'dart:async';import 'dart:io';import 'dart:convert';
bool isDesktop()=>false;final writes=<double>[];class FlutterVolumeController{static Future<void> setVolume(double v)async{writes.add(v);}}
class PB{double volume=50,preciseVolume=-1;dynamic mediaPlayer;
void updateVolume(double value) {
    value = value.clamp(0.0, 100.0);
    preciseVolume = value;
    if (volume.toInt() == value.toInt()) {
      return;
    }
    volume = value;
  }
void applyExternalVolume(double value) {
    value = value.clamp(0.0, 100.0);
    preciseVolume = -1;
    volume = value;
  }
void invalidatePreciseVolume() {
    preciseVolume = -1;
  }
Future<void> syncVolumeToDevice([double? value]) async {
    final vol = (value ?? volume).clamp(0.0, 100.0);
    try {
      if (isDesktop()) {
        await mediaPlayer!.setVolume(vol);
      } else {
        await FlutterVolumeController.setVolume(vol / 100);
      }
    } catch (_) {}
  }
}
class Volume{final playback=PB();double? _pendingGestureVolume;Timer? _volumeGestureSyncTimer;final finished=<double>[];void _clearMuteIfNeeded(double v){finished.add(v);}void _persistDesktopVolume(double v){}
void setVolumeDuringGesture(double value) {
    _pendingGestureVolume = value.clamp(0.0, 100.0);
    playback.updateVolume(_pendingGestureVolume!);
    _volumeGestureSyncTimer?.cancel();
    _volumeGestureSyncTimer = Timer(const Duration(milliseconds: 80), () {
      final vol = _pendingGestureVolume;
      if (vol == null) {
        return;
      }
      unawaited(playback.syncVolumeToDevice(vol));
    });
  }
Future<void> finishVolumeGesture() async {
    _volumeGestureSyncTimer?.cancel();
    _volumeGestureSyncTimer = null;
    final vol = _pendingGestureVolume;
    _pendingGestureVolume = null;
    if (vol != null) {
      playback.volume = vol;
    }
    playback.invalidatePreciseVolume();
    await playback.syncVolumeToDevice(vol);
    final resolved = vol ?? playback.volume;
    _clearMuteIfNeeded(resolved);
    _persistDesktopVolume(resolved);
  }
}
class VTimer implements Timer {static int now=0,serial=0;static final all=<VTimer>[];final void Function(Timer) fire;final int period;int due,sequence=serial++,count=0;bool active=true;VTimer(Duration d,this.fire,{bool periodic=false}):due=now+d.inMilliseconds,period=periodic?d.inMilliseconds:0{all.add(this);}void cancel(){active=false;}bool get isActive=>active;int get tick=>count;static void run(int until){while(true){final ready=all.where((t)=>t.active&&t.due<=until).toList()..sort((a,b)=>a.due==b.due?a.sequence.compareTo(b.sequence):a.due.compareTo(b.due));if(ready.isEmpty)break;final t=ready.first;now=t.due;t.count++;if(t.period>0){t.due+=t.period;}else{t.active=false;}t.fire(t);}now=until;}}
Future<void> drain()async{for(var i=0;i<10;i++)await Future<void>.value();}
Future<void> main(List<String> args)async{final cases=jsonDecode(File(args[0]).readAsStringSync()),output=<dynamic>[];for(final c in cases){VTimer.now=0;VTimer.all.clear();VTimer.serial=0;writes.clear();await runZoned(()async{final model=Volume();model.playback.volume=(c['initial'] as num).toDouble();final snapshots=<dynamic>[];Map snap()=>{'volume':model.playback.volume,'precise':model.playback.preciseVolume,'pending':model._pendingGestureVolume,'writes':[...writes],'finished':[...model.finished]};snapshots.add(snap());for(final step in c['steps']){switch(step['op']){case 'set':model.setVolumeDuringGesture((step['value'] as num).toDouble());break;case 'tick':VTimer.run(step['time']);break;case 'finish':await model.finishVolumeGesture();break;case 'external':model.playback.applyExternalVolume((step['value'] as num).toDouble());break;case 'begin':model.playback.invalidatePreciseVolume();break;}await drain();snapshots.add(snap());}output.add({'id':c['id'],'snapshots':snapshots});},zoneSpecification:ZoneSpecification(createTimer:(self,parent,zone,d,cb)=>VTimer(d,(_)=>zone.run(cb))));}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output.length}original volume cases');}
