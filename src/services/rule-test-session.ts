import { sourceTrim } from '@/utils/source-string';
import { log } from '@/services/logger';
import { useEffect, useRef, useState } from 'react';
import type { PluginRule } from '@/collector/models/plugin-rule';
import type { RuleEngine } from '@/collector/engine/rule-engine';

/** Flutter 三阶段规则测试。重置/停止/退出取消当前运行；迟到响应不得覆盖下一次结果。 */
export function useRuleTestSession(
  rule: PluginRule,
  getEngine: () => RuleEngine,
) {
  const [keyword, setKeywordValue] = useState('');
  const [busy, setBusy] = useState(false),
    [hasRun, setHasRun] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState<Awaited<
    ReturnType<RuleEngine['traceSearch']>
  > | null>(null);
  const [roads, setRoads] = useState<Awaited<
    ReturnType<RuleEngine['traceRoads']>
  > | null>(null);
  const [fragment, setFragment] = useState<number | null>(null);
  const run = useRef(0),
    active = useRef<AbortController | null>(null);
  const needChapter = Boolean(rule.scriptSource) || rule.chapterMode === 'api' || Boolean(rule.chapterRoads);
  const reset = () => {
    run.current++;
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setHasRun(false);
    setError('');
    setSearch(null);
    setRoads(null);
    setFragment(null);
  };
  useEffect(
    () => () => {
      run.current++;
      active.current?.abort();
      active.current = null;
    },
    [],
  );
  const start = async () => {
    if (active.current) return;
    if (!sourceTrim(keyword)) {
      setError('请输入一个番剧名称作为测试关键词。');
      return;
    }
    reset();
    const id = run.current,
      control = new AbortController();
    active.current = control;
    setBusy(true);
    setHasRun(true);
    try {
      const engine = getEngine();
      const first = await engine.traceSearch(
        rule,
        sourceTrim(keyword),
        control.signal,
      );
      if (run.current !== id) return;
      setSearch(first);
      const url = first.response.data[0]?.src;
      if (url && needChapter) {
        const next = await engine.traceRoads(rule, url, control.signal);
        if (run.current !== id) return;
        setRoads(next);
      }
    } catch (reason) {
      if (run.current === id) {
        log(`PluginTest: test failed | ${String(reason)}`, 'error');
        setError(String(reason));
      }
    } finally {
      if (run.current === id) {
        active.current = null;
        setBusy(false);
      }
    }
  };
  return {
    keyword,
    busy,
    hasRun,
    error,
    search,
    roads,
    fragment,
    needChapter,
    setKeyword: (value: string) => {
      setKeywordValue(value);
      setError('');
    },
    toggleFragment: (index: number) =>
      setFragment(value => (value === index ? null : index)),
    reset,
    start,
  };
}
