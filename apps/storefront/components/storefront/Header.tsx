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
              M
            </span>
            <span className="sf-brand__name">MyStore</span>
          </Link>
          <div className="sf-masthead__city">
            <CityPicker cities={cities} />
          </div>
          <SearchSuggest categories={categories} />
          <nav className="sf-masthead__actions" aria-label="Личное">
            <Link
              href="/orders"
              className="sf-header-action sf-masthead__desktop"
            >
              <span className="sf-header-action__icon">
                <Icon name="bag" />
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
            <a href="/buyer" className="sf-header-action sf-masthead__desktop">
              <span className="sf-header-action__icon">
                <Icon name="user" />
              </span>
              <span className="sf-header-action__label">Профиль</span>
            </a>
          </nav>
        </div>
        <SectionNav categories={categories} />
      </header>
      <MobileNav />
    </>
  );
}
