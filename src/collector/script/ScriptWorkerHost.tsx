import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Platform, View } from 'react-native';
import WebView from 'react-native-webview';
import { ScriptWorkerSession, type ScriptHostRequest } from './script-worker-session';
import { scriptWorkerHtml } from './script-worker-page';

/** Not mounted by the app yet. Worker isolation, CSP and iOS incognito are
 * partial protections, not a security boundary for arbitrary rule code.
 * timeoutMs is captured when the session is first mounted. */
export const ScriptWorkerHost = forwardRef<ScriptWorkerSession, { onHostRequest?: ScriptHostRequest; timeoutMs?: number }>(
  function ScriptWorkerHost({ onHostRequest, timeoutMs = 10000 }, ref) {
    const web = useRef<WebView<any>>(null);
    const hostRequest = useRef(onHostRequest);
    hostRequest.current = onHostRequest;
    const session = useRef<ScriptWorkerSession | null>(null);
    if (!session.current)
      session.current = new ScriptWorkerSession({
        send: script => {
          if (!web.current) throw Error('WebView unavailable');
          web.current.injectJavaScript(script);
        },
        terminate: () => {
          web.current?.injectJavaScript('window.__kazumiWorkerTerminate?.(); true;');
        },
      }, timeoutMs, (operation, args, signal) => {
        if (!hostRequest.current) return Promise.reject(Error('宿主能力不可用'));
        return hostRequest.current(operation, args, signal);
      });
    const active = session.current;
    const lifetime = useRef(0);
    useImperativeHandle(ref, () => active, [active]);
    useEffect(() => {
      const generation = ++lifetime.current;
      return () => {
        // StrictMode immediately replays effects without destroying the view.
        // Dispose only if no replacement effect claimed this instance.
        void Promise.resolve().then(() => {
          // The current generation is intentionally read after cleanup.
          // eslint-disable-next-line react-hooks/exhaustive-deps
          if (lifetime.current === generation) active.dispose();
        });
      };
    }, [active]);
    const fatal = () => active.receive('{"type":"fatal"}');
    return (
      <View pointerEvents="none" style={{ width: 1, height: 1, opacity: 0 }}>
        <WebView
          ref={web}
          source={{ html: scriptWorkerHtml }}
          originWhitelist={['*']}
          incognito={Platform.OS === 'ios'}
          allowFileAccess={false}
          javaScriptCanOpenWindowsAutomatically={false}
          onShouldStartLoadWithRequest={request => request.url === 'about:blank'}
          onMessage={event => active.receive(event.nativeEvent.data)}
          onError={fatal}
          onContentProcessDidTerminate={fatal}
          onRenderProcessGone={fatal}
        />
      </View>
    );
  },
);
