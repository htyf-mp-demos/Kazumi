import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'sim-simulation.dart';
part 'sim-tolerance.dart';
part 'sim-utils.dart';
part 'sim-friction_simulation.dart';
part 'sim-spring_simulation.dart';
part 'sim-scroll_simulation.dart';
part 'create-bounce.dart';
part 'create-clamp.dart';

double clampDouble(double x,double min,double max)=>x.clamp(min,max);
String objectRuntimeType(Object object,String name)=>name;
enum ScrollDecelerationRate{normal,fast}
class ScrollMetrics{
 ScrollMetrics(Map<String,dynamic> row):pixels=(row['pixels']as num).toDouble(),
  minScrollExtent=(row['min']as num).toDouble(),maxScrollExtent=(row['max']as num).toDouble(),
  viewportDimension=(row['viewport']as num).toDouble(),devicePixelRatio=(row['ratio']as num).toDouble();
 final double pixels,minScrollExtent,maxScrollExtent,viewportDimension,devicePixelRatio;
 bool get outOfRange=>pixels<minScrollExtent||pixels>maxScrollExtent;
}
class PhysicsAdapter{
 final spring=SpringDescription.withDampingRatio(mass:.5,stiffness:100,ratio:1.1);
 Tolerance toleranceFor(ScrollMetrics m)=>Tolerance(velocity:1/(.050*m.devicePixelRatio),distance:1/m.devicePixelRatio);
}
void main(List<String> args){
 final rows=jsonDecode(File(args.single).readAsStringSync())as List;
 final output=rows.map((raw){
  final row=raw as Map<String,dynamic>,p=ScrollMetrics(row),v=(row['velocity']as num).toDouble();
  final Simulation? sim=row['physics']=='bounce'?RefBouncing().createBallisticSimulation(p,v):RefClamping().createBallisticSimulation(p,v);
  if(sim==null)return {'name':row['name'],'samples':null};
  final times=<double>{0,.016,.05,.1,.25,.5,1,2,4,8,16};
  final transition=sim is BouncingScrollSimulation?sim._springTime:sim is ClampingScrollSimulation?sim._duration:double.infinity;
  if(transition.isFinite&&transition>=0)times.addAll([math.max(0,transition-1e-7),transition,transition+1e-7]);
  final ordered=times.toList()..sort();
  return {'name':row['name'],'samples':ordered.map((t)=>{'time':t,'x':sim.x(t),'velocity':sim.dx(t),'done':sim.isDone(t)}).toList()};
 }).toList();stdout.write(jsonEncode(output));
}
