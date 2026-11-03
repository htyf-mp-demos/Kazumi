import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'source.dart';
// These adapters expose Source method state/callback ordering. They do not
// execute Flutter Timer, Ticker, FocusNode, widgets or gesture recognizers.
const timeDilation = 1.0;
const precisionErrorTolerance = 1e-10;
const _minimumInteractionTime=Duration(milliseconds:500);
enum Thumb { start, end }
enum TextDirection { ltr, rtl }
class RangeValues { RangeValues(this.start, this.end); final double start,end; }
class Offset { Offset(this.dx); final double dx; }
class Size { Size(this.width,this.height); final double width,height; }
class DragUpdateDetails { DragUpdateDetails(double value,double dx):globalPosition=Offset(value),delta=Offset(dx);final Offset globalPosition,delta; }
class RangeSlider { static const _minTouchTargetWidth=48.0; }
double clampDouble(double value,double low,double high)=>value.clamp(low,high);
class Clock {
  double now=0;final timers=<Timer>[];
  void advance(double to){
    while(true){
      final pending=timers.where((t)=>!t.cancelled&&t.at<=to).toList()..sort((a,b)=>a.at.compareTo(b.at));
      if(pending.isEmpty)break;
      final next=pending.first;now=next.at;next.cancelled=true;next.callback();
    }
    now=to;
  }
}
class Timer {
  static late Clock clock;
  Timer(Duration duration,this.callback):at=clock.now+duration.inMicroseconds/1000{clock.timers.add(this);}
  final double at;final void Function() callback;bool cancelled=false;
  void cancel(){cancelled=true;}
}
class Focus { Focus(this.callback); final void Function()callback;void requestFocus()=>callback(); }
class Motion {
  Motion(this.clock,this.events,this.name,this.reduced);
  final Clock clock;final List events;final String name;final bool reduced;
  double from=0,to=0,began=0,duration=0;
  double get value=>duration==0?to:from+(to-from)*((clock.now-began)/duration).clamp(0,1);
  bool get isCompleted=>to==1&&clock.now>=began+duration;
  void forward()=>animate(1);void reverse()=>animate(0);
  void animate(double target){
    from=value;to=target;began=clock.now;
    // AnimationController's remaining-fraction Duration and normal reduction.
    duration=(100000*(to-from).abs()).round()/1000*(reduced?0.05:1);
    events.add([clock.now,'motion',name,from,to,duration]);
  }
}
typedef Selector=Thumb? Function(TextDirection,RangeValues,double,Size,Size,double);
class Theme { late Selector thumbSelector; }
class StateAdapter {
  late Motion overlayController,valueIndicatorController;
  late Focus startFocusNode,endFocusNode;
  Timer? interactionTimer;bool mounted=true;
}
class InteractionAdapter {
  late int divisions;late Size size;
  final _thumbSize=Size(20,20);final textDirection=TextDirection.ltr;
  bool get isDiscrete=>true;bool get isEnabled=>true;
  double get _minThumbSeparationValue=>0;
  bool get shouldShowValueIndicatorWhenDragged=>true;
  final _state=StateAdapter(),sliderTheme=Theme();
  RangeValues values=RangeValues(0,1),_newValues=RangeValues(0,1);
  Thumb? _lastThumbSelection;bool _active=false,changed=false;
  void Function(RangeValues)? onChangeStart,onChangeEnd,onChanged;
  void _updateLabelPainter(Thumb thumb){} // No text raster in this state probe.
  double _getValueFromGlobalPosition(Offset position)=>position.dx;
}
List<double> pair(RangeValues v)=>[v.start,v.end];
double number(dynamic v)=>(v as num).toDouble();
void main(List<String>args){
  final cases=jsonDecode(File(args.single).readAsStringSync())as List;
  final output=cases.map((raw){
    final row=raw as Map<String,dynamic>, clock=Clock(),events=[];
    Timer.clock=clock;final c=RefInteraction();
    c.divisions=row['divisions'];c.size=Size(number(row['width']),48);
    c.values=RangeValues(number(row['values'][0]),number(row['values'][1]));
    c.sliderTheme.thumbSelector=c._defaultRangeThumbSelector;
    c._state.overlayController=Motion(clock,events,'overlay',row['reduced']);
    c._state.valueIndicatorController=Motion(clock,events,'indicator',row['reduced']);
    c._state.startFocusNode=Focus(()=>events.add([clock.now,'focus',0]));
    c._state.endFocusNode=Focus(()=>events.add([clock.now,'focus',1]));
    c.onChangeStart=(v)=>events.add([clock.now,'started',...pair(v)]);
    c.onChangeEnd=(v)=>events.add([clock.now,'ended',...pair(v)]);
    c.onChanged=(v){c.changed=true;events.add([clock.now,'changed',...pair(v)]);if(row['rebuild'])c.values=v;};
    final steps=[];
    for(final step in row['steps']){
      clock.advance(number(step['at']));
      switch(step['kind']){
        case 'start':c._startInteraction(Offset(number(step['value'])));
        case 'update':c._handleDragUpdate(DragUpdateDetails(number(step['value']),number(step['dx'])));
        case 'end':c._endInteraction();
        case 'values':c.values=RangeValues(number(step['start']),number(step['end']));
        case 'dispose':c._state.interactionTimer?.cancel();c._state.interactionTimer=null;c._state.mounted=false;
        case 'sample':break;
        default:throw StateError('Unknown event');
      }
      steps.add({'active':c._active,'last':c._lastThumbSelection?.index,
        'next':c.changed?pair(c._newValues):null,
        'deadline':c._state.interactionTimer?.at,
        'overlay':c._state.overlayController.value,'indicator':c._state.valueIndicatorController.value,
        'values':pair(c.values),'events':List.from(events)});
    }
    return {'name':row['name'],'steps':steps};
  }).toList();stdout.write(jsonEncode(output));
}
