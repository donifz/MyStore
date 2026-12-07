import type { Search } from './public-api';

/** Search params as a URLSearchParams, keeping repeated keys. */
export function searchToParams(search: Search): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(search)) {
    if (typeof value === 'string') params.append(key, value);
    else if (Array.isArray(value))
      for (const item of value) params.append(key, item);
  }
  return params;
}

/**
 * Catalog link that applies `changes` to the current search: a string sets a
 * key, null removes it. The page is always reset.
 */
export function catalogHref(
  basePath: string,
  search: Search,
  changes: Record<string, string | null>,
): string {
  const params = searchToParams(search);
  params.delete('page');
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  const qs = params.toString();
  return `${basePath}${qs ? '?' + qs : ''}#catalog`;
}
