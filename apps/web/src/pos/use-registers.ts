import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Register } from '../api/types';

/** Registers of the shop. An empty list means they are not known (yet). */
export function useRegisters(shopId: string | undefined, trigger = '') {
  const [registers, setRegisters] = useState<Register[]>([]);
  useEffect(() => {
    if (!shopId) return;
    let active = true;
    api<Register[]>(`/shops/${shopId}/pos/registers`)
      .then((list) => {
        if (active && Array.isArray(list)) setRegisters(list);
      })
      .catch(() => {
        /* The server still picks a free register when none is chosen. */
      });
    return () => {
      active = false;
    };
  }, [shopId, trigger]);
  return { registers, setRegisters };
}
