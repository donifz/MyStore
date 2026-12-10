import { headers } from 'next/headers';
import Catalog from '../components/Catalog';
import { Search, catalogPageHasProducts } from '../lib/public-api';
import {
  metadata,
  listingSeo,
  websiteJson,
  organizationJson,
} from '../lib/seo';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const search = await searchParams;
  const seo = listingSeo('/', search);
  if (seo.page > 1 && !(await catalogPageHasProducts(search))) {
    seo.noindex = true;
  }
  return metadata(
    'Товары местных магазинов' +
      (seo.page > 1 ? ` — страница ${seo.page}` : ''),
    'Товары магазинов Кыргызстана: цены, актуальное наличие и контакты продавцов.',
    seo.path,
    { noindex: seo.noindex, image: '/osh-hero.webp' },
  );
}

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<Search>;
}) {
  const nonce = (await headers()).get('x-nonce') || undefined;
  return (
    <>
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: websiteJson() }}
      />
      <script
        type="application/ld+json"
        nonce={nonce}
        dangerouslySetInnerHTML={{ __html: organizationJson() }}
      />
      <Catalog search={await searchParams} />
    </>
  );
}
