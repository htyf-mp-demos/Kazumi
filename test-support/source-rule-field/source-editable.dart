// Copyright 2014 The Flutter Authors. All rights reserved.
// BSD-3-Clause: ../../docs/licenses/flutter.txt. Unchanged installed method.
part of 'probe.dart';
class RefEditable extends EditableAdapter{
  double _preferredHeight(double width) {
    final int? maxLines = this.maxLines;
    final int? minLines = this.minLines ?? maxLines;
    final double minHeight = preferredLineHeight * (minLines ?? 0);
    assert(maxLines != 1 || _textIntrinsics.maxLines == 1);

    if (maxLines == null) {
      final double estimatedHeight;
      if (width == double.infinity) {
        estimatedHeight = preferredLineHeight * (_countHardLineBreaks(plainText) + 1);
      } else {
        final (double minWidth, double maxWidth) = _adjustConstraints(maxWidth: width);
        estimatedHeight = (_textIntrinsics..layout(minWidth: minWidth, maxWidth: maxWidth)).height;
      }
      return math.max(estimatedHeight, minHeight);
    }

    // Special case maxLines == 1 since it forces the scrollable direction
    // to be horizontal. Report the real height to prevent the text from being
    // clipped.
    if (maxLines == 1) {
      // The _layoutText call lays out the paragraph using infinite width when
      // maxLines == 1. Also _textPainter.maxLines will be set to 1 so should
      // there be any line breaks only the first line is shown.
      final (double minWidth, double maxWidth) = _adjustConstraints(maxWidth: width);
      return (_textIntrinsics..layout(minWidth: minWidth, maxWidth: maxWidth)).height;
    }
    if (minLines == maxLines) {
      return minHeight;
    }
    final double maxHeight = preferredLineHeight * maxLines;
    final (double minWidth, double maxWidth) = _adjustConstraints(maxWidth: width);
    return clampDouble(
      (_textIntrinsics..layout(minWidth: minWidth, maxWidth: maxWidth)).height,
      minHeight,
      maxHeight,
    );
  }
}
