import 'dart:convert';import 'source-md5.dart';
String md5Hash(String data) {
  MD5 hasher = new MD5()..add(Utf8Encoder().convert(data));
  var bytes = hasher.close();
  var result = new StringBuffer();
  for (var part in bytes) {
    result.write('${part < 16 ? '0' : ''}${part.toRadixString(16)}');
  }
  return result.toString();
}
String trim(String str, [String? chars]) {
  RegExp pattern =
      (chars != null) ? RegExp('^[$chars]+|[$chars]+\$') : RegExp(r'^\s+|\s+$');
  return str.replaceAll(pattern, '');
}
String ltrim(String str, [String? chars]) {
  var pattern = chars != null ? new RegExp('^[$chars]+') : new RegExp(r'^\s+');
  return str.replaceAll(pattern, '');
}
String rtrim(String str, [String? chars]) {
  var pattern = chars != null ? new RegExp('[$chars]+\$') : new RegExp(r'\s+$');
  return str.replaceAll(pattern, '');
}
String join(String path0, String path1) {
  return rtrim(path0, '/') + '/' + ltrim(path1, '/');
}
List<String> nonces=['0123456789abcdef'];int nonceIndex=0;String computeNonce()=>nonces[(nonceIndex++)%nonces.length];
StateError newResponseError(dynamic response)=>StateError('response failure');
