import {expect,it} from 'vitest';
import {MaxAura} from './maxAura';
it('keeps mastery decorative, hidden by default, and anchored to the current card',()=>{
  const a=new MaxAura();expect(a.root.visible).toBe(false);
  a.show(true);a.place(1,12);expect(a.root.visible).toBe(true);expect(a.root.position.toArray()).toEqual([1,0,12]);
  const stars=a.root.children.at(-1)!;expect(stars.children).toHaveLength(12);
  a.update(0);expect(stars.rotation.y).toBe(0);a.update(1);expect(stars.rotation.y).toBeCloseTo(.38);
  a.show(false);a.update(5);expect(a.root.visible).toBe(false);expect(stars.rotation.y).toBe(0);a.dispose();
});
