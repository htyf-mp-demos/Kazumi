import { useCallback, useEffect, useRef, useState } from 'react';
import { log } from '@/services/logger';

type TaskFeedback = {
  onFeedback?: (message: string) => void;
  /** Source的规则导入/更新反馈属于控制器，页面移除后仍发送到根宿主。 */
  feedbackAfterUnmount?: boolean;
};
/** 页面状态仅在挂载时更新；反馈按每次操作发出，避免同文案/批处理丢失请求。 */
export function useTask(feedback: TaskFeedback = {}) {
  const feedbackRef = useRef(feedback);
  feedbackRef.current = feedback;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const mounted = useRef(true);
  const running = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback(
    async (action: () => Promise<string | void | null>) => {
      if (running.current) {
        return;
      }
      running.current = true;
      setBusy(true);
      setError('');
      setMessage('');
      try {
        const result = await action();
        // null is an explicitly cancelled picker/dialog, with no Source feedback.
        if (result === null) return;
        if (mounted.current) {
          setMessage(result || '操作完成');
        }
        if (mounted.current || feedbackRef.current.feedbackAfterUnmount)
          feedbackRef.current.onFeedback?.(result || '操作完成');
      } catch (e) {
        const text = e instanceof Error ? e.message : String(e);
        log(text, 'error');
        if (mounted.current) {
          setError(text);
        }
        if (mounted.current || feedbackRef.current.feedbackAfterUnmount)
          feedbackRef.current.onFeedback?.(text);
      } finally {
        running.current = false;
        if (mounted.current) {
          setBusy(false);
        }
      }
    },
    [],
  );
  return { busy, message, error, run };
}
