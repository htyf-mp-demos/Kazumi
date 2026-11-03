// Copyright 2014 The Flutter Authors. All rights reserved.
// BSD-3-Clause: ../../docs/licenses/flutter.txt. Unchanged installed methods.
part of 'probe.dart';
class RefIntrinsic extends IntrinsicAdapter{
  static double _applyStep(double input, double? step) {
    assert(input.isFinite);
    if (step == null) {
      return input;
    }
    return (input / step).ceil() * step;
  }
  BoxConstraints _childConstraints(RenderBox child, BoxConstraints constraints) {
    return constraints.tighten(
      width: constraints.hasTightWidth
          ? null
          : _applyStep(child.getMaxIntrinsicWidth(constraints.maxHeight), _stepWidth),
      height: stepHeight == null
          ? null
          : _applyStep(child.getMaxIntrinsicHeight(constraints.maxWidth), _stepHeight),
    );
  }
  Size _computeSize({required ChildLayouter layoutChild, required BoxConstraints constraints}) {
    final RenderBox? child = this.child;
    return child == null
        ? constraints.smallest
        : layoutChild(child, _childConstraints(child, constraints));
  }
  void performLayout() {
    size = _computeSize(layoutChild: ChildLayoutHelper.layoutChild, constraints: constraints);
  }
}
