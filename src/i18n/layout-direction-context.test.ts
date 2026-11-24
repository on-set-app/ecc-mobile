/**
 * @jest-environment node
 */
import { createInstance } from 'i18next';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';

import { readerTextAlign } from '../lib/reader-text';

import {
  LAYOUT_DIRECTIONS,
  forwardAnimationFor,
  inputTextAlign,
  mirrorForDirection,
  type LayoutDirection,
} from './direction';
import {
  LayoutDirectionContext,
  useIsRtl,
  useLayoutDirection,
  useLocaleLayoutDirection,
} from './layout-direction-context';

// The hooks are rendered with react-dom/server: the context module has no
// React Native imports, so no native renderer is needed. Each probe prints
// what the converted call sites compute from the context.

function DirectionProbe(): ReactElement {
  const direction = useLayoutDirection();
  const isRtl = useIsRtl();
  const summary = {
    direction,
    isRtl,
    // app/_layout.tsx RootStack
    iosPush: forwardAnimationFor(direction, 'ios'),
    androidPush: forwardAnimationFor(direction, 'android'),
    // Input, SearchField, thread composer, bio
    inputAlign: inputTextAlign(direction),
    // BackLink, ListGroup chevron, send button
    mirrored: mirrorForDirection(direction) !== undefined,
    // sides reader: an English paragraph inside the current layout
    readerLatinAlign: readerTextAlign('ltr', { web: false, layoutRtl: isRtl }),
  };
  return createElement('pre', null, JSON.stringify(summary));
}

function renderUnder(direction: LayoutDirection | null): Record<string, unknown> {
  const probe = createElement(DirectionProbe);
  const tree =
    direction === null ? probe : createElement(LayoutDirectionContext, { value: direction }, probe);
  const html = renderToStaticMarkup(tree);
  const json = html.replace(/^<pre>/, '').replace(/<\/pre>$/, '').replace(/&quot;/g, '"');
  return JSON.parse(json) as Record<string, unknown>;
}

describe('useLayoutDirection and the converted helpers', () => {
  it('follow a right-to-left context', () => {
    expect(renderUnder(LAYOUT_DIRECTIONS.RTL)).toEqual({
      direction: 'rtl',
      isRtl: true,
      iosPush: 'slide_from_right',
      androidPush: 'slide_from_left',
      inputAlign: 'right',
      mirrored: true,
      // Native text swaps left/right in an RTL layout, so the start of an LTR
      // paragraph is asked for as 'right'.
      readerLatinAlign: 'right',
    });
  });

  it('follow a left-to-right context', () => {
    expect(renderUnder(LAYOUT_DIRECTIONS.LTR)).toEqual({
      direction: 'ltr',
      isRtl: false,
      iosPush: 'slide_from_right',
      androidPush: 'slide_from_right',
      inputAlign: 'left',
      mirrored: false,
      readerLatinAlign: 'left',
    });
  });

  it('defaults to right-to-left outside the provider (Arabic is the default language)', () => {
    expect(renderUnder(null)).toMatchObject({ direction: 'rtl', isRtl: true });
  });
});

describe('useLocaleLayoutDirection', () => {
  function LocaleProbe(): ReactElement {
    return createElement('span', null, useLocaleLayoutDirection());
  }

  async function makeI18n(lng: string) {
    const instance = createInstance();
    await instance.init({
      lng,
      fallbackLng: 'ar',
      resources: { ar: { translation: {} }, en: { translation: {} } },
      interpolation: { escapeValue: false },
    });
    return instance;
  }

  function renderWith(instance: Awaited<ReturnType<typeof makeI18n>>): string {
    return renderToStaticMarkup(
      createElement(I18nextProvider, { i18n: instance }, createElement(LocaleProbe)),
    );
  }

  it('derives the direction from the current language', async () => {
    expect(renderWith(await makeI18n('ar'))).toBe('<span>rtl</span>');
    expect(renderWith(await makeI18n('en'))).toBe('<span>ltr</span>');
  });

  it('flips when the language changes, with no reload in between', async () => {
    const instance = await makeI18n('ar');
    expect(renderWith(instance)).toBe('<span>rtl</span>');

    await instance.changeLanguage('en');
    expect(renderWith(instance)).toBe('<span>ltr</span>');

    await instance.changeLanguage('ar');
    expect(renderWith(instance)).toBe('<span>rtl</span>');
  });
});
