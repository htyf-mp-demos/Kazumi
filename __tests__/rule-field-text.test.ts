import { measureRuleFieldText } from '@/services/source-rule-field-text';
const mockLayout = jest.fn(),
  mockDispose = jest.fn(),
  mockBuilderDispose = jest.fn();
let mockAvailable = true,
  mockLineMetrics = true,
  mockDisposal = true;
jest.mock('@/services/flutter-font', () => ({
  getFlutterFont: () => (mockAvailable ? {} : undefined),
  FLUTTER_FONT_FAMILY: 'FixtureFont',
}));
jest.mock('@shopify/react-native-skia', () => ({
  Skia: {
    ParagraphBuilder: {
      Make: () => ({
        addText: () => ({
          build: () => ({
            layout: mockLayout,
            getHeight: () => 24,
            getMaxIntrinsicWidth: () => 80,
            getLongestLine: () => 82,
            ...(mockLineMetrics
              ? { getLineMetrics: () => [{ baseline: 18 }] }
              : {}),
            ...(mockDisposal ? { dispose: mockDispose } : {}),
          }),
        }),
        ...(mockDisposal ? { dispose: mockBuilderDispose } : {}),
      }),
    },
  },
}));
beforeEach(() => {
  mockAvailable = true;
  mockLineMetrics = true;
  mockDisposal = true;
  jest.clearAllMocks();
});
it('returns shaped baseline and fractional paragraph measurements and releases nonpainted native objects', () => {
  expect(measureRuleFieldText('rule', 213, 16, 1.5, 0.5)).toEqual({
    height: 24,
    baseline: 18,
    width: 82,
  });
  expect(mockLayout).toHaveBeenCalledWith(213);
  expect(mockDispose).toHaveBeenCalledTimes(1);
  expect(mockBuilderDispose).toHaveBeenCalledTimes(1);
});
it('keeps optional host metric/disposal capabilities and unavailable provider behind the declared fallback', () => {
  mockLineMetrics = false;
  mockDisposal = false;
  expect(measureRuleFieldText('rule', 213, 16, 1.5, 0.5)).toEqual({
    height: 24,
    baseline: undefined,
    width: 82,
  });
  mockAvailable = false;
  expect(measureRuleFieldText('rule', 213, 16, 1.5, 0.5)).toBeUndefined();
  expect(mockLayout).toHaveBeenCalledTimes(1);
});
