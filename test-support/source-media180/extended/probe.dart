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

class EventPort<T> { final List<T> values=[]; void add(T value){values.add(value);} }
class WebViewPort { final handlers=<String,dynamic Function(List)> {}; void addJavaScriptHandler({required String handlerName,required dynamic Function(List) callback}){handlers[handlerName]=callback;} }
class ControllerPort {
 final webviewController=WebViewPort(); final logEventController=EventPort<String>(); final videoLoadingEventController=EventPort<bool>();
 bool isIframeLoaded=false,isVideoSourceLoaded=false; int unloads=0; final resolved=<String>[];
 void unloadPage(){unloads++;} void notifyVideoSourceResolved(String value){resolved.add(value);}
  void addJavaScriptHandlers(bool useLegacyParser) {
    logEventController.add('Adding LogBridge handler');
    webviewController?.addJavaScriptHandler(
        handlerName: 'LogBridge',
        callback: (args) {
          String message = args[0].toString();
          if (message.contains('about:blank')) {
            return;
          }
          logEventController.add(message);
        });

    if (useLegacyParser) {
      logEventController.add('Adding JSBridgeDebug handler');
      webviewController?.addJavaScriptHandler(
          handlerName: 'JSBridgeDebug',
          callback: (args) {
            String message = args[0].toString();
            logEventController.add('Callback received: $message');
            logEventController.add(
                'If there is audio but no video, please report it to the rule developer.');
            if ((message.contains('http') || message.startsWith('//')) &&
                !message.contains('googleads') &&
                !message.contains('googlesyndication.com') &&
                !message.contains('prestrain.html') &&
                !message.contains('prestrain%2Ehtml') &&
                !message.contains('adtrafficquality')) {
              logEventController.add('Parsing video source $message');
              String encodedUrl = Uri.encodeFull(message);
              if (decodeVideoSource(encodedUrl) != encodedUrl) {
                isIframeLoaded = true;
                isVideoSourceLoaded = true;
                videoLoadingEventController.add(false);
                logEventController.add(
                    'Loading video source ${decodeVideoSource(encodedUrl)}');
                unloadPage();
                final videoUrl = decodeVideoSource(encodedUrl);
                notifyVideoSourceResolved(videoUrl);
              }
            }
          });
    } else {
      logEventController.add('Adding VideoBridgeDebug handler');
      webviewController?.addJavaScriptHandler(
          handlerName: 'VideoBridgeDebug',
          callback: (args) {
            String message = args[0].toString();
            logEventController.add('Callback received: $message');
            if (message.contains('http') && !isVideoSourceLoaded) {
              logEventController.add('Loading video source: $message');
              isIframeLoaded = true;
              isVideoSourceLoaded = true;
              videoLoadingEventController.add(false);
              unloadPage();
              notifyVideoSourceResolved(message);
            }
          });
    }
  }
}
void main(List<String> args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=[];
 for(final c in cases){try{
 if(c['op']=='legacy'){final controller=ControllerPort();controller.addJavaScriptHandlers(true);controller.webviewController.handlers['JSBridgeDebug']!([c['value']]);out.add({'id':c['id'],'success':true,'resolved':controller.resolved,'loaded':controller.isVideoSourceLoaded,'iframeLoaded':controller.isIframeLoaded,'loadingEvents':controller.videoLoadingEventController.values,'unloads':controller.unloads,'logs':controller.logEventController.values});}
 else{final value=c['op']=='encode'?Uri.encodeFull(c['value']):decodeVideoSource(c['value']);out.add({'id':c['id'],'success':true,'value':value});}
 }catch(e){out.add({'id':c['id'],'success':false,'type':e.runtimeType.toString(),'error':e.toString()});}}
 File(args[1]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(out)+'\n');}
