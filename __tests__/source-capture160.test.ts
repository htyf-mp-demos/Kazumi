import { saveSourcePlayerScreenshot } from '@/services/source-player-screenshot';
type Case = {
  id: string;
  capture?: 'null' | 'empty' | 'error';
  save?: 'error' | 'false';
  message?: string;
  unmount?: 'capture' | 'save';
  disabled?: boolean;
  reduced?: boolean;
  mounted?: boolean;
};
const cases: Case[] = require('../test-support/source-panel160/capture-cases.json');
const reference: {
  id: string;
  events: unknown[];
  mounted: boolean;
}[] = require('../test-support/source-panel160/capture-results.json');
const sourceError = (message: string) => ({
  toString: () => `Bad state: ${message}`,
});
test.each(cases)(
  'matches original mobile PNG/gallery action sequence: $id',
  async c => {
    const events: string[] = [];
    let current = c.mounted ?? true;
    await saveSourcePlayerScreenshot({
      isCurrent: () => current,
      feedback: () => {
        if (!c.disabled && !c.reduced) events.push('feedback:0');
      },
      capture: async () => {
        events.push('capture');
        if (c.unmount === 'capture') current = false;
        if (c.capture === 'error') throw sourceError('capture');
        return c.capture === 'null' || c.capture === 'empty'
          ? null
          : 'file:///owned/frame.png';
      },
      save: async () => {
        events.push('save');
        if (c.unmount === 'save') current = false;
        if (c.save === 'error') throw sourceError('save');
        return { isSuccess: c.save !== 'false', errorMessage: c.message };
      },
      toast: message => events.push(`toast:${message}`),
    });
    const expected = reference.find(r => r.id === c.id)!;
    expect(events).toEqual(expected.events.filter(e => typeof e === 'string'));
    expect(current).toBe(expected.mounted);
  },
);
