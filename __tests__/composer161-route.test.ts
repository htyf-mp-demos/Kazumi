import { sourcePlayerRouteCurrent } from '@/utils/source-player-route';
const player = { key: 'player', name: 'Player' },
  dialog = { key: 'sheet', name: 'KazumiDialog', params: { dialogId: 1 } };
test('underlying player becomes current when its modal pops before reverse paint completes', () => {
  expect(
    sourcePlayerRouteCurrent({ routes: [player, dialog] }, 'player', [
      { id: 1, phase: 'completed' },
    ]),
  ).toBe(false);
  expect(
    sourcePlayerRouteCurrent({ routes: [player, dialog] }, 'player', [
      { id: 1, phase: 'reverse' },
    ]),
  ).toBe(true);
});
test('other pages and active covering dialogs never grant edit-resume ownership', () => {
  expect(
    sourcePlayerRouteCurrent(
      { routes: [player, { key: 'other', name: 'ImagePreview' }] },
      'player',
      [],
    ),
  ).toBe(false);
  expect(
    sourcePlayerRouteCurrent(
      {
        routes: [
          player,
          dialog,
          { key: 'new', name: 'KazumiDialog', params: { dialogId: 2 } },
        ],
      },
      'player',
      [
        { id: 1, phase: 'reverse' },
        { id: 2, phase: 'completed' },
      ],
    ),
  ).toBe(false);
  expect(
    sourcePlayerRouteCurrent({ routes: [player, dialog] }, 'player', []),
  ).toBe(false);
});
