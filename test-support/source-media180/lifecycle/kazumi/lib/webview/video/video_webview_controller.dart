// Explicit native boundary port: no Flutter/WebView/network/media execution.
import 'dart:async';
import 'package:kazumi/services/video_source/video_source_format.dart';
typedef VideoParserEvent=({String url,int offset,VideoSourceFormat format});
class VideoWebviewController {
 final events=<String>[];
 final logs=StreamController<String>.broadcast();
 final videos=StreamController<VideoParserEvent>.broadcast();
 int offset=0;
 Stream<String> get onLog=>logs.stream;
 Stream<VideoParserEvent> get onVideoURLParser=>videos.stream;
 Future<void> init()async{events.add('init');}
 Future<void> loadUrl(String url,bool legacy,{int offset=0})async{this.offset=offset;events.add('load:$url');}
 Future<void> unloadPage()async{events.add('unload');}
 Future<void> dispose()async{events.add('dispose');await logs.close();await videos.close();}
 void emit(String url){videos.add((url:url,offset:offset,format:VideoSourceFormat.auto));}
}
class VideoWebviewControllerFactory {
 static late VideoWebviewController current;
 static VideoWebviewController getController()=>current;
}
