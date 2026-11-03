import 'dart:convert';
import 'dart:io';
import 'dart:math' as math;
part 'dropdown-source.dart';
part 'range_slider-source.dart';
part 'date_picker-source.dart';
const _kMenuItemHeight = 48.0;
const precisionErrorTolerance = 1e-10;
class Padding { const Padding(); double get top => 8; double get vertical => 16; }
const kMaterialListPadding = Padding();
class Rect { Rect(this.top, this.height); final double top, height; double get bottom => top + height; }
class _MenuLimits { _MenuLimits(this.top, this.bottom, this.height, this.scrollOffset); final double top, bottom, height, scrollOffset; }
class DropdownAdapter {
  List<int> items = []; List<double> itemHeights = []; int selectedIndex = 0; double? menuMaxHeight;
}
enum Thumb { start, end }
enum TextDirection { ltr, rtl }
class Size { Size(this.width, this.height); final double width, height; }
class RangeValues { RangeValues(this.start, this.end); final double start, end; }
class RangeSlider { static const _minTouchTargetWidth = 48.0; }
double clampDouble(double v, double min, double max) => v.clamp(min, max);
class RangeAdapter { int? divisions; bool get isDiscrete => divisions != null && divisions! > 0; }
class DateCallbacks {
  void Function(DateTime)? onStartDateChanged;
  void Function(DateTime?)? onEndDateChanged;
}
class DateAdapter {
  DateTime? _startDate, _endDate;
  final widget = DateCallbacks();
  void _vibrate() {} // Hardware feedback does not participate in state traces.
  void setState(void Function() callback) => callback();
}
String? key(DateTime? date) => date?.toIso8601String().substring(0, 10);
double number(dynamic v) => (v as num).toDouble();
void main(List<String> args) {
  final rows = jsonDecode(File(args.single).readAsStringSync()) as List;
  final output = rows.map((raw) {
    final r = raw as Map<String, dynamic>;
    switch(r['kind']) {
      case 'dropdown':
        final c = RefDropdown(); c.items = List.generate(r['count'], (i) => i); c.itemHeights = List.filled(r['count'], 48.0); c.selectedIndex = r['selected'];
        final limits = c.getMenuLimits(Rect(number(r['top']), number(r['buttonHeight'])), number(r['height']), r['selected']);
        return {'name': r['name'], 'top': limits.top, 'height': limits.height, 'scrollOffset': limits.scrollOffset};
      case 'range':
        final c = RefRange(); c.divisions = r['divisions'];
        final thumb = c._defaultRangeThumbSelector(TextDirection.ltr, RangeValues(number(r['start']), number(r['end'])), number(r['value']), Size(20, 20), Size(number(r['width']), 48), number(r['dx']));
        return {'name': r['name'], 'thumb': thumb?.name, 'rounded': c._discretize(number(r['value']))};
      case 'date':
        final c = RefDate(); c._startDate = r['start'] == null ? null : DateTime.parse(r['start']); c._endDate = r['end'] == null ? null : DateTime.parse(r['end']);
        final steps = [];
        for(final date in r['dates']) { c._updateSelection(DateTime.parse(date)); steps.add({'start': key(c._startDate), 'end': key(c._endDate)}); }
        return {'name': r['name'], 'steps': steps};
    }
    throw StateError('Unknown case');
  }).toList(); stdout.write(jsonEncode(output));
}
