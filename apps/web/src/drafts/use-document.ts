import { useEffect, useRef, useState } from 'react';
import { api, ApiError, errorText } from '../api/client';
import {
  formatQuantity,
  isMeasured,
  parseUnitPrice,
  unitScale,
} from '../api/units';
import {
  Draft,
  DraftLine,
  DraftScope,
  clear,
  load,
  save,
  withDraftLock,
  storageKey,
} from './draft-store';
import { submitDocument } from './document-state';
import { queueSale } from '../offline/sales-queue';
import { isNetworkError, offlineByBarcode } from '../offline/snapshot';
import { Variant } from '../api/types';
import { createScanQueue } from '../scanner/scan-queue';
export function freshDraft(scope: DraftScope): Draft {
  return {
    version: 1,
    scope,
    revision: crypto.randomUUID(),
    lines: [],
    submission: null,
  };
}
/** Names the product the server could not take from stock, if it is in the document. */
export function stockErrorText(
  error: unknown,
  lines: DraftLine[],
): string | null {
  if (
    !(error instanceof ApiError) ||
    error.status !== 409 ||
    typeof error.details?.available !== 'number'
  )
    return null;
  const line = lines.find((l) => l.id === error.details.variantId);
  if (!line) return null;
  const available = Math.max(0, error.details.available);
  return `Не хватает товара «${line.name}»: в чеке ${formatQuantity(line.quantity, line.unit)}, на складе ${formatQuantity(available, line.unit)}${isMeasured(line.unit) ? '.' : ''} Уменьшите количество или проведите приёмку.`;
}
export function useDocument(scope: DraftScope) {
  const [initial] = useState(() => {
    try {
      return { draft: load(scope) ?? freshDraft(scope), error: '' };
    } catch (e) {
      return { draft: freshDraft(scope), error: errorText(e) };
    }
  });
  const [draft, setDraft] = useState(initial.draft),
    [error, setError] = useState(initial.error),
    [blocked, setBlocked] = useState(!!initial.error),
    [busy, setBusy] = useState(false),
    [success, setSuccess] = useState(''),
    [online, setOnline] = useState(navigator.onLine),
    [unknownBarcode, setUnknownBarcode] = useState<string | null>(null),
    [productCreation, setProductCreation] = useState<string | null>(
      initial.draft.primaryReceiving?.barcode ?? null,
    ),
    [lastCreatedVariant, setLastCreatedVariant] = useState<Variant | null>(
      null,
    ),
    // The product the last successful scan put into the document, so the
    // till can show what was just added.
    [lastScanned, setLastScanned] = useState<{
      variant: Variant;
      at: number;
    } | null>(null),
    [priceChange, setPriceChange] = useState<{
      id: string;
      price: number;
    } | null>(null);
  const ref = useRef(draft);
  ref.current = draft;
  const sending = useRef(false);
  const mounted = useRef(true);
  const photos = useRef(new Map<string, string>());
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function change(
    update: DraftLine[] | ((lines: DraftLine[]) => DraftLine[]),
  ) {
    if (ref.current.submission || blocked || sending.current) return false;
    try {
      return await withDraftLock(scope, () => {
        if (!mounted.current || ref.current.submission || sending.current)
          return false;
        const lines =
          typeof update === 'function' ? update(ref.current.lines) : update;
        const next = { ...ref.current, revision: crypto.randomUUID(), lines };
        save(next, ref.current.revision);
        ref.current = next;
        setDraft(next);
        setSuccess('');
        setError('');
        return true;
      });
    } catch (e) {
      if (mounted.current) {
        setError(errorText(e));
        setBlocked(true);
      }
      return false;
    }
  }
  async function addVariant(v: Variant) {
    const photo = v.photoUrls?.find(Boolean) || v.photoUrl;
    if (photo) photos.current.set(v.id, photo);
    const added = await change((lines) => {
      const existing = lines.find((x) => x.id === v.id);
      if (existing) {
        if (existing.quantity >= 1e9)
          throw new Error('Слишком большое количество.');
        return lines.map((x) =>
          x.id === v.id
            ? { ...x, quantity: x.quantity + unitScale(v.unit) }
            : x,
        );
      }
      if (lines.length >= 100)
        throw new Error('В документе допускается до 100 товаров.');
      return [
        ...lines,
        {
          id: v.id,
          name: v.name,
          barcode: v.barcode,
          // A weighed product starts as 1 kg; the cashier types the real weight.
          quantity: unitScale(v.unit),
          ...(isMeasured(v.unit) ? { unit: v.unit } : {}),
          priceMinor: v.salePriceMinor,
          ...(v.lastPurchaseMinor !== undefined
            ? { lastPurchaseMinor: v.lastPurchaseMinor }
            : {}),
          ...(scope.kind === 'receiving' ? { unitCostText: '' } : {}),
        },
      ];
    });
    if (added) setUnknownBarcode(null);
    return added;
  }
  const beginProductCreation = async (requestedBarcode?: string) => {
    const code = requestedBarcode ?? unknownBarcode;
    if (
      code !== null &&
      code !== undefined &&
      online &&
      !busy &&
      !blocked &&
      !ref.current.submission
    ) {
      try {
        await withDraftLock(scope, () => {
          const current = ref.current;
          const workflowId = crypto.randomUUID();
          const next: Draft = {
            ...current,
            revision: crypto.randomUUID(),
            primaryReceiving: {
              workflowId,
              barcode: code || '__new__',
              productKey: `product:${workflowId}`,
              receivingKey: `receiving:${workflowId}`,
            },
          };
          save(next, current.revision);
          ref.current = next;
          setDraft(next);
          setProductCreation(code || '__new__');
          setLastCreatedVariant(null);
          setError('');
        });
      } catch (e) {
        setError(errorText(e));
        setBlocked(true);
      }
    }
  };
  const queue = useRef<ReturnType<typeof createScanQueue> | null>(null);
  useEffect(() => {
    queue.current = createScanQueue(
      (code) =>
        api<Variant>(
          `/shops/${scope.shopId}/variants/by-barcode?code=${encodeURIComponent(code)}`,
        ).catch((e) => {
          const known =
            scope.kind === 'sale' && isNetworkError(e)
              ? offlineByBarcode(scope.shopId, code)
              : null;
          if (known) return known;
          throw e;
        }),
      async (variant) => {
        const added = await addVariant(variant);
        if (added) setLastScanned({ variant, at: Date.now() });
        return added;
      },
      (e, code) => {
        const missing = e instanceof ApiError && e.status === 404;
        if (missing && scope.kind === 'receiving') {
          setUnknownBarcode(code);
          setError('');
          void beginProductCreation(code);
          return;
        }
        setLastScanned(null);
        if (missing && scope.kind === 'sale') {
          // The till offers to create the product instead of an error.
          setUnknownBarcode(code);
          setError('');
          return;
        }
        setUnknownBarcode(null);
        setError(
          missing
            ? 'Неизвестный штрихкод. Проверьте код товара.'
            : errorText(e),
        );
      },
    );
    return () => queue.current?.dispose();
  }, [
    scope.shopId,
    scope.userId,
    scope.kind,
    blocked,
    busy,
    online,
    unknownBarcode,
  ]);
  useEffect(() => {
    const network = () => setOnline(navigator.onLine);
    const storage = (e: StorageEvent) => {
      if (e.key === storageKey(scope)) {
        setBlocked(true);
        setError('Черновик изменён в другом окне. Обновите его.');
      }
    };
    window.addEventListener('online', network);
    window.addEventListener('offline', network);
    window.addEventListener('storage', storage);
    return () => {
      window.removeEventListener('online', network);
      window.removeEventListener('offline', network);
      window.removeEventListener('storage', storage);
    };
  }, [scope.shopId, scope.userId, scope.kind]);
  function reload() {
    try {
      const d = load(scope) ?? freshDraft(scope);
      setDraft(d);
      ref.current = d;
      setError('');
      setBlocked(false);
    } catch (e) {
      setError(errorText(e));
      setBlocked(true);
    }
  }
  async function send(
    path: string,
    body: unknown,
    key?: string,
    allowProductCreation = false,
  ) {
    if (
      sending.current ||
      blocked ||
      !online ||
      (productCreation && !allowProductCreation)
    )
      return;
    sending.current = true;
    setBusy(true);
    setError('');
    setSuccess('');
    let pending: Draft;
    try {
      pending = ref.current.submission
        ? ref.current
        : {
            ...ref.current,
            submission: {
              key: key ?? ref.current.revision,
              path,
              body,
              status: 'pending',
            },
          };
      const result = await submitDocument<{ id: string }>(
        pending,
        (key, b, savedPath) =>
          api(savedPath ?? path, {
            method: 'POST',
            key,
            body: b,
            // A till must not wait forever on a dead connection.
            ...(scope.kind === 'sale'
              ? { signal: AbortSignal.timeout(20000) }
              : {}),
          }),
        (captured) => {
          ref.current = captured;
          if (mounted.current) setDraft(captured);
        },
      );
      const next = load(scope) ?? freshDraft(scope);
      setDraft(next);
      ref.current = next;
      setUnknownBarcode(null);
      setSuccess('Документ проведён: ' + result.id);
      return result;
    } catch (e) {
      setError(stockErrorText(e, ref.current.lines) ?? errorText(e));
      if (
        e instanceof ApiError &&
        e.details?.currentUnitPriceMinor !== undefined
      )
        setPriceChange({
          id: e.details.variantId,
          price: e.details.currentUnitPriceMinor,
        });
      try {
        const stored = load(scope);
        if (stored) {
          setDraft(stored);
          ref.current = stored;
        }
      } catch {
        setBlocked(true);
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  /**
   * Puts the sale on this device to be sent later. An attempt that got no
   * answer keeps its key, so the server recognises it if it did arrive.
   */
  async function keepForLater(path: string, body: any) {
    if (sending.current || blocked) return false;
    sending.current = true;
    setBusy(true);
    try {
      await withDraftLock(scope, async () => {
        const current = load(scope) ?? ref.current;
        if (current.revision !== ref.current.revision)
          throw new Error('Черновик изменён в другом окне. Обновите его.');
        const submission = current.submission;
        const request = submission?.body ?? body;
        await queueSale(scope.userId, scope.shopId, {
          key: submission?.key ?? current.revision,
          path: submission?.path ?? path,
          body: request,
          totalMinor: request.lines.reduce(
            (
              sum: number,
              l: { quantity: number; expectedUnitPriceMinor: number },
            ) => sum + l.quantity * l.expectedUnitPriceMinor,
            0,
          ),
          createdAt: new Date().toISOString(),
          lines: current.lines.map((l) => ({
            name: l.name,
            quantity: l.quantity,
            ...(l.unit ? { unit: l.unit } : {}),
          })),
        });
        clear(scope, current.revision);
      });
      const next = freshDraft(scope);
      ref.current = next;
      setDraft(next);
      setError('');
      setUnknownBarcode(null);
      setSuccess('Продажа сохранена без связи и будет отправлена позже.');
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  async function receiveCreatedVariant(
    variant: Variant,
    quantity: number,
    unitCostText: string,
    metadata: {
      documentNumber?: string;
      supplier: string;
      receivedOn: string;
      comment: string;
    },
  ) {
    const workflow = ref.current.primaryReceiving;
    if (!workflow || !Number.isInteger(quantity) || quantity < 1)
      throw new Error('Укажите корректное количество первичной приёмки.');
    const unitCostMinor = parseUnitPrice(unitCostText, variant.unit);
    const photo = variant.photoUrls?.find(Boolean) || variant.photoUrl;
    if (photo) photos.current.set(variant.id, photo);
    const line: DraftLine = {
      id: variant.id,
      name: variant.name,
      barcode: variant.barcode,
      quantity,
      ...(isMeasured(variant.unit) ? { unit: variant.unit } : {}),
      priceMinor: variant.salePriceMinor,
      unitCostText,
    };
    const next = await withDraftLock(scope, () => {
      const current = ref.current;
      if (current.lines.some((item) => item.id === variant.id)) return current;
      const updated: Draft = {
        ...current,
        revision: crypto.randomUUID(),
        lines: [...current.lines, line],
      };
      save(updated, current.revision);
      ref.current = updated;
      setDraft(updated);
      return updated;
    });
    const result = await send(
      `/shops/${scope.shopId}/receivings`,
      {
        ...metadata,
        lines: next.lines.map((item) => ({
          variantId: item.id,
          quantity: item.quantity,
          unitCostMinor:
            item.id === variant.id
              ? unitCostMinor
              : parseUnitPrice(item.unitCostText ?? '', item.unit),
        })),
      },
      workflow.receivingKey,
      true,
    );
    if (result) {
      setProductCreation(null);
      setUnknownBarcode(null);
      setLastCreatedVariant(variant);
    }
    return !!result;
  }
  async function addCreatedVariantToDraft(
    variant: Variant,
    quantity: number,
    unitCostText: string,
  ) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1e9)
      throw new Error('Укажите корректное количество (1–1 000 000 000).');
    parseUnitPrice(unitCostText, variant.unit);
    const photo = variant.photoUrls?.find(Boolean) || variant.photoUrl;
    if (photo) photos.current.set(variant.id, photo);
    const line: DraftLine = {
      id: variant.id,
      name: variant.name,
      barcode: variant.barcode,
      quantity,
      ...(isMeasured(variant.unit) ? { unit: variant.unit } : {}),
      priceMinor: variant.salePriceMinor,
      unitCostText,
    };
    try {
      await withDraftLock(scope, () => {
        const current = ref.current;
        const exists = current.lines.some((item) => item.id === variant.id);
        const lines = exists
          ? current.lines.map((item) =>
              item.id === variant.id
                ? { ...item, quantity: item.quantity + quantity, unitCostText }
                : item,
            )
          : [...current.lines, line];
        const updated: Draft = {
          ...current,
          revision: crypto.randomUUID(),
          primaryReceiving: undefined,
          lines,
        };
        save(updated, current.revision);
        ref.current = updated;
        setDraft(updated);
        setProductCreation(null);
        setUnknownBarcode(null);
        setLastCreatedVariant(variant);
        setError('');
        setSuccess('Товар добавлен в список приёмки.');
      });
      return true;
    } catch (e) {
      setError(errorText(e));
      setBlocked(true);
      return false;
    }
  }
  return {
    draft,
    change,
    error,
    setError,
    busy,
    success,
    online,
    blocked,
    reload,
    send,
    keepForLater,
    receiveCreatedVariant,
    addCreatedVariantToDraft,
    lastCreatedVariant,
    lastScanned,
    dismissUnknownBarcode: () => setUnknownBarcode(null),
    scan: (code: string) => {
      if (!ref.current.submission && !busy && !blocked && !productCreation)
        queue.current?.enqueue(code);
    },
    unknownBarcode,
    productCreation,
    addVariant,
    photoFor: (id: string) => photos.current.get(id),
    beginProductCreation,
    closeProductCreation: async () => {
      try {
        await withDraftLock(scope, () => {
          const current = ref.current;
          const next: Draft = {
            ...current,
            revision: crypto.randomUUID(),
            primaryReceiving: undefined,
          };
          save(next, current.revision);
          ref.current = next;
          setDraft(next);
          setProductCreation(null);
        });
      } catch {
        setProductCreation(null);
      }
    },
    finishProductCreationWithoutReceiving: async () => {
      try {
        await withDraftLock(scope, () => {
          const current = ref.current;
          const next: Draft = {
            ...current,
            revision: crypto.randomUUID(),
            primaryReceiving: undefined,
          };
          save(next, current.revision);
          ref.current = next;
          setDraft(next);
          setProductCreation(null);
          setUnknownBarcode(null);
          setSuccess('Карточка создана без приёмки. Остаток не изменён.');
        });
        return true;
      } catch (e) {
        setError(errorText(e));
        setBlocked(true);
        return false;
      }
    },
    priceChange,
    acceptPrice: () => {
      if (priceChange) {
        change(
          ref.current.lines.map((l) =>
            l.id === priceChange.id
              ? { ...l, priceMinor: priceChange.price }
              : l,
          ),
        );
        setPriceChange(null);
      }
    },
  };
}
