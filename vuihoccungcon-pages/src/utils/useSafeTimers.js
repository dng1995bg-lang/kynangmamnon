import { useCallback, useEffect, useRef } from 'react';

/**
 * Hook đặt timer an toàn: tự hủy toàn bộ setTimeout khi component unmount,
 * tránh gọi nhầm onComplete/speak sau khi bé đã bấm Quay lại.
 */
export function useSafeTimers() {
  const timersRef = useRef(new Set());
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current.clear();
    };
  }, []);

  const schedule = useCallback((fn, ms) => {
    const id = setTimeout(() => {
      timersRef.current.delete(id);
      if (mountedRef.current) fn();
    }, ms);
    timersRef.current.add(id);
    return id;
  }, []);

  return { schedule, mountedRef };
}
