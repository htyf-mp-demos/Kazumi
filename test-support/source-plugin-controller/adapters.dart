part of 'probe.dart';
mixin Store {}
class ObservableList<T> extends ListBase<T> {
 final List<T> _items;
 ObservableList.of(Iterable<T> items):_items=List<T>.of(items);
 int get length=>_items.length;
 set length(int n){_items.length=n;}
 T operator[](int i)=>_items[i];
 void operator[]=(int i,T v){_items[i]=v;}
 void add(T value)=>_items.add(value);
 void addAll(Iterable<T> values)=>_items.addAll(values);
 void insert(int index,T value)=>_items.insert(index,value);
 void insertAll(int index,Iterable<T> values)=>_items.insertAll(index,values);
}
class Plugin {
 String name,version,api,baseUrl;
 Plugin(this.name,this.version,this.api,this.baseUrl);
 factory Plugin.fromJson(Map<String,dynamic> m)=>Plugin(m['name']??'',m['version']??'',m['api']??'1',m['baseUrl']??'');
 bool get requiresNewerClient => int.parse(api) > ApiEndpoints.apiLevel;
 Map<String,dynamic> toJson()=>{'name':name,'version':version,'api':api,'baseUrl':baseUrl};
}
String pluginNameKey(String name)=>name.toLowerCase();
class ApiEndpoints {static const apiLevel=9;}
class PluginValidityTracker {}
class PluginCatalogApi {
 static Future<List<PluginHTTPItem>> getPluginList() async=>throw UnimplementedError('injected catalog required');
 static Future<Plugin> getPlugin(String name) async=>throw UnimplementedError('injected rule required');
}
class KazumiLogger {void i(Object v){} void e(String m,{Object? error,StackTrace? stackTrace}){}}
class File {File(String path);Future<bool> exists()async=>throw UnimplementedError('no native IO');Future<String> readAsString()async=>throw UnimplementedError('no native IO');Future<File> writeAsString(String s)async=>throw UnimplementedError('no native IO');Future<File> delete()async=>throw UnimplementedError('no native IO');String get path=>throw UnimplementedError('no native IO');}
class Directory {final String path;Directory(this.path);Future<Directory> create({bool recursive=false})async=>throw UnimplementedError('no native IO');List<Object> listSync()=>throw UnimplementedError('no native IO');}
Future<Directory> getApplicationSupportDirectory()async=>throw UnimplementedError('no native IO');
class KazumiDialog {static void showToast({required String message}){}}
