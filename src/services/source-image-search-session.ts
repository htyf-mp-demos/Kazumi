import {
  imageSearchTrim,
  traceHttpUrl,
  type TraceResult,
} from '@/utils/source-image-search';
import {
  TRACE_MAX_IMAGE_BYTES,
  type TraceImage,
  type TraceResponse,
  type TraceSource,
} from '@/services/trace-search';
export type ImageSearchState = {
  useUrl: boolean;
  url: string;
  previewUrl: string;
  image: TraceImage | null;
  inputError: string | null;
  picking: boolean;
  searching: boolean;
  results: TraceResult[];
  error: string;
};
type Dependencies = {
  pick: () => Promise<TraceImage | null>;
  clipboard: () => Promise<string>;
  request: (source: TraceSource) => Promise<TraceResponse>;
  publish: (state: ImageSearchState) => void;
  focusUrl: () => void;
  blur: () => void;
  reveal: () => void;
};
/** Page-local Source image-search lifecycle: changing trimmed URL invalidates
 * results, preview debounce is500ms, picker cancellation preserves prior data,
 * busy guards source/paste/picker actions, and user scroll suppresses final reveal.
 * Dispose cancels preview and suppresses UI writes after the route unmounts. */
export class SourceImageSearchSession {
  private state: ImageSearchState = {
    useUrl: false,
    url: '',
    previewUrl: '',
    image: null,
    inputError: null,
    picking: false,
    searching: false,
    results: [],
    error: '',
  };
  private lastTrim = '';
  private live = true;
  private scrolled = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private dependencies: Dependencies) {}
  snapshot() {
    return { ...this.state, results: [...this.state.results] };
  }
  busy() {
    return this.state.searching || this.state.picking;
  }
  hasImage() {
    return this.state.useUrl
      ? traceHttpUrl(this.state.url) !== null
      : this.state.image !== null;
  }
  private publish() {
    if (this.live) this.dependencies.publish(this.snapshot());
  }
  private cancelPreview() {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
  }
  private reset() {
    this.state.searching = false;
    this.state.error = '';
    this.state.results = [];
    this.state.inputError = null;
  }
  changeUrl(value: string) {
    this.state.url = value;
    const trimmed = imageSearchTrim(value);
    if (trimmed === this.lastTrim) {
      this.publish();
      return;
    }
    this.lastTrim = trimmed;
    this.cancelPreview();
    this.reset();
    this.state.previewUrl = '';
    this.publish();
    if (traceHttpUrl(trimmed) !== null)
      this.timer = setTimeout(() => {
        this.timer = undefined;
        if (this.live) {
          this.state.previewUrl = trimmed;
          this.publish();
        }
      }, 500);
  }
  changeSource(useUrl: boolean) {
    if (this.busy() || useUrl === this.state.useUrl) return;
    this.cancelPreview();
    this.dependencies.blur();
    this.state.useUrl = useUrl;
    this.reset();
    this.state.previewUrl =
      traceHttpUrl(this.state.url) !== null
        ? imageSearchTrim(this.state.url)
        : '';
    this.publish();
  }
  async paste() {
    if (this.busy()) return;
    try {
      const text = imageSearchTrim(await this.dependencies.clipboard());
      if (!this.live || this.busy() || !this.state.useUrl) return;
      if (!text) this.state.inputError = '剪贴板里还没有图片链接';
      else {
        this.changeUrl(text);
        if (!this.hasImage())
          this.state.inputError = '请输入以 https:// 或 http:// 开头的图片链接';
      }
    } catch {
      if (this.live) this.state.inputError = '无法读取剪贴板，请手动粘贴链接';
    }
    this.publish();
  }
  async pick() {
    if (this.busy()) return;
    this.state.picking = true;
    this.state.inputError = null;
    this.publish();
    try {
      const image = await this.dependencies.pick();
      if (!this.live || !image) return;
      if (image.size > TRACE_MAX_IMAGE_BYTES)
        this.state.inputError = '图片超过 25 MB，请换一张较小的截图';
      else {
        this.reset();
        this.state.image = image;
      }
    } catch {
      if (this.live)
        this.state.inputError = '无法读取图片，请重新选择并检查相册权限';
    } finally {
      if (this.live) {
        this.state.picking = false;
        this.publish();
      }
    }
  }
  userScroll() {
    if (this.state.searching) this.scrolled = true;
  }
  async search() {
    if (this.busy()) return;
    if (!this.hasImage()) {
      this.state.inputError = '请输入有效的 HTTP 或 HTTPS 图片链接';
      this.publish();
      this.dependencies.focusUrl();
      return;
    }
    this.cancelPreview();
    this.dependencies.blur();
    this.state.inputError = null;
    this.scrolled = false;
    const source: TraceSource = this.state.useUrl
      ? { kind: 'url', url: imageSearchTrim(this.state.url) }
      : { kind: 'file', image: this.state.image! };
    if (source.kind === 'url') this.state.previewUrl = source.url;
    this.state.searching = true;
    this.state.results = [];
    this.state.error = '';
    this.publish();
    this.dependencies.reveal();
    try {
      const result = await this.dependencies.request(source);
      if (!this.live) return;
      this.state.results = result.results;
      this.state.error =
        result.error || (result.results.length ? '' : '未找到匹配结果');
    } catch {
      if (this.live)
        this.state.error =
          source.kind === 'url'
            ? '图片搜索失败，请检查图片地址或稍后重试'
            : '图片搜索失败，请稍后重试';
    } finally {
      if (this.live) {
        this.state.searching = false;
        this.publish();
        if (!this.scrolled) this.dependencies.reveal();
      }
    }
  }
  dispose() {
    this.live = false;
    this.cancelPreview();
  }
}
