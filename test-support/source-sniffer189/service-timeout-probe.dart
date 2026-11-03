import 'dart:async';import 'dart:convert';import 'dart:io';
import 'package:kazumi/services/video_source/webview_video_source_service.dart';
import 'package:kazumi/webview/video/video_webview_controller.dart';
Future<void> tick()async{await Future<void>.delayed(Duration.zero);}
Future<Map<String,dynamic>> observe(Future<dynamic> f)async{try{final v=await f;return {'success':true,'url':v.url,'offset':v.offset};}catch(e){return {'success':false,'type':e.runtimeType.toString()};}}
Future<void> main(List<String> args)async{final rows=[];
 for(final terminal in ['replaced','resolved','cancelled']){
  final c=VideoWebviewController();VideoWebviewControllerFactory.current=c;final s=WebViewVideoSourceService();
  final old=observe(s.resolve('https://page.test/old',useLegacyParser:false,offset:7,timeout:Duration(milliseconds:60)));await tick();
  if(terminal=='resolved'){c.emit('https://cdn.test/old.mp4');await old;}else if(terminal=='cancelled'){s.cancel();await old;}
  var nextSettled=false;final next=observe(s.resolve('https://page.test/next',useLegacyParser:false,offset:9,timeout:Duration(milliseconds:1000))).then((v){nextSettled=true;return v;});
  await Future<void>.delayed(Duration(milliseconds:100));final prematurelySettled=nextSettled;c.emit('https://cdn.test/next.mp4');
  rows.add({'id':terminal,'old':await old,'nextSettledAfterOldDeadline':prematurelySettled,'next':await next});await s.dispose();
 }
 File(args[0]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(rows)+'\n');}
