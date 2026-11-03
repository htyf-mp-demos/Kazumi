import 'dart:io' as io;
import 'dart:convert';
late Map<String,dynamic> input;
List<dynamic> calls=[];List<String> toasts=[];List<String> reads=[];
class Platform { static bool get isAndroid=>input['os']=='android';static bool get isWindows=>input['os']=='windows';static bool get isMacOS=>input['os']=='macos';static bool get isIOS=>input['os']=='ios';static bool get isLinux=>input['os']=='linux'; }
class PlatformException implements Exception {}
class MethodChannel { final String name; const MethodChannel(this.name); Future<T?> invokeMethod<T>(String method,Map<String,String> args)async {calls.add({'method':method,'args':args});await Future<void>.value();if(input['outcome']=='platform')throw PlatformException();if(input['outcome']=='other')throw StateError('fixture');return input['nativeResult'] as T?;} }
class KazumiLogger { void e(String message,{Object? error}){} }
class KazumiDialog {static void showToast({required String message}){toasts.add(message);} }


enum LinuxExternalPlayerResult {
  launched,
  cancelled,
  unavailable,
  failed,
}

class ExternalPlayer {
  ExternalPlayer._();

  static const _platform = MethodChannel('com.predidit.kazumi/intent');

  static Future<bool> launchUrlWithMime(String url, String mimeType) async {
    try {
      await _platform.invokeMethod(
          'openWithMime', <String, String>{'url': url, 'mimeType': mimeType});
      return true;
    } on PlatformException catch (e) {
      KazumiLogger().e("ExternalPlayer: failed to open with mime", error: e);
      return false;
    }
  }

  static Future<bool> launchUrlWithReferer(String url, String referer) async {
    try {
      await _platform.invokeMethod(
          'openWithReferer', <String, String>{'url': url, 'referer': referer});
      return true;
    } on PlatformException catch (e) {
      KazumiLogger().e("ExternalPlayer: failed to open with referer", error: e);
      return false;
    }
  }

  static Future<LinuxExternalPlayerResult> launchLinuxDesktopPlayer(
      String url) async {
    try {
      final result = await _platform.invokeMethod<String>(
        'openWithDesktopPlayer',
        <String, String>{'url': url},
      );
      return switch (result) {
        'launched' => LinuxExternalPlayerResult.launched,
        'cancelled' => LinuxExternalPlayerResult.cancelled,
        'unavailable' => LinuxExternalPlayerResult.unavailable,
        _ => LinuxExternalPlayerResult.failed,
      };
    } on PlatformException catch (e) {
      KazumiLogger().e(
        "ExternalPlayer: failed to open Linux desktop player",
        error: e,
      );
      return LinuxExternalPlayerResult.failed;
    }
  }
}



class ExternalPlaybackLauncher {
  final String Function() videoUrl;
  final String Function() referer;

  ExternalPlaybackLauncher({
    required this.videoUrl,
    required this.referer,
  });

  Future<void> launch() async {
    final currentVideoUrl = videoUrl();
    final currentReferer = referer();
    if ((Platform.isAndroid || Platform.isWindows) && currentReferer.isEmpty) {
      if (await ExternalPlayer.launchUrlWithMime(
          currentVideoUrl, 'video/mp4')) {
        KazumiDialog.showToast(
          message: '尝试唤起外部播放器',
        );
      } else {
        KazumiDialog.showToast(
          message: '唤起外部播放器失败',
        );
      }
    } else if (Platform.isMacOS || Platform.isIOS) {
      if (await ExternalPlayer.launchUrlWithReferer(
          currentVideoUrl, currentReferer)) {
        KazumiDialog.showToast(
          message: '尝试唤起外部播放器',
        );
      } else {
        KazumiDialog.showToast(
          message: '唤起外部播放器失败',
        );
      }
    } else if (Platform.isLinux && currentReferer.isEmpty) {
      final result =
          await ExternalPlayer.launchLinuxDesktopPlayer(currentVideoUrl);
      switch (result) {
        case LinuxExternalPlayerResult.launched:
          KazumiDialog.showToast(message: '尝试唤起外部播放器');
        case LinuxExternalPlayerResult.cancelled:
          break;
        case LinuxExternalPlayerResult.unavailable:
          KazumiDialog.showToast(message: '系统应用选择器不可用');
        case LinuxExternalPlayerResult.failed:
          KazumiDialog.showToast(message: '唤起外部播放器失败');
      }
    } else {
      if (currentReferer.isEmpty) {
        KazumiDialog.showToast(
          message: '暂不支持该设备',
        );
      } else {
        KazumiDialog.showToast(
          message: '暂不支持该规则',
        );
      }
    }
  }
}

Future<void> main(List<String> args)async { final cases=jsonDecode(io.File(args[0]).readAsStringSync()) as List;final results=[];for(final raw in cases){input=Map<String,dynamic>.from(raw);calls=[];toasts=[];reads=[];bool threw=false;final launcher=ExternalPlaybackLauncher(videoUrl:(){reads.add('url');return input['url'];},referer:(){reads.add('referer');return input['referer'];});try{await launcher.launch();}catch(_){threw=true;}results.add({'id':input['id'],'result':{'calls':calls,'toasts':toasts,'reads':reads,'threw':threw}});}io.File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(results)}\n');}
