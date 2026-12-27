import { beforeAll, describe, expect, it } from 'vitest';
import { dragCoefficient, predictCrossing, solveLaunch } from './ball';
import { BALL_R, GOAL_H, GOAL_HALF_W, NET_DEPTH, POST_R } from './constants';
import { BALL_SPOT, kickSigma, strike } from './kick';
import { KeeperMotion } from './motion/keeperMotion';
import { Rng } from './rng';
import type { KickCommand, Vec2, Vec3 } from './types';
import { initPhysics, PkWorld } from './world';

const still: Vec3 = { x: 0, y: 0, z: 0 };
let world: PkWorld;
beforeAll(async () => { await initPhysics(); world = new PkWorld(); });

function shoot(target: Vec2, speed: number, spin = still) {
  world.reset(); world.kick(solveLaunch(BALL_SPOT, target, speed, spin), spin);
  for (let i = 0; i < 480 && !world.outcome; i++) world.step();
  return world.outcome;
}

describe('ball flight', () => {
  it('hits any point of the goal at any speed and spin', () => {
    for (const x of [-3.4, 0, 3.4]) for (const y of [0.3, 2.2]) for (const speed of [14, 22, 30]) for (const s of [-30, 0, 30]) {
      const spin = { x: 5, y: s, z: 0 }, c = predictCrossing(BALL_SPOT, solveLaunch(BALL_SPOT, { x, y }, speed, spin), spin, 0, false)!;
      expect(Math.hypot(c.x - x, c.y - y)).toBeLessThan(0.01);
    }
  });
  it('side spin bends the path by a believable amount', () => {
    const v = { x: 0, y: 3, z: -25 }, bend = predictCrossing(BALL_SPOT, v, { x: 0, y: 25, z: 0 }, 0)!.x;
    expect(Math.abs(bend)).toBeGreaterThan(0.35); expect(Math.abs(bend)).toBeLessThan(1.2);
  });
  it('a struck ball keeps its pace, a slow one feels the air twice as much', () => {
    expect(dragCoefficient(25)).toBeLessThan(0.24); expect(dragCoefficient(8)).toBeGreaterThan(dragCoefficient(25) * 1.8);
    for (let v = 1; v < 35; v++) expect(dragCoefficient(v + 1)).toBeLessThanOrEqual(dragCoefficient(v));
  });
  it('a ball rolling over the grass slows down evenly and comes to rest', () => {
    world.reset(); world.kick({ x: 3, y: 0, z: 0 }, { x: 0, y: 0, z: -3 / BALL_R }); const speed: number[] = [];
    for (let i = 0; i < 720; i++) { world.step(); if (i % 120 === 119) speed.push(Math.hypot(world.ball.vel.x, world.ball.vel.z)); }
    expect(speed[0]).toBeGreaterThan(1.2); expect(speed[0]).toBeLessThan(2.7); for (let i = 1; i < speed.length; i++) expect(speed[i]).toBeLessThanOrEqual(speed[i - 1]! + 1e-3); expect(speed[5]).toBeLessThan(0.05); expect(world.ball.pos.x).toBeGreaterThan(2.5);
  });
  it('the physics world follows the same path as the prediction', () => {
    for (const y of [0.7, 2]) {
      const spin = { x: 8, y: 14, z: 0 };
      shoot({ x: 2.5, y }, 23, spin);
      expect(world.crossing!.x).toBeCloseTo(2.5, 1); expect(Math.abs(world.crossing!.y - y)).toBeLessThan(0.03);
    }
  });
});

describe('goal, frame and net', () => {
  it('counts only a ball that is fully inside', () => {
    expect(shoot({ x: 3.3, y: 0.5 }, 22)).toBe('goal');
    expect(shoot({ x: 4.2, y: 1 }, 22)).toBe('miss');
    expect(shoot({ x: 0, y: 3 }, 24)).toBe('miss');
  });
  it('hits both posts and the bar', () => {
    for (const s of [-1, 1]) { shoot({ x: s * (GOAL_HALF_W + POST_R), y: 1 }, 24); expect(world.touchedPost).toBe(true); }
    shoot({ x: 1, y: GOAL_H + POST_R }, 24); expect(world.touchedPost).toBe(true);
  });
  it('stops the ball in the net and lets it drop', () => {
    shoot({ x: 1, y: 1.8 }, 28);
    for (let i = 0; i < 300; i++) { world.step(); expect(world.ball.pos.z).toBeGreaterThan(-2.7); }
    expect(world.ball.pos.y).toBeLessThan(0.3);
    expect(world.ball.pos.y).toBeGreaterThan(BALL_R - 0.03);
  });
  it('holds even the hardest shot in the net, whatever the height or corner', () => {
    for (const speed of [26, 31, 38]) for (const target of [{ x: 0, y: 0.3 }, { x: 2.8, y: 1.2 }, { x: -3, y: 2.2 }]) {
      world.reset(); world.kick(solveLaunch(BALL_SPOT, target, speed, still), still);
      for (let i = 0; i < 240; i++) {
        world.step();
        expect(world.ball.pos.z, `${speed} ${JSON.stringify(target)}`).toBeGreaterThan(-NET_DEPTH);
        expect(Number.isFinite(world.ball.pos.x)).toBe(true);
      }
      expect(world.outcome).toBe('goal');
    }
  });
  it('stops low and high shots against the sloping net where it is drawn', () => {
    for (const [target, minZ, maxZ] of [
      [{ x: 0, y: 0.3 }, -NET_DEPTH, -1.5],
      [{ x: 0, y: 2.2 }, -1.3, -0.9],
    ] as const) {
      world.reset(); world.kick(solveLaunch(BALL_SPOT, target, 31, still), still);
      for (let i = 0; i < 300; i++) world.step();
      expect(world.ball.pos.z, JSON.stringify(target)).toBeGreaterThan(minZ);
      expect(world.ball.pos.z, JSON.stringify(target)).toBeLessThan(maxZ);
    }
  });
  it('keeps a rebound that flies back up the pitch on solid ground', () => {
    world.reset(); world.kick({ x: 0, y: 2, z: 30 }, still);
    for (let i = 0; i < 900; i++) world.step();
    expect(world.ball.pos.z).toBeLessThan(110);
    expect(Number.isFinite(world.ball.pos.y)).toBe(true);
    expect(world.ball.pos.y).toBeGreaterThan(-0.01);
  });
});

describe('saves are contacts with the visible body', () => {
  it('never tunnels through a standing keeper at top speed', () => {
    for (const y of [0.9, 1.1, 1.3]) {
      const k = new KeeperMotion();
      world.reset(); world.setKeeper(k.pose, true);
      const spin = still; world.kick(solveLaunch(BALL_SPOT, { x: 0, y }, 31, spin), spin);
      for (let i = 0; i < 400 && !world.outcome; i++) { world.setKeeper(k.pose); world.step(); }
      expect(world.touchedKeeper).toBe(true); expect(world.outcome).toBe('saved');
    }
  });
});

describe('strike error', () => {
  const cmd = (o: Partial<KickCommand>): KickCommand => ({ aim: { x: 2.8, y: 0.6 }, power: 0.75, timingError: 0, technique: 'inside', curl: 0, ...o });
  const k = { window: 0.044, errorScale: 1, accuracy: 0.8, shotPower: 0.4 };
  it('grows smoothly with lateness; deciding early costs no accuracy', () => {
    expect(kickSigma(cmd({}), k)).toBeLessThan(0.12);
    expect(kickSigma(cmd({ timingError: 0.03 }), k)).toBe(kickSigma(cmd({}), k));
    let last = 0;
    for (const e of [0, 0.05, 0.08, 0.12, 0.2]) { const s = kickSigma(cmd({ timingError: e }), k); expect(s).toBeGreaterThanOrEqual(last); last = s; }
    expect(last).toBeGreaterThan(0.5);
    expect(kickSigma(cmd({ timingError: -0.5 }), k)).toBe(kickSigma(cmd({}), k));
  });
  it('overcharging lifts the ball', () => {
    const mean = (p: number) => { const r = new Rng(4); let y = 0; for (let i = 0; i < 200; i++) y += strike(cmd({ power: p }), k, r).target.y; return y / 200; };
    expect(mean(1.25)).toBeGreaterThan(mean(0.8) + 0.5);
  });
});
