import { useEffect, useState } from 'react';
import { api, errorText } from '../api/client';
import { CurrentShift } from '../api/types';
const SHIFT_CHANGED = 'mystore:shift-changed';

/** Tell every mounted shift view (e.g. the sidebar card) to reload. */
export function notifyShiftChanged() {
  if (typeof window !== 'undefined')
    window.dispatchEvent(new Event(SHIFT_CHANGED));
}

export function useCurrentShift(
  shopId: string,
  trigger = '',
  ownerView = false,
) {
  const [current, setCurrent] = useState<CurrentShift>(null),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    const reload = () => setRevision((n) => n + 1);
    window.addEventListener(SHIFT_CHANGED, reload);
    return () => window.removeEventListener(SHIFT_CHANGED, reload);
  }, []);
  useEffect(() => {
    let active = true;
    setLoading(true);
    api<CurrentShift>(
      `/shops/${shopId}/pos/shifts/${ownerView ? 'active' : 'current'}`,
    )
      .then((r) => {
        if (active) {
          setCurrent(r);
          setError('');
        }
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shopId, trigger, ownerView, revision]);
  return { current, loading, error };
}
