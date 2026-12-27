import { Group, Scene } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { CharacterSpec } from './character';
import { CLUBS, SHOOTERS } from '../core/roster';
import { GameView } from './gameView';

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
