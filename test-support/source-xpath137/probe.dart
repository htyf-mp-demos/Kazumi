import 'dart:convert';import 'dart:io';import 'operations.dart';
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final results=[for(final c in cases){'id':c['id'],...executeOperation(c)}];File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(results)}\n');stdout.writeln('Actual Source XPath/Uri VM cases: ${results.length}');}
