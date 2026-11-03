part of 'probe.dart';
String _title(ResultItem result) {
  final title = result.anilist?.title;
  for (final value in [
    title?.chinese,
    title?.native,
    title?.romaji,
    title?.english,
    result.filename
  ]) {
    if (value != null && value.trim().isNotEmpty) return value.trim();
  }
  return '未知番剧';
}

String _episode(dynamic value) {
  String number(num n) => n % 1 == 0 ? n.toInt().toString() : n.toString();
  if (value is num && value.isFinite) return '第 ${number(value)} 集';
  if (value is List) {
    final numbers =
        value.whereType<num>().where((n) => n.isFinite).map(number).toList();
    if (numbers.isNotEmpty) return '第 ${numbers.join(' / ')} 集';
  }
  return '集数未知';
}

String _similarity(ResultItem result) {
  final value = result.similarity;
  return value == null || !value.isFinite
      ? '未知'
      : '${(value.clamp(0, 1) * 100).toStringAsFixed(1)}%';
}

String _timeRange(ResultItem result) {
  String time(double value) {
    final seconds = value.floor();
    final minutes = seconds ~/ 60;
    return '${minutes.toString().padLeft(2, '0')}:${(seconds % 60).toString().padLeft(2, '0')}';
  }

  final from = result.from ?? result.at;
  final to = result.to;
  if (from == null || !from.isFinite || from < 0) return '时间未知';
  if (to == null || !to.isFinite || to < from) return time(from);
  return '${time(from)} – ${time(to)}';
}

Uri? _parseHttpUrl(String value) {
  final uri = Uri.tryParse(value.trim());
  return uri != null &&
          (uri.scheme == 'https' || uri.scheme == 'http') &&
          uri.host.isNotEmpty
      ? uri
      : null;
}
