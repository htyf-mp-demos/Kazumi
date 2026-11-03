import type {
  CaptchaNavigation,
  SourceCaptchaController,
} from './source-captcha-service';
import {
  sourceCaptchaImageScript,
  sourceCaptchaButtonScript,
  sourceCaptchaCustomScript,
  sourceCaptchaSubmitScript,
} from './source-captcha-scripts';
import { getRandomUserAgent } from '../http/headers';
import { sourceHttpOrigin } from '../utils/http-origin';
type Listener<T> = (value: T) => void;
class Events<T> {
  private listeners = new Set<Listener<T>>();
  on = (fn: Listener<T>) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  emit(value: T) {
    for (const listener of [...this.listeners]) listener(value);
  }
  clear() {
    this.listeners.clear();
  }
}
export type SourceCaptchaView = {
  id: number;
  uri: string;
  revision: number;
  requestVersion: number;
  reloadOnCommit: boolean;
  userAgent: string;
  startScript: string;
  endScript: string;
  navigation?: CaptchaNavigation;
  controller: SourceCaptchaWebViewController;
};
class CaptchaViews {
  private views: readonly SourceCaptchaView[] = [];
  private listeners = new Set<() => void>();
  snapshot = () => this.views;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  set(view: SourceCaptchaView) {
    this.views = [...this.views.filter(item => item.id !== view.id), view];
    this.notify();
  }
  remove(id: number) {
    this.views = this.views.filter(v => v.id !== id);
    this.notify();
  }
  private notify() {
    for (const listener of this.listeners) listener();
  }
}
export const sourceCaptchaViews = new CaptchaViews();
let nextController = 0;
const EVALUATION_TIMEOUT_MS = 5000;

/** Source mobile headless controller at the React Native WebView boundary.
 * Script bytes/bridge flags match Source; transport, native cookie/profile and
 * callback timing are separate acceptance boundaries (docs/htyf-migration-gaps.md#n10).
 * No host-global cookie clearing is performed. */
export class SourceCaptchaWebViewController implements SourceCaptchaController {
  private readonly id = ++nextController;
  private readonly agent = getRandomUserAgent();
  private ready = new Events<boolean>();
  private images = new Events<string>();
  private gone = new Events<void>();
  private messages = new Events<string>();
  initialized = this.ready.on;
  image = this.images.on;
  disappeared = this.gone.on;
  logs = this.messages.on;
  private awaitingCreation = false;
  private inject?: (source: string) => void;
  private evaluationUnavailable = false;
  private uri = 'about:blank';
  private disposed = false;
  private captchaFound = false;
  private clicked = false;
  private revision = 0;
  private navigationKey = 'null';
  private requestVersion = 0;
  private rpcId = 0;
  private pending = new Map<
    number,
    {
      resolve: (value: unknown) => void;
      reject: (error: Error) => void;
      timeout: ReturnType<typeof setTimeout>;
    }
  >();
  async init(): Promise<void> {
    if (this.disposed) return;
    // Native view creation is reported separately via initialized. Keeping
    // init pending until attach would prevent the service's timeout firing.
    this.awaitingCreation = true;
    this.publish('about:blank', '', '');
  }
  private publish(
    uri: string,
    startScript: string,
    endScript: string,
    navigation?: CaptchaNavigation,
  ) {
    if (this.disposed) return;
    const key = JSON.stringify(navigation ?? null);
    const changedRequest = key !== this.navigationKey;
    if (changedRequest) {
      this.navigationKey = key;
      this.requestVersion++;
    }
    const samePage =
      this.uri === uri && uri !== 'about:blank' && !changedRequest;
    this.uri = uri;
    const requestAgent =
      navigation &&
      Object.entries(navigation.headers).find(
        ([name]) => name.toLowerCase() === 'user-agent',
      )?.[1];
    sourceCaptchaViews.set({
      id: this.id,
      uri,
      startScript,
      endScript,
      navigation,
      userAgent: requestAgent || this.agent,
      revision: ++this.revision,
      requestVersion: this.requestVersion,
      reloadOnCommit: samePage,
      controller: this,
    });
  }
  /** Native ref creation is the counterpart of onWebViewCreated. */
  attach(inject: (source: string) => void) {
    if (this.disposed) return;
    this.inject = inject;
    this.evaluationUnavailable = false;
    if (this.awaitingCreation) {
      this.awaitingCreation = false;
      this.ready.emit(true);
    }
  }
  /** A removed native view can no longer answer outstanding bridge calls. */
  detach() {
    this.inject = undefined;
    this.cancelEvaluations();
  }
  /** Navigation can invalidate an outstanding JavaScript evaluation. Source
   * catches native evaluation errors as empty text; do not retain old-frame RPCs. */
  loadStart() {
    this.cancelEvaluations();
    this.evaluationUnavailable = false;
  }
  loadStop() {
    if (this.clicked && !this.disposed) {
      this.clicked = false;
      this.gone.emit();
    }
  }
  receivedError(description: string) {
    this.messages.emit(`[Captcha WebView] Error: ${description}`);
  }
  message(raw: string) {
    if (this.disposed) return;
    let data: any;
    try {
      data = JSON.parse(raw);
    } catch {
      return;
    }
    if (data?.kind !== 'kazumi-source-captcha' || data.owner !== this.id)
      return;
    if (typeof data.rpc === 'number') {
      const pending = this.pending.get(data.rpc);
      this.pending.delete(data.rpc);
      if (pending) {
        clearTimeout(pending.timeout);
        data.error
          ? pending.reject(new Error(String(data.error)))
          : pending.resolve(data.value);
      }
      return;
    }
    const value =
      Array.isArray(data.args) && data.args.length ? String(data.args[0]) : '';
    switch (data.handler) {
      case 'CaptchaImageBridge':
        if (value) {
          this.captchaFound = true;
          this.images.emit(value);
        }
        break;
      case 'CaptchaStatusBridge':
        if (value === 'absent' && this.captchaFound) {
          this.captchaFound = false;
          this.gone.emit();
        }
        break;
      case 'CaptchaGoneBridge':
        this.clicked = false;
        this.gone.emit();
        break;
      case 'ButtonClickedBridge':
        this.clicked = true;
        break;
      case 'CaptchaLogBridge':
        if (value) this.messages.emit(value);
        break;
    }
  }
  /** Preserve the native Source handler API for the unchanged document scripts. */
  bridgeScript() {
    return `(function(){window.flutter_inappwebview={callHandler:function(name){window.ReactNativeWebView.postMessage(JSON.stringify({kind:'kazumi-source-captcha',owner:${this.id},handler:name,args:Array.prototype.slice.call(arguments,1)}));return Promise.resolve(null);}};})();\n`;
  }
  async loadPage(
    url: string,
    imageXpath: string,
    inputXpath = '',
    navigation?: CaptchaNavigation,
  ) {
    this.captchaFound = false;
    this.clicked = false;
    this.publish(
      url,
      imageXpath ? sourceCaptchaImageScript(imageXpath, inputXpath) : '',
      '',
      navigation,
    );
  }
  async loadPageForButtonClick(
    url: string,
    buttonXpath: string,
    navigation?: CaptchaNavigation,
  ) {
    this.captchaFound = false;
    this.clicked = false;
    this.publish(url, '', sourceCaptchaButtonScript(buttonXpath), navigation);
  }
  async loadPageForCustomScript(
    url: string,
    script: string,
    navigation?: CaptchaNavigation,
  ) {
    this.captchaFound = false;
    this.clicked = false;
    this.publish(url, '', sourceCaptchaCustomScript(script), navigation);
  }
  private evaluate(source: string): Promise<unknown> {
    if (this.disposed || !this.inject || this.evaluationUnavailable)
      return Promise.resolve(null);
    const inject = this.inject;
    const rpc = ++this.rpcId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        if (!this.pending.delete(rpc)) return;
        this.evaluationUnavailable = true;
        resolve(null);
      }, EVALUATION_TIMEOUT_MS);
      this.pending.set(rpc, { resolve, reject, timeout });
      const send = `function(value,error){window.ReactNativeWebView.postMessage(JSON.stringify({kind:'kazumi-source-captcha',owner:${this.id},rpc:${rpc},value:value,error:error}));}`;
      try {
        const expression = source.replace(/;\s*$/, '');
        inject(
          `${this.bridgeScript()}(function(){var send=${send};try{var value=(${expression}\n);Promise.resolve(value).then(function(v){send(v);},function(e){send(null,String(e));});}catch(e){send(null,String(e));}})();true;`,
        );
      } catch (error) {
        this.pending.delete(rpc);
        clearTimeout(timeout);
        reject(error);
      }
    });
  }
  async submitCaptchaInteract(
    code: string,
    inputXpath: string,
    buttonXpath: string,
  ) {
    await this.evaluate(
      sourceCaptchaSubmitScript(code, inputXpath, buttonXpath),
    );
  }
  async getCookieString(pageUrl: string) {
    // TODO(htyf-native): N10 requires a supported per-WebView native cookie API
    // for HttpOnly/original-URI cookies. The installed SDK exposes none; this
    // reduced bridge reads only same-origin JS-visible cookies, never another
    // page's cookies under the requested host or a fabricated HttpOnly value.
    try {
      const value = await this.evaluate(
        '(function(){return {url:location.href,cookie:document.cookie};})()',
      );
      if (!value || typeof value !== 'object') return '';
      const result = value as { url?: unknown; cookie?: unknown };
      const expectedOrigin = sourceHttpOrigin(pageUrl);
      return typeof result.url === 'string' &&
        typeof result.cookie === 'string' &&
        expectedOrigin !== undefined &&
        sourceHttpOrigin(result.url) === expectedOrigin
        ? result.cookie
        : '';
    } catch {
      return '';
    }
  }
  async getPageHtml() {
    try {
      const value = await this.evaluate(
        "document.readyState === 'loading' ? '' : document.documentElement.outerHTML;",
      );
      return typeof value === 'string' ? value : '';
    } catch {
      return '';
    }
  }
  async getUserAgent() {
    try {
      const value = await this.evaluate('navigator.userAgent;');
      return typeof value === 'string' ? value : '';
    } catch {
      return '';
    }
  }
  async unloadPage() {
    this.publish('about:blank', '', '');
  }
  private cancelEvaluations() {
    for (const item of this.pending.values()) {
      clearTimeout(item.timeout);
      item.resolve(null);
    }
    this.pending.clear();
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.cancelEvaluations();
    this.inject = undefined;
    this.awaitingCreation = false;
    this.ready.clear();
    this.images.clear();
    this.gone.clear();
    this.messages.clear();
    sourceCaptchaViews.remove(this.id);
  }
}
