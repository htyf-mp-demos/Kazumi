import Renderer from 'react-test-renderer';
import { I18nManager, View } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { ScreenHeader } from '@/components/ScreenHeader';
import { CapsuleRow } from '@/components/CapsuleRow';

const portrait = { width: 402, height: 874, scale: 3, fontScale: 1 };
const landscape = { width: 874, height: 402, scale: 3, fontScale: 1 };
const portraitRect = {
  left: 300, top: 70, right: 385, bottom: 100,
  width: 85, height: 30, windowWidth: 402, windowHeight: 874,
};
const landscapeRect = {
  left: 770, top: 8, right: 855, bottom: 38,
  width: 85, height: 30, windowWidth: 874, windowHeight: 402,
};
let mockWindow = landscape;
let mockLeftInset = 0;
let mockRect = landscapeRect;
let mockOrientation: (() => void) | undefined;
const mockAsyncRect = jest.fn<Promise<typeof portraitRect>, []>();
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: mockLeftInset, right: 0 }),
}));
jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: {
    getMenuButtonBoundingClientRect: () => mockRect,
    getMenuButtonBoundingClientRectAsync: () => mockAsyncRect(),
    addOrientationListener: (listener: () => void) => {
      mockOrientation = listener;
      return () => { mockOrientation = undefined; };
    },
  },
}));

test.each([false, true])('a partially clipped left capsule reserves the left HUD edge, RTL %s', async rtl => {
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue(portrait);
  const previousDirection = I18nManager.isRTL;
  const leftCapsule = { ...portraitRect, left: -9, right: 76 };
  I18nManager.isRTL = rtl;
  mockRect = leftCapsule;
  mockAsyncRect.mockResolvedValue(leftCapsule);
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<CapsuleRow playerOrigin={{ x: 0, y: 62 }} />);
    });
    const edge = rtl ? 'paddingEnd' : 'paddingStart';
    expect(tree.root.findAll(node => node.props.style?.[edge] === 84)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    size.mockRestore();
    I18nManager.isRTL = previousDirection;
    mockRect = landscapeRect;
    mockAsyncRect.mockReset();
  }
});

test('portrait capsule layout ignores a late landscape response and refreshes a stale host snapshot', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  let tree!: Renderer.ReactTestRenderer;
  let resolveOld!: (rect: typeof portraitRect) => void;
  const portraitCapsule = portraitRect;
  mockAsyncRect.mockResolvedValue(landscapeRect);
  try {
    await Renderer.act(async () => { tree = Renderer.create(<CapsuleRow fullscreen />); });
    mockWindow = portrait;
    mockAsyncRect.mockResolvedValueOnce(landscapeRect);
    await Renderer.act(async () => tree.update(<CapsuleRow playerOrigin={{ x: 0, y: 62 }} />));

    mockAsyncRect.mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve; }));
    await Renderer.act(async () => mockOrientation?.());
    await Renderer.act(async () => {
      mockRect = portraitCapsule;
      mockAsyncRect.mockResolvedValue(portraitCapsule);
      jest.advanceTimersByTime(500);
    });
    await Renderer.act(async () => resolveOld(landscapeRect));

    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 110)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockWindow = landscape;
    mockRect = landscapeRect;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('rechecks the host after a portrait capsule arrives beyond the initial rotation frames', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  let tree!: Renderer.ReactTestRenderer;
  mockAsyncRect.mockResolvedValue(landscapeRect);
  try {
    await Renderer.act(async () => { tree = Renderer.create(<CapsuleRow fullscreen />); });
    mockWindow = portrait;
    await Renderer.act(async () => tree.update(<CapsuleRow playerOrigin={{ x: 0, y: 62 }} />));
    await Renderer.act(async () => jest.advanceTimersByTime(600));
    mockRect = portraitRect;
    await Renderer.act(async () => jest.advanceTimersByTime(300));
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 110)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockWindow = landscape;
    mockRect = landscapeRect;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('uses the settled portrait capsule even when the synchronous snapshot still fits the portrait window', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  let tree!: Renderer.ReactTestRenderer;
  let resolveFirstPortrait!: (rect: typeof portraitRect) => void;
  const stalePortrait = { ...portraitRect, top: 8, bottom: 38 };
  mockAsyncRect.mockResolvedValue(landscapeRect);
  try {
    await Renderer.act(async () => { tree = Renderer.create(<CapsuleRow fullscreen />); });
    mockWindow = portrait;
    mockRect = stalePortrait;
    mockAsyncRect.mockResolvedValue(portraitRect);
    mockAsyncRect.mockImplementationOnce(() => new Promise(resolve => {
      resolveFirstPortrait = resolve;
    }));
    await Renderer.act(async () => tree.update(<CapsuleRow playerOrigin={{ x: 0, y: 62 }} />));
    await Renderer.act(async () => jest.advanceTimersByTime(125));
    await Renderer.act(async () => resolveFirstPortrait(stalePortrait));
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 110)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockWindow = landscape;
    mockRect = landscapeRect;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('avoids a landscape capsule that extends into the right safe area', async () => {
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => landscape);
  let tree!: Renderer.ReactTestRenderer;
  mockRect = landscapeRect;
  mockAsyncRect.mockResolvedValue(landscapeRect);
  try {
    await Renderer.act(async () => { tree = Renderer.create(<CapsuleRow fullscreen />); });
    const row = tree.root.findAll(node =>
      jest.isMockFunction(node.instance?.measureInWindow) && node.props.collapsable === false,
    )[0];
    row.instance.measureInWindow.mockImplementation(
      (callback: (x: number, y: number, width: number) => void) => callback(0, 0, portrait.width),
    );
    await Renderer.act(async () => row.props.onLayout());
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 112)).not.toHaveLength(0);
    row.instance.measureInWindow.mockImplementation(
      (callback: (x: number, y: number, width: number) => void) => callback(62, 0, 750),
    );
    await Renderer.act(async () => row.props.onLayout());
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 50)).not.toHaveLength(0);
    row.instance.measureInWindow.mockImplementation(
      (callback: (x: number, y: number, width: number) => void) => callback(0, 0, portrait.width),
    );
    await Renderer.act(async () => row.props.onLayout());
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 50)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    size.mockRestore();
  }
});

test('a duplicate orientation event does not restore stale cached capsule coordinates', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  let tree!: Renderer.ReactTestRenderer;
  mockWindow = portrait;
  mockRect = portraitRect;
  mockAsyncRect.mockResolvedValue(portraitRect);
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<CapsuleRow playerOrigin={{ x: 0, y: 62 }} />);
    });
    mockRect = { ...portraitRect, top: 8, bottom: 38 };
    mockAsyncRect.mockImplementationOnce(() => new Promise(() => {}));
    await Renderer.act(async () => mockOrientation?.());
    expect(tree.root.findAll(node => node.props.style?.paddingEnd === 110)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockAsyncRect.mockReset();
    mockWindow = landscape;
    mockRect = landscapeRect;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('refreshes the player capsule at navigation transition end after rotation retries finish', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => portrait);
  let tree!: Renderer.ReactTestRenderer;
  let transitionEnd: (() => void) | undefined;
  const navigation = {
    addListener: (event: string, listener: () => void) => {
      if (event === 'transitionEnd') transitionEnd = listener;
      return () => { transitionEnd = undefined; };
    },
  } as unknown as React.ContextType<typeof NavigationContext>;
  mockRect = { ...portraitRect, top: 8, bottom: 38 };
  mockAsyncRect.mockResolvedValue(mockRect);
  const rowHasClearance = () => tree.root.findAll(node => node.props.style?.paddingEnd === 110).length > 0;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <NavigationContext.Provider value={navigation}>
          <CapsuleRow playerOrigin={{ x: 0, y: 62 }} />
        </NavigationContext.Provider>,
      );
    });
    await Renderer.act(async () => jest.advanceTimersByTime(1600));
    expect(rowHasClearance()).toBe(false);
    mockAsyncRect.mockResolvedValue(portraitRect);
    await Renderer.act(async () => transitionEnd?.());
    expect(rowHasClearance()).toBe(true);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockAsyncRect.mockReset();
    mockRect = landscapeRect;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test.each([
  { rtl: false, left: 300, right: 385, edge: 'paddingEnd', clearance: 94 },
  { rtl: false, left: -9, right: 76, edge: 'paddingStart', clearance: 80 },
  { rtl: true, left: -9, right: 76, edge: 'paddingEnd', clearance: 68 },
])('refreshes the details toolbar after rotation ($edge, RTL $rtl)', async ({
  rtl, left, right, edge, clearance,
}) => {
  jest.useFakeTimers();
  const previousDirection = I18nManager.isRTL;
  I18nManager.isRTL = rtl;
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  const settled = { ...portraitRect, left, right, top: 24, bottom: 54 };
  let tree!: Renderer.ReactTestRenderer;
  mockAsyncRect.mockResolvedValue(landscapeRect);
  const actions = <View />;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(<ScreenHeader title="Details" right={actions} showBack />);
    });
    const header = tree.root.findAll(node =>
      jest.isMockFunction(node.instance?.measureInWindow) &&
      node.props.style?.paddingStart === 16,
    )[0];
    let lateMeasurement!: (x: number, y: number, width: number) => void;
    header.instance.measureInWindow.mockImplementationOnce(
      (callback: typeof lateMeasurement) => { lateMeasurement = callback; },
    );
    await Renderer.act(async () => {
      header.props.onLayout({ nativeEvent: { layout: { width: landscape.width } } });
    });
    mockWindow = portrait;
    await Renderer.act(async () => {
      tree.update(<ScreenHeader title="Details" right={actions} showBack />);
    });
    await Renderer.act(async () => {
      const root = tree.root.findAll(node =>
        jest.isMockFunction(node.instance?.measureInWindow) &&
        node.props.style?.paddingStart === 16,
      )[0];
      root.instance.measureInWindow.mockImplementation(
        (callback: (x: number, y: number, width: number) => void) =>
          callback(0, 0, portrait.width),
      );
      root.props.onLayout({ nativeEvent: { layout: { width: portrait.width } } });
    });
    await Renderer.act(async () => jest.advanceTimersByTime(600));
    mockRect = settled;
    mockAsyncRect.mockResolvedValue(settled);
    await Renderer.act(async () => jest.advanceTimersByTime(300));
    expect(tree.root.findAll(node => node.props.style?.[edge] === clearance)).not.toHaveLength(0);
    await Renderer.act(async () => lateMeasurement(0, 0, landscape.width));
    expect(tree.root.findAll(node => node.props.style?.[edge] === clearance)).not.toHaveLength(0);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockAsyncRect.mockReset();
    mockWindow = landscape;
    mockRect = landscapeRect;
    I18nManager.isRTL = previousDirection;
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('returning to portrait reserves the previous capsule edge before native rotation settles', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  const portraitRow = () => <CapsuleRow playerOrigin={{ x: 0, y: 62 }} />;
  let tree!: Renderer.ReactTestRenderer;
  const reserved = (padding: number) =>
    tree.root.findAll(node => node.props.style?.paddingEnd === padding).length > 0;
  try {
    mockWindow = portrait;
    mockRect = portraitRect;
    mockAsyncRect.mockResolvedValue(portraitRect);
    await Renderer.act(async () => { tree = Renderer.create(portraitRow()); });
    expect(reserved(110)).toBe(true);
    // The host may publish portrait geometry for several landscape frames.
    await Renderer.act(async () => tree.update(<CapsuleRow fullscreen />));
    expect(reserved(110)).toBe(true);
    mockWindow = landscape;
    mockLeftInset = 62;
    await Renderer.act(async () => tree.update(<CapsuleRow fullscreen />));
    expect(reserved(172)).toBe(true);
    mockLeftInset = 0;
    await Renderer.act(async () => tree.update(<CapsuleRow fullscreen />));
    expect(reserved(110)).toBe(true);
    const row = tree.root.findAll(node =>
      jest.isMockFunction(node.instance?.measureInWindow) && node.props.collapsable === false,
    )[0];
    row.instance.measureInWindow.mockImplementation(
      (callback: (x: number, y: number, width: number) => void) => callback(62, 0, 750),
    );
    mockRect = landscapeRect;
    mockAsyncRect.mockResolvedValue(landscapeRect);
    await Renderer.act(async () => { mockOrientation?.(); });
    expect(reserved(110)).toBe(true);
    mockRect = { ...landscapeRect, left: 708, right: 793 };
    mockAsyncRect.mockResolvedValue(mockRect);
    await Renderer.act(async () => jest.advanceTimersByTime(32));
    expect(reserved(112)).toBe(true);
    await Renderer.act(async () => tree.update(portraitRow()));
    expect(reserved(110)).toBe(true);
    mockWindow = portrait;
    await Renderer.act(async () => tree.update(portraitRow()));
    expect(reserved(110)).toBe(true);
    mockRect = { ...portraitRect, top: 8, bottom: 38 };
    mockAsyncRect.mockResolvedValue(mockRect);
    await Renderer.act(async () => jest.advanceTimersByTime(32));
    expect(reserved(110)).toBe(true);
    mockAsyncRect.mockResolvedValue({ ...portraitRect, left: 296, right: 381 });
    await Renderer.act(async () => jest.advanceTimersByTime(100));
    expect(reserved(114)).toBe(true);
  } finally {
    mockLeftInset = 0;
    await Renderer.act(async () => tree?.unmount());
    mockWindow = landscape;
    mockRect = landscapeRect;
    mockAsyncRect.mockReset();
    size.mockRestore();
    jest.useRealTimers();
  }
});

test('a replacement error toolbar retains portrait clearance until late host geometry arrives', async () => {
  jest.useFakeTimers();
  const size = jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockImplementation(() => mockWindow);
  const edge = { current: null };
  const row = (key: string, fullscreen: boolean) => (
    <CapsuleRow key={key} portraitEdge={edge} fullscreen={fullscreen}
      playerOrigin={fullscreen ? undefined : { x: 0, y: 62 }} />
  );
  let tree!: Renderer.ReactTestRenderer;
  const reserved = (padding: number) =>
    tree.root.findAll(node => node.props.style?.paddingEnd === padding).length > 0;
  try {
    mockWindow = portrait;
    mockRect = portraitRect;
    mockAsyncRect.mockResolvedValue(mockRect);
    await Renderer.act(async () => { tree = Renderer.create(row('hud', false)); });
    expect(reserved(110)).toBe(true);
    mockWindow = landscape;
    mockRect = landscapeRect;
    mockAsyncRect.mockResolvedValue(mockRect);
    await Renderer.act(async () => tree.update(row('hud', true)));
    await Renderer.act(async () => tree.update(row('error', true)));
    mockWindow = portrait;
    mockRect = { ...portraitRect, top: 8, bottom: 38 };
    mockAsyncRect.mockResolvedValue(mockRect);
    await Renderer.act(async () => tree.update(row('error', false)));
    expect(reserved(110)).toBe(true);
    await Renderer.act(async () => jest.advanceTimersByTime(2050));
    expect(reserved(110)).toBe(true);
    mockAsyncRect.mockResolvedValue({ ...portraitRect, left: 296, right: 381 });
    await Renderer.act(async () => jest.advanceTimersByTime(600));
    expect(reserved(114)).toBe(true);
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockWindow = landscape;
    mockRect = landscapeRect;
    mockAsyncRect.mockReset();
    size.mockRestore();
    jest.useRealTimers();
  }
});
