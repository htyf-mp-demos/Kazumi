import 'dart:convert';
import 'dart:io';
import 'source-parser.dart';
part 'source-labels.dart';
part 'source-request.dart';

SearchFilterState stateFromJson(Map<String, dynamic> row) {
  final date = row['dateRange'], rank = row['rankRange'], score = row['scoreRange'];
  double? number(dynamic v) => v == null ? null : double.parse(v.toString());
  return SearchFilterState(
    id: row['id'] ?? '', keyword: row['keyword'] ?? '',
    tags: List<String>.from(row['tags'] ?? []), sort: row['sort'] ?? 'heat',
    season: row['season'] ?? '',
    dateRange: date == null ? null : SearchDateRange(start: date['start'], end: date['end']),
    rankRange: rank == null ? null : SearchIntRange(min: int.tryParse(rank['min'] ?? ''), max: int.tryParse(rank['max'] ?? '')),
    scoreRange: score == null ? null : SearchDoubleRange(min: number(score['min']), max: number(score['max'])),
    weekdays: List<int>.from(row['weekdays'] ?? []),
  );
}
Map<String, dynamic>? dates(SearchDateRange? d) => d == null ? null : {'start': d.start, 'end': d.end};
dynamic number(double? value) => value == 0 && value!.isNegative ? '-0' : value == null || value.isFinite ? value : value.toString();
Map<String, dynamic> describe(SearchFilterState state) => {
  'id': state.id, 'keyword': state.keyword, 'tags': state.tags, 'sort': state.sort, 'season': state.season,
  'dateRange': dates(state.dateRange),
  'rankRange': state.rankRange == null ? null : {'min': state.rankRange!.min?.toString(), 'max': state.rankRange!.max?.toString()},
  'scoreRange': state.scoreRange == null ? null : {'min': number(state.scoreRange!.min), 'max': number(state.scoreRange!.max)},
  'weekdays': state.weekdays,
};
void main(List<String> args) {
  final rows = jsonDecode(File(args.single).readAsStringSync()) as List;
  final results = rows.map((raw) {
    final row = raw as Map<String, dynamic>;
    final state = row.containsKey('query') ? SearchParser(row['query']).toFilterState() : stateFromJson(row['state']);
    final canonical = SearchParser.fromFilterState(state);
    return {'name': row['name'], 'state': describe(state), 'canonical': canonical,
      'effectiveDates': dates(state.effectiveDateRange), 'advanced': state.hasAdvancedFilters,
      'summary': _filterSummary(state), 'readable': _readableQuery(row['query'] ?? canonical),
      'lookupId': int.tryParse(state.id)?.toString(),
      'request': RefApi.buildBangumiSearchParams(state.keyword, tags: state.tags, sort: state.sort,
        dateRange: state.effectiveDateRange, rankRange: state.rankRange, scoreRange: state.scoreRange, weekdays: state.weekdays),
    };
  }).toList();
  stdout.write(jsonEncode(results));
}
