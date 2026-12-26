import { describe, expect, it } from 'vitest';
import { cancelled, offered } from './signin';

describe('sign-in buttons', () => {
  const all = { google: 'w', googleIos: 'i', apple: 's' }, none = { google: '', googleIos: '', apple: '' };
  it('show only what is set up, and Apple not on Android', () => {
    expect(offered(all, 'web')).toEqual({ google: true, apple: true }); expect(offered(all, 'ios')).toEqual({ google: true, apple: true }); expect(offered(all, 'android')).toEqual({ google: true, apple: false });
    expect(offered(none, 'web')).toEqual({ google: false, apple: false }); expect(offered({ ...all, googleIos: '' }, 'ios').google).toBe(false);
  });
  it('know when somebody just closed the sheet', () => {
    expect(cancelled({ code: 'SIGN_IN_CANCELED' })).toBe(true); expect(cancelled({ error: 'popup_closed_by_user' })).toBe(true); expect(cancelled(new Error('network'))).toBe(false);
  });
});
