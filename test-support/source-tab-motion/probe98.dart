import 'dart:convert';
import 'dart:io';
part 'strip-source.dart';

double clampDouble(double value, double min, double max) =>
    value.clamp(min, max);
double? lerpDouble(double a, double b, double t) => a + (b - a) * t;
const kTabScrollDuration = Duration(milliseconds: 300);

class Curves {
  static const ease = 'ease';
}

enum TextDirection { ltr, rtl }

class Context {
  Context(this.direction);
  final TextDirection direction;
}

class Directionality {
  static TextDirection of(Context context) => context.direction;
}

class StripWidget {
  StripWidget(this.isScrollable);
  final bool isScrollable;
  dynamic get padding => null;
}

class Indicator {
  Indicator(this.width, this.count, this.rtl);
  final double width;
  final int count;
  final bool rtl;
  double centerOf(int index) => (rtl ? count - index - .5 : index + .5) * width;
}

class Position {
  Position(this.viewportDimension, this.maxScrollExtent);
  final double viewportDimension, maxScrollExtent;
  final double minScrollExtent = 0;
}

typedef ScrollPosition = Position;

class ScrollController {
  ScrollController(this.position);
  final Position position;
  final trace = <Map<String, dynamic>>[];
  void animateTo(
    double offset, {
    required Duration duration,
    required String curve,
  }) {
    trace.add({
      'action': 'animate',
      'offset': offset,
      'duration': duration.inMilliseconds,
      'curve': curve,
    });
  }

  void jumpTo(double offset) {
    trace.add({'action': 'jump', 'offset': offset});
  }
}

class Animation {
  Animation(this.value);
  final double value;
}

class Controller {
  Controller(this.index, this.animation);
  final int index;
  final Animation? animation;
}

class StripAdapter {
  StripAdapter(Map<String, dynamic> row)
    : widget = StripWidget(row['enabled']),
      context = Context(row['rtl'] ? TextDirection.rtl : TextDirection.ltr),
      _currentIndex = row['index'],
      _controller = Controller(
        row['index'],
        Animation((row['value'] as num).toDouble()),
      ),
      _indicatorPainter = Indicator(
        (row['tabWidth'] as num).toDouble(),
        row['count'],
        row['rtl'],
      ),
      _tabStripWidth = (row['tabWidth'] as num).toDouble() * row['count'],
      maxTabIndex = row['count'] - 1,
      _effectiveScrollController = ScrollController(
        Position(
          (row['viewport'] as num).toDouble(),
          (row['max'] as num).toDouble(),
        ),
      );
  final StripWidget widget;
  final Context context;
  final int? _currentIndex;
  final Controller? _controller;
  final Indicator? _indicatorPainter;
  final double _tabStripWidth;
  final int maxTabIndex;
  final ScrollController _effectiveScrollController;
}

void main(List<String> args) {
  final rows = jsonDecode(File(args.single).readAsStringSync()) as List;
  final result = rows.map((raw) {
    final row = raw as Map<String, dynamic>,
        source = SourceStrip(row),
        p = source._effectiveScrollController.position;
    final initial = source._initialScrollOffset(
      p.viewportDimension,
      p.minScrollExtent,
      p.maxScrollExtent,
    );
    source._scrollToCurrentIndex();
    source._scrollToControllerValue();
    return {
      'name': row['name'],
      'initial': initial,
      'trace': source._effectiveScrollController.trace,
    };
  }).toList();
  stdout.write(jsonEncode(result));
}
