part of 'probe.dart';
Map<String,dynamic> sourceLayout(Map r) {
  final constraints=Constraints(number(r['width']),number(r['height']));
  final window=Window(number(r['windowWidth']),number(r['windowHeight']));
  final textScale=number(r['textScale']); final showResults=r['showResults'] as bool;
    final splitLayout = constraints.maxWidth >= 840 ||
        (constraints.maxWidth >= 600 &&
            window.width > window.height &&
            textScale < 1.5);
    final padding = constraints.maxWidth < 600 ? 16.0 : 24.0;
    final short = constraints.maxHeight < 440;
    // Keep the form scrollable when the keyboard consumes most of the height.
    final pinAction =
        splitLayout && (showResults || short) && constraints.maxHeight >= 240;
      final contentWidth = constraints.maxWidth.clamp(0.0, 1440.0);
      final inset = (constraints.maxWidth - contentWidth) / 2 + padding;

  final sourceWidth = showResults
                    ? ((constraints.maxWidth - padding * 2 - 24) * .36)
                        .clamp(264.0, 400.0)
                    : (constraints.maxWidth - padding * 2).clamp(0.0, 520.0);
  return {'split':splitLayout,'short':short,'padding':padding,'inset':inset,'sourceWidth':sourceWidth,'pinAction':pinAction,'compactMaxWidth':showResults?640:520};
}
