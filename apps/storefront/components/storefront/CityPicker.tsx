'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef } from 'react';
import Icon from './Icon';

function CityPickerView({
  cities,
  current,
}: {
  cities: string[];
  current: string;
}) {
  const details = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const element = details.current;
    if (!element) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && element.open) {
        element.open = false;
        element.querySelector('summary')?.focus();
      }
    };
    const onPointer = (event: PointerEvent) => {
      if (element.open && !element.contains(event.target as Node))
        element.open = false;
    };
    element.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      element.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, []);

  return (
    <details className="sf-city-picker" ref={details}>
      <summary aria-label={`Город: ${current || 'все города'}. Изменить`}>
        <Icon name="pin" width={20} height={20} />
        <span className="sf-city-picker__text" aria-hidden="true">
          <small>Город</small>
          <strong>{current || 'Все города'}</strong>
        </span>
      </summary>
      <ul className="sf-city-picker__menu" aria-label="Выберите город">
        <li>
          <Link
            href="/#catalog"
            aria-current={!current ? 'true' : undefined}
            onClick={() => details.current?.removeAttribute('open')}
          >
            Все города
          </Link>
        </li>
        {cities.map((city) => (
          <li key={city}>
            <Link
              href={`/?city=${encodeURIComponent(city)}#catalog`}
              rel="nofollow"
              aria-current={current === city ? 'true' : undefined}
              onClick={() => details.current?.removeAttribute('open')}
            >
              {city}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}

function CityPickerDynamic({ cities }: { cities: string[] }) {
  const current = useSearchParams().get('city') || '';
  return <CityPickerView cities={cities} current={current} />;
}

/** Visible city switch; each city is a plain link, so it works without JS. */
export default function CityPicker({ cities }: { cities: string[] }) {
  if (!cities.length) return null;
  return (
    <Suspense fallback={<CityPickerView cities={cities} current="" />}>
      <CityPickerDynamic cities={cities} />
    </Suspense>
  );
}
