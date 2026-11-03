import { sourceTrim } from '@/utils/source-string';
export type CaptchaNavigation = {
  method: 'GET' | 'POST';
  headers: Record<string, string>;
  body?: string;
};
/** Platform boundary of the original CaptchaWebviewController. Event handlers
 * return an unsubscribe; no render/UI or native cookie capability is implied. */
export interface SourceCaptchaController {
  initialized(listener: (ready: boolean) => void): () => void;
  image(listener: (data: string) => void): () => void;
  disappeared(listener: () => void): () => void;
  logs(listener: (message: string) => void): () => void;
  init(): Promise<void>;
  loadPage(
    url: string,
    imageXpath: string,
    inputXpath?: string,
    navigation?: CaptchaNavigation,
  ): Promise<void>;
  loadPageForButtonClick(
    url: string,
    buttonXpath: string,
    navigation?: CaptchaNavigation,
  ): Promise<void>;
  loadPageForCustomScript(
    url: string,
    script: string,
    navigation?: CaptchaNavigation,
  ): Promise<void>;
  submitCaptchaInteract(
    code: string,
    inputXpath: string,
    buttonXpath: string,
  ): Promise<void>;
  getCookieString(pageUrl: string): Promise<string>;
  getPageHtml(): Promise<string>;
  getUserAgent(): Promise<string>;
  unloadPage(): Promise<void>;
  dispose(): void;
}
type Verification = {
  pluginName: string;
  onVerified: (html: string) => void;
  onFinalizing?: () => void;
};
export type SourceCaptchaEnvironment = {
  controller: () => SourceCaptchaController;
  saveCookies: (
    name: string,
    url: string,
    cookie: string,
    userAgent: string,
  ) => void | Promise<void>;
  log?: (message: string) => void;
};
/** Source AsyncSingleFlight executes the action synchronously and shares its
 * exact pending promise, clearing after either outcome. It is not a cache. */
class SingleFlight<T> {
  private active?: Promise<T>;
  run(action: () => Promise<T>): Promise<T> {
    if (this.active) return this.active;
    let future: Promise<T>;
    try {
      future = Promise.resolve(action());
    } catch (error) {
      future = Promise.reject(error);
    }
    this.active = future;
    const clear = () => {
      if (this.active === future) this.active = undefined;
    };
    future.then(clear, clear);
    return future;
  }
}
/** CaptchaVerificationService: success and user cancellation share finalization,
 * but claim result ownership separately. Cancellation claims synchronously and
 * awaits cookie/unload cleanup before the dialog task disposes this service.
 * The platform port must document whether it can read complete native cookies. */
export class SourceCaptchaVerificationService {
  private controller?: SourceCaptchaController;
  private imageOff?: () => void;
  private goneOff?: () => void;
  private logOff?: () => void;
  private initialized = false;
  private disposed = false;
  private pageUrl = '';
  private claimed = false;
  private finalization = new SingleFlight<string>();
  private images = new Set<(data: string) => void>();
  constructor(private environment: SourceCaptchaEnvironment) {}
  subscribeImage = (listener: (data: string) => void) => {
    this.images.add(listener);
    return () => {
      this.images.delete(listener);
    };
  };
  private claim() {
    if (this.claimed) return false;
    this.claimed = true;
    return true;
  }
  private listen({ pluginName, onVerified, onFinalizing }: Verification) {
    const controller = this.controller;
    if (!controller) return;
    this.goneOff?.();
    this.goneOff = controller.disappeared(() => {
      this.goneOff?.();
      const current = this.controller;
      if (!current) return;
      onFinalizing?.();
      void this.finalization
        .run(() => this.saveAndUnload(current, pluginName))
        .then(html => {
          if (!this.disposed && this.claim()) onVerified(html);
        });
    });
  }
  private async ensureInitialized() {
    if (this.initialized || this.disposed) return;
    const controller = this.environment.controller();
    this.controller = controller;
    let stop!: () => void, timeout!: ReturnType<typeof setTimeout>;
    const ready = new Promise<boolean>(resolve => {
      stop = controller.initialized(value => {
        clearTimeout(timeout);
        stop();
        resolve(value);
      });
      timeout = setTimeout(() => {
        stop();
        resolve(false);
      }, 10000);
    });
    await controller.init();
    if (this.disposed) return;
    await ready;
    if (this.disposed) return;
    this.logOff?.();
    this.logOff = controller.logs(message => this.environment.log?.(message));
    this.initialized = true;
  }
  async loadForCaptcha(
    url: string,
    imageXpath: string,
    inputXpath?: string,
    navigation?: CaptchaNavigation,
  ) {
    this.pageUrl = url;
    await this.ensureInitialized();
    if (this.disposed || !this.controller) return;
    this.imageOff?.();
    this.imageOff = this.controller.image(data => {
      if (!this.disposed) for (const listener of this.images) listener(data);
    });
    if (navigation)
      await this.controller.loadPage(url, imageXpath, inputXpath, navigation);
    else await this.controller.loadPage(url, imageXpath, inputXpath);
  }
  async submitCaptcha(
    code: string,
    inputXpath: string,
    buttonXpath: string,
    verification: Verification,
  ) {
    if (!this.controller) return;
    this.listen(verification);
    await this.controller.submitCaptchaInteract(code, inputXpath, buttonXpath);
  }
  async loadForButtonClick(
    url: string,
    buttonXpath: string,
    verification: Verification,
    navigation?: CaptchaNavigation,
  ) {
    this.pageUrl = url;
    await this.ensureInitialized();
    if (this.disposed || !this.controller) return;
    this.listen(verification);
    if (navigation)
      await this.controller.loadPageForButtonClick(
        url,
        buttonXpath,
        navigation,
      );
    else await this.controller.loadPageForButtonClick(url, buttonXpath);
  }
  async loadForCustomScript(
    url: string,
    script: string,
    verification: Verification,
    navigation?: CaptchaNavigation,
  ) {
    this.pageUrl = url;
    await this.ensureInitialized();
    if (this.disposed || !this.controller) return;
    this.listen(verification);
    if (navigation)
      await this.controller.loadPageForCustomScript(url, script, navigation);
    else await this.controller.loadPageForCustomScript(url, script);
  }
  async cancelAndSave(name: string) {
    this.claim();
    this.goneOff?.();
    this.goneOff = undefined;
    const controller = this.controller;
    if (!controller || !this.pageUrl) return;
    await this.finalization.run(() =>
      this.saveAndUnload(controller, name, false),
    );
  }
  private async saveAndUnload(
    controller: SourceCaptchaController,
    name: string,
    harvest = true,
  ) {
    let html = '';
    try {
      if (harvest) html = await this.waitForHtml(controller);
      const cookie = await controller.getCookieString(this.pageUrl);
      const agent = await controller.getUserAgent();
      if (cookie !== '')
        await this.environment.saveCookies(name, this.pageUrl, cookie, agent);
      await controller.unloadPage();
    } catch (error) {
      // Source makes finalization non-throwing, retaining already harvested HTML.
      this.environment.log?.(`Finalize failed: ${String(error)}`);
    }
    return html;
  }
  private async waitForHtml(controller: SourceCaptchaController) {
    for (let attempt = 0; attempt < 10; attempt++) {
      if (this.disposed) return '';
      const html = await controller.getPageHtml();
      if (sourceTrim(html) !== '') return html;
      await new Promise<void>(resolve => setTimeout(resolve, 300));
    }
    return '';
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.imageOff?.();
    this.goneOff?.();
    this.logOff?.();
    this.images.clear();
    this.controller?.dispose();
    this.controller = undefined;
    this.initialized = false;
  }
}
