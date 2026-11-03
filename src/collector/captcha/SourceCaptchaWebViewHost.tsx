import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import WebView from 'react-native-webview';
import {
  sourceCaptchaViews,
  type SourceCaptchaView,
} from './source-captcha-controller';
/** In-tree, noninteractive headless surface. iOS uses an independent private
 * store. Android's incognito implementation clears process-global cookies, so
 * it is deliberately unused; complete profile isolation is N10 native work. */
export function SourceCaptchaWebViewHost() {
  const views = useSyncExternalStore(
    sourceCaptchaViews.subscribe,
    sourceCaptchaViews.snapshot,
  );
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        width: 1,
        height: 1,
        opacity: 0,
        overflow: 'hidden',
      }}
    >
      {views.map(view => (
        <CaptchaView key={`${view.id}:${view.requestVersion}`} view={view} />
      ))}
    </View>
  );
}
function CaptchaView({ view }: { view: SourceCaptchaView }) {
  const window = useWindowDimensions();
  const ref = useRef<WebView<any>>(null),
    controller = view.controller;
  const committed = useRef({ revision: view.revision, uri: view.uri });
  const attach = useCallback(
    (node: WebView<any> | null) => {
      ref.current = node;
      if (node)
        controller.attach(script => ref.current?.injectJavaScript(script));
      else controller.detach();
    },
    [controller],
  );
  useEffect(() => {
    const previous = committed.current;
    committed.current = { revision: view.revision, uri: view.uri };
    if (
      view.reloadOnCommit &&
      previous.revision !== view.revision &&
      previous.uri === view.uri
    ) {
      ref.current?.reload();
    }
  }, [view.revision, view.uri, view.reloadOnCommit]);
  const bridge = controller.bridgeScript();
  return (
    <WebView
      ref={attach}
      style={{ width: window.width, height: window.height }}
      source={
        view.navigation
          ? { uri: view.uri, ...view.navigation }
          : { uri: view.uri }
      }
      userAgent={view.userAgent}
      javaScriptEnabled
      domStorageEnabled
      cacheEnabled
      mediaPlaybackRequiresUserAction
      sharedCookiesEnabled={false}
      useSharedProcessPool={false}
      incognito={Platform.OS === 'ios'}
      injectedJavaScriptBeforeContentLoaded={
        bridge + view.startScript + '\ntrue;'
      }
      injectedJavaScript={bridge + view.endScript + '\ntrue;'}
      injectedJavaScriptBeforeContentLoadedForMainFrameOnly
      injectedJavaScriptForMainFrameOnly
      onShouldStartLoadWithRequest={request =>
        /^https?:\/\//i.test(request.url) || request.url === 'about:blank'
      }
      onLoadStart={() => controller.loadStart()}
      // onLoadEnd also fires on failure; only a completed navigation can
      // satisfy the Source button-click completion condition.
      onLoad={() => controller.loadStop()}
      onMessage={event => controller.message(event.nativeEvent.data)}
      onError={event => controller.receivedError(event.nativeEvent.description)}
    />
  );
}
