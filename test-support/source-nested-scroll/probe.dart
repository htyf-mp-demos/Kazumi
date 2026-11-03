import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'position-source.dart';
part 'coordinator-source.dart';
part 'clamping-source.dart';
part 'bouncing-source.dart';

const precisionErrorTolerance=1e-10;
double clampDouble(double x,double min,double max)=>x.clamp(min,max);
enum ScrollDirection{forward,reverse,idle}
enum ScrollDecelerationRate{normal,fast}
enum AxisDirection{down}
enum DiagnosticsTreeStyle{errorProperty}
class DiagnosticsNode{}
class ErrorSummary extends DiagnosticsNode{ErrorSummary(String value);}
class ErrorDescription extends DiagnosticsNode{ErrorDescription(String value);}
class DiagnosticsProperty<T> extends DiagnosticsNode{DiagnosticsProperty(String name,T value,{DiagnosticsTreeStyle? style});}
class FlutterError{FlutterError.fromParts(List<DiagnosticsNode> parts);}
class Notifier{bool value=false;}
class ScrollMetrics{
  ScrollMetrics({required this.pixels,required this.minScrollExtent,required this.maxScrollExtent,required this.viewportDimension});
  double pixels;
  final double minScrollExtent,maxScrollExtent,viewportDimension;
  bool get outOfRange=>pixels<minScrollExtent||pixels>maxScrollExtent;
  AxisDirection get axisDirection=>AxisDirection.down;
  double get devicePixelRatio=>2;
}
class _NestedScrollMetrics extends ScrollMetrics{
  _NestedScrollMetrics({required super.pixels,required super.minScrollExtent,required super.maxScrollExtent,required super.viewportDimension,
    required AxisDirection axisDirection,required double devicePixelRatio,required this.minRange,required this.maxRange,required this.correctionOffset});
  final double minRange,maxRange,correctionOffset;
}
class ScrollPhysics{
  double applyBoundaryConditions(ScrollMetrics position,double value)=>0;
  double applyPhysicsToUserOffset(ScrollMetrics position,double delta)=>delta;
}
class PositionAdapter extends ScrollMetrics{
  PositionAdapter(Map<String,dynamic> row):physics=row['physics']=='bounce'?SourceBouncingPhysics():SourceClampingPhysics(),
    super(pixels:(row['pixels']as num).toDouble(),minScrollExtent:(row['min']as num).toDouble(),
    maxScrollExtent:(row['max']as num).toDouble(),viewportDimension:(row['viewport']as num).toDouble());
  final ScrollPhysics physics;
  final isScrollingNotifier=Notifier();
  void forcePixels(double value){pixels=value;}
  void didUpdateScrollPositionBy(double value){}
  void didOverscrollBy(double value){}
  void didStartScroll(){}
  void didEndScroll(){}
}
typedef _NestedScrollPosition=SourcePosition;
class CoordinatorAdapter{
  CoordinatorAdapter(Map<String,dynamic> row):_outerPosition=SourcePosition(row['outer']),
    _innerPositions=(row['inner']as List).map((r)=>SourcePosition(r)).toList(),_floatHeaderSlivers=row['floatHeader'];
  final SourcePosition? _outerPosition;
  final List<SourcePosition> _innerPositions;
  final bool _floatHeaderSlivers;
  ScrollDirection direction=ScrollDirection.idle;
  void updateUserScrollDirection(ScrollDirection value){direction=value;}
  void goIdle(){}
  // Pointer distribution starts goBallistic(0) after notifications. This oracle
  // records the immediate positions and does not tick that subsequent activity.
  void goBallistic(double velocity){}
}
Map<String,dynamic> metric(_NestedScrollMetrics m)=>{'min':m.minScrollExtent,'max':m.maxScrollExtent,'pixels':m.pixels,
  'viewport':m.viewportDimension,'minRange':m.minRange,'maxRange':m.maxRange,'correctionOffset':m.correctionOffset};
Map<String,dynamic> snapshot(SourceCoordinator c)=>{'outer':c._outerPosition!.pixels,'inner':c._innerPositions.map((p)=>p.pixels).toList(),
  'direction':c.direction.name,'metrics':[for(final v in [-600.0,0.0,600.0])[for(final p in c._innerPositions)metric(c._getMetrics(p,v))]],
  'offsets':[for(final p in c._innerPositions)[for(final v in [-100.0,0.0,45.0,90.0,120.0,600.0])
    {'nest':c.nestOffset(v,p),'unnest':c.unnestOffset(v,p),'outerNest':c.nestOffset(v,c._outerPosition!),'outerUnnest':c.unnestOffset(v,c._outerPosition!)}]]};
void main(List<String> args){
  final rows=jsonDecode(File(args.single).readAsStringSync())as List;
  final results=rows.map((raw){
    final row=raw as Map<String,dynamic>,c=SourceCoordinator(row),steps=[];
    for(final rawDelta in row['steps']){
      final delta=(rawDelta as num).toDouble();
      if(row['mode']=='drag')c.applyUserOffset(delta);else c.pointerScroll(delta);
      steps.add(snapshot(c));
    }
    return {'name':row['name'],'steps':steps};
  }).toList();stdout.write(jsonEncode(results));
}
