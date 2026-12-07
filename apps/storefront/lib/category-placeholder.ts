// Shared by server and client components: keep this module free of 'use client'.
export function getCategoryPlaceholder(
  category?: string,
  name?: string,
): string {
  const s = `${name || ''} ${category || ''}`.toLowerCase();
  if (
    s.includes('электроник') ||
    s.includes('смартфон') ||
    s.includes('телефон') ||
    s.includes('ноутбук') ||
    s.includes('компьютер') ||
    s.includes('аудио') ||
    s.includes('наушник') ||
    s.includes('гаджет') ||
    s.includes('бытовая техник')
  ) {
    return '/placeholders/electronics.jpg';
  }
  if (
    s.includes('одежд') ||
    s.includes('обувь') ||
    s.includes('мужск') ||
    s.includes('женск') ||
    s.includes('детская одежд') ||
    s.includes('кроссовк') ||
    s.includes('футболк') ||
    s.includes('джинс') ||
    s.includes('куртк') ||
    s.includes('плать')
  ) {
    return '/placeholders/fashion.jpg';
  }
  if (
    s.includes('товары для дома') ||
    s.includes('посуд') ||
    s.includes('мебель') ||
    s.includes('текстиль') ||
    s.includes('декор') ||
    s.includes('кухонн') ||
    s.includes('столов')
  ) {
    return '/placeholders/home.jpg';
  }
  if (s.includes('конструктор') || s.includes('lego')) {
    return '/placeholders/constructors.jpg';
  }
  if (
    s.includes('машин') ||
    s.includes('авто') ||
    s.includes('транспорт') ||
    s.includes('запчаст') ||
    s.includes('автотовар') ||
    s.includes('toy-car') ||
    s.includes('toy-rc')
  ) {
    return '/placeholders/cars.jpg';
  }
  if (
    s.includes('развив') ||
    s.includes('монтессори') ||
    s.includes('пирамид') ||
    s.includes('обуч') ||
    s.includes('робот') ||
    s.includes('arduino') ||
    s.includes('инженер') ||
    s.includes('опыт') ||
    s.includes('доска') ||
    s.includes('звёзд') ||
    s.includes('настольн') ||
    s.includes('пазл') ||
    s.includes('логическ') ||
    s.includes('stem')
  ) {
    return '/placeholders/educational.jpg';
  }
  if (
    s.includes('мягк') ||
    s.includes('мишк') ||
    s.includes('плюш') ||
    s.includes('игрушк') ||
    s.includes('кукл') ||
    s.includes('фигурк') ||
    s.includes('малыш')
  ) {
    return '/placeholders/plush.jpg';
  }
  if (s.includes('кофе') || s.includes('чай') || s.includes('напит')) {
    return '/placeholders/coffee.jpg';
  }
  if (
    s.includes('выпеч') ||
    s.includes('хлеб') ||
    s.includes('круассан') ||
    s.includes('десерт') ||
    s.includes('пекар') ||
    s.includes('продукт') ||
    s.includes('бакале')
  ) {
    return '/placeholders/bakery.jpg';
  }
  if (
    s.includes('цвет') ||
    s.includes('букет') ||
    s.includes('роз') ||
    s.includes('пион')
  ) {
    return '/placeholders/flowers.jpg';
  }
  return '/placeholders/default.jpg';
}

/** True when the category has its own placeholder photo, not the generic one. */
export function hasCategoryPhoto(category: string): boolean {
  return getCategoryPlaceholder(category) !== '/placeholders/default.jpg';
}
