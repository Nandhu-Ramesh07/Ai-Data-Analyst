import { useCallback, useEffect, useRef, useState } from "react";

import {
  connectModel,
  disconnectModel,
  getModelStatus,
  pullModel,
  type ModelState,
  type ModelStatus,
} from "../api/client";

export const BUSY_STATES: ModelState[] = ["connecting", "pulling", "loading"];

export interface ModelController {
  status: ModelStatus | null;
  /** false when the API itself (FastAPI) cannot be reached */
  apiOnline: boolean;
  busy: boolean;
  actionError: string | null;
  connect: (model?: string) => Promise<void>;
  pull: (model?: string) => Promise<void>;
  disconnect: () => Promise<void>;
  refresh: () => void;
}

/**
 * Polls the backend model status: fast while a connect / download / load is in
 * flight so progress feels live, slower once the model is settled.
 */
export function useModelStatus(onTransition?: (from: ModelState | null, to: ModelStatus) => void): ModelController {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [apiOnline, setApiOnline] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const previous = useRef<ModelState | null>(null);
  const transitionRef = useRef(onTransition);
  transitionRef.current = onTransition;

  const apply = useCallback((next: ModelStatus) => {
    setStatus(next);
    setApiOnline(true);
    if (previous.current !== next.state) {
      transitionRef.current?.(previous.current, next);
      previous.current = next.state;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;

    async function poll() {
      let delay = 5000;
      try {
        const next = await getModelStatus();
        if (cancelled) return;
        apply(next);
        if (BUSY_STATES.includes(next.state)) delay = 1000;
      } catch {
        if (cancelled) return;
        setApiOnline(false);
        delay = 3000;
      }
      timer = window.setTimeout(poll, delay);
    }

    poll();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [apply, tick]);

  const run = useCallback(
    async (action: () => Promise<ModelStatus>) => {
      setActionError(null);
      try {
        apply(await action());
        setTick((value) => value + 1); // restart polling at the fast cadence
      } catch (error) {
        setActionError((error as Error).message);
      }
    },
    [apply],
  );

  return {
    status,
    apiOnline,
    busy: status ? BUSY_STATES.includes(status.state) : false,
    actionError,
    connect: (model) => run(() => connectModel(model)),
    pull: (model) => run(() => pullModel(model)),
    disconnect: () => run(disconnectModel),
    refresh: () => setTick((value) => value + 1),
  };
}
