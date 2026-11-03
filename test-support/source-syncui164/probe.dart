import 'dart:io';import 'dart:convert';
/// Official endpoint selected for new and reset settings.
const String defaultSyncPlayEndPoint = 'syncplay.pl:8996';

/// Official public endpoints that must use STARTTLS.
const Set<String> officialSyncPlayEndPoints = {
  'syncplay.pl:8995',
  defaultSyncPlayEndPoint,
  'syncplay.pl:8997',
  'syncplay.pl:8998',
  'syncplay.pl:8999',
};

class SyncPlayEndPoint {
  final String host;
  final int port;

  const SyncPlayEndPoint({required this.host, required this.port});
}

SyncPlayEndPoint? parseSyncPlayEndPoint(String endPoint) {
  final input = endPoint.trim();
  if (input.isEmpty) {
    return null;
  }

  String host = '';
  String portStr = '';

  if (input.startsWith('[')) {
    final closeIndex = input.indexOf(']');
    if (closeIndex == -1) {
      return null;
    }
    host = input.substring(1, closeIndex);
    final rest = input.substring(closeIndex + 1);
    if (!rest.startsWith(':')) {
      return null;
    }
    portStr = rest.substring(1);
  } else {
    final lastColonIndex = input.lastIndexOf(':');
    if (lastColonIndex == -1) {
      return null;
    }
    host = input.substring(0, lastColonIndex);
    portStr = input.substring(lastColonIndex + 1);
  }

  host = host.trim();
  portStr = portStr.trim();
  if (host.isEmpty || portStr.isEmpty) {
    return null;
  }

  final port = int.tryParse(portStr);
  if (port == null || port <= 0 || port > 65535) {
    return null;
  }

  return SyncPlayEndPoint(host: host, port: port);
}

bool isOfficialSyncPlayEndPoint(SyncPlayEndPoint endPoint) {
  final normalizedEndPoint = '${endPoint.host.toLowerCase()}:${endPoint.port}';
  return officialSyncPlayEndPoints.contains(normalizedEndPoint);
}

String?validateRoom(String?value){
        final String text = (value ?? '').trim();
        if (text.isEmpty) {
          return '请输入房间号';
        }
        if (!RegExp(r'^[0-9]{6,10}$').hasMatch(text)) {
          return '房间号为 6-10 位数字';
        }
        return null;
      }
String?validateUser(String?value){
        final String text = (value ?? '').trim();
        if (text.isEmpty) {
          return '请输入昵称';
        }
        if (!RegExp(r'^[a-zA-Z]{4,12}$').hasMatch(text)) {
          return '昵称为 4-12 位英文字母';
        }
        return null;
      }
List<int> draws=[];int cursor=0;List<int>bounds=[];class Random{int nextInt(int max){bounds.add(max);return draws[cursor++%draws.length]%max;}}
class Generators{static final _random=Random();
  static String _generateRoomNumber() =>
      List.generate(8, (_) => _random.nextInt(10)).join();  static String _generateUserName() {
    const String consonants = 'bcdfghjklmnpqrstvwxyz';
    const String vowels = 'aeiou';
    final int syllables = 3 + _random.nextInt(2);
    final StringBuffer buffer = StringBuffer();
    for (int i = 0; i < syllables; i++) {
      buffer.write(consonants[_random.nextInt(consonants.length)]);
      buffer.write(vowels[_random.nextInt(vowels.length)]);
    }
    final String name = buffer.toString();
    return name[0].toUpperCase() + name.substring(1);
  }
}
int now=0;List<dynamic>queue=[],events=[];class Future{static void delayed(Duration duration,void Function()callback){queue.add([now+duration.inMilliseconds,callback]);}}
void elapse(int milliseconds){final end=now+milliseconds;while(queue.isNotEmpty){queue.sort((a,b)=>(a[0]as int).compareTo(b[0]as int));if(queue[0][0]>end)break;final task=queue.removeAt(0);now=task[0];task[1]();}now=end;}
class ClipboardData{final String text;ClipboardData({required this.text});}class Clipboard{static void setData(ClipboardData data)=>events.add(data.text);}class _CopyButton{final String value;_CopyButton(this.value);}class Base{void didUpdateWidget(_CopyButton oldWidget){}}
class Copier extends Base{_CopyButton widget=_CopyButton('11111111');bool mounted=true,_copied=false;void setState(void Function()callback)=>callback();
  void _copy() {
    Clipboard.setData(ClipboardData(text: widget.value));
    setState(() => _copied = true);
    Future.delayed(const Duration(seconds: 2), () {
      if (mounted) {
        setState(() => _copied = false);
      }
    });
  }  void didUpdateWidget(_CopyButton oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.value != widget.value) {
      _copied = false;
    }
  }
}
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final output=<dynamic>[];for(final c in cases){dynamic result;switch(c['kind']){case'endpoint':final p=parseSyncPlayEndPoint(c['value']);result=p==null?null:{'host':p.host,'port':p.port,'official':isOfficialSyncPlayEndPoint(p)};break;case'room':result=validateRoom(c['value']);break;case'username':result=validateUser(c['value']);break;case'random-room':case'random-name':draws=List<int>.from(c['draws']);cursor=0;bounds=[];final value=c['kind']=='random-room'?Generators._generateRoomNumber():Generators._generateUserName();result={'value':value,'bounds':bounds};break;case'copy':now=0;queue=[];events=[];final p=Copier(),states=<bool>[];for(final action in c['actions']){switch(action[0]){case'copy':p._copy();break;case'change':final old=p.widget;p.widget=_CopyButton(action[1]);p.didUpdateWidget(old);break;case'time':elapse(action[1]);break;case'dispose':p.mounted=false;break;}states.add(p._copied);}result={'copied':states,'clipboard':events};break;}output.add({'id':c['id'],'result':result});}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(output)}\n');print('${output.length} complete original Syncplay UI methods');}
