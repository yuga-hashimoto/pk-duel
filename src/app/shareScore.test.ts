import { expect, it, vi } from 'vitest';
import { scoreText, shareScore } from './shareScore';

const text = scoreText([true, false, true, true, false, true], [false, true, true, true, false, false], 'You', 'CPU');

it('keeps both rows in order, including sudden death and uneven early finishes', () => {
  expect(text).toBe('PK Stars  4–3\nYou  ●○●●○ ●\nCPU  ○●●●○ ○');
  expect(scoreText([false, false, false, true], [true, true, true], 'A', 'B')).toBe('PK Stars  1–3\nA  ○○○●\nB  ●●●');
  expect(scoreText([true, true], [false, false], 'あなた', 'CPU', 'ピケスタ')).toBe('ピケスタ  2–0\nあなた  ●●\nCPU  ○○');
});
it('opens the share sheet with anonymous content only', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  expect(await shareScore({ share }, text)).toBe('idle');
  expect(share).toHaveBeenCalledWith({ text });
});
it('does not touch the clipboard after cancellation or failed sharing', async () => {
  const writeText = vi.fn();
  for (const [name, status] of [['AbortError', 'idle'], ['NotAllowedError', 'manual']]) {
    const share = vi.fn().mockRejectedValue(new DOMException('', name));
    expect(await shareScore({ share, clipboard: { writeText } }, text)).toBe(status);
  }
  expect(writeText).not.toHaveBeenCalled();
});
it('copies when sharing is unsupported, with a manual fallback for unavailable or denied clipboard', async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error());
  expect(await shareScore({ clipboard: { writeText } }, text)).toBe('copied');
  expect(writeText).toHaveBeenCalledWith(text);
  expect(await shareScore({ clipboard: { writeText } }, text)).toBe('manual');
  expect(await shareScore({}, text)).toBe('manual');
});
