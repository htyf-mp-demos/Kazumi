import {
  launchSourceExternalPlayback,
  SourceExternalPlatformError,
} from '@/services/source-external-playback';
type Case = {
  id: string;
  os: string;
  url: string;
  referer: string;
  outcome: string;
  nativeResult: unknown;
};
const cases: Case[] = require('../test-support/source-external165/cases.json'),
  results: {
    id: string;
    result: unknown;
  }[] = require('../test-support/source-external165/results.json');
test.each(cases)(
  '$id matches complete actual original launcher/channel wrappers',
  async c => {
    const calls: unknown[] = [],
      toasts: string[] = [],
      reads: string[] = [];
    let threw = false;
    try {
      await launchSourceExternalPlayback({
        os: c.os,
        videoUrl: () => {
          reads.push('url');
          return c.url;
        },
        referer: () => {
          reads.push('referer');
          return c.referer;
        },
        toast: message => toasts.push(message),
        invoke: async (method, args) => {
          calls.push({ method, args });
          if (c.outcome === 'platform')
            throw new SourceExternalPlatformError('fixture');
          if (c.outcome === 'other') throw new Error('fixture');
          return c.nativeResult;
        },
      });
    } catch {
      threw = true;
    }
    expect({ calls, toasts, reads, threw }).toEqual(
      results.find(v => v.id === c.id)?.result,
    );
  },
);
