import 'dart:convert';import 'dart:io';
String decodeVideoSource(String iframeUrl) {
  final decodedUrl = Uri.decodeFull(iframeUrl);
  final regExp = RegExp(
    r'(http[s]?://.*?\.m3u8)|(http[s]?://.*?\.mp4)',
    caseSensitive: false,
  );

  final uri = Uri.parse(decodedUrl);
  final params = uri.queryParameters;

  var matchedUrl = iframeUrl;
  params.forEach((key, value) {
    if (regExp.hasMatch(value)) {
      matchedUrl = value;
      return;
    }
  });

  return Uri.encodeFull(matchedUrl);
}

void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=[];for(final c in cases){try{out.add({'id':c['id'],'success':true,'value':decodeVideoSource(c['url'])});}catch(e){out.add({'id':c['id'],'success':false,'type':e.runtimeType.toString(),'error':e.toString()});}}File(args[1]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(out)+'\n');}
