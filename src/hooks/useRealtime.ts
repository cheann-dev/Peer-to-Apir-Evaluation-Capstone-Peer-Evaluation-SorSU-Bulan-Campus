import { useCallback, useEffect, useState } from 'react';
import type { Unsubscribe } from 'firebase/firestore';
import { friendlyError } from '../services/authService';

export interface RealtimeState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  lastUpdated: Date | null;
  reload: () => void;
  applyData: (value: T) => void;
}

/**
 * Subscribes to a real-time Firestore listener (or returns immediately when `subscribe` returns null)
 * and keeps loading, error, and live data state synchronized.
 */
export function useRealtime<T>(
  subscribe: ((onData: (value: T) => void, onError: (err: unknown) => void) => Unsubscribe | null),
  deps: unknown[],
  emptyValue: T | null = null,
): RealtimeState<T> {
  const [data, setData] = useState<T | null>(emptyValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const unsub = subscribe(
      (val) => {
        if (!active) return;
        setData(val);
        setLoading(false);
        setError(null);
        setLastUpdated(new Date());
      },
      (err) => {
        if (!active) return;
        setError(friendlyError(err));
        setLoading(false);
      },
    );

    if (!unsub) {
      setData(emptyValue);
      setLoading(false);
    }

    return () => {
      active = false;
      if (unsub) unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const applyData = useCallback((value: T) => {
    setData(value);
    setLoading(false);
    setError(null);
    setLastUpdated(new Date());
  }, []);

  return { data, loading, error, lastUpdated, reload, applyData };
}
