'use client';
import { useEffect, useRef, useState } from 'react';
import { useInstallPrompt } from '../InstallPrompt';
import { Button, LinkButton } from '../ui';
import { buttonClass } from '../ui/Button';

// The CDN keeps the file for hours: raise v together with versionCode in
// android-seller/app/build.gradle, or phones receive the previous build.
const APK_HREF = '/download/mystore.apk?v=2';
const HELP_ID = 'install-help';
const STARTED_KEY = 'mystore-apk-started';

type Device = {
  ios: boolean;
  android: boolean;
  inApp: boolean;
  installed: boolean;
};

function readDevice(): Device {
  const ua = navigator.userAgent;
  return {
    // iPadOS introduces itself as a Mac, but no Mac has a touch screen.
    ios:
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1),
    android: /Android/.test(ua),
    inApp: /Instagram|FBAN|FBAV/.test(ua),
    installed:
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
  };
}

/** A reload or a return to the tab must not download the file again. */
function firstVisit() {
  try {
    if (sessionStorage.getItem(STARTED_KEY)) return false;
    sessionStorage.setItem(STARTED_KEY, '1');
  } catch {
    // Storage is blocked: downloading twice is better than not at all.
  }
  return true;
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

/**
 * Puts MyStore on a device: PWA everywhere, an APK on Android. Both open the
 * home page.
 * Computers show a QR code that opens this same block on the phone (/app):
 * there Android starts the download at once and an iPhone shows the steps.
 */
export default function InstallApp({
  standalonePage = false,
}: {
  standalonePage?: boolean;
}) {
  const [device, setDevice] = useState<Device | null>(null);
  const [message, setMessage] = useState<'help' | 'done' | 'apk' | null>(null);
  const prompt = useInstallPrompt();
  const apkLink = useRef<HTMLAnchorElement>(null);
  useEffect(() => setDevice(readDevice()), []);
  useEffect(() => {
    if (!standalonePage || !device || device.installed) return;
    if (device.ios || device.inApp) setMessage('help');
    else if (device.android && firstVisit()) apkLink.current?.click();
  }, [standalonePage, device]);

  const Title = standalonePage ? 'h1' : 'h2';
  if (device?.installed)
    return standalonePage ? (
      <section className="sf-panel sf-install">
        <div className="sf-install__copy">
          <Title>MyStore уже установлен</Title>
          <p>Вы открыли страницу внутри приложения.</p>
        </div>
        <div className="sf-install__actions">
          <LinkButton href="/">На главную</LinkButton>
        </div>
      </section>
    ) : null;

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
    <section className="sf-panel sf-install" aria-labelledby="install-title">
      <img src="/icon-192.png" alt="" width={64} height={64} loading="lazy" />
      <div className="sf-install__copy">
        <Title id="install-title">Приложение MyStore</Title>
        <p>Магазины, заказы и кабинет продавца открываются с иконки.</p>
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
            ref={apkLink}
            className={buttonClass('secondary', 'md', 'sf-install__apk')}
            onClick={() => setMessage('apk')}
            href={APK_HREF}
            download="mystore.apk"
            rel="nofollow"
          >
            Скачать APK для Android
          </a>
        )}
      </div>
      <figure className="sf-install__qr">
        <img
          src="/app-qr.svg"
          alt="QR-код страницы mystore.tezkur.kg/app"
          width={148}
          height={148}
        />
        <figcaption>Наведите камеру телефона, чтобы скачать</figcaption>
      </figure>
      <div id={HELP_ID} className="sf-install__help" role="status">
        {message === 'help' && device && <Help device={device} />}
        {message === 'apk' && (
          <p>
            Файл скачивается. Откройте его и нажмите «Установить»; если телефон
            спросит, разрешите установку из браузера. Не началось — нажмите
            «Скачать APK для Android».
          </p>
        )}
        {message === 'done' && (
          <p>Готово. MyStore появится среди приложений.</p>
        )}
      </div>
    </section>
  );
}
