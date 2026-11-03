import { Platform } from 'react-native';
import SDK from '@htyf-mp/js-sdk';
import { log } from '@/services/logger';
jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: { client: { triggerHaptic: jest.fn() }, triggerHaptic: jest.fn() },
}));
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const mockPlatform = Platform as unknown as { OS: string };
beforeEach(() => jest.clearAllMocks());
function run(platform: string, kind: 'tap' | 'longPress') {
  mockPlatform.OS = platform;
  jest.isolateModules(() => {
    require('../src/services/source-tooltip-feedback').sourceTooltipFeedback(
      kind,
    );
  });
}
test('iOS longpress uses the public heavy-impact channel and records the still-missing system click', () => {
  run('ios', 'longPress');
  expect(SDK.triggerHaptic).toHaveBeenCalledWith('impactHeavy');
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining('iOS system click'),
    'warning',
  );
});
test('iOS tap adds no unsupported sound or haptic', () => {
  run('ios', 'tap');
  expect(SDK.triggerHaptic).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});
test('Android standard longpress is not replaced with an arbitrary impact/pattern', () => {
  run('android', 'longPress');
  expect(SDK.triggerHaptic).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining('Android standard longpress vibration'),
    'warning',
  );
});
test('Android system click remains an explicit missing channel', () => {
  run('android', 'tap');
  expect(SDK.triggerHaptic).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining('Android system click'),
    'warning',
  );
});
test('an absent host heavy-impact capability is not reported as supplied', () => {
  const sdk = SDK as unknown as { client: unknown };
  const previous = sdk.client;
  sdk.client = undefined;
  try {
    run('ios', 'longPress');
    expect(SDK.triggerHaptic).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('iOS heavy-impact channel'),
      'warning',
    );
  } finally {
    sdk.client = previous;
  }
});
