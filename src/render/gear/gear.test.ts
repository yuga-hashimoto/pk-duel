import { existsSync, statSync } from 'node:fs';
import { expect, it } from 'vitest';
import { CARDS } from '../../core/cards';
import { BONES } from '../../core/rig';
import { buildGear } from '.';

const triangles = (id: string, detail: 'high' | 'low') => buildGear(CARDS.find((c) => c.id === id)!.profile.art?.gear ?? [], detail).reduce((n, [, g]) => n + g.getAttribute('position').count / 3, 0);

it('every costume is built, sits on real bones and has no broken points', () => {
  for (const c of CARDS) {
    const art = c.profile.art; if (!art) continue;
    for (const g of art.gear) expect(buildGear([g], 'low').length, `${c.id} ${g[0]}`).toBeGreaterThan(0);
    for (const [, g] of buildGear(art.gear, 'low')) {
      const p = g.getAttribute('position').array, w = g.getAttribute('skinWeight'), b = g.getAttribute('skinIndex');
      expect(p.every(Number.isFinite), c.id).toBe(true); for (let i = 0; i < p.length; i += 3) expect(Math.hypot(p[i]!, p[i + 1]! - 1.2, p[i + 2]!), c.id).toBeLessThan(1.7);
      for (let i = 0; i < w.count; i += 7) { expect(w.getX(i) + w.getY(i)).toBeCloseTo(1); expect(b.getX(i)).toBeLessThan(BONES.length); }
    }
  }
}, 30000);
it('stays light enough for phones', () => {
  for (const c of CARDS) { expect(triangles(c.id, 'low'), c.id).toBeLessThan(9000); expect(triangles(c.id, 'high'), c.id).toBeLessThan(30000); }
}, 30000);
it('has a portrait for every card', () => {
  for (const c of CARDS) { const f = new URL(`../../../public/cards/${c.id}.webp`, import.meta.url); expect(existsSync(f), c.id).toBe(true); expect(statSync(f).size).toBeGreaterThan(3000); }
});
