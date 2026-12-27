import InstallApp from '../../components/storefront/InstallApp';
import { metadata } from '../../lib/seo';

export const dynamic = 'force-dynamic';

export function generateMetadata() {
  return metadata(
    'Приложение MyStore',
    'Установка приложения MyStore на телефон: магазины, заказы и кабинет продавца.',
    '/app',
    true,
  );
}

/** Opened by the QR code on the home page. */
export default function AppPage() {
  return <InstallApp standalonePage />;
}
