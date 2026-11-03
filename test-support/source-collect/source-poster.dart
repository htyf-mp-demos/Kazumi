part of 'probe.dart';
class SourcePoster {
  static const _coverRatio = 0.65;
  static bool _isCompact(double width) => width < 160;
  static double _titleHeight(TextScaler scaler, {bool compact = false}) =>
      (scaler.scale(compact ? 13 : 14) * 2.7).ceilToDouble();
  static double _detailsHeight(TextScaler scaler) =>
      (scaler.scale(12) * 1.4).ceilToDouble();
  static double _statusHeight(TextScaler scaler) =>
      (scaler.scale(11) * 1.4).ceilToDouble();
  static bool _stackCompactActions(double width, TextScaler scaler,
          {required bool showRating, required bool showStatus}) =>
      (showRating && scaler.scale(12) * 2.5 > width - 56) ||
      (showStatus && scaler.scale(11) * 2 > width - 56);
  static double _compactActionsHeight(double width, TextScaler scaler,
      {required bool showRating, required bool showStatus}) {
    final detailsHeight = (showRating ? _detailsHeight(scaler) : 0.0) +
        (showStatus ? _statusHeight(scaler) : 0.0) +
        (showRating && showStatus ? 2.0 : 0.0);
    return _stackCompactActions(width, scaler,
            showRating: showRating, showStatus: showStatus)
        ? detailsHeight + 48
        : detailsHeight.clamp(48.0, double.infinity);
  }

  static double extent(double width, TextScaler scaler,
      {required bool showRating, required bool showStatus}) {
    final footerHeight = _isCompact(width)
        ? 12 +
            _titleHeight(scaler, compact: true) +
            _compactActionsHeight(width, scaler,
                showRating: showRating, showStatus: showStatus)
        : 16 +
            (_titleHeight(scaler) +
                    (showRating || showStatus ? 4 + _detailsHeight(scaler) : 0))
                .clamp(48.0, double.infinity);
    return width / _coverRatio + footerHeight;
  }

}
