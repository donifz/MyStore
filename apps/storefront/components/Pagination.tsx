import Link from 'next/link';
import { cleanCatalogParams } from '../lib/public-api';

const PAGE_SIZE = 24;

/** Page numbers to show: first, last and two around the current one. */
function pageWindow(page: number, pages: number): (number | 'gap')[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...wanted]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  for (const n of list) {
    const prev = out[out.length - 1];
    if (typeof prev === 'number' && n - prev > 1) out.push('gap');
    out.push(n);
  }
  return out;
}

/** Numbered pages from the mockup: 44px squares, the current one yellow. */
export default function Pagination({
  path,
  params,
  page,
  total,
}: {
  path: string;
  params: URLSearchParams;
  page: number;
  total: number;
}) {
  if (total <= PAGE_SIZE && page <= 1) return null;
  const pages = Math.max(page, Math.ceil(total / PAGE_SIZE));
  const href = (n: number) => {
    const p = cleanCatalogParams(params, { page: n });
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const rel = (url: string) => (url.includes('?') ? 'nofollow' : undefined);
  const prevHref = page > 1 ? href(page - 1) : '';
  const nextHref = page * PAGE_SIZE < total ? href(page + 1) : '';
  return (
    <nav className="sf-pagination" aria-label="Страницы каталога">
      {prevHref && (
        <Link
          className="sf-pagination__item sf-pagination__step"
          aria-label="Предыдущая страница"
          href={prevHref}
          rel={rel(prevHref)}
        >
          ←
        </Link>
      )}
      {pageWindow(page, pages).map((n, index) =>
        n === 'gap' ? (
          <span
            key={'gap' + index}
            className="sf-pagination__gap"
            aria-hidden="true"
          >
            …
          </span>
        ) : n === page ? (
          <span
            key={n}
            className="sf-pagination__item sf-pagination__item--current"
            aria-current="page"
          >
            <span className="sf-sr-only">Страница </span>
            {n}
          </span>
        ) : (
          <Link
            key={n}
            className="sf-pagination__item"
            href={href(n)}
            rel={rel(href(n))}
            aria-label={`Страница ${n}`}
          >
            {n}
          </Link>
        ),
      )}
      {nextHref && (
        <Link
          className="sf-pagination__item sf-pagination__step"
          aria-label="Следующая страница"
          href={nextHref}
          rel={rel(nextHref)}
        >
          →
        </Link>
      )}
    </nav>
  );
}
