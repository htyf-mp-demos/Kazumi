import { sourceColoredParagraph } from '@/utils/source-colored-paragraph';
it('paints Source-encoded paragraph colors on actual CanvasKit with unchanged geometry', async () => {
  const C = await require('canvaskit-wasm')({
    locateFile: (p: string) =>
      require('node:path').resolve('node_modules/canvaskit-wasm/bin', p),
  });
  const provider = C.TypefaceFontProvider.Make(),
    font = require('node:fs').readFileSync('assets/fonts/MiSans-Regular.ttf');
  provider.registerFont(font, 'SourceMi');
  const refs =
    require('../test-support/source-text-color142/results.json').filter(
      (r: any) => ['explicit-0', 'explicit-1'].includes(r.id),
    );
  const style = {
    textStyle: {
      fontFamilies: ['SourceMi'],
      fontSize: 14,
      fontStyle: { weight: 500 },
      heightMultiplier: 1.43,
      letterSpacing: 0.1,
      halfLeading: true,
    },
  };
  // Explicit native float bridge adapter, verified separately by the real C++
  // conversion probe. CanvasKit shaping/raster executes here; no phone JSI.
  const factory: any = {
    Make: (s: any, f: any) => {
      const input = new Float32Array(
        [...s.textStyle.color].map(
          (v: any) => Math.trunc(Math.fround(v * 255)) / 255,
        ),
      );
      const b = C.ParagraphBuilder.MakeFromFontProvider(
        new C.ParagraphStyle({
          ...s,
          textStyle: { ...s.textStyle, color: input },
        }),
        f,
      );
      const wrapper = {
        addText: (t: string) => {
          b.addText(t);
          return wrapper;
        },
        build: () => b.build(),
        dispose: () => b.delete(),
      };
      return wrapper;
    },
  };
  for (const ref of refs) {
    const target: any = sourceColoredParagraph(
        factory,
        provider,
        '安装',
        style,
        100,
        ref.rgba,
      ),
      b = C.ParagraphBuilder.MakeFromFontProvider(
        new C.ParagraphStyle({
          ...style,
          textStyle: {
            ...style.textStyle,
            color: new Float32Array(ref.rgbaBytes.map((n: number) => n / 255)),
          },
        }),
        provider,
      );
    b.addText('安装');
    const source = b.build();
    b.delete();
    source.layout(100);
    expect(target.getHeight()).toBe(source.getHeight());
    expect(target.getMaxIntrinsicWidth()).toBe(source.getMaxIntrinsicWidth());
    const render = (p: any) => {
      const mem = C.Malloc(Float32Array, 120 * 40 * 4),
        surface = C.MakeRasterDirectSurface(
          {
            width: 120,
            height: 40,
            colorType: C.ColorType.RGBA_F32,
            alphaType: C.AlphaType.Premul,
            colorSpace: C.ColorSpace.SRGB,
          },
          mem,
          120 * 16,
        );
      surface.getCanvas().clear(C.TRANSPARENT);
      surface.getCanvas().drawParagraph(p, 0, 0);
      surface.flush();
      const data = mem.toTypedArray().slice();
      surface.delete();
      C.Free(mem);
      return data;
    };
    const a = render(source),
      t = render(target);
    expect([...t]).toEqual([...a]);
    expect(t.some((v: number, i: number) => i % 4 === 3 && v > 0)).toBe(true);
    target.delete();
    source.delete();
  }
  provider.delete();
});
