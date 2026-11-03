import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const root = process.cwd(),
  dir = path.join(root, 'test-support/source-toast'),
  work = path.join(root, '.htyf/toast-reference');
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const read = p => fs.readFileSync(p, 'utf8');
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const write = (name, data) =>
  fs.writeFileSync(
    path.join(dir, name),
    typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n',
  );
const files = {
  curves: '.htyf/vendor-reference/flutter-material116/curves.dart',
  animations: '.htyf/vendor-reference/flutter-material116/animations.dart',
  dismiss: '.htyf/vendor-reference/flutter-material116/dismissible.dart',
  snack: '.htyf/vendor-reference/flutter-material115/snack_bar.dart',
  button: '.htyf/vendor-reference/flutter-material103/text_button.dart',
  buttonStyle:
    '.htyf/vendor-reference/flutter-material103/button_style_button.dart',
};
for (const [v, base] of [
  [115, 'toast115'],
  [116, 'toast116'],
]) {
  const meta = JSON.parse(
    read(
      `.htyf-migration/evidence/flutter-reference/${base}-framework-source.json`,
    ),
  );
  for (const f of meta.files)
    if (
      sha(`.htyf/vendor-reference/flutter-material${v}/${f.file}`) !== f.sha256
    )
      throw Error('Source changed:' + f.file);
}
function block(source, needle) {
  const a = source.indexOf(needle);
  if (a < 0) throw Error('Missing ' + needle);
  const brace = source.indexOf('{', a);
  let end = brace + 1,
    depth = 1;
  while (depth) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
    end++;
    if (end > source.length) throw Error('Unclosed ' + needle);
  }
  return source.slice(a, end);
}
function method(source, needle) {
  const a = source.indexOf(needle);
  if (a < 0) throw Error('Missing ' + needle);
  let after = a + needle.length; // includes the complete parameter close, avoiding named-argument braces
  const brace = source.indexOf('{', after);
  let end = brace + 1,
    depth = 1;
  while (depth) {
    if (source[end] === '{') depth++;
    if (source[end] === '}') depth--;
    end++;
  }
  return source.slice(a, end);
}
const copyright =
  "// Copyright 2014 The Flutter Authors. All rights reserved.\n// BSD-3-Clause:../../docs/licenses/flutter.txt. Unchanged installed methods/classes.\npart of 'probe.dart';\n";
const curves = read(files.curves),
  animations = read(files.animations),
  snack = read(files.snack),
  dismiss = read(files.dismiss);
write(
  'source-curves.dart',
  copyright +
    ['Cubic', 'Interval', 'Threshold']
      .map(n => block(curves, `class ${n} extends Curve`))
      .join('\n'),
);
write(
  'source-animation.dart',
  copyright +
    block(animations, 'class CurvedAnimation extends Animation<double>'),
);
const constants = snack.slice(
  snack.indexOf('const double _singleLineVerticalPadding'),
  snack.indexOf('/// Specify how a [SnackBar]'),
);
write(
  'source-snack.dart',
  copyright +
    constants +
    '\nclass SourceSnack extends SnackAdapter { SourceSnack(super.widget);\n' +
    method(snack, '  void _setAnimations()') +
    '\n}\n',
);
const layoutStart = snack.indexOf('    final actionTextPainter = TextPainter('),
  layoutEnd = snack.indexOf('\n    final maybeActionAndIcon', layoutStart);
const m3 = snack.slice(snack.indexOf('class _SnackbarDefaultsM3'));
const getter = n => {
  const match = m3.match(
    new RegExp(`  (?:EdgeInsets|double) get ${n} =>[^;]+;`),
  );
  if (!match) throw Error(n);
  return match[0];
};
const scaleStart = read(files.button).indexOf(
  'EdgeInsetsGeometry _scaledPadding(BuildContext context)',
);
const buttonScale = method(
  read(files.button).slice(scaleStart),
  'EdgeInsetsGeometry _scaledPadding(BuildContext context)',
);
const styleScale = method(
  read(files.buttonStyle),
  '  static EdgeInsetsGeometry scaledPadding(\n    EdgeInsetsGeometry geometry1x,\n    EdgeInsetsGeometry geometry2x,\n    EdgeInsetsGeometry geometry3x,\n    double fontSizeMultiplier,\n  )',
);
write(
  'source-layout.dart',
  copyright +
    'class Defaults {\n' +
    getter('insetPadding') +
    '\n' +
    getter('actionOverflowThreshold') +
    '\n}\nclass ButtonStyleButton {\n' +
    styleScale +
    '\n}\n' +
    buttonScale +
    '\nclass SourceLayout extends LayoutAdapter { SourceLayout(super.context); Map<String,dynamic> run() {\n' +
    snack.slice(layoutStart, layoutEnd) +
    "\nfinal p=_scaledPadding(context) as EdgeInsets; return {'barWidth':snackBarWidth,'overflow':willOverflowAction,'paddingHorizontal':p.left,'paddingVertical':p.top};\n}}\n",
);
const header = (
  dismiss.match(
    /^const double _k(?:MinFlingVelocity|MinFlingVelocityDelta|FlingVelocityScale|DismissThreshold) = [^;]+;/gm,
  ) ?? []
).join('\n');
const sourceMethods = [
  method(dismiss, '  DismissDirection _extentToDirection(double extent)'),
  method(
    dismiss,
    '  _FlingGestureKind _describeFlingGesture(Velocity velocity)',
  ),
  method(dismiss, '  void _handleDragEnd(DragEndDetails details)'),
].join('\n');
write(
  'source-dismiss.dart',
  copyright +
    header +
    '\nclass SourceDismiss extends DismissAdapter { SourceDismiss(super.row);\n' +
    sourceMethods +
    '\n}\n',
);
const probe = String.raw`import 'dart:convert';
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
`;
write('probe.dart', probe);
const cases = [];
const steps = values =>
  values.map(value => ({
    status: value === 0 ? 'dismissed' : value === 1 ? 'completed' : 'forward',
    value,
  }));
const forward = steps([
  0, 0.001, 0.1, 0.39, 0.4, 0.41, 0.5, 0.59, 0.6, 0.61, 0.75, 0.99, 1,
]);
const reverse = [
  { status: 'completed', value: 1 },
  ...[0.99, 0.75, 0.61, 0.6, 0.59, 0.5, 0.41, 0.4, 0.39, 0.1, 0].map(value => ({
    status: value === 0 ? 'dismissed' : 'reverse',
    value,
  })),
];
for (const accessible of [false, true]) {
  cases.push(
    { kind: 'motion', accessible, steps: forward },
    { kind: 'motion', accessible, steps: reverse },
  );
  for (const point of [0.1, 0.4, 0.5, 0.6, 0.9]) {
    cases.push({
      kind: 'motion',
      accessible,
      steps: [
        ...steps([0, point]),
        ...steps([point / 2, 0]).map(s => ({
          ...s,
          status: s.value === 0 ? 'dismissed' : 'reverse',
        })),
      ],
    });
    cases.push({
      kind: 'motion',
      accessible,
      steps: [
        { status: 'completed', value: 1 },
        { status: 'reverse', value: point },
        { status: 'forward', value: (point + 1) / 2 },
        { status: 'completed', value: 1 },
      ],
    });
  }
}
for (const width of [320, 402, 840, 840.01, 900])
  for (const labelWidth of [0, 14, 64, 85, 142, 300])
    for (const hasAction of [false, true])
      for (const fontScale of [0.8, 1, 1.5, 2, 2.5, 3.2])
        cases.push({ kind: 'layout', width, labelWidth, hasAction, fontScale });
for (const progress of [0, 0.001, 0.399999, 0.4, 0.400001, 0.9, 1])
  for (const [vx, vy] of [
    [0, 0],
    [0, 699],
    [0, 700],
    [300, 700],
    [300.1, 700],
    [0, -700],
    [0, 1400],
    [1000, 700],
    [-300, 700],
  ])
    cases.push({ kind: 'release', progress, vx, vy });
write('cases.json', cases);
const config = path.join(work, 'package_config.json');
fs.writeFileSync(config, JSON.stringify({ configVersion: 2, packages: [] }));
const dart = path.join(root, '.htyf/tools/dart-3.13.7/dart-sdk/bin/dart');
const run = args => {
  const r = spawnSync(dart, args, {
    cwd: work,
    encoding: 'utf8',
    env: { ...process.env, DART_SUPPRESS_ANALYTICS: 'true' },
  });
  if (r.status !== 0) throw Error(r.stderr);
  return r.stdout;
};
const sdk = run(['--version']).trim();
write(
  'results.json',
  JSON.parse(
    run([
      `--packages=${config}`,
      path.join(dir, 'probe.dart'),
      path.join(dir, 'cases.json'),
    ]),
  ),
);
const counts = Object.fromEntries(
  ['motion', 'layout', 'release'].map(kind => [
    kind,
    cases.filter(c => c.kind === kind).length,
  ]),
);
write('provenance.json', {
  generatedAt: new Date().toISOString(),
  sdk,
  cases: cases.length,
  counts,
  sourceFiles: Object.fromEntries(Object.values(files).map(p => [p, sha(p)])),
  copies: Object.fromEntries(
    fs
      .readdirSync(dir)
      .filter(n => n.endsWith('.dart'))
      .map(n => [n, sha(path.join(dir, n))]),
  ),
  scope:
    'Actual complete installed CurvedAnimation/Cubic/Interval/Threshold and SnackBar._setAnimations; copied Source action-width/overflow snippet and complete TextButton padding methods; complete Dismissible fling classification/release methods. Explicit animation parent/status, text-width fixture, geometry and movement-controller adapters. No widget/engine/gesture physics/raster/native execution.',
});
console.log(JSON.stringify({ cases: cases.length, counts }));
