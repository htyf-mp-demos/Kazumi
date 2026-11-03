import cases from '../test-support/source-captcha/cases.json';
import results from '../test-support/source-captcha/results.json';
import {
  sourceCaptchaImageScript,
  sourceCaptchaButtonScript,
  sourceCaptchaCustomScript,
  sourceCaptchaSubmitScript,
} from '@/collector/captcha/source-captcha-scripts';
import {
  SourceCaptchaVerificationService,
  type SourceCaptchaController,
} from '@/collector/captcha/source-captcha-service';
const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(yes => {
    resolve = yes;
  });
  return { promise, resolve };
};
const pump = async () => {
  for (let i = 0; i < 80; i++) await Promise.resolve();
};
it.each(cases)('emits the exact actual Dart mobile script $id', c => {
  const row = c as any;
  const actual =
    c.kind === 'image'
      ? sourceCaptchaImageScript(row.xpath, row.input)
      : c.kind === 'button'
        ? sourceCaptchaButtonScript(row.xpath)
        : c.kind === 'custom'
          ? sourceCaptchaCustomScript(row.script)
          : sourceCaptchaSubmitScript(row.code, row.input, row.button);
  expect(actual).toBe(results.scripts.find(v => v.id === c.id)!.source);
});
const eventSet = <T>() => {
  const listeners = new Set<(v: T) => void>();
  return {
    on: (fn: (v: T) => void) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    emit: (v: T) => {
      for (const fn of [...listeners]) fn(v);
    },
  };
};
it.each(results.services)(
  'matches actual Dart service outcome/arbitration $name at explicit native ports',
  async expected => {
    jest.useFakeTimers();
    const ready = eventSet<boolean>(),
      gone = eventSet<void>(),
      events: string[] = [],
      outcomes: string[] = [],
      saves: any[] = [];
    const html = deferred<string>(),
      cookie = deferred<void>();
    let disposed = false,
      htmlIndex = 0;
    const name = expected.name;
    const controller: SourceCaptchaController = {
      initialized: ready.on,
      image: () => () => {},
      disappeared: gone.on,
      logs: () => () => {},
      init: async () => {
        ready.emit(true);
      },
      loadPage: async () => {},
      loadPageForButtonClick: async () => {},
      loadPageForCustomScript: async () => {},
      submitCaptchaInteract: async () => {
        events.push('submit');
      },
      getPageHtml: async () => {
        events.push('html');
        if (name === 'cancel-harvest' || name === 'dispose-harvest')
          return html.promise;
        if (name === 'wait-html') return htmlIndex++ === 0 ? '' : '<ready/>';
        return '<result/>';
      },
      getCookieString: async () => {
        events.push('cookies');
        if (name === 'cancel-cookie') await cookie.promise;
        return name === 'empty-cookie' ? '' : 'clearance=fixture';
      },
      getUserAgent: async () => {
        if (disposed) return '';
        events.push('ua');
        return 'SourceCaptchaFixture/134';
      },
      unloadPage: async () => {
        if (!disposed) events.push('unload');
      },
      dispose: () => {
        disposed = true;
      },
    };
    const service = new SourceCaptchaVerificationService({
      controller: () => controller,
      saveCookies: (plugin, url, value, agent) => {
        saves.push({ name: plugin, url, cookie: value, agent });
      },
    });
    try {
      await service.loadForCaptcha(
        'https://fixture.test/search',
        '//img',
        '//input',
      );
      await service.submitCaptcha('x', '//input', '//button', {
        pluginName: 'fixture',
        onFinalizing: () => outcomes.push('finalizing'),
        onVerified: value => outcomes.push(`verified:${value}`),
      });
      if (name === 'cancel-before-event') {
        await service.cancelAndSave('fixture');
        gone.emit();
        await pump();
      } else {
        gone.emit();
        await pump();
        if (name === 'cancel-harvest') {
          const cancelled = service.cancelAndSave('fixture');
          await pump();
          html.resolve('<ready/>');
          await cancelled;
          await pump();
        }
        if (name === 'dispose-harvest') {
          service.dispose();
          html.resolve('<late/>');
          await pump();
        }
        if (name === 'cancel-cookie') {
          const cancelled = service.cancelAndSave('fixture');
          await pump();
          cookie.resolve();
          await cancelled;
          await pump();
        }
        if (name === 'double-event') {
          gone.emit();
          await pump();
        }
        if (name === 'wait-html') {
          await jest.advanceTimersByTimeAsync(320);
          await pump();
        }
      }
      const relevant = new Set(['submit', 'html', 'cookies', 'ua', 'unload']);
      expect({ events, outcomes, saves }).toEqual({
        events: expected.events.filter(v => relevant.has(v)),
        outcomes: expected.outcomes,
        saves: expected.saves,
      });
    } finally {
      service.dispose();
      jest.useRealTimers();
    }
  },
);
