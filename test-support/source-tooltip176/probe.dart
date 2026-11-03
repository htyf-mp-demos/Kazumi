// Exact Source method blocks follow. Timer/Animation/Widget/Render ports are explicit.
import 'dart:io';import 'dart:convert';import 'dart:math' as math;
double now=0;String active='';final events=<List<dynamic>>[],timers=<Timer>[],animations=<AnimationController>[];
class Timer{final double due;final void Function() callback;bool isActive=true;Timer(Duration d,this.callback):due=now+d.inMicroseconds/1000{timers.add(this);}void cancel(){isActive=false;}}
void elapse(double t){while(true){final due=timers.where((v)=>v.isActive&&v.due<=t).toList()..sort((a,b)=>a.due.compareTo(b.due));if(due.isEmpty)break;final timer=due.first;now=timer.due;timer.isActive=false;timer.callback();}now=t;}
enum AnimationStatus{dismissed,forward,reverse,completed;bool get isDismissed=>this==dismissed;}
class AnimationController{final String id;final void Function(AnimationStatus) listener;double value=0,from=0,to=0,anchor=0,duration=0;bool running=false;AnimationStatus status=AnimationStatus.dismissed;AnimationController(this.id,this.listener);bool get isDismissed=>status.isDismissed;bool get isForwardOrCompleted=>status==AnimationStatus.forward||status==AnimationStatus.completed;
 void change(AnimationStatus s){status=s;final old=active;active=id;listener(s);active=old;}
 void start(double target){from=value;to=target;anchor=now;duration=(target==1?150:75)*(target-value).abs();running=duration>0;if(!running){value=target;change(target==1?AnimationStatus.completed:AnimationStatus.dismissed);}else change(target==1?AnimationStatus.forward:AnimationStatus.reverse);}
 void forward()=>start(1);void reverse()=>start(0);void sample(){if(!running)return;final t=((now-anchor)/duration).clamp(0,1);value=from+(to-from)*t;if(now-anchor>duration){running=false;change(to==1?AnimationStatus.completed:AnimationStatus.dismissed);}}}
class OverlayPortalController{final String id;bool isShowing=false;OverlayPortalController(this.id);void show(){isShowing=true;events.add(['show',id]);}void hide(){isShowing=false;events.add(['hide',id]);}}
class SemanticsService{static void tooltip(String message){events.add(['announce',active,message]);}}
class Feedback{static void forTap(String context){events.add(['feedback',context,'tap']);}static void forLongPress(String context){events.add(['feedback',context,'longPress']);}}
enum TooltipTriggerMode{manual,longPress,tap}
class Widget{final String message;final Duration hoverDelay,touchDelay,dismissDelay;final bool enableTapToDismiss,enableFeedback;final TooltipTriggerMode triggerMode;final void Function()? onTriggered;
 Widget(String id,Map c):message=c['message']??id,hoverDelay=Duration(milliseconds:c['hoverDelay']??0),touchDelay=Duration(milliseconds:c['touchDelay']??1500),dismissDelay=Duration(milliseconds:c['dismissDelay']??100),enableTapToDismiss=c['dismiss']??true,enableFeedback=c['feedback']??true,triggerMode=TooltipTriggerMode.values.byName(c['mode']??'longPress'),onTriggered=(()=>events.add(['trigger',id]));String? get semanticsTooltip=>message;}
class Recognizer{int? primaryPointer;}
class PointerEvent{final int pointer;PointerEvent(this.pointer);}
class PointerDownEvent extends PointerEvent{PointerDownEvent(super.pointer);}
class PointerEnterEvent{final int device;PointerEnterEvent(this.device);}
class PointerExitEvent{final int device;PointerExitEvent(this.device);}
typedef RawTooltipState=Probe;
class RawTooltip{static final _openedTooltips=<Probe>[];
static bool dismissAllToolTips() {
    if (_openedTooltips.isEmpty) {
      return false;
    }
    // Avoid concurrent modification.
    final List<RawTooltipState> openedTooltips = _openedTooltips.toList();
    for (final state in openedTooltips) {
      assert(state.mounted);
      state._scheduleDismissTooltip();
    }
    return true;
  }
}
class Probe{final String id,context;late Widget widget;bool mounted=true;late OverlayPortalController _overlayController;Timer? _timer;AnimationController? _backingController;AnimationController get _controller{if(_backingController==null){_backingController=AnimationController(id,_handleStatusChanged);animations.add(_backingController!);}return _backingController!;}
final _activeHoveringPointerDevices=<int>{};final _tapRecognizer=Recognizer(),_longPressRecognizer=Recognizer();AnimationStatus _animationStatus=AnimationStatus.dismissed;
Probe(this.id,Map c):context=id{widget=Widget(id,c);_overlayController=OverlayPortalController(id);}
void _handleStatusChanged(AnimationStatus status) {
    assert(mounted);
    switch ((_animationStatus.isDismissed, status.isDismissed)) {
      case (false, true):
        RawTooltip._openedTooltips.remove(this);
        _overlayController.hide();
      case (true, false):
        _overlayController.show();
        RawTooltip._openedTooltips.add(this);
        SemanticsService.tooltip(widget.semanticsTooltip ?? '');
      case (true, true) || (false, false):
        break;
    }
    _animationStatus = status;
  }
void _scheduleShowTooltip({required Duration withDelay, Duration? touchDelay}) {
    assert(mounted);
    void show() {
      assert(mounted);

      _controller.forward();
      _timer?.cancel();
      _timer = touchDelay == null ? null : Timer(touchDelay, _controller.reverse);
    }

    assert(
      !(_timer?.isActive ?? false) || _controller.status != AnimationStatus.reverse,
      'timer must not be active when the tooltip is animating out',
    );
    if (_controller.isDismissed && withDelay.inMicroseconds > 0) {
      _timer?.cancel();
      _timer = Timer(withDelay, show);
    } else {
      // If the tooltip is already animating in or fully visible, skip
      // the animation and show the tooltip immediately.
      show();
    }
  }
void _scheduleDismissTooltip({Duration withDelay = Duration.zero}) {
    assert(mounted);
    assert(
      !(_timer?.isActive ?? false) || _backingController?.status != AnimationStatus.reverse,
      'timer must not be active when the tooltip is animating out',
    );

    _timer?.cancel();
    _timer = null;
    // Use _backingController instead of _controller to prevent the lazy getter
    // from instantiating an AnimationController unnecessarily.
    if (_backingController?.isForwardOrCompleted ?? false) {
      // Dismiss when the tooltip is animating in: if there's a dismiss delay
      // we'll allow the animation to continue until the delay timer fires.
      if (withDelay.inMicroseconds > 0) {
        _timer = Timer(withDelay, _controller.reverse);
      } else {
        _controller.reverse();
      }
    }
  }
void _handleGlobalPointerEvent(PointerEvent event) {
    assert(mounted);
    if (_tapRecognizer?.primaryPointer == event.pointer ||
        _longPressRecognizer?.primaryPointer == event.pointer) {
      // This is a pointer of interest specified by the trigger mode, since it's
      // picked up by the recognizer.
      //
      // The recognizer will later determine if this is indeed a "trigger"
      // gesture and dismiss the tooltip if that's not the case. However there's
      // still a chance that the PointerEvent was cancelled before the gesture
      // recognizer gets to emit a tap/longPress down, in which case the onCancel
      // callback (_handleTapToDismiss) will not be called.
      return;
    }
    if ((_timer == null && _controller.isDismissed) || event is! PointerDownEvent) {
      return;
    }
    _handleTapToDismiss();
  }
void _handleTapToDismiss() {
    if (!widget.enableTapToDismiss) {
      return;
    }
    _scheduleDismissTooltip();
    _activeHoveringPointerDevices.clear();
  }
void _handleTap() {
    final bool tooltipCreated = _controller.isDismissed;
    if (tooltipCreated && widget.enableFeedback) {
      assert(widget.triggerMode == TooltipTriggerMode.tap);
      Feedback.forTap(context);
    }
    widget.onTriggered?.call();
    _scheduleShowTooltip(
      withDelay: Duration.zero,
      // _activeHoveringPointerDevices keep the tooltip visible.
      touchDelay: _activeHoveringPointerDevices.isEmpty ? widget.touchDelay : null,
    );
  }
void _handleLongPress() {
    final bool tooltipCreated = _controller.isDismissed;
    if (tooltipCreated && widget.enableFeedback) {
      assert(widget.triggerMode == TooltipTriggerMode.longPress);
      Feedback.forLongPress(context);
    }
    widget.onTriggered?.call();
    _scheduleShowTooltip(withDelay: Duration.zero);
  }
void _handlePressUp() {
    if (_activeHoveringPointerDevices.isNotEmpty) {
      return;
    }
    _scheduleDismissTooltip(withDelay: widget.touchDelay);
  }
void _handleMouseEnter(PointerEnterEvent event) {
    // _handleMouseEnter is only called when the mouse starts to hover over this
    // tooltip (including the actual tooltip it shows on the overlay), and this
    // tooltip is the first to be hit in the widget tree's hit testing order.
    // See also _ExclusiveMouseRegion for the exact behavior.
    _activeHoveringPointerDevices.add(event.device);
    // Dismiss other open tooltips unless they're kept visible by other mice.
    // The mouse tracker implementation always dispatches all `onExit` events
    // before dispatching any `onEnter` events, so `event.device` must have
    // already been removed from _activeHoveringPointerDevices of the tooltips
    // that are no longer being hovered over.
    final List<RawTooltipState> tooltipsToDismiss = RawTooltip._openedTooltips
        .where((RawTooltipState tooltip) => tooltip._activeHoveringPointerDevices.isEmpty)
        .toList();
    for (final tooltip in tooltipsToDismiss) {
      assert(tooltip.mounted);
      tooltip._scheduleDismissTooltip();
    }
    _scheduleShowTooltip(
      withDelay: tooltipsToDismiss.isNotEmpty ? Duration.zero : widget.hoverDelay,
    );
  }
void _handleMouseExit(PointerExitEvent event) {
    if (_activeHoveringPointerDevices.isEmpty) {
      return;
    }
    _activeHoveringPointerDevices.remove(event.device);
    if (_activeHoveringPointerDevices.isEmpty) {
      _scheduleDismissTooltip(withDelay: widget.dismissDelay);
    }
  }
bool ensureTooltipVisible() {
    _timer?.cancel();
    _timer = null;
    if (_controller.isForwardOrCompleted) {
      return false;
    }
    _scheduleShowTooltip(withDelay: Duration.zero);
    return true;
  }
void dispose(){_timer?.cancel();_backingController?.running=false;RawTooltip._openedTooltips.remove(this);_overlayController.isShowing=false;mounted=false;}
Map get snapshot=>{'mounted':mounted,'visible':_overlayController.isShowing,'status':_backingController?.status.name??'dismissed','timerActive':_timer?.isActive??false,'hover':_activeHoveringPointerDevices.toList()..sort()};}
double clampDouble(double v,double a,double b)=>v.clamp(a,b);
class Size{final double width,height;const Size(this.width,this.height);}
class Offset{final double dx,dy;const Offset(this.dx,this.dy);}
Offset positionDependentBox({
  required Size size,
  required Size childSize,
  required Offset target,
  required bool preferBelow,
  double verticalOffset = 0.0,
  double margin = 10.0,
}) {
  // VERTICAL DIRECTION
  final bool fitsBelow = target.dy + verticalOffset + childSize.height <= size.height - margin;
  final bool fitsAbove = target.dy - verticalOffset - childSize.height >= margin;
  final tooltipBelow = fitsAbove == fitsBelow ? preferBelow : fitsBelow;
  final double y;
  if (tooltipBelow) {
    y = math.min(target.dy + verticalOffset, size.height - margin);
  } else {
    y = math.max(target.dy - verticalOffset - childSize.height, margin);
  }
  // HORIZONTAL DIRECTION
  final double flexibleSpace = size.width - childSize.width;
  final double x = flexibleSpace <= 2 * margin
      // If there's not enough horizontal space for margin + child, center the
      // child.
      ? flexibleSpace / 2.0
      : clampDouble(target.dx - childSize.width / 2, margin, flexibleSpace - margin);
  return Offset(x, y);
}
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final output=[];
for(final c in cases){now=0;active='';events.clear();timers.clear();animations.clear();RawTooltip._openedTooltips.clear();
if(c['kind']=='position'){final p=positionDependentBox(size:Size((c['size'][0] as num).toDouble(),(c['size'][1] as num).toDouble()),childSize:Size((c['child'][0] as num).toDouble(),(c['child'][1] as num).toDouble()),target:Offset((c['target'][0] as num).toDouble(),(c['target'][1] as num).toDouble()),verticalOffset:24,preferBelow:c['below']);output.add({'id':c['id'],'position':[p.dx,p.dy]});continue;}
final owners=<String,Probe>{};for(final entry in (c['owners'] as Map).entries){owners[entry.key]=Probe(entry.key,entry.value);}final snapshots=[];
for(final op in c['steps']){final p=op['owner']==null?null:owners[op['owner']]!;if(p!=null)active=p.id;
switch(op['op']){case 'long':p!._handleLongPress();case 'tap':p!._handleTap();case 'up':p!._handlePressUp();case 'enter':p!._handleMouseEnter(PointerEnterEvent(op['device']??0));case 'exit':p!._handleMouseExit(PointerExitEvent(op['device']??0));case 'cancel':p!._handleTapToDismiss();case 'primary':p!._longPressRecognizer.primaryPointer=op['pointer'];case 'global':for(final o in owners.values.where((p)=>p.mounted)){o._handleGlobalPointerEvent(op['down']??true?PointerDownEvent(op['pointer']??1):PointerEvent(op['pointer']??1));}case 'ensure':events.add(['ensure',p!.id,p.ensureTooltipVisible()]);case 'dismissAll':events.add(['dismissAll',RawTooltip.dismissAllToolTips()]);case 'time':elapse((op['at'] as num).toDouble());case 'frame':elapse((op['at'] as num).toDouble());for(final a in [...animations]){a.sample();}case 'dispose':p!.dispose();}
snapshots.add({'owners':{for(final e in owners.entries)e.key:e.value.snapshot},'opened':RawTooltip._openedTooltips.map((p)=>p.id).toList(),'events':events.map((v)=>[...v]).toList()});}
output.add({'id':c['id'],'snapshots':snapshots});}
File(args[1]).writeAsStringSync('${JsonEncoder.withIndent('  ').convert(output)}\n');}
