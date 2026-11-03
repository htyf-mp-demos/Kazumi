// Copyright 2014 The Flutter Authors. All rights reserved.
// BSD-3-Clause. Unchanged contiguous installed paint excerpt.
part of 'probe.dart';
class RefCenters extends CenterAdapter {
  void paintCenters() {
    final double padding = _sliderTheme.rangeTrackShape!.isRounded ? trackRect.height : 0.0;
    final double thumbYOffset = trackRect.center.dy;
    final double startThumbPosition = isDiscrete
        ? trackRect.left + startVisualPosition * (trackRect.width - padding) + padding / 2
        : trackRect.left + startVisualPosition * trackRect.width;
    final double endThumbPosition = isDiscrete
        ? trackRect.left + endVisualPosition * (trackRect.width - padding) + padding / 2
        : trackRect.left + endVisualPosition * trackRect.width;
    final Size thumbPreferredSize = _sliderTheme.rangeThumbShape!.getPreferredSize(
      isEnabled,
      isDiscrete,
    );
    final double thumbPadding = (padding > thumbPreferredSize.width / 2 ? padding / 2 : 0);
    _startThumbCenter = Offset(
      clampDouble(
        startThumbPosition,
        trackRect.left + thumbPadding,
        trackRect.right - thumbPadding,
      ),
      thumbYOffset,
    );
    _endThumbCenter = Offset(
      clampDouble(endThumbPosition, trackRect.left + thumbPadding, trackRect.right - thumbPadding),
      thumbYOffset,
    );
  }
}
