import { useEffect, useRef } from 'react';
import { fetchFilterSidebarData } from '../api';

/** Load registered sidebar field names for one category. Failed requests leave the allowlist unset. */
export function useRegisteredFilterFields(
  catId: string,
  onNames: (names: Set<string>) => void
): void {
  const onNamesRef = useRef(onNames);
  onNamesRef.current = onNames;

  useEffect(() => {
    let cancelled = false;
    fetchFilterSidebarData(catId)
      .then((res) => {
        if (cancelled || !res || !Array.isArray(res.data)) return;
        const names = new Set<string>();
        for (const field of res.data) {
          const name = field?.field_name;
          if (typeof name === 'string' && name.trim()) names.add(name);
        }
        onNamesRef.current(names);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [catId]);
}
