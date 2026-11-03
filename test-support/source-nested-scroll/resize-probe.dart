import 'dart:convert';
import 'dart:io';
part 'resize-source.dart';

double clampDouble(double x, double min, double max) => x.clamp(min, max);
class ScrollMetrics {
  ScrollMetrics(Map<String, dynamic> row)
      : pixels = (row['pixels'] as num).toDouble(),
        minScrollExtent = (row['min'] as num).toDouble(),
        maxScrollExtent = (row['max'] as num).toDouble();
  final double pixels, minScrollExtent, maxScrollExtent;
}
class RangeParent {
  double adjustPositionForNewDimensions({
    required ScrollMetrics oldPosition,
    required ScrollMetrics newPosition,
    required bool isScrolling,
    required double velocity,
  }) => newPosition.pixels;
}
void main(List<String> args) {
  final rows = jsonDecode(File(args.single).readAsStringSync()) as List;
  stdout.write(jsonEncode(rows.map((raw) {
    final row = raw as Map<String, dynamic>;
    return RefRange().adjustPositionForNewDimensions(
      oldPosition: ScrollMetrics(row['old']),
      newPosition: ScrollMetrics(row['next']),
      isScrolling: row['scrolling'],
      velocity: (row['velocity'] as num).toDouble(),
    );
  }).toList()));
}
