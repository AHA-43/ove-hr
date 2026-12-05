import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";

const listeners = new Set<() => void>();
/** Quietly reloads every mounted list (used after a background send finishes). */
export function refreshAll() {
  listeners.forEach((f) => f());
}

/**
 * Loads data when the screen gains focus and whenever `key` changes.
 * Exposes loading / error / pull-to-refresh state.
 */
export function useAsync<T>(fn: () => Promise<T>, key: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const fnRef = useRef(fn);
  const seq = useRef(0);
  useEffect(() => {
    fnRef.current = fn;
  });

  const run = useCallback(async (mode: "load" | "refresh" | "quiet") => {
    const id = ++seq.current; // ignore results from older, slower requests
    if (mode === "refresh") setRefreshing(true);
    if (mode === "load") setLoading(true);
    try {
      const v = await fnRef.current();
      if (id === seq.current) {
        setData(v);
        setError(null);
      }
    } catch (e) {
      if (id === seq.current) setError(e);
    } finally {
      if (id === seq.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const f = () => void run("quiet");
    listeners.add(f);
    return () => {
      listeners.delete(f);
    };
  }, [run]);

  const keyStr = JSON.stringify(key);
  const lastKey = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      // Full loading state on first load or when the period changes; silent refresh on refocus.
      run(lastKey.current === keyStr ? "quiet" : "load");
      lastKey.current = keyStr;
    }, [run, keyStr]),
  );

  return {
    data,
    error,
    loading,
    refreshing,
    refresh: () => run("refresh"),
    retry: () => run("load"),
  };
}
