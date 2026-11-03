import 'dart:io';import 'dart:convert';
class WidgetsBinding{static final instance=WidgetsBinding();final List<void Function(int)> queue=[];void addPostFrameCallback(void Function(int) callback)=>queue.add(callback);void flush(){final callbacks=[...queue];queue.clear();for(final f in callbacks)f(0);}}
class Position{double maxScrollExtent=1000,pixels=0;List<double> jumps=[];void jumpTo(double value){jumps.add(value);pixels=value;}}
class Controller{bool hasClients=true;final position=Position();}
class _LogEntry {
  const _LogEntry({
    required this.raw,
    required this.level,
    required this.prefix,
    required this.message,
  });

  static final RegExp _pattern = RegExp(
    r'^PlayerLog\(prefix: (.*?), level: (.*?), text: (.*)\)$',
    dotAll: true,
  );

  factory _LogEntry.parse(String raw) {
    final match = _pattern.firstMatch(raw);
    if (match == null) {
      return _LogEntry(raw: raw, level: '', prefix: '', message: raw);
    }
    return _LogEntry(
      raw: raw,
      level: match.group(2)!.trim(),
      prefix: match.group(1)!.trim(),
      message: match.group(3)!.trim(),
    );
  }

  final String raw;
  final String level;
  final String prefix;
  final String message;

  bool get isProblem => level == 'fatal' || level == 'error' || level == 'warn';
}
class Probe{bool mounted=true;final _logScrollController=Controller();bool _logInitialScrollDone=false;int _lastLogCount=0;
  void _scheduleLogAutoScroll(int logCount) {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_logScrollController.hasClients) {
        return;
      }
      final position = _logScrollController.position;
      if (!_logInitialScrollDone) {
        _logInitialScrollDone = true;
        _lastLogCount = logCount;
        position.jumpTo(position.maxScrollExtent);
        return;
      }
      if (logCount != _lastLogCount) {
        _lastLogCount = logCount;
        if (position.maxScrollExtent - position.pixels < 120) {
          position.jumpTo(position.maxScrollExtent);
        }
      }
    });
  }
}
void main(List<String>args){final cases=jsonDecode(File(args[0]).readAsStringSync())as List;final out=<dynamic>[];for(final c in cases){if(c['kind']=='entry'){final e=_LogEntry.parse(c['raw']);out.add({'id':c['id'],'entry':{'raw':e.raw,'level':e.level,'prefix':e.prefix,'message':e.message,'isProblem':e.isProblem}});}else{final p=Probe(),result=<dynamic>[];for(final f in c['frames']){p.mounted=f['mounted']??true;p._logScrollController.hasClients=f['clients']??true;final pos=p._logScrollController.position;pos.maxScrollExtent=(f['max']??1000).toDouble();pos.pixels=(f['pixels']??0).toDouble();pos.jumps=[];p._scheduleLogAutoScroll(f['count']);WidgetsBinding.instance.flush();result.add({'initial':p._logInitialScrollDone,'last':p._lastLogCount,'jumps':pos.jumps});}out.add({'id':c['id'],'frames':result});}}File(args[1]).writeAsStringSync('${const JsonEncoder.withIndent('  ').convert(out)}\n');print('${out.length} complete original details log/scroll cases');}