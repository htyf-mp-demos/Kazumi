import 'dart:async';import 'dart:io';import 'dart:convert';import 'dart:typed_data';
List<dynamic> events=[];Map current={};late Probe owner;bool isDesktop()=>false;
class DateTime{static DateTime timestamp()=>DateTime();int get millisecondsSinceEpoch=>1700;}
class Context{}class Props{bool disableAnimations=false;}class MediaQuery{static bool disableAnimationsOf(Context c)=>current['reduced']==true;}
class Animator{void forward({required int from}){events.add('feedback:$from');}}
class PlayerController{Future<Uint8List?> screenshotPng()async{events.add('capture');if(current['unmount']=='capture')owner.mounted=false;switch(current['capture']){case 'null':return null;case 'empty':return Uint8List(0);case 'error':throw StateError('capture');}return Uint8List.fromList([1,2,3]);}}
class SaveResult{final bool isSuccess;final String? errorMessage;SaveResult(this.isSuccess,this.errorMessage);}
class SaverGallery{static Future<SaveResult> saveImage(Uint8List bytes,{required String fileName,required String extension,required bool skipIfExists})async{events.add('save');events.add({'fileName':fileName,'extension':extension,'skipIfExists':skipIfExists,'bytes':bytes.length});if(current['unmount']=='save')owner.mounted=false;if(current['save']=='error')throw StateError('save');return SaveResult(current['save']!='false',current['message']);}}
class KazumiDialog{static void showToast({required String message}){events.add('toast:$message');}}

class Probe{bool mounted=true;final widget=Props();final context=Context();final playerController=PlayerController();final _screenshotFeedbackController=Animator();
  Future<void> handleScreenshot() async {
    if (!mounted) return;
    if (!isDesktop()) {
      await _saveScreenshotToGallery();
      return;
    }
  }
  Future<void> _saveScreenshotToGallery() async {
    _playScreenshotFeedback();
    try {
      final screenshot = await playerController.screenshotPng();
      if (!mounted) return;
      if (screenshot == null || screenshot.isEmpty) {
        KazumiDialog.showToast(message: '截图失败：未获取到图像');
        return;
      }
      final result = await SaverGallery.saveImage(
        screenshot,
        fileName: DateTime.timestamp().millisecondsSinceEpoch.toString(),
        extension: 'png',
        skipIfExists: false,
      );
      if (mounted && !result.isSuccess) {
        KazumiDialog.showToast(message: '截图保存失败：${result.errorMessage}');
      }
    } catch (e) {
      if (mounted) KazumiDialog.showToast(message: '截图失败：$e');
    }
  }
  void _playScreenshotFeedback() {
    if (!mounted ||
        widget.disableAnimations ||
        MediaQuery.disableAnimationsOf(context)) {
      return;
    }
    _screenshotFeedbackController.forward(from: 0);
  }
}
Future<void> main(List<String> args)async{final cases=jsonDecode(File(args[0]).readAsStringSync()) as List;final output=<dynamic>[];for(final c in cases){current=c;events=[];owner=Probe()..mounted=c['mounted']??true;owner.widget.disableAnimations=c['disabled']??false;await owner.handleScreenshot();output.add({'id':c['id'],'events':[...events],'mounted':owner.mounted});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output.length} original mobile capture/save/feedback cases');}