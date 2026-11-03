import 'dart:async';import 'dart:convert';import 'dart:io';
import 'package:kazumi/services/plugin/captcha_verification_service.dart';
import 'package:kazumi/services/plugin/plugin_cookie_manager.dart';
import 'package:kazumi/webview/captcha/impl/captcha_webview_inappwebview_impl.dart';
import 'package:flutter_inappwebview_platform_interface/flutter_inappwebview_platform_interface.dart';
Future<void>pump()async{for(var i=0;i<80;i++)await Future<void>.value();}
Future<Map<String,Object?>> serviceCase(String name)async{
 NativeFixture.reset();PluginCookieManager.instance.saves.clear();final outcomes=<String>[],service=CaptchaVerificationService();
 final html=Completer<String>(),cookie=Completer<void>();
 await service.loadForCaptcha('https://fixture.test/search','//img',inputXpath:'//input');
 if(name=='wait-html')NativeFixture.html=['','<ready/>'];
 if(name=='empty-cookie')NativeFixture.cookies=[];
 if(name=='cancel-harvest'||name=='dispose-harvest')NativeFixture.evaluate=(script){if(script.startsWith('document.readyState')){NativeFixture.events.add('html');return html.future;}if(script=='navigator.userAgent;'){NativeFixture.events.add('ua');return NativeFixture.agent;}NativeFixture.events.add('submit');return null;};
 if(name=='cancel-cookie')NativeFixture.cookieRead=()=>cookie.future;
 await service.submitCaptcha(captchaCode:'x',inputXpath:'//input',buttonXpath:'//button',pluginName:'fixture',onFinalizing:()=>outcomes.add('finalizing'),onVerified:(value)=>outcomes.add('verified:$value'));
 if(name=='cancel-before-event'){
  await service.cancelAndSave('fixture');await NativeFixture.bridge('CaptchaGoneBridge');await pump();
 }else{
  await NativeFixture.bridge('CaptchaGoneBridge');await pump();
  if(name=='cancel-harvest'){final cancelled=service.cancelAndSave('fixture');await pump();html.complete('<ready/>');await cancelled;await pump();}
  if(name=='dispose-harvest'){service.dispose();html.complete('<late/>');await pump();}
  if(name=='cancel-cookie'){final cancelled=service.cancelAndSave('fixture');await pump();cookie.complete();await cancelled;await pump();}
  if(name=='double-event'){await NativeFixture.bridge('CaptchaGoneBridge');await pump();}
  if(name=='wait-html')await Future<void>.delayed(const Duration(milliseconds:320));
 }
 final result=<String,Object?>{'name':name,'events':List<String>.of(NativeFixture.events),'outcomes':outcomes,'saves':List.of(PluginCookieManager.instance.saves)};service.dispose();return result;
}
Future<void>main(List<String>args)async{
 final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final scripts=<Map<String,Object?>>[];
 for(final raw in cases){final c=raw as Map;NativeFixture.reset();final controller=CaptchaWebviewInAppWebviewImpl();await controller.init();
  final kind=c['kind'];String source,at;
  if(kind=='image'){await controller.loadPage('https://fixture.test/',c['xpath'],inputXpath:c['input']);source=NativeFixture.scripts.single.source;at='start';}
  else if(kind=='button'){await controller.loadPageForButtonClick('https://fixture.test/',c['xpath']);source=NativeFixture.scripts.single.source;at='end';}
  else if(kind=='custom'){await controller.loadPageForCustomScript('https://fixture.test/',c['script']);source=NativeFixture.scripts.single.source;at='end';}
  else{await controller.submitCaptchaInteract(c['code'],c['input'],c['button']);source=NativeFixture.evaluations.single;at='evaluate';}
  scripts.add({'id':c['id'],'source':source,'at':at});controller.dispose();
 }
 final services=<Object?>[];for(final name in ['success','double-event','empty-cookie','cancel-before-event','cancel-harvest','cancel-cookie','dispose-harvest','wait-html'])services.add(await serviceCase(name));
 File(args[1]).writeAsStringSync(jsonEncode({'scripts':scripts,'services':services}));
}
