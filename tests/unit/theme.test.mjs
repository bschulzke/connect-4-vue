import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_THEME, PALETTES, THEMES, colorName, initialTheme, isTheme } from '../../src/theme.ts';

describe('initialTheme', () => {
  it('is Classic with nothing saved and no query', () => {
    assert.equal(DEFAULT_THEME, 'classic');
    assert.equal(initialTheme('', null), 'classic');
  });

  it('uses the saved theme', () => {
    assert.equal(initialTheme('', 'arcade'), 'arcade');
  });

  it('prefers ?theme= over the saved theme', () => {
    assert.equal(initialTheme('?theme=minimal', 'arcade'), 'minimal');
    assert.equal(initialTheme('?foo=1&theme=arcade', null), 'arcade');
  });

  it('ignores unknown values in either place', () => {
    assert.equal(initialTheme('?theme=neon', 'minimal'), 'minimal');
    assert.equal(initialTheme('?theme=', 'bogus'), 'classic');
    assert.equal(isTheme('Classic'), false);
  });
});

describe('palettes', () => {
  for (const theme of THEMES) {
    it(`${theme}: six named options, two different defaults among them`, () => {
      const { options, defaults } = PALETTES[theme];
      assert.equal(options.length, 6);
      assert.equal(new Set(options).size, 6);
      for (const color of options) assert.notEqual(colorName(color), color, `${color} has no name`);
      assert.notEqual(defaults[0], defaults[1]);
      for (const color of defaults) assert.ok(options.includes(color));
    });
  }

  it('names are unique within each theme', () => {
    for (const theme of THEMES) {
      const names = PALETTES[theme].options.map(colorName);
      assert.equal(new Set(names).size, names.length, theme);
    }
  });
});
