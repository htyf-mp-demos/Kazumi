import 'dart:async';import 'dart:convert';import 'dart:io';
import 'package:kazumi/services/video_source/webview_video_source_service.dart';
import 'package:kazumi/webview/video/video_webview_controller.dart';
Future<void> tick()async{await Future<void>.delayed(Duration.zero);}
Future<Map<String,dynamic>> observe(Future<dynamic> f)async{try{final v=await f;return {'success':true,'url':v.url,'offset':v.offset};}catch(e){return {'success':false,'type':e.runtimeType.toString(),'error':e.toString()};}}
void main(List<String> args)async{
 final results=[];
 for(final id in ['dispose-pending','cancel-pending','replace-pending','resolve-after-dispose','successful-offset']){
  final controller=VideoWebviewController();VideoWebviewControllerFactory.current=controller;final service=WebViewVideoSourceService();final values=[];
  if(id=='resolve-after-dispose'){await service.dispose();values.add(await observe(service.resolve('https://page.test/after',useLegacyParser:false)));}
  else{final first=observe(service.resolve('https://page.test/one',useLegacyParser:false,offset:7,timeout:Duration(milliseconds:100)));await tick();
   if(id=='dispose-pending'){await service.dispose();values.add(await first);}
   else if(id=='cancel-pending'){service.cancel();values.add(await first);await service.dispose();}
   else if(id=='replace-pending'){final second=observe(service.resolve('https://page.test/two',useLegacyParser:false,offset:9,timeout:Duration(milliseconds:100)));await tick();controller.emit('https://cdn.test/two.mp4');values.add(await first);values.add(await second);await service.dispose();}
   else{controller.emit('https://cdn.test/one.mp4');values.add(await first);await service.dispose();}
  }
  results.add({'id':id,'values':values,'controllerEvents':controller.events});
 }
 File(args[0]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(results)+'\n');
}
