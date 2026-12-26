import type { Profile } from './account';

/** Signing in, pictures and reports: what both sides need to know. */
export type Provider = 'apple' | 'google';
export const PROVIDERS: readonly Provider[] = ['apple', 'google'];
/** Client ids of the providers; public. Empty = that way of signing in is not set up. */
export interface AuthConfig { google: string; googleIos: string; apple: string }
/** `token` when this device now belongs to another account */
export interface LoginReply { profile: Profile; token?: string }

/** `side`: pixels; `perDay`: photos one player may try, `perDayAll`: everybody together; `totalBytes`: all photos kept; `strikes`: different rivals reporting after which name and photo are hidden */
export const PHOTO = { side: 256, maxSide: 512, maxBytes: 60_000, perDay: 10, perDayAll: 1000, totalBytes: 1_000_000_000, strikes: 3 } as const;

/** A picture is '' (not chosen), 'card:<id>' or 'photo:<32 hex>'. */
export const avatarCard = (a: string): string | null => (a.startsWith('card:') ? a.slice(5) : null);
export const avatarPhoto = (a: string): string | null => (/^photo:[0-9a-f]{32}$/.test(a) ? a.slice(6) : null);

/** Width and height from the frame header, or null when this is not a JPEG. */
export function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  for (let i = 2; i + 9 < b.length; ) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    // Start of frame: C0–CF, except the tables C4, C8 and CC.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return { height: (b[i + 5]! << 8) | b[i + 6]!, width: (b[i + 7]! << 8) | b[i + 8]! };
    i += 2 + ((b[i + 2]! << 8) | b[i + 3]!);
  }
  return null;
}
