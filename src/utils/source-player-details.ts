import { sourceTrim } from './source-string';

/** Complete original _LogEntry.parse; raw data remains the clipboard payload. */
export function parseSourcePlayerLog(raw: string) {
  const match = /^PlayerLog\(prefix: (.*?), level: (.*?), text: (.*)\)$/s.exec(
    raw,
  );
  const level = match ? sourceTrim(match[2]) : '';
  return {
    raw,
    level,
    prefix: match ? sourceTrim(match[1]) : '',
    message: match ? sourceTrim(match[3]) : raw,
    isProblem: level === 'fatal' || level === 'error' || level === 'warn',
  };
}
/** Invoked after content layout, matching Source's post-frame callback. */
export class SourcePlayerLogFollow {
  initial = false;
  last = 0;
  afterFrame(
    count: number,
    mounted: boolean,
    clients: boolean,
    max: number,
    pixels: number,
  ): number | null {
    if (!mounted || !clients) return null;
    if (!this.initial) {
      this.initial = true;
      this.last = count;
      return max;
    }
    if (count !== this.last) {
      this.last = count;
      if (max - pixels < 120) return max;
    }
    return null;
  }
}

export type SourceResolverConsoleSnapshot = {
  visible: boolean;
  lines: readonly string[];
};
/** Page-owned FIFO, separate from the application log and the player log. */
export class SourceResolverConsole {
  private current = 0;
  private alive = true;
  private state: SourceResolverConsoleSnapshot = { visible: false, lines: [] };
  private listeners = new Set<() => void>();
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  private publish(state: SourceResolverConsoleSnapshot) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }
  begin() {
    const owner = ++this.current;
    this.publish({ visible: false, lines: [] });
    return (line: string) => {
      if (!this.alive || owner !== this.current) return;
      const lines = [...this.state.lines, line];
      if (lines.length > 100) lines.shift();
      this.publish({ ...this.state, lines });
    };
  }
  toggle() {
    if (this.alive)
      this.publish({ ...this.state, visible: !this.state.visible });
  }
  dispose() {
    this.alive = false;
    ++this.current;
    this.listeners.clear();
  }
}
