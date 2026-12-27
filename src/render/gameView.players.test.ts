import { Group, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { CharacterSpec } from './character';
import { CLUBS, SHOOTERS } from '../core/roster';
import { GameView } from './gameView';
import {AdaptiveResolution} from './quality';

vi.mock('./character', async () => {
  const { Group } = await import('three');
  return { Character: class {
    readonly root = new Group();
    readonly appearanceKey: string;
    readonly resetForKick = vi.fn();
    readonly dispose = vi.fn(() => this.root.removeFromParent());
    constructor(spec: CharacterSpec) { this.appearanceKey = JSON.stringify(spec); }
  } };
});

const kit = CLUBS[0]!.outfield;
const spec: CharacterSpec = { look: SHOOTERS[0]!.look, kit, name: 'ONE', number: 1, sponsor: '', keeper: false };
const keeper: CharacterSpec = { ...spec, kit: CLUBS[1]!.keeper, number: 2, keeper: true };
const fakeView = () => Object.assign(Object.create(GameView.prototype), {
  scene: new Scene(), shooter: null, keeper: null, q: {detail:'low'}, extras: {dress:vi.fn()},
}) as GameView;

describe('characters between kicks', () => {
  it('replaces only the player whose appearance changed, resetting the reused player', () => {
    const view = fakeView();
    view.setPlayers(spec,keeper,[kit,kit]);
    const oldS = view.shooter!, oldK = view.keeper!;
    view.setPlayers({...spec,number:3},structuredClone(keeper),[kit,kit]);
    expect(view.shooter).not.toBe(oldS);
    expect(oldS.dispose).toHaveBeenCalledOnce();
    expect(view.keeper).toBe(oldK);
    expect(oldK.dispose).not.toHaveBeenCalled();
    expect(oldK.resetForKick).toHaveBeenCalledOnce();
    expect(view.scene.children).toHaveLength(2);
    expect(view.scene.children).toContain(oldK.root);
  });
  it('does not retain an old uniform or costume when appearance changes', () => {
    const view = fakeView();
    view.setPlayers(spec,keeper,[kit,kit]);
    const oldS=view.shooter!,oldK=view.keeper!;
    view.setPlayers({...spec,kit:{...kit,shirt:'#ffff00'}},{...keeper,art:{kit:keeper.kit,gear:[['glasses']]}},[kit,kit]);
    expect(view.shooter).not.toBe(oldS);
    expect(view.keeper).not.toBe(oldK);
    expect(oldS.dispose).toHaveBeenCalledOnce();
    expect(oldK.dispose).toHaveBeenCalledOnce();
    expect(view.scene.children).toHaveLength(2);
    expect(view.scene.children.every(x=>x instanceof Group)).toBe(true);
  });
});

it('queues adaptive scale changes for the next draw rather than resizing immediately',()=>{
  const adapt=new AdaptiveResolution(),invalidate=vi.fn(),applyScale=vi.fn();
  const view=Object.assign(fakeView() as object,{adapt,invalidate,applyScale}) as unknown as GameView;
  for(let i=0;i<60;i++)view.sampleResolution(1/60);
  expect(invalidate).not.toHaveBeenCalled();expect(adapt.scale).toBe(1);
  for(let i=0;i<90;i++)view.sampleResolution(1/30);
  expect(adapt.scale).toBeLessThan(1);expect(invalidate).toHaveBeenCalled();
  expect(applyScale).not.toHaveBeenCalled();
  const before=adapt.scale,calls=invalidate.mock.calls.length;
  view.sampleResolution(5);expect(adapt.scale).toBe(before);expect(invalidate).toHaveBeenCalledTimes(calls);
});
