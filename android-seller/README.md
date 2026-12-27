# MyStore: TWA

Android-приложение, которое открывает главную `https://mystore.tezkur.kg/` в Chrome на весь экран. Экран покупателя с печатью чеков — отдельное приложение в папке `android/`.

## Сборка

Нужны JDK 17, Android SDK 36 и Gradle 8.14.

```sh
cd android-seller
gradle assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../apps/storefront/public/download/mystore.apk
```

Перед каждой новой версией увеличьте `versionCode` и `versionName` в `app/build.gradle`, а также число в `APK_HREF` (`apps/storefront/components/storefront/InstallApp.tsx`), иначе телефоны получат старый файл из кеша.

`ManageDataLauncherActivity` в манифесте обязательна: библиотека включает её при каждом запуске, и без неё приложение сразу закрывается.

## Подпись

Сейчас APK тестовый: он подписан отладочным ключом компьютера, на котором его собрали. Для настоящего выпуска нужен постоянный ключ. Репозиторий публичный, поэтому ключ и пароли хранятся вне его, а путь к ним указывается в `android-seller/keystore.properties` (файл не попадает в git):

```properties
storeFile=/полный/путь/mystore.jks
storePassword=…
keyAlias=mystore
keyPassword=…
```

После смены ключа тестовое приложение нужно удалить с телефона: Android не обновит его поверх.

## Связь с сайтом

Адресная строка исчезает, только если отпечаток ключа указан на сайте в `/.well-known/assetlinks.json` (`apps/storefront/public/.well-known/assetlinks.json`). Узнать отпечаток:

```sh
apksigner verify --print-certs app/build/outputs/apk/release/app-release.apk
```
