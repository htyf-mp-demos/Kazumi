import 'dart:async';
class DateTime {DateTime(this.millisecondsSinceEpoch);final int millisecondsSinceEpoch;static int clock=1000;static DateTime now()=>DateTime(clock);}
class SettingsKeys {static const danmakuShieldSyncDeviceId='id',danmakuShieldSyncState='state',danmakuShieldSyncCorruptState='corrupt';}
class RuleBox {final Map<String,String> data={};Iterable<String> get values=>data.values;Iterable<String>get keys=>data.keys;String? get(String key)=>data[key];bool containsKey(String key)=>data.containsKey(key);Future<void>deleteAll(Iterable<String> keys)async{for(final key in keys)data.remove(key);}Future<void>putAll(Map<String,String> rows)async{data.addAll(rows);}Future<void>flush()async{}}
class GStorage {static Map<String,dynamic> settings={};static RuleBox shieldList=RuleBox();static dynamic getSetting(String key)=>settings[key]??'';static Future<void>putSetting(String key,dynamic value)async{settings[key]=value;}}
class KazumiLogger {void w(String message,{Object? error}){}}
