// The compact (phone) layout must not be sized by the viewport height units
// (vh, dvh, svh, lvh). On iPhone Safari they don't match the visible screen:
// 100vh is the height with the toolbars hidden, and iOS 26's floating toolbar
// changed how 100dvh behaves. Desktop browsers, and so the e2e tests, can't
// show the difference, so this reads the stylesheet instead. The compact
// layout's height is --app-height, measured in ConnectFour.vue; the only
// viewport unit allowed there is the fallback in var(--app-height, 100dvh),
// used for the moment before it is measured.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const STYLES = new URL('../../src/assets/css/styles.scss', import.meta.url);

/** Each declaration with the selectors (and @-rules) it sits in. */
export function declarations(scss) {
  const text = scss.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/\/\/[^\n]*/g, '');
  const out = [];
  const stack = [];
  let buffer = '';
  let line = 1;
  let startLine = 1;
  for (const ch of text) {
    if (ch === '{') {
      stack.push(buffer.trim());
      buffer = '';
    } else if (ch === '}') {
      if (buffer.trim()) out.push({ decl: buffer.trim(), context: [...stack], line: startLine });
      stack.pop();
      buffer = '';
    } else if (ch === ';') {
      out.push({ decl: buffer.trim(), context: [...stack], line: startLine });
      buffer = '';
    } else {
      if (!buffer.trim() && ch.trim()) startLine = line;
      buffer += ch;
    }
    if (ch === '\n') line++;
  }
  return out;
}

const VIEWPORT_HEIGHT = /\b\d*\.?\d+(?:d|s|l)?vh\b/;

/** Viewport-height units in compact rules, other than the --app-height fallback. */
export function compactViolations(scss) {
  return declarations(scss)
    .filter(({ context }) => context.some((selector) => /\.compact\b|compact-fits/.test(selector)))
    .filter(({ decl }) => VIEWPORT_HEIGHT.test(decl.replace(/var\(--app-height,\s*100dvh\)/g, '')))
    .map(({ decl, line }) => `styles.scss:${line}: ${decl}`);
}

describe('compact layout sizing', () => {
  it('uses no viewport-height units except the --app-height fallback', () => {
    assert.deepEqual(
      compactViolations(readFileSync(STYLES, 'utf8')),
      [],
      'Size the compact layout from --app-height (measured in ConnectFour.vue), not vh/dvh: on iPhone Safari they don’t match the visible screen.',
    );
  });

  it('catches a viewport unit nested anywhere in a compact rule', () => {
    const bad = `
      .app { min-height: 100vh; }
      .app.compact {
        height: var(--app-height, 100dvh);
        @media (orientation: landscape) { .app-board { width: calc((100dvh - 16px) * 1.2); } }
      }
      html.compact-fits body { min-height: 100svh; }`;
    assert.deepEqual(compactViolations(bad), [
      'styles.scss:5: width: calc((100dvh - 16px) * 1.2)',
      'styles.scss:7: min-height: 100svh',
    ]);
  });
});
