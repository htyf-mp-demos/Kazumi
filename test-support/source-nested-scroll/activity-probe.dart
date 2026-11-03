import 'dart:convert';
import 'dart:io';
import 'ballistic-probe.dart' as sim;
import 'probe.dart' as drag;
import 'resize-probe.dart' as resize;
part 'activity-coordinator.dart';
part 'activity-position.dart';
part 'activity-source.dart';
part 'activity-base.dart';
typedef Simulation=sim.Simulation;
typedef _NestedScrollPosition=RefPosition;
typedef _NestedScrollCoordinator=RefCoordinator;
double now=0;
const precisionErrorTolerance=1e-10;
double clampDouble(double v,double min,double max)=>v.clamp(min,max);
String objectRuntimeType(Object object,String name)=>name;
enum AxisDirection{down}
enum _NestedBallisticScrollActivityMode{outer,inner,independent}
class TickerProvider{}
class Context{final vsync=TickerProvider();}
class _NestedScrollMetrics extends sim.ScrollMetrics{
 _NestedScrollMetrics({required double minScrollExtent,required double maxScrollExtent,required double pixels,
  required double viewportDimension,required AxisDirection axisDirection,required double devicePixelRatio,
  required this.minRange,required this.maxRange,required this.correctionOffset}):super({'min':minScrollExtent,'max':maxScrollExtent,'pixels':pixels,'viewport':viewportDimension,'ratio':devicePixelRatio});
 final double minRange,maxRange,correctionOffset;
}
class ScrollActivity{
 ScrollActivity(this._delegate);final RefPosition _delegate;
 RefPosition get delegate=>_delegate;
 bool _isDisposed=false;
 bool get isScrolling=>false;
 double get velocity=>0;
 void dispose(){_isDisposed=true;}
 void resetActivity(){}
 void applyNewDimensions(){}
}
class IdleScrollActivity extends ScrollActivity{IdleScrollActivity(super.delegate);}
class Controller{
 Controller(this.activity);final BallisticAdapter activity;
 bool completed=false;
 double get value=>activity.simulation.x(now-activity.started);
 double get velocity=>completed?0:activity.simulation.dx(now-activity.started);
}
abstract class BallisticAdapter extends ScrollActivity{
 BallisticAdapter(RefPosition p,this.simulation,TickerProvider vsync,bool ignore):started=now,super(p){_controller=Controller(this);}
 final Simulation simulation;final double started;late Controller _controller;
 @override bool get isScrolling=>true;
 @override double get velocity=>_controller.velocity;
 @override void resetActivity(){delegate.goBallistic(velocity);}
 @override void applyNewDimensions(){delegate.goBallistic(velocity);}
 bool applyMoveTo(double value);
 void _tick();
 void _end();
 void tick(){
  _controller.completed=simulation.isDone(now-started);
  _tick();
  if(!_isDisposed&&_controller.completed)_end();
 }
}
class BallisticScrollActivity extends BallisticAdapter with ActualTickerMethods {
 BallisticScrollActivity(super.p,super.simulation,super.vsync,super.ignore);
}
class ActivityPositionAdapter extends sim.ScrollMetrics{
 ActivityPositionAdapter(Map<String,dynamic> row,this.coordinator):current=(row['pixels']as num).toDouble(),
  physics=row['physics']=='bounce'?sim.RefBouncing():sim.RefClamping(),isBounce=row['physics']=='bounce',super({...row,'ratio':2});
 final RefCoordinator coordinator;
 final dynamic physics;final bool isBounce;
 double current;
 double? changedMin,changedMax,changedViewport;
 @override double get pixels=>current;
 @override double get minScrollExtent=>changedMin??super.minScrollExtent;
 @override double get maxScrollExtent=>changedMax??super.maxScrollExtent;
 @override double get viewportDimension=>changedViewport??super.viewportDimension;
 AxisDirection get axisDirection=>AxisDirection.down;
 final context=Context();bool get shouldIgnorePointer=>true;
 late ScrollActivity activity;
 void beginActivity(ScrollActivity next){if(_hasActivity)activity.dispose();activity=next;_hasActivity=true;}
 bool _hasActivity=false;
 void goIdle(){beginActivity(IdleScrollActivity(this as RefPosition));}
 double setPixels(double value){
  if(value==current)return 0;
  final metrics=drag.ScrollMetrics(pixels:current,minScrollExtent:minScrollExtent,maxScrollExtent:maxScrollExtent,viewportDimension:viewportDimension);
  final overflow=(isBounce?drag.SourceBouncingPhysics():drag.SourceClampingPhysics()).applyBoundaryConditions(metrics,value);
  current=value-overflow;return overflow;
 }
 bool resizeDimensions(Map<String,dynamic>? change){
  if(change==null)return false;
  final old={'min':minScrollExtent,'max':maxScrollExtent,'pixels':pixels};
  final next={...old,...change};
  final changed=next['min']!=minScrollExtent||next['max']!=maxScrollExtent||change['viewport']!=null&&change['viewport']!=viewportDimension;
  current=resize.RefRange().adjustPositionForNewDimensions(oldPosition:resize.ScrollMetrics(old),newPosition:resize.ScrollMetrics(next),isScrolling:activity.isScrolling,velocity:activity.velocity);
  changedMin=(next['min']as num).toDouble();changedMax=(next['max']as num).toDouble();
  changedViewport=(change['viewport']as num?)?.toDouble()??viewportDimension;
  return changed;
 }
}
class ActivityCoordinatorAdapter{
 ActivityCoordinatorAdapter(Map<String,dynamic> row){
  _outerPosition=RefPosition(row['outer'],this as RefCoordinator);
  _innerPositions=(row['inner']as List).map((r)=>RefPosition(r,this as RefCoordinator)).toList();
 }
 late RefPosition? _outerPosition;late List<RefPosition> _innerPositions;
}
String mode(ScrollActivity a)=>a is _NestedOuterBallisticScrollActivity?'outer':a is _NestedInnerBallisticScrollActivity?'inner':a is BallisticScrollActivity?'independent':'idle';
void main(List<String> args){
 final rows=jsonDecode(File(args.single).readAsStringSync())as List;
 final results=rows.map((raw){
  now=0;final row=raw as Map<String,dynamic>,c=RefCoordinator(row),v=(row['velocity']as num).toDouble();
  c._outerPosition!.beginActivity(c.createOuterBallisticScrollActivity(v));
  for(final p in c._innerPositions)p.beginActivity(c.createInnerBallisticScrollActivity(p,v));
  final steps=[];
  for(final rawTime in row['times']){
   now=(rawTime as num).toDouble();
   for(final p in [c._outerPosition!,...c._innerPositions]){final a=p.activity;if(a is BallisticScrollActivity)a.tick();}
   final changes=(row['resizeEvents']as List?)?.where((r)=>r['time']==rawTime).toList()??[];
   for(final change in changes){
    final outerChanged=c._outerPosition!.resizeDimensions(change['outer']);
    final innerChanged=<bool>[];
    for(var i=0;i<c._innerPositions.length;i++)innerChanged.add(c._innerPositions[i].resizeDimensions((change['inner']as List?)?[i]));
    if(outerChanged)c._outerPosition!.activity.applyNewDimensions();
    for(var i=0;i<c._innerPositions.length;i++)if(innerChanged[i])c._innerPositions[i].activity.applyNewDimensions();
   }
   steps.add({'time':now,'outer':c._outerPosition!.pixels,'inner':c._innerPositions.map((p)=>p.pixels).toList(),
    'outerMode':mode(c._outerPosition!.activity),'innerModes':c._innerPositions.map((p)=>mode(p.activity)).toList(),
    'outerVelocity':c._outerPosition!.activity.velocity,'innerVelocities':c._innerPositions.map((p)=>p.activity.velocity).toList()});
  }
  return {'name':row['name'],'steps':steps};
 }).toList();stdout.write(jsonEncode(results));
}
