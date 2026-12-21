'use client';

import { useEffect, useState } from 'react';
import { toKyrgyz } from '../../lib/kyrgyz';

const STORAGE = 'mystore-language';
const ATTRIBUTES = ['aria-label', 'placeholder', 'title', 'alt'];
const SKIP = 'script,style,textarea,[data-no-translate]';

function translate(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (root.parentElement?.closest(SKIP)) return;
    const next = toKyrgyz(root.nodeValue ?? '');
    if (next !== null) root.nodeValue = next;
    return;
  }
  if (!(root instanceof Element) || root.closest('script,style')) return;
  for (const element of [root, ...root.querySelectorAll('*')])
    for (const name of ATTRIBUTES) {
      const value = element.getAttribute(name);
      const next = value ? toKyrgyz(value) : null;
      if (next !== null && !element.closest('[data-no-translate]'))
        element.setAttribute(name, next);
    }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) translate(walker.currentNode);
}

/**
 * Switches the storefront between Russian and Kyrgyz. Pages are rendered in
 * Russian, so search engines and links stay as they were; Kyrgyz replaces the
 * finished texts in place, keeping React's own text nodes.
 */
export default function LanguageSwitch() {
  const [kyrgyz, setKyrgyz] = useState(false);

  useEffect(() => {
    try {
      setKyrgyz(localStorage.getItem(STORAGE) === 'ky');
    } catch {
      /* Russian stays the default. */
    }
  }, []);

  useEffect(() => {
    if (!kyrgyz) return;
    document.documentElement.lang = 'ky';
    translate(document.body);
    const observer = new MutationObserver((changes) => {
      for (const change of changes)
        if (change.type === 'childList') change.addedNodes.forEach(translate);
        else if (change.type === 'characterData') translate(change.target);
        else if (change.target instanceof Element) {
          const value = change.target.getAttribute(change.attributeName!);
          const next = value ? toKyrgyz(value) : null;
          if (next !== null && !change.target.closest('[data-no-translate]'))
            change.target.setAttribute(change.attributeName!, next);
        }
    });
    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ATTRIBUTES,
    });
    return () => observer.disconnect();
  }, [kyrgyz]);

  function choose() {
    try {
      localStorage.setItem(STORAGE, kyrgyz ? 'ru' : 'ky');
    } catch {
      /* The choice then lasts until the page is reloaded. */
    }
    // The Russian originals come back with the page itself.
    if (kyrgyz) window.location.reload();
    else setKyrgyz(true);
  }

  return (
    <button
      type="button"
      className="sf-section-nav__item sf-language"
      data-no-translate
      lang={kyrgyz ? 'ru' : 'ky'}
      aria-label={kyrgyz ? 'Русский язык' : 'Кыргыз тили'}
      onClick={choose}
    >
      {kyrgyz ? 'Рус' : 'Кырг'}
    </button>
  );
}
