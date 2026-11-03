import { sourceTrim } from '@/utils/source-string';
export type SourceCaptchaImage = { uri: string; width: number; height: number };
export type SourceCaptchaImageState = {
  image: SourceCaptchaImage | null;
  imageError: string | null;
  inputError: string | null;
  value: string;
  submitting: boolean;
};
type Environment = {
  images: (listener: (data: string) => void) => () => void;
  reload: () => Promise<void>;
  submit: (code: string) => Promise<void>;
  decode: (data: string) => Promise<SourceCaptchaImage | null>;
  focus: () => void;
  unfocus: () => void;
};
/** _CaptchaDialogState's image revision/load timer/input/submission lifetime.
 * Decode is asynchronous like instantiateImageCodec; an older decode/load may
 * not overwrite a newer reload. Successful submit stays busy until its owner
 * closes the verification task; only a submission error re-enables it. */
export class SourceCaptchaImageController {
  private state: SourceCaptchaImageState = {
    image: null,
    imageError: null,
    inputError: null,
    value: '',
    submitting: false,
  };
  private listeners = new Set<() => void>();
  private disposed = false;
  private revision = 0;
  private timer?: ReturnType<typeof setTimeout>;
  private off?: () => void;
  constructor(private environment: Environment) {}
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(partial: Partial<SourceCaptchaImageState>) {
    if (this.disposed) return;
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) listener();
  }
  mount() {
    this.off = this.environment.images(data => {
      void this.receive(data);
    });
    void this.reload();
  }
  private async receive(data: string) {
    if (this.disposed || data == null || this.state.submitting) return;
    const revision = ++this.revision;
    let image: SourceCaptchaImage | null;
    try {
      image = await this.environment.decode(data);
    } catch {
      image = null;
    }
    if (this.disposed || revision !== this.revision) return;
    clearTimeout(this.timer);
    this.update({ image, imageError: image ? null : '验证码图片无法显示' });
  }
  async reload() {
    if (this.disposed || this.state.submitting) return;
    const revision = ++this.revision;
    clearTimeout(this.timer);
    this.update({ image: null, imageError: null, inputError: null, value: '' });
    this.timer = setTimeout(() => {
      if (!this.disposed && this.state.image === null)
        this.update({ imageError: '暂时没有获取到验证码' });
    }, 15000);
    try {
      await this.environment.reload();
    } catch {
      if (this.disposed || revision !== this.revision) return;
      clearTimeout(this.timer);
      this.update({ imageError: '验证码加载失败' });
    }
  }
  change = (value: string) => this.update({ value, inputError: null });
  submit = async () => {
    if (this.disposed || this.state.submitting || this.state.image === null)
      return;
    const code = sourceTrim(this.state.value);
    if (!code) {
      this.update({ inputError: '请输入图片中的字符' });
      this.environment.focus();
      return;
    }
    this.environment.unfocus();
    this.update({ submitting: true });
    try {
      await this.environment.submit(code);
    } catch {
      if (!this.disposed)
        this.update({ submitting: false, inputError: '未能提交，请重试' });
    }
  };
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
    this.off?.();
    this.listeners.clear();
  }
}
