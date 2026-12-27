'use client';
import { useEffect, useState } from 'react';
import { useInstallPrompt } from '../InstallPrompt';
import { Button } from '../ui';
import { buttonClass } from '../ui/Button';

const APK_HREF = '/download/mystore.apk';
const HELP_ID = 'home-install-help';

type Device = { ios: boolean; inApp: boolean; installed: boolean };

function readDevice(): Device {
  const ua = navigator.userAgent;
  return {
    // iPadOS introduces itself as a Mac, but no Mac has a touch screen.
    ios:
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    inApp: /Instagram|FBAN|FBAV/.test(ua),
    installed:
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

function Help({ device }: { device: Device }) {
  if (device.inApp)
    return (
      <p>
        Здесь приложение не установить. Откройте mystore.tezkur.kg в{' '}
        {device.ios ? 'Safari' : 'Chrome'} и нажмите эту кнопку ещё раз.
      </p>
    );
  if (device.ios)
    return (
      <ol>
        <li>
          Нажмите «Поделиться» — квадрат со стрелкой вверх. Если его не видно,
          откройте «⋯» рядом с адресом.
        </li>
        <li>Прокрутите список и выберите «На экран „Домой“».</li>
        <li>Нажмите «Добавить».</li>
      </ol>
    );
  return (
    <p>
      Откройте меню браузера и выберите «Установить приложение» или «Добавить на
      главный экран». Если MyStore уже установлен, откройте его с иконки.
    </p>
  );
}

/** Two ways to put the seller workspace on a phone: PWA and Android APK. */
export default function HomeInstallApp() {
  const [device, setDevice] = useState<Device | null>(null);
  const [message, setMessage] = useState<'help' | 'done' | null>(null);
  const prompt = useInstallPrompt();
  useEffect(() => setDevice(readDevice()), []);

  if (device?.installed) return null;

  async function install() {
    if (!prompt) return setMessage(message === 'help' ? null : 'help');
    setMessage(null);
    try {
      if (await prompt()) setMessage('done');
    } catch {
      setMessage('help');
    }
  }

  return (
    <section className="sf-panel sf-install" aria-labelledby="home-install">
      <img src="/icon-192.png" alt="" width={64} height={64} loading="lazy" />
      <div className="sf-install__copy">
        <h2 id="home-install">MyStore для продавцов</h2>
        <p>Касса, товары и склад в одном приложении на вашем устройстве.</p>
      </div>
      <div className="sf-install__actions">
        <Button
          onClick={() => void install()}
          aria-expanded={message === 'help'}
          aria-controls={HELP_ID}
        >
          Установить приложение
        </Button>
        {!device?.ios && (
          <a
            className={buttonClass('secondary')}
            href={APK_HREF}
            download="mystore.apk"
            rel="nofollow"
          >
            Скачать APK для Android
          </a>
        )}
      </div>
      <div id={HELP_ID} className="sf-install__help" role="status">
        {message === 'help' && device && <Help device={device} />}
        {message === 'done' && (
          <p>Готово. MyStore появится среди приложений.</p>
        )}
      </div>
    </section>
  );
}
