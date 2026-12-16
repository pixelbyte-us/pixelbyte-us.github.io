import assert from 'node:assert/strict';
import test from 'node:test';
import { arrayCatalog, catalogs, secondaryCatalog } from '../catalog.js';
import { orchestraSection } from '../orchestra-view.js';

test('the single array picker includes recording techniques, instruments, and choir choices', () => {
  const types = Object.values(arrayCatalog.groups).flat();
  for (const catalog of Object.values(catalogs)) {
    for (const type of Object.values(catalog.groups).flat()) assert.ok(types.includes(type));
  }
  assert.equal(types.length, new Set(types).size);
});

test('secondary techniques and spot instruments have separate menus', () => {
  const secondary = Object.values(secondaryCatalog.groups).flat();
  const spots = Object.values(catalogs.spot.groups).flat();
  assert.ok(secondary.includes('ORTF'));
  assert.ok(secondary.includes('ORTF-3D'));
  assert.ok(secondary.includes('PCMA 3D'));
  assert.ok(secondary.includes('Choir L'));
  assert.ok(spots.includes('Cello'));
  assert.ok(secondary.every((type) => !spots.includes(type)));
  assert.equal(orchestraSection({ category: 'main', type: '' }), 'mains');
});

test('places typed points in common orchestra sections and skips blanks', () => {
  const mappings = {
    'Violin I': 'violinOne', 'Violin II': 'violinTwo', Viola: 'viola', Cello: 'cello',
    'Double Bass': 'basses', Harp: 'keys', Bass: 'solo', 'Choir Bass': 'choir',
    'Contrabassoon': 'winds', 'French Horn': 'brass', Timpani: 'percussion',
    'PCMA 3D': 'mains', 'Flank L': 'left', 'Flank R': 'right',
  };
  for (const [type, section] of Object.entries(mappings)) {
    assert.equal(orchestraSection({ category: 'array', type }), section);
  }
  assert.equal(orchestraSection({ category: 'array', type: '' }), null);
  assert.equal(orchestraSection({ category: 'main', type: 'Jecklin Disc' }), 'mains');
});
