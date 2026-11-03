import 'dart:convert';import 'dart:io';import 'dart:collection';
class RngPort{int index=0;final draws=<int>[];int nextInt(int n){draws.add(n);return index++%n;}}final _random=RngPort();
class Events {final values=[];void add(dynamic v){values.add(v);}}
class Base{dynamic webviewController;int count=0,offset=0;bool isIframeLoaded=false,isVideoSourceLoaded=false;final initEventController=Events(),logEventController=Events(),videoLoadingEventController=Events();Future<void> _setupProxy()async{}Future<void> unloadPage()async{}void addJavaScriptHandlers(bool legacy){}Future<void> addUserScripts(bool legacy)async{}}
class KazumiLogger{void i(dynamic v){}void e(dynamic v){}}
class UserScript{UserScript({dynamic source,dynamic injectionTime});}enum UserScriptInjectionTime{AT_DOCUMENT_END}
class ContentBlocker{ContentBlocker({dynamic trigger,dynamic action});}class ContentBlockerTrigger{ContentBlockerTrigger({dynamic urlFilter,dynamic resourceType});}class ContentBlockerAction{ContentBlockerAction({dynamic type});}enum ContentBlockerTriggerResourceType{SCRIPT,IMAGE,DOCUMENT}enum ContentBlockerActionType{BLOCK}
enum MixedContentMode{MIXED_CONTENT_COMPATIBILITY_MODE}
class InAppWebViewSettings{final String userAgent;InAppWebViewSettings({required this.userAgent,dynamic mediaPlaybackRequiresUserGesture,dynamic useOnLoadResource,dynamic cacheEnabled,dynamic isInspectable,dynamic contentBlockers,dynamic blockNetworkImage,dynamic loadsImagesAutomatically,dynamic upgradeKnownHostsToHTTPS,dynamic safeBrowsingEnabled,dynamic mixedContentMode,dynamic geolocationEnabled});}
class PlatformHeadlessInAppWebViewCreationParams{final InAppWebViewSettings initialSettings;final Function onWebViewCreated;PlatformHeadlessInAppWebViewCreationParams({required this.initialSettings,required this.onWebViewCreated,dynamic initialUserScripts,dynamic onLoadStart,dynamic onLoadStop,dynamic onReceivedError});}
class PlatformHeadlessInAppWebView{final PlatformHeadlessInAppWebViewCreationParams params;PlatformHeadlessInAppWebView(this.params);Future<void> run()async{params.onWebViewCreated(WebViewPort());}}
class WebUri{final String value;WebUri(this.value);}class URLRequest{final WebUri url;URLRequest({required this.url});}class WebViewPort{final loaded=<String>[];Future<void> loadUrl({required URLRequest urlRequest})async{loaded.add(urlRequest.url.value);}}
const List<String> userAgentsList = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.1',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.1 Safari/605.1.15',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 Edg/134.0.0.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36 Edg/136.0.0.0',
];
String getRandomUA() {
  return userAgentsList[_random.nextInt(userAgentsList.length)];
}
class IosPort extends Base{PlatformHeadlessInAppWebView? headlessWebView;bool hasInjectedScripts=false,shouldInjectIframeRedirect=false;
  @override
  Future<void> init() async {
    headlessWebView ??= PlatformHeadlessInAppWebView(
      PlatformHeadlessInAppWebViewCreationParams(
        initialUserScripts: UnmodifiableListView<UserScript>([
          UserScript(
            source: '''
            function removeLazyLoading() {
              document.querySelectorAll('iframe[loading="lazy"]').forEach(iframe => {
                console.log('Removing lazy loading from:', iframe.src);
                iframe.removeAttribute('loading');
              });
            }
            if (document.readyState === 'loading') {
              document.addEventListener('DOMContentLoaded', removeLazyLoading);
            } else {
              removeLazyLoading();
            }
          ''',
            injectionTime: UserScriptInjectionTime.AT_DOCUMENT_END,
          ),
        ]),
        initialSettings: InAppWebViewSettings(
          userAgent: getRandomUA(),
          mediaPlaybackRequiresUserGesture: true,
          useOnLoadResource: false,
          cacheEnabled: false,
          isInspectable: false,
          contentBlockers: [
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?devtools-detector\.js",
                  resourceType: [
                    ContentBlockerTriggerResourceType.SCRIPT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(urlFilter: '.*', resourceType: [
                ContentBlockerTriggerResourceType.IMAGE,
              ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?googleads",
                  resourceType: [
                    ContentBlockerTriggerResourceType.DOCUMENT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?googlesyndication\.com",
                  resourceType: [
                    ContentBlockerTriggerResourceType.DOCUMENT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?prestrain\.html",
                  resourceType: [
                    ContentBlockerTriggerResourceType.DOCUMENT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?prestrain%2Ehtml",
                  resourceType: [
                    ContentBlockerTriggerResourceType.DOCUMENT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
            ContentBlocker(
              trigger: ContentBlockerTrigger(
                  urlFilter: r"^https?://.+?adtrafficquality",
                  resourceType: [
                    ContentBlockerTriggerResourceType.DOCUMENT,
                  ]),
              action:
                  ContentBlockerAction(type: ContentBlockerActionType.BLOCK),
            ),
          ],
        ),
        onWebViewCreated: (controller) {
          KazumiLogger().i('WebView: created');
          webviewController = controller;
          initEventController.add(true);
        },
        onLoadStart: (controller, url) {
          logEventController.add('started loading: $url');
        },
        onLoadStop: (controller, url) {
          logEventController.add('loading completed: $url');
        },
        onReceivedError: (controller, request, error) {
          KazumiLogger().e(
              'WebView: error: ${error.toString()} - Request: ${request.url}');
        },
      ),
    );
    await headlessWebView?.run();
  }

  @override
  Future<void> loadUrl(String url, bool useLegacyParser,
      {int offset = 0}) async {
    await unloadPage();
    if (!hasInjectedScripts) {
      addJavaScriptHandlers(useLegacyParser);
      await addUserScripts(useLegacyParser);
      hasInjectedScripts = true;
    }
    count = 0;
    this.offset = offset;
    isIframeLoaded = false;
    isVideoSourceLoaded = false;
    videoLoadingEventController.add(true);

    await webviewController?.loadUrl(urlRequest: URLRequest(url: WebUri(url)));
  }

}
class AndroidPort extends Base{PlatformHeadlessInAppWebView? headlessWebView;bool hasInjectedScripts=false,shouldInjectIframeRedirect=false;
  @override
  Future<void> init() async {
    await _setupProxy();
    headlessWebView ??= PlatformHeadlessInAppWebView(
      PlatformHeadlessInAppWebViewCreationParams(
        initialSettings: InAppWebViewSettings(
          userAgent: getRandomUA(),
          mediaPlaybackRequiresUserGesture: true,
          cacheEnabled: false,
          blockNetworkImage: true,
          loadsImagesAutomatically: false,
          upgradeKnownHostsToHTTPS: false,
          safeBrowsingEnabled: false,
          mixedContentMode: MixedContentMode.MIXED_CONTENT_COMPATIBILITY_MODE,
          geolocationEnabled: false,
        ),
        onWebViewCreated: (controller) {
          print('[WebView] Created');
          webviewController = controller;
          initEventController.add(true);
        },
        onLoadStart: (controller, url) async {
          logEventController.add('started loading: $url');
        },
        onLoadStop: (controller, url) {
          logEventController.add('loading completed: $url');
        },
      ),
    );
    await headlessWebView?.run();
  }

  @override
  Future<void> loadUrl(String url, bool useLegacyParser,
      {int offset = 0}) async {
    await unloadPage();
    if (!hasInjectedScripts) {
      addJavaScriptHandlers(useLegacyParser);
      await addUserScripts(useLegacyParser);
      hasInjectedScripts = true;
    }
    count = 0;
    this.offset = offset;
    isIframeLoaded = false;
    isVideoSourceLoaded = false;
    shouldInjectIframeRedirect = true;
    videoLoadingEventController.add(true);

    await webviewController?.loadUrl(urlRequest: URLRequest(url: WebUri(url)));
  }

}
Future<void> main(List<String> args)async{final rows=[];for(final platform in ['ios','android']){_random.index=0;_random.draws.clear();for(var i=0;i<9;i++){final dynamic c=platform=='ios'?IosPort():AndroidPort();await c.init();final initial=c.headlessWebView.params.initialSettings.userAgent;final drawsAfterInit=_random.draws.length;await c.loadUrl('https://page.test/one',false,offset:7);await c.loadUrl('https://page.test/two',true,offset:9);rows.add({'platform':platform,'index':i,'ua':initial,'uaAfterLoads':c.headlessWebView.params.initialSettings.userAgent,'drawsAtInit':drawsAfterInit,'drawsAfterLoads':_random.draws.length,'loaded':c.webviewController.loaded,'offset':c.offset});}}File(args[0]).writeAsStringSync(JsonEncoder.withIndent('  ').convert(rows)+'\n');}
