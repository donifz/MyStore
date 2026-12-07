import Link from 'next/link';
import { publicFilters } from '../../lib/public-api';
import { CartLink } from '../CartProvider';
import CityPicker from './CityPicker';
import { MobileNav, SectionNav } from './HeaderNav';
import Icon from './Icon';
import SearchSuggest from './SearchSuggest';

export default async function Header() {
  let cities: string[] = [];
  let categories: string[] = [];
  try {
    const f = await publicFilters();
    cities = [...new Set(f.locations.map((l) => l.city))];
    categories = f.categories;
  } catch {
    cities = [];
    categories = [];
  }
  return (
    <>
      <header className="sf-header sf-masthead">
        <div className="sf-container sf-masthead__row">
          <Link href="/" className="sf-brand sf-masthead__brand">
            <span className="sf-brand__mark" aria-hidden="true">
              <Icon name="bag" width={20} height={20} />
            </span>
            <span>
              <strong>MyStore</strong>
            </span>
          </Link>
          <Link href="/catalog" className="sf-masthead__catalog">
            <Icon name="menu" width={18} height={18} />
            Каталог
          </Link>
          <SearchSuggest categories={categories} />
          <div className="sf-masthead__city">
            <CityPicker cities={cities} />
          </div>
          <nav className="sf-masthead__actions" aria-label="Личное">
            <a href="/buyer" className="sf-header-action sf-masthead__desktop">
              <span className="sf-header-action__icon">
                <Icon name="user" />
              </span>
              <span className="sf-header-action__label">Профиль</span>
            </a>
            <Link
              href="/orders"
              className="sf-header-action sf-masthead__desktop"
            >
              <span className="sf-header-action__icon">
                <Icon name="receipt" />
              </span>
              <span className="sf-header-action__label">Заказы</span>
            </Link>
            <Link
              href="/favorites"
              className="sf-header-action"
              aria-label="Избранное"
            >
              <span className="sf-header-action__icon">
                <Icon name="heart" />
              </span>
              <span className="sf-header-action__label" aria-hidden="true">
                Избранное
              </span>
            </Link>
            <span className="sf-masthead__desktop sf-masthead__cart">
              <CartLink variant="labeled" />
            </span>
          </nav>
        </div>
        <SectionNav categories={categories} />
      </header>
      <MobileNav />
    </>
  );
}
