let csrf = '';
export function setCsrf(value: string) {
  csrf = value;
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details: any,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    key?: string;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const r = await fetch('/api' + path, {
    method: options.method ?? 'GET',
    signal: options.signal,
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': csrf,
      ...(options.key ? { 'idempotency-key': options.key } : {}),
    },
    ...(options.body !== undefined
      ? { body: JSON.stringify(options.body) }
      : {}),
  });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    if (r.status === 401)
      window.dispatchEvent(new Event('mystore:unauthorized'));
    throw new ApiError(
      r.status,
      typeof data?.message === 'string' ? data.message : 'Ошибка сервера',
      data,
    );
  }
  return data;
}
export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return 'Сессия истекла. Войдите снова.';
    if (error.status === 403) return 'Недостаточно прав для этой операции.';
    if (error.status === 404) return 'Запрашиваемые данные не найдены.';
    if (error.status === 409) {
      if (error.details?.currentUnitPriceMinor !== undefined)
        return 'Цена изменилась. Подтвердите новую цену.';
      if (typeof error.details?.available === 'number')
        return 'Не хватает товара на складе. Уменьшите количество в чеке или проведите приёмку.';
      switch (error.message) {
        case 'Shift closed':
          return 'Смена закрыта. Откройте смену и повторите.';
        case 'Register occupied':
          return 'Касса занята: на ней открыта смена.';
        case 'Shift already open':
          return 'У вас уже открыта смена на другой кассе.';
        case 'Register name already used':
          return 'Касса с таким названием уже есть.';
        case 'Too many registers':
          return 'В магазине может быть до 20 касс.';
        case 'Measured goods are sold at the till only':
          return 'Товары на вес, метры и литры пока продаются только на кассе.';
        case 'Cannot sell archived variant':
          return 'Товар в архиве, его нельзя продать.';
      }
      return 'Данные изменились. Проверьте остаток и смену.';
    }
    if (error.status === 429)
      return 'Слишком много попыток. Повторите через минуту.';
    if (error.status >= 500)
      return 'Результат неизвестен. Повторите исходную операцию.';
    return 'Проверьте заполненные поля.';
  }
  return error instanceof TypeError ||
    (error instanceof DOMException && error.name === 'TimeoutError')
    ? 'Нет связи с сервером.'
    : error instanceof Error
      ? error.message
      : 'Операция не выполнена.';
}
