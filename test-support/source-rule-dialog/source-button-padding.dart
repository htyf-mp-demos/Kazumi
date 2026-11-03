// Copyright 2014 The Flutter Authors. All rights reserved.
// BSD-3-Clause: ../../docs/licenses/flutter.txt. Unchanged installed methods.
part of 'probe.dart';
class RefButton{
  static EdgeInsetsGeometry scaledPadding(
    EdgeInsetsGeometry geometry1x,
    EdgeInsetsGeometry geometry2x,
    EdgeInsetsGeometry geometry3x,
    double fontSizeMultiplier,
  ) {
    return switch (fontSizeMultiplier) {
      <= 1 => geometry1x,
      < 2 => EdgeInsetsGeometry.lerp(geometry1x, geometry2x, fontSizeMultiplier - 1)!,
      < 3 => EdgeInsetsGeometry.lerp(geometry2x, geometry3x, fontSizeMultiplier - 2)!,
      _ => geometry3x,
    };
  }
}
