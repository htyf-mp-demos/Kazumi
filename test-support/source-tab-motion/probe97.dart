import 'dart:async';
import 'dart:convert';
import 'dart:io';
part 'pager-source.dart';
part 'label-source.dart';
part 'cubic-source.dart';

// Adapters for actual installed Flutter methods. This is an algorithm trace,
// with immediately completed page futures, not an engine or touch simulation.
double clampDouble(double value, double min, double max) =>
    value.clamp(min, max);
typedef TabController = Controller;

class Animation {
  Animation(this.value);
  final double value;
}

class Controller {
  Controller(Map<String, dynamic> row)
    : index = row['index'],
      previousIndex = row['previousIndex'],
      indexIsChanging = row['indexIsChanging'] ?? true,
      length = row['count'] ?? 7,
      animation = Animation(
        (row['value'] ?? row['page'] ?? row['previousIndex']).toDouble(),
      ),
      animationDuration = Duration(milliseconds: row['duration'] ?? 300);
  final int index, previousIndex, length;
  final bool indexIsChanging;
  final Animation? animation;
  final Duration animationDuration;
}

class Widget {
  Widget(this.id);
  final int id;
}

class PageController {
  PageController(this.page);
  double? page;
}

class Curves {
  static const ease = 'ease';
}

class PagerAdapter {
  PagerAdapter(Map<String, dynamic> row)
    : _controller = Controller(row),
      _currentIndex = row['index'],
      _pageController = PageController((row['page'] as num).toDouble()),
      _childrenWithKey = List.generate(row['count'], (i) => Widget(i));
  final bool mounted = true;
  final Controller? _controller;
  final int? _currentIndex;
  final PageController? _pageController;
  List<Widget> _childrenWithKey;
  final trace = <Map<String, dynamic>>[];
  final done = Completer<void>();
  List<int> get order => _childrenWithKey.map((w) => w.id).toList();
  void setState(void Function() update) => update();
  void _updateChildren() {
    _childrenWithKey = List.generate(_controller!.length, (i) => Widget(i));
    trace.add({'action': 'restore', 'order': order});
    if (!done.isCompleted) done.complete();
  }

  void _jumpToPage(int page) {
    _pageController!.page = page.toDouble();
    trace.add({'action': 'jump', 'page': page, 'order': order});
  }

  Future<void> _animateToPage(
    int page, {
    required Duration duration,
    required String curve,
  }) async {
    trace.add({
      'action': 'animate',
      'from': _pageController!.page,
      'to': page,
      'duration': duration.inMilliseconds,
      'curve': curve,
      'order': order,
    });
    _pageController!.page = page.toDouble();
  }
}

// Color-space adapter follows Flutter's documented opaque sRGB Color.lerp and
// toARGB32 channel conversion. It does not execute dart:ui/engine Color.
// https://api.flutter.dev/flutter/dart-ui/Color/lerp.html
// https://api.flutter.dev/flutter/dart-ui/Color/toARGB32.html
String color(String a, String b, double t) {
  final channels = [1, 3, 5].map((offset) {
    final from = int.parse(a.substring(offset, offset + 2), radix: 16) / 255;
    final to = int.parse(b.substring(offset, offset + 2), radix: 16) / 255;
    return ((from + (to - from) * t).clamp(0, 1) * 255)
        .round()
        .toRadixString(16)
        .padLeft(2, '0');
  });
  return '#${channels.join()}';
}

Future<void> main(List<String> args) async {
  final rows = jsonDecode(File(args[1]).readAsStringSync()) as List;
  final output = [];
  for (final raw in rows) {
    final row = raw as Map<String, dynamic>;
    if (args[0] == 'ease') {
      output.add({'name': row['name'], 'value': const SourceEase().transformInternal((row['t'] as num).toDouble())});
    } else if (args[0] == 'pager') {
      final pager = SourcePager(row);
      pager._warpToCurrentIndex();
      if (pager._pageController!.page == row['page'] && pager.trace.isEmpty) {
        output.add({'name': row['name'], 'trace': pager.trace});
        continue;
      }
      await pager.done.future;
      output.add({'name': row['name'], 'trace': pager.trace});
    } else {
      final controller = Controller(row);
      final weights = List.generate(controller.length, (index) {
        if (controller.indexIsChanging) {
          final t = _indexChangeProgress(controller);
          return index == controller.index
              ? 1 - t
              : index == controller.previousIndex
              ? t
              : 0.0;
        }
        if ((index - controller.index).abs() > 1) return 0.0;
        return 1 - SourceDragAnimation(controller, index).value;
      });
      output.add({
        'name': row['name'],
        'weights': weights,
        'colors': weights
            .map((w) => color(row['unselected'], row['selected'], w))
            .toList(),
      });
    }
  }
  stdout.write(jsonEncode(output));
}
