import Link from 'next/link';
import Icon from './Icon';

export default function Footer() {
  return (
    <footer className="sf-footer">
      <div className="sf-container sf-footer__inner">
        <div className="sf-footer__main">
          <div className="sf-footer__lead">
            <Link className="sf-brand sf-footer__logo" href="/">
              <span className="sf-brand__mark" aria-hidden="true">
                M
              </span>
              <span className="sf-brand__name">MyStore</span>
            </Link>
            <p className="sf-footer__tagline">Товары магазинов вашего города</p>
            <nav className="sf-footer__nav" aria-label="Разделы витрины">
              <Link href="/catalog">Каталог</Link>
              <Link href="/shops">Магазины</Link>
              <Link href="/orders">Заказы</Link>
              <Link href="/favorites">Избранное</Link>
              <a href="/buyer">Профиль</a>
            </nav>
          </div>

          <div className="sf-footer__partner">
            <p className="sf-footer__partner-title">
              Продаёте в своём магазине?
            </p>
            <div className="sf-footer__partner-actions">
              <Link href="/partner" className="sf-footer__partner-cta">
                Стать партнёром
                <span className="sf-footer__partner-arrow" aria-hidden="true">
                  <Icon name="arrow" width={18} height={18} />
                </span>
              </Link>
              <a href="/seller" className="sf-footer__seller">
                Вход для продавцов
              </a>
            </div>
          </div>
        </div>

        <div className="sf-footer__bottom">
          <small className="sf-footer__note">© MyStore · Кыргызстан</small>
          <nav className="sf-footer__legal" aria-label="Информация">
            <Link href="/terms">Правила сервиса</Link>
            <Link href="/privacy">Обработка данных</Link>
            <Link href="/site-map">Карта сайта</Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
