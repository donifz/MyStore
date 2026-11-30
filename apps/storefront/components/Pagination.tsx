import { cleanCatalogParams } from '../lib/public-api';
import { LinkButton } from './ui';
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
  if (total <= 24 && page <= 1) return null;
  const href = (n: number) => {
    const p = cleanCatalogParams(params, { page: n });
    const qs = p.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const prevHref = page > 1 ? href(page - 1) : '';
  const nextHref = page * 24 < total ? href(page + 1) : '';
  return (
    <nav className="sf-pagination" aria-label="Страницы каталога">
      {page > 1 ? (
        <LinkButton
          variant="secondary"
          aria-label="Предыдущая страница"
          href={prevHref}
          rel={prevHref.includes('?') ? 'nofollow' : undefined}
        >
          ← Назад
        </LinkButton>
      ) : (
        <span className="sf-muted">Назад</span>
      )}
      <span>Страница {page}</span>
      {page * 24 < total ? (
        <LinkButton
          variant="secondary"
          aria-label="Следующая страница"
          href={nextHref}
          rel={nextHref.includes('?') ? 'nofollow' : undefined}
        >
          Далее →
        </LinkButton>
      ) : (
        <span className="sf-muted">Далее</span>
      )}
    </nav>
  );
}
