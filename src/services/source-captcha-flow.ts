import { createElement } from 'react';
import type { PluginRule } from '@/collector/models/plugin-rule';
import {
  sourceQueryComponent,
  sourceDioRequestBody,
  sourceDioRequestUrl,
} from '@/collector/http/source-dio-wire';
import { prepareXPathPost } from '@/collector/engine/search-stage';
import {
  SourceCaptchaVerificationService,
  type CaptchaNavigation,
} from '@/collector/captcha/source-captcha-service';
import {
  ApiRuleFormatError,
  buildPreparedApiTransport,
  prepareApiRuleRequest,
} from '@/collector/engine/api-stage';
import { SourceCaptchaWebViewController } from '@/collector/captcha/source-captcha-controller';
import { globalCookieStore } from '@/collector/http/cookie-store';
import { SourceDialogTaskController } from './source-dialog-task';
import { sourceDialogRoutes } from './source-dialog-routes';
import { showSourceMessage } from './source-toast';
import { log } from './logger';
import {
  SourceAutomatedVerifyDialog,
  SourceCaptchaDialog,
  SourceVerificationCompleteDialog,
} from '@/components/SourceCaptchaDialogs';
export type SourceCaptchaFlowOptions = {
  verified: (rule: PluginRule, html: string) => void;
  cancelled: (rule: PluginRule) => void;
  /** Explicit platform/service boundary for tests and future N10 host support. */
  service?: () => SourceCaptchaVerificationService;
};
/** Original _SourceCaptchaFlow owns a replaceable context-free root task.
 * Replacement/disposal skips user-cancel retry. The8second submission timeout
 * ends on onFinalizing, before HTML/cookie collection, and cleanup is awaited. */
export class SourceCaptchaFlow {
  private dialogs = new SourceDialogTaskController<never>({
    show: sourceDialogRoutes.show.bind(sourceDialogRoutes),
    loading: () => null,
    toast: showSourceMessage,
    cancellationError: error =>
      log(
        `Kazumi Dialog Error: Task cancellation failed: ${String(error)}`,
        'warning',
      ),
  });
  constructor(private options: SourceCaptchaFlowOptions) {}
  private service() {
    return (
      this.options.service?.() ??
      new SourceCaptchaVerificationService({
        controller: () => new SourceCaptchaWebViewController(),
        saveCookies: (name, url, cookie, userAgent) =>
          globalCookieStore.saveFromDocumentCookie(
            name,
            url,
            cookie,
            userAgent,
          ),
        log: message => log(`[CaptchaVerificationService] ${message}`, 'debug'),
      })
    );
  }
  start(rule: PluginRule, keyword: string) {
    return this.dialogs.run(
      async task => {
        let navigation: CaptchaNavigation | undefined;
        let searchUrl: string;
        if (rule.searchMode === 'api') {
          if (!rule.searchApiConfig)
            throw new ApiRuleFormatError('缺少 API 搜索配置');
          const prepared = prepareApiRuleRequest(rule.searchApiConfig.request, {
            keyword,
          });
          const transport = buildPreparedApiTransport(rule, prepared);
          searchUrl = transport.url;
          navigation = {
            method: transport.method === 'POST' ? 'POST' : 'GET',
            headers: transport.headers,
            body: transport.body,
          };
        } else {
          searchUrl = rule.searchURL.replaceAll('@keyword', () =>
            sourceQueryComponent(keyword),
          );
          if (rule.usePost) {
            const prepared = prepareXPathPost(searchUrl);
            searchUrl = sourceDioRequestUrl(prepared.url, {});
            const cookie = globalCookieStore.getCookieHeader(
              rule.name,
              searchUrl,
            );
            const agent = cookie
              ? globalCookieStore.getUserAgent(rule.name)
              : undefined;
            navigation = {
              method: 'POST',
              headers: {
                referer: `${rule.baseUrl}/`,
                'Content-Type': 'application/x-www-form-urlencoded',
                ...(cookie ? { Cookie: cookie } : {}),
                ...(agent ? { 'user-agent': agent } : {}),
              },
              body: sourceDioRequestBody(
                prepared.data,
                'application/x-www-form-urlencoded',
              ),
            };
          }
        }
        const service = this.service(),
          config = rule.antiCrawlerConfig;
        let verified!: (html: string) => void;
        const result = new Promise<string>(resolve => {
          verified = resolve;
        });
        let timeout: ReturnType<typeof setTimeout> | undefined,
          finalizing = false;
        const submit = async (code: string) => {
          await task.wait(
            service.submitCaptcha(
              code,
              config.captchaInput,
              config.captchaButton,
              {
                pluginName: rule.name,
                onVerified: verified,
                onFinalizing: () => {
                  finalizing = true;
                  clearTimeout(timeout);
                },
              },
            ),
          );
          if (!finalizing) {
            clearTimeout(timeout);
            timeout = setTimeout(() => task.cancel(), 8000);
          }
        };
        let html: string;
        try {
          html = await task.loading({
            barrierDismissible: true,
            onCancel: () => service.cancelAndSave(rule.name),
            builder: handle =>
              config.captchaType === 2 || config.captchaType === 3
                ? createElement(SourceAutomatedVerifyDialog, {
                    name: rule.name,
                    onClose: () => handle.dismiss(),
                  })
                : createElement(SourceCaptchaDialog, {
                    name: rule.name,
                    service,
                    submit,
                    reload: () =>
                      service.loadForCaptcha(
                        searchUrl,
                        config.captchaImage,
                        config.captchaInput,
                        navigation,
                      ),
                    onClose: () => handle.dismiss(),
                  }),
            action: async () => {
              if (config.captchaType === 3)
                await service.loadForCustomScript(
                  searchUrl,
                  config.captchaScript,
                  { pluginName: rule.name, onVerified: verified },
                  navigation,
                );
              else if (config.captchaType === 2)
                await service.loadForButtonClick(
                  searchUrl,
                  config.captchaButton,
                  { pluginName: rule.name, onVerified: verified },
                  navigation,
                );
              return result;
            },
          });
        } finally {
          clearTimeout(timeout);
          service.dispose();
        }
        this.options.verified(rule, html);
      },
      {
        onCancelled: () => this.options.cancelled(rule),
        errorMessage: '验证失败，请稍后重试',
      },
    );
  }
  showSuccess(name: string, onComplete: () => void) {
    return this.dialogs.run(async task => {
      await task.show<boolean>({
        clickMaskDismiss: false,
        builder: handle =>
          createElement(SourceVerificationCompleteDialog, {
            name,
            onComplete: () => handle.dismiss(true),
          }),
      });
      onComplete();
    });
  }
  dispose() {
    this.dialogs.dispose();
  }
}
