import { useCallback, useSyncExternalStore } from 'react';
import { columnsForWidth, maxColumns } from '../utils/catalogRows';

// Izgaranın o anki sütun sayısı. matchMedia olmayan ortamlarda (SSR, jsdom) en geniş düzen döner.
export function useGridColumns(config) {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  const subscribe = useCallback(onChange => {
    if (!supported) return () => {};
    const lists = config.steps.map(([min]) => window.matchMedia(`(min-width: ${min}px)`));
    lists.forEach(list => list.addEventListener?.('change', onChange));
    return () => lists.forEach(list => list.removeEventListener?.('change', onChange));
  }, [config, supported]);
  return useSyncExternalStore(
    subscribe,
    () => (supported ? columnsForWidth(config, query => window.matchMedia(query).matches) : maxColumns(config)),
    () => maxColumns(config),
  );
}

export default useGridColumns;
