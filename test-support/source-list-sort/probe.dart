import 'dart:convert';
import 'dart:io';

// Black-box reference: call the real Dart List.sort, not a copied algorithm.
void main(List<String> args) {
  final cases = jsonDecode(File(args.single).readAsStringSync()) as List;
  final results = <Object>[];
  for (final scenario in cases) {
    final rows = List<Map<String, dynamic>>.from(scenario['rows']);
    final steps = <Object>[];
    for (final step in scenario['steps']) {
      final String field = step == 'id' ? 'id' : step;
      rows.sort((a, b) => step == 'id'
          ? (a[field] as num).compareTo(b[field] as num)
          : (b[field] as num).compareTo(a[field] as num));
      steps.add(rows.map((row) => row['id']).toList());
    }
    results.add({'name': scenario['name'], 'orders': steps});
  }
  stdout.write(jsonEncode(results));
}
