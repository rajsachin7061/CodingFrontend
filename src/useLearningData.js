import { useCallback, useEffect, useState } from "react";
import { readProgress, SessionChanged, watchProgress } from "./progressSync";

export function useLearningData(path, account, published, contestKey) {
  const [state, setState] = useState({});
  const [retry, setRetry] = useState(0);
  useEffect(() => !path ? undefined : watchProgress(async signal => {
    try {
      const data = await readProgress(path, account, signal);
      if (!signal.aborted) setState({ data, account, path });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof SessionChanged) setState({ account, path, sessionError: error.message });
      else setState(previous => previous.account === account && previous.path === path
        ? { ...previous, error: true } : { account, path, error: true });
    }
  }), [path, account, retry, published, contestKey]);
  const current = state.account === account && state.path === path ? state : {};
  const refresh = useCallback(() => setRetry(value => value + 1), []);
  return [current, refresh];
}
