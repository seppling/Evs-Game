import { expect, test } from 'vitest';
import { cuesFor } from '../../../src/audio/sfx';

test('hits, blocks and knockdowns each make their sound', () => {
  expect(cuesFor([{ type: 'hit', attacker: 0, strength: 'heavy', x: 0, y: 0, damage: 100 }, { type: 'knockdown', player: 1 }]))
    .toEqual(['hit-heavy', 'knockdown']);
  expect(cuesFor([{ type: 'block', attacker: 1, strength: 'light', x: 0, y: 0 }])).toEqual(['block']);
});

test('a swing whooshes only when it does not connect that tick', () => {
  expect(cuesFor([{ type: 'swing', player: 0, strength: 'medium' }])).toEqual(['swing-medium']);
  expect(cuesFor([{ type: 'swing', player: 0, strength: 'medium' }, { type: 'hit', attacker: 0, strength: 'medium', x: 0, y: 0, damage: 60 }]))
    .toEqual(['hit-medium']);
  // The other player's hit doesn't silence this player's whoosh.
  expect(cuesFor([{ type: 'swing', player: 0, strength: 'light' }, { type: 'hit', attacker: 1, strength: 'light', x: 0, y: 0, damage: 30 }]))
    .toEqual(['swing-light', 'hit-light']);
});

test('two of the same sound in one tick play once', () => {
  expect(cuesFor([{ type: 'jump', player: 0 }, { type: 'jump', player: 1 }])).toEqual(['jump']);
});
