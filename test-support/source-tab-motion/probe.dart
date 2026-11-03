import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'source.dart';

// Minimal framework boundaries for the actual extracted indicator methods.
// Geometry is fixed-width, as in Source TimelineWeekSelector, without engine UI.
enum TextDirection { ltr, rtl }
class Size { const Size(); }
double clampDouble(double value, double min, double max) => value.clamp(min, max);
double? lerpDouble(double a, double b, double t) => a + (b - a) * t;
class Rect {
  Rect.fromLTRB(this.left, this.top, this.right, this.bottom);
  final double left, top, right, bottom;
  static Rect? lerp(Rect a, Rect b, double t) => Rect.fromLTRB(
    lerpDouble(a.left,b.left,t)!, lerpDouble(a.top,b.top,t)!,
    lerpDouble(a.right,b.right,t)!, lerpDouble(a.bottom,b.bottom,t)!);
}
class Animation { Animation(this.isCompleted); final bool isCompleted; }
class Controller {
  Controller(Map<String,dynamic> row) : index=row['index'], previousIndex=row['previousIndex'],
    indexIsChanging=row['indexIsChanging'], animation=Animation(row['completed'] ?? false);
  final int index, previousIndex;
  final bool indexIsChanging;
  final Animation? animation;
}
void main(List<String> args) {
  final rows=jsonDecode(File(args.single).readAsStringSync()) as List;
  final results=rows.map((raw) {
    final row=raw as Map<String,dynamic>;
    final painter=SourceIndicator(Controller(row), row['rtl'] ? TextDirection.rtl : TextDirection.ltr,
      (row['width'] as num).toDouble(), row['count'] - 1);
    final rect=painter._applyElasticEffect(size:const Size(),value:(row['value'] as num).toDouble())!;
    return {'name':row['name'],'left':rect.left,'right':rect.right};
  }).toList();
  stdout.write(jsonEncode(results));
}
