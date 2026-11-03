import {
  SourceCaptchaImageController,
  type SourceCaptchaImage,
} from '@/collector/captcha/source-captcha-image';
const image: SourceCaptchaImage = {
  uri: 'data:image/png;base64,x',
  width: 100,
  height: 40,
};
const deferred = <T>() => {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => {
    resolve = a;
    reject = b;
  });
  return { promise, resolve, reject };
};
const pump = async () => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};
function setup() {
  let receive!: (value: string) => void;
  const reload = jest.fn(async () => {}),
    submit = jest.fn(async (_code: string) => {}),
    decode = jest.fn<Promise<SourceCaptchaImage | null>, [string]>(
      async () => image,
    ),
    focus = jest.fn(),
    unfocus = jest.fn(),
    off = jest.fn();
  const model = new SourceCaptchaImageController({
    images: fn => {
      receive = fn;
      return off;
    },
    reload,
    submit,
    decode,
    focus,
    unfocus,
  });
  model.mount();
  return {
    model,
    reload,
    submit,
    decode,
    focus,
    unfocus,
    off,
    receive: (value: string) => receive(value),
  };
}
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
it('shows the Source15second load timeout and clears it after a valid image', async () => {
  const t = setup();
  await jest.advanceTimersByTimeAsync(14999);
  expect(t.model.snapshot().imageError).toBeNull();
  await jest.advanceTimersByTimeAsync(1);
  expect(t.model.snapshot().imageError).toBe('暂时没有获取到验证码');
  t.receive('valid');
  await pump();
  expect(t.model.snapshot()).toMatchObject({ image, imageError: null });
  t.model.dispose();
});
it('distinguishes reload failure from image-codec failure and resets typed input on reload', async () => {
  const t = setup();
  t.reload.mockRejectedValueOnce(Error('load'));
  await t.model.reload();
  expect(t.model.snapshot().imageError).toBe('验证码加载失败');
  t.decode.mockResolvedValueOnce(null);
  t.receive('bad');
  await pump();
  expect(t.model.snapshot().imageError).toBe('验证码图片无法显示');
  t.model.change('abc');
  await t.model.reload();
  expect(t.model.snapshot()).toMatchObject({
    value: '',
    image: null,
    imageError: null,
    inputError: null,
  });
  t.model.dispose();
});
it('rejects an older decode and older reload error after a newer reload', async () => {
  const t = setup(),
    oldImage = deferred<SourceCaptchaImage | null>(),
    oldLoad = deferred<void>();
  t.decode.mockReturnValueOnce(oldImage.promise);
  t.receive('old');
  t.reload.mockReturnValueOnce(oldLoad.promise);
  void t.model.reload();
  await t.model.reload();
  t.receive('new');
  await pump();
  oldImage.resolve(null);
  oldLoad.reject(Error('stale'));
  await pump();
  expect(t.model.snapshot()).toMatchObject({ image, imageError: null });
  t.model.dispose();
});
it('requires an image and nonblank code, focuses input on empty submission, and clears errors on editing', async () => {
  const t = setup();
  await t.model.submit();
  expect(t.submit).not.toHaveBeenCalled();
  t.receive('valid');
  await pump();
  t.model.change(' \t');
  await t.model.submit();
  expect(t.model.snapshot().inputError).toBe('请输入图片中的字符');
  expect(t.focus).toHaveBeenCalledTimes(1);
  t.model.change('code');
  expect(t.model.snapshot().inputError).toBeNull();
  t.model.dispose();
});
it('trims Source code, stays busy after accepted submission, and ignores reload/image/duplicate submit while busy', async () => {
  const t = setup();
  t.receive('valid');
  await pump();
  t.model.change(' aB1 ');
  await t.model.submit();
  expect(t.unfocus).toHaveBeenCalledTimes(1);
  expect(t.submit).toHaveBeenCalledWith('aB1');
  expect(t.model.snapshot().submitting).toBe(true);
  await t.model.submit();
  await t.model.reload();
  t.receive('late');
  await pump();
  expect(t.submit).toHaveBeenCalledTimes(1);
  expect(t.reload).toHaveBeenCalledTimes(1);
  expect(t.decode).toHaveBeenCalledTimes(1);
  t.model.dispose();
});
it('allows retry after submission failure and consumes late load/decode outcomes after disposal', async () => {
  const t = setup();
  t.receive('valid');
  await pump();
  t.submit.mockRejectedValueOnce(Error('submit'));
  t.model.change('x');
  await t.model.submit();
  expect(t.model.snapshot()).toMatchObject({
    submitting: false,
    inputError: '未能提交，请重试',
  });
  const late = deferred<SourceCaptchaImage | null>();
  t.decode.mockReturnValueOnce(late.promise);
  t.receive('pending');
  const before = t.model.snapshot();
  t.model.dispose();
  late.resolve(null);
  await pump();
  expect(t.model.snapshot()).toBe(before);
  expect(t.off).toHaveBeenCalledTimes(1);
});
