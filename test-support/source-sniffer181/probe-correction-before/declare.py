from pathlib import Path
import json,hashlib,datetime
root=Path('test-support/source-sniffer181');root.mkdir(exist_ok=True)
sha=lambda b:hashlib.sha256(b).hexdigest()
methods={};original={}
for platform,name in [('ios','apple'),('android','android')]:
 p=Path('../lib/webview/video/impl/video_webview_'+name+'_impl.dart');s=p.read_text();original[str(p)]=sha(p.read_bytes())
 dest=root/'original'/p.relative_to('..');dest.parent.mkdir(parents=True,exist_ok=True);dest.write_bytes(p.read_bytes())
 a=s.index('  Future<void> addUserScripts(');b=s.index('\n  @override\n  Future<void> unloadPage()',a)
 methods[platform]=s[a:b].rstrip()
apple=Path('../lib/webview/video/impl/video_webview_apple_impl.dart').read_text();a=apple.index("source: '''")+len('source: ');b=apple.index("'''",a+3)+3;lazyLiteral=apple[a:b]
ports='''
enum UserScriptInjectionTime { AT_DOCUMENT_START, AT_DOCUMENT_END }
class UserScript { final String source;final UserScriptInjectionTime injectionTime;final bool? forMainFrameOnly;UserScript({required this.source,required this.injectionTime,this.forMainFrameOnly}); }
class EventPort { final values=<String>[];void add(String value){values.add(value);} }
class WebViewPort { final scripts=<UserScript>[];Future<void> addUserScripts({required List<UserScript> userScripts})async{scripts.addAll(userScripts);} }
'''
probe="import 'dart:convert';import 'dart:io';\n"+ports
for platform in methods:
 probe+='class '+platform.title()+'Port {final logEventController=EventPort();final webviewController=WebViewPort();\n'+methods[platform]+'\n}\n'
probe+='Future<void> main(List<String> args)async{final out=[];for(final platform in [\'ios\',\'android\']){for(final legacy in [false,true]){dynamic c=platform==\'ios\'?IosPort():AndroidPort();await c.addUserScripts(legacy);out.add({\'platform\':platform,\'legacy\':legacy,\'logs\':c.logEventController.values,\'scripts\':c.webviewController.scripts.map((s)=>{\'source\':s.source,\'phase\':s.injectionTime.name,\'explicitForMainFrameOnly\':s.forMainFrameOnly}).toList()});}}final initial='+lazyLiteral+';File(args[0]).writeAsStringSync(JsonEncoder.withIndent(\'  \').convert({\'plans\':out,\'appleInitialScript\':initial})+\'\\n\');}\n'
(root/'probe.dart').write_text(probe)
cases=[]
def add(id,steps,legacy=False,platforms=['ios','android']):
 for platform in platforms:cases.append({'id':platform+'-'+id,'platform':platform,'legacy':legacy,'steps':steps})
start={'action':'phase','phase':'start'};end={'action':'phase','phase':'end'}
for kind,consume,body,reject in [('unread','none','<html>404</html>',False),('not-hls','text','<html>404</html>',False),('hls','text',' #EXTM3U\n#EXT-X-ENDLIST',False),('clone','clone','\ufeff#EXTM3U\n',False),('rejected','none','',True)]:
 add('fetch-'+kind,[start,{'action':'fetch','url':'https://cdn.test/video.m3u8','responseUrl':'https://cdn.test/redirected.m3u8','body':body,'consume':consume,'reject':reject}])
add('extensionless-response',[start,{'action':'fetch','url':'https://cdn.test/stream?id=1','responseUrl':'https://cdn.test/stream?id=1','body':'#EXTM3U\n','consume':'clone','headers':{'X-Media-Key':'fixture'}}])
add('text-rejection',[start,{'action':'fetch','url':'https://cdn.test/video.mp4','responseUrl':'https://cdn.test/video.mp4','body':'','consume':'text','textReject':True}])
for body in ['#EXTM3U\n',' plain text ','\n#EXTM3U\n']:
 add('xhr-'+str(len(cases)),[start,{'action':'xhr','url':'https://cdn.test/stream?id=1','body':body,'headers':{'X-Media-Key':'fixture'}}])
add('xhr-reopen',[start,{'action':'xhr','url':'https://cdn.test/one','body':'plain'},{'action':'xhr','url':'https://cdn.test/two','body':'#EXTM3U\n','reuse':True}])
add('empty-video-plan',[start,end])
add('two-videos',[{'action':'html','html':'<video src="https://cdn.test/one.mp4"></video><video src="https://cdn.test/two.mp4"></video>'},start,end])
add('source-child',[{'action':'html','html':'<video><source src="https://cdn.test/one.mp4"></video>'},start,end])
add('video-rejections',[{'action':'html','html':'<video src="blob:https://site.test/1"></video><video src="https://googleads.test/ad.mp4"><source src="https://cdn.test/fallback.mp4"></video>'},start,end])
add('video-attribute',[{'action':'html','html':'<video id="v"></video>'},start,end,{'action':'mutation','kind':'attributes','target':'#v','src':'https://cdn.test/mutated.mp4'}])
add('video-added',[start,end,{'action':'mutation','kind':'childList','html':'<div><video src="https://cdn.test/added.mp4"></video></div>'}])
add('source-attribute-only',[{'action':'html','html':'<video><source id="s"></video>'},start,end,{'action':'mutation','kind':'attributes','target':'#s','src':'https://cdn.test/late.mp4'},{'action':'tick'}])
add('iframe-only',[{'action':'html','html':'<iframe src="https://iframe.test/embed" loading="lazy"></iframe>'},start,end,{'action':'tick'}])
add('loading-ready',[{'action':'ready','state':'loading'},{'action':'html','html':'<video src="https://cdn.test/one.mp4"></video>'},start,end,{'action':'domReady'}])
add('legacy-existing',[{'action':'html','html':'<iframe src="https://iframe.test/embed?url=https://cdn.test/video.mp4"></iframe>'},start,end],True)
add('legacy-mutation',[{'action':'html','html':'<iframe id="f"></iframe>'},start,end,{'action':'mutation','kind':'attributes','target':'#f','src':'https://iframe.test/embed?url=https://cdn.test/video.mp4'},{'action':'tick'}],True)
add('legacy-added',[start,end,{'action':'mutation','kind':'childList','html':'<div><iframe src="https://iframe.test/new"></iframe></div>'}],True)
add('start-end-repeat',[start,start,end,end])
(root/'cases.json').write_text(json.dumps(cases,ensure_ascii=True,indent=2)+'\n')
(root/'declared.json').write_text(json.dumps({'declaredAt':datetime.datetime.now(datetime.timezone.utc).isoformat(),'cases':len(cases),'originalFiles':original,'completeMethodHashes':{p:sha(m.encode()) for p,m in methods.items()},'probeSha256':sha((root/'probe.dart').read_bytes()),'casesSha256':sha((root/'cases.json').read_bytes()),'scope':'Complete original mobile addUserScripts methods executed by Dart; explicit UserScript registration/event ports. Omitted forMainFrameOnly is recorded as null, not an assumed SDK default. JS replay uses real original emitted scripts, LinkeDOM nodes and controlled native/network/observer/clock ports; not browser/native WebView execution.'},indent=2)+'\n')
print(json.dumps({'cases':len(cases),'platforms':2,'completeOriginalMethods':2}))
