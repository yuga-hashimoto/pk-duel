// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { InputHub } from './hub';

describe('last touch sample on release', () => {
  let stage: HTMLDivElement, hub: InputHub;

  beforeEach(() => {
    stage = document.createElement('div');
    stage.getBoundingClientRect = () => new DOMRect(0, 0, 390, 844);
    document.body.append(stage);
    hub = new InputHub(stage);
    hub.enabled = true;
  });
  afterEach(() => { hub.dispose(); stage.remove(); });

  function send(type: string, offset: number, time: number) {
    const e = new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerType: 'touch', pointerId: 1,
      clientX: 150 + offset, clientY: 580 - offset,
    });
    Object.defineProperty(e, 'timeStamp', { value: time });
    stage.dispatchEvent(e);
  }

  it('shoots in the direction of a flick even without a move event', () => {
    hub.reset('shooter');
    send('pointerdown', 0, 100);
    send('pointerup', 90, 140);
    expect(hub.sample(139).shot).toBeNull();
    const input = hub.sample(140);
    expect(input.start).toBe(true);
    expect(input.shot?.aim.x).toBeGreaterThan(0);
    expect(hub.sample(141).shot).toBeNull();
  });

  it('dives right once even when the last move was still within tap distance', () => {
    hub.reset('keeper');
    send('pointerdown', 0, 100);
    send('pointermove', 7, 120);
    send('pointerup', 90, 140);
    const input = hub.sample(140);
    expect(input.stay).toBe(false);
    expect(input.dive?.x).toBeLessThan(0); // mirrored keeper camera
    expect(hub.sample(141).dive).toBeNull();
  });

  it('does not divert a dive already made during movement', () => {
    hub.reset('keeper');
    send('pointerdown', 0, 100);
    send('pointermove', 90, 120);
    expect(hub.sample(120).dive?.x).toBeLessThan(0);
    send('pointerup', -90, 140);
    expect(hub.sample(140)).toMatchObject({ dive: null, stay: false });
  });

  it('keeps a stationary tap as a central block', () => {
    hub.reset('keeper');
    send('pointerdown', 0, 100);
    send('pointerup', 0, 140);
    expect(hub.sample(140)).toMatchObject({ dive: null, stay: true });
  });

  it('ignores the position of a cancelled contact', () => {
    hub.reset('keeper');
    send('pointerdown', 0, 100);
    send('pointercancel', 90, 140);
    expect(hub.sample(140)).toMatchObject({ dive: null, stay: false });
    expect(hub.touching).toBe(false);
  });
});
