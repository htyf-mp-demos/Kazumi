import 'dart:convert';import 'dart:js_interop';import 'operations.dart';
@JS('kazumiUriBridge137') external set exported(JSFunction f);
JSString execute(JSString text)=>jsonEncode(executeOperation(jsonDecode(text.toDart) as Map)).toJS;
void main(){exported=execute.toJS;}
