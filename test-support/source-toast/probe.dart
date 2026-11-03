import 'dart:convert';
import 'dart:io';
part 'source-curves.dart';part 'source-animation.dart';part 'source-snack.dart';part 'source-layout.dart';part 'source-dismiss.dart';
// Explicit framework boundaries: animation status/listeners, text metrics supplied
// by cases, geometry and movement-controller command capture. No engine execution.
double clampDouble(double x,double a,double b)=>x.clamp(a,b).toDouble();
String objectRuntimeType(Object value,String name)=>name;
bool debugMaybeDispatchCreated(String a,String b,Object c)=>true;
bool debugMaybeDispatchDisposed(Object a)=>true;
class FlutterError implements Exception {FlutterError(this.message);final String message;}
abstract class Curve {const Curve();double transform(double t)=>t==0||t==1?t:transformInternal(t);double transformInternal(double t);}
class _Linear extends Curve {const _Linear();@override double transformInternal(double t)=>t;}
class Curves {static const linear=_Linear();static const fastOutSlowIn=Cubic(.4,0,.2,1);static const easeInOutQuart=Cubic(.77,0,.175,1);static const easeInCirc=Cubic(.6,.04,.98,.335);}
enum AnimationStatus {dismissed,forward,reverse,completed;bool get isAnimating=>this==forward||this==reverse;}
abstract class Animation<T> {T get value;AnimationStatus get status;void addStatusListener(void Function(AnimationStatus) f);void removeStatusListener(void Function(AnimationStatus) f);}
mixin AnimationWithParentMixin<T> on Animation<T> {Animation<T> get parent;@override AnimationStatus get status=>parent.status;@override void addStatusListener(void Function(AnimationStatus) f)=>parent.addStatusListener(f);@override void removeStatusListener(void Function(AnimationStatus) f)=>parent.removeStatusListener(f);}
class Parent extends Animation<double> {double value=0;AnimationStatus status=AnimationStatus.dismissed;final listeners=<void Function(AnimationStatus)>[];@override void addStatusListener(void Function(AnimationStatus) f)=>listeners.add(f);@override void removeStatusListener(void Function(AnimationStatus) f)=>listeners.remove(f);void set(Map row){value=(row['value'] as num).toDouble();status=AnimationStatus.values.byName(row['status']);for(final f in List.of(listeners))f(status);}}
class SnackWidget {SnackWidget(this.animation);final Animation<double>? animation;}
class SnackAdapter {SnackAdapter(this.widget);final SnackWidget widget;CurvedAnimation? _heightAnimation,_fadeInAnimation,_fadeInM3Animation,_fadeOutAnimation,_heightM3Animation;}
class Size {Size(this.width,this.height);final double width,height;}
enum TextDirection {ltr,rtl}
class Directionality {static TextDirection of(Object context)=>TextDirection.ltr;}
class BuildContext {BuildContext(this.row);final Map row;}
class TextScaler {TextScaler(this.scaleValue);final double scaleValue;double scale(double value)=>value*scaleValue;}
class MediaQuery {static double widthOf(BuildContext c)=>(c.row['width'] as num).toDouble();static TextScaler textScalerOf(BuildContext c)=>TextScaler((c.row['fontScale'] as num).toDouble());}
class Style {Style(this.labelWidth);final double labelWidth;double get fontSize=>14;}
class TextTheme {TextTheme(this.labelLarge);final Style labelLarge;}
class Theme {Theme(this.textTheme);final TextTheme textTheme;bool get useMaterial3=>true;static Theme of(BuildContext c)=>Theme(TextTheme(Style((c.row['labelWidth'] as num).toDouble())));}
typedef ThemeData = Theme;
class TextSpan {TextSpan({required this.text,required this.style});final String text;final Style style;}
class TextPainter {TextPainter({required TextSpan text,required int maxLines,required TextDirection textDirection}):size=Size(text.text.isEmpty?0:text.style.labelWidth,20);final Size size;void layout(){}void dispose(){}}
abstract class EdgeInsetsGeometry {const EdgeInsetsGeometry();static EdgeInsetsGeometry? lerp(EdgeInsetsGeometry a,EdgeInsetsGeometry b,double t){final x=a as EdgeInsets,y=b as EdgeInsets;return EdgeInsets.fromLTRB(x.left+(y.left-x.left)*t,x.top+(y.top-x.top)*t,x.right+(y.right-x.right)*t,x.bottom+(y.bottom-x.bottom)*t);}}
class EdgeInsets extends EdgeInsetsGeometry {const EdgeInsets.fromLTRB(this.left,this.top,this.right,this.bottom);const EdgeInsets.symmetric({double horizontal=0,double vertical=0}):left=horizontal,right=horizontal,top=vertical,bottom=vertical;const EdgeInsets.all(double v):left=v,right=v,top=v,bottom=v;final double left,top,right,bottom;EdgeInsets resolve(TextDirection direction)=>this;}
class Action {final String label='action';}
class LayoutWidget {LayoutWidget(Map row):action=row['hasAction']?Action():null,width=(row['width'] as num)>840?600:null;final Action? action;final double? width;EdgeInsets? get margin=>null;double? get actionOverflowThreshold=>null;}
class ThemeAdapter {EdgeInsets? get insetPadding=>null;double? get actionOverflowThreshold=>null;}
class IconButton {double? get iconSize=>null;}
class LayoutAdapter {LayoutAdapter(this.context):widget=LayoutWidget(context.row);final BuildContext context;final LayoutWidget widget;final snackBarTheme=ThemeAdapter(),defaults=Defaults();final actionHorizontalMargin=8.0,iconHorizontalMargin=16.0/12;final showCloseIcon=false;final IconButton? iconButton=null;}
enum DismissDirection {horizontal,endToStart,startToEnd,down,up,none}
enum _FlingGestureKind {none,forward,reverse}
class Offset {Offset(this.dx,this.dy);final double dx,dy;}
class Velocity {Velocity(double x,double y):pixelsPerSecond=Offset(x,y);final Offset pixelsPerSecond;}
class DragEndDetails {DragEndDetails(this.velocity);final Velocity velocity;}
class MoveController {MoveController(this.value);final double value;Map<String,dynamic>? result;bool get isAnimating=>false;bool get isCompleted=>value==1;bool get isDismissed=>value==0;void forward(){result={'target':1,'duration':(1-value)*200};}void reverse(){result={'target':0,'duration':value*200};}void fling({required double velocity}){result={'target':velocity>0?1:0,'velocity':velocity};}}
class DismissAdapter {DismissAdapter(Map row):_dragExtent=(row['progress'] as num).toDouble(),_moveController=MoveController((row['progress'] as num).toDouble());bool _dragUnderway=true;double _dragExtent;final MoveController _moveController;final _directionIsXAxis=false;final _dismissThreshold=.4;final Object context=Object();DismissDirection get _dismissDirection=>_dragExtent>0?DismissDirection.down:DismissDirection.none;void _handleMoveCompleted(){_moveController.result={'target':1,'duration':0};}}
void main(List<String> args){final rows=jsonDecode(File(args.single).readAsStringSync()) as List;final output=rows.map((raw){final row=raw as Map;switch(row['kind']){case 'motion':final parent=Parent(),source=SourceSnack(SnackWidget(parent));source._setAnimations();final result=(row['steps'] as List).map((step){parent.set(step);return {'opacity':row['accessible']?1.0:source._fadeInM3Animation!.value,'heightFactor':row['accessible']?1.0:source._heightM3Animation!.value};}).toList();return result;case 'layout':return SourceLayout(BuildContext(row)).run();case 'release':final source=SourceDismiss(row);source._handleDragEnd(DragEndDetails(Velocity((row['vx'] as num).toDouble(),(row['vy'] as num).toDouble())));return source._moveController.result??{'target':0,'duration':0};default:throw StateError('case');}}).toList();stdout.write(jsonEncode(output));}
