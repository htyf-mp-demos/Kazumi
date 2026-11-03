import 'dart:convert';import 'dart:io';import 'source-validator.dart';
void main(List<String> args){final rows=jsonDecode(File(args.single).readAsStringSync())as List;stdout.write(jsonEncode(rows.map((value){final text=value as String;final uri=Uri.tryParse(text.trim());return {'value':text,'error':validate(text),'host':uri?.host??''};}).toList()));}
