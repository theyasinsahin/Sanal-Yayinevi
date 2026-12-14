import { useSyncExternalStore } from 'react';

// Tarayıcı medya sorgusunu izler. matchMedia olmayan ortamlarda (SSR, jsdom) `fallback` döner.
export function useMediaQuery(query, fallback = false) {
  const supported = typeof window !== 'undefined' && typeof window.matchMedia === 'function';
  return useSyncExternalStore(
    onChange => {
      if (!supported) return () => {};
      const list = window.matchMedia(query);
      list.addEventListener?.('change', onChange);
      return () => list.removeEventListener?.('change', onChange);
    },
    () => (supported ? window.matchMedia(query).matches : fallback),
    () => fallback,
  );
}

export default useMediaQuery;
