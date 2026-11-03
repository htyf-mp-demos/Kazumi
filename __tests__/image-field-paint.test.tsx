import React from 'react';
import Renderer from 'react-test-renderer';
import { View as MockView } from 'react-native';
import {
  ImageFieldBorderPaint,
  ImageFieldLabelPaint,
  imageFieldSkiaPath,
} from '@/components/SourceImageFieldPaint';
import { sourceImageFieldBorder } from '@/utils/source-image-field';
import { Skia } from '@shopify/react-native-skia';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/services/flutter-font', () => ({
  getFlutterFont: () => ({}),
  FLUTTER_FONT_FAMILY: 'SourceTestFont',
}));
let mockBuilderDisposal = true;
const mockParagraphs: { dispose: jest.Mock }[] = [];
jest.mock('@shopify/react-native-skia', () => ({
  Canvas: (p: any) => <MockView {...p} />,
  Path: (p: any) => <MockView {...p} vectorStyle={p.style} style={undefined} />,
  Paragraph: (p: any) => <MockView {...p} />,
  Group: (p: any) => (
    <MockView {...p}>
      {p.layer}
      {p.children}
    </MockView>
  ),
  Paint: (p: any) => <MockView {...p} />,
  ColorMatrix: (p: any) => <MockView {...p} />,
  Skia: {
    Color: (v: string) => v,
    Path: { Make: () => ({ commands: [] }) },
    PathBuilder: {
      Make: () => {
        const commands: unknown[] = [];
        return {
          moveTo: (x: number, y: number) => commands.push(['move', x, y]),
          lineTo: (x: number, y: number) => commands.push(['line', x, y]),
          addArc: (rect: unknown, start: number, sweep: number) =>
            commands.push(['arc', rect, start, sweep]),
          addRRect: (rect: unknown) => commands.push(['rrect', rect]),
          detach: () => ({ commands }),
          dispose: jest.fn(),
        };
      },
    },
    ParagraphBuilder: {
      Make: (style: unknown) => {
        const result = { style, dispose: jest.fn() };
        mockParagraphs.push(result);
        return {
          addText: () => ({ build: () => result }),
          ...(mockBuilderDisposal ? { dispose: jest.fn() } : {}),
        };
      },
    },
  },
}));
let tree: Renderer.ReactTestRenderer | null = null;
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  tree = null;
  mockParagraphs.length = 0;
  mockBuilderDisposal = true;
});
test('Source arc commands are submitted as separate Skia contours and angles are converted once', () => {
  const vector = sourceImageFieldBorder(368, 56, 16, 1.5, 16, 49.5, 0.4);
  expect(vector[0]).toBe('path');
  const path: any = imageFieldSkiaPath(Skia, vector);
  if (vector[0] !== 'path') throw Error('expected gap');
  expect(path.commands).toEqual(
    vector[2].map(c =>
      c[0] === 'arc'
        ? [
            'arc',
            { x: c[1], y: c[2], width: c[3], height: c[4] },
            (c[5] * 180) / Math.PI,
            (c[6] * 180) / Math.PI,
          ]
        : c,
    ),
  );
});
test('border reads current UI-shared gap/stroke every frame, keeps Float32 color and suppresses an unmeasured negative rectangle', async () => {
  const progress = { value: 0 },
    gapExtent = { value: 49.5 },
    stroke = { value: 1 },
    color = { value: Float32Array.from([0.12345, 0.23456, 0.34567, 1]) };
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ImageFieldBorderPaint
        width={368}
        height={56}
        progress={progress as any}
        gapExtent={gapExtent as any}
        stroke={stroke as any}
        color={color as any}
      />,
    );
  });
  let node = tree!.root.findAll(n => n.type === MockView && n.props.path)[0];
  expect(node.props.path.value.commands[0]).toEqual([
    'rrect',
    { rect: { x: 0.5, y: 0.5, width: 367, height: 55 }, rx: 15.5, ry: 15.5 },
  ]);
  expect(node.props.color.value).toBe(color.value);
  progress.value = 0.5;
  stroke.value = 1.5;
  expect(node.props.path.value.commands[0][0]).toBe('arc');
  expect(node.props.strokeWidth.value).toBe(1.5);
  await Renderer.act(async () =>
    tree!.update(
      <ImageFieldBorderPaint
        width={0}
        height={56}
        progress={progress as any}
        gapExtent={gapExtent as any}
        stroke={stroke as any}
        color={color as any}
      />,
    ),
  );
  node = tree!.root.findAll(n => n.type === MockView && n.props.path)[0];
  expect(node.props.path.value.commands).toEqual([]);
});
test('fractional label widths survive native whole-point layout and stay live on the UI thread; color coverage and retained paragraphs remain valid across React commits', async () => {
  const width = { value: 82.5 },
    color = { value: Float32Array.from([0.12345, 0.23456, 0.34567, 0.8]) };
  const render = (size: number) => (
    <ImageFieldLabelPaint
      text="图片链接"
      width={width as any}
      height={size}
      fontSize={size}
      letterSpacing={0.5}
      color={color as any}
    />
  );
  await Renderer.act(async () => {
    tree = Renderer.create(render(16));
  });
  const paragraph = tree!.root.findAll(
    n => n.type === MockView && n.props.paragraph,
  )[0];
  expect(paragraph.props.width.value).toBe(83);
  expect(width.value).toBe(82.5);
  width.value = 60.4;
  expect(paragraph.props.width.value).toBe(61);
  expect(mockParagraphs).toHaveLength(1);
  const matrix = tree!.root.findAll(
    n => n.type === MockView && n.props.matrix,
  )[0].props.matrix;
  expect(matrix.value).toEqual([
    0,
    0,
    0,
    0,
    color.value[0],
    0,
    0,
    0,
    0,
    color.value[1],
    0,
    0,
    0,
    0,
    color.value[2],
    0,
    0,
    0,
    color.value[3],
    0,
  ]);
  await Renderer.act(async () => tree!.update(render(32)));
  expect(mockParagraphs[0].dispose).not.toHaveBeenCalled();
  expect(mockParagraphs).toHaveLength(2);
});

test('native paragraph builders without explicit disposal still render outlined labels', async () => {
  mockBuilderDisposal = false;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <ImageFieldLabelPaint
        text="服务器地址"
        width={{ value: 80 } as any}
        height={16}
        fontSize={16}
        letterSpacing={0.5}
        color={{ value: Float32Array.from([0, 0, 0, 1]) } as any}
      />,
    );
  });
  expect(mockParagraphs).toHaveLength(1);
  expect(
    tree!.root.findAll(n => n.type === MockView && n.props.paragraph),
  ).toHaveLength(1);
});
