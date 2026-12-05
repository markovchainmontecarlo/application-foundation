import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { indexingDirectives, primaryText } from '../src/checks';

describe('observed markup', () => {
  it('distinguishes crawler-scoped headers from global exclusion', () => {
    const dom = new JSDOM('<main>Visible</main>');
    try {
      expect(
        indexingDirectives(dom.window.document, 'bingbot: noindex'),
      ).toEqual({ global: false, google: false });
      expect(
        indexingDirectives(dom.window.document, 'googlebot: noindex'),
      ).toEqual({ global: false, google: true });
      expect(indexingDirectives(dom.window.document, 'noindex')).toEqual({
        global: true,
        google: true,
      });
    } finally {
      dom.window.close();
    }
  });
  it.each([
    '<main hidden>Hidden</main>',
    '<div aria-hidden="true"><main>Hidden</main></div>',
    '<main><script>text</script><div hidden>text</div></main>',
  ])('does not count hidden or scripted text in %s', (markup) => {
    const dom = new JSDOM(markup);
    try {
      expect(primaryText(dom.window.document, 'main')).toBe('');
    } finally {
      dom.window.close();
    }
  });
});
