import { useState } from 'react';
import { SERVER, useClub } from '../app/club';
import { avatarCard, avatarPhoto } from '../core/social';
import { portrait } from './Card';
import { useCtl, useT } from './hooks';
import './profile.css';

/** Somebody's picture: their photo, the face they chose, or else the one of `fallback`, their first taker. */
export function Avatar({ avatar, fallback }: { avatar: string; fallback: string }) {
  const photo = avatarPhoto(avatar), face = portrait(avatarCard(avatar) ?? fallback), [lost, setLost] = useState<string | null>(null), src = photo && lost !== photo ? `${SERVER}/api/photo/${photo}` : face;
  return <img className={photo && lost !== photo ? 'avatar photo' : 'avatar'} src={src} alt="" draggable={false} onError={() => setLost(photo)} />;
}

/** Hides somebody for good, with or without telling us. */
export function Shun({ target, onDone }: { target: string; onDone?: () => void }) {
  const t = useT(), ctl = useCtl(), online = useClub((s) => s.net === 'online'), [open, setOpen] = useState(false), [said, setSaid] = useState<'reported' | 'blockedDone' | 'e_offline' | null>(null);
  if (!online || target.startsWith('house:') || !target) return null;
  if (said) return <p className="shun note" role="status">{t(said)}</p>;
  const act = (what: 'report' | 'block') => void ctl.club[what](target).then(() => { setSaid(what === 'report' ? 'reported' : 'blockedDone'); onDone?.(); }, () => setSaid('e_offline'));
  if (!open) return <p className="shun"><button onClick={() => setOpen(true)}>{t('shun')}</button></p>;
  return <div className="shun open"><p className="note">{t('shunD')}</p><div><button className="line" onClick={() => act('report')}><b>{t('report')}</b></button><button className="line" onClick={() => act('block')}><b>{t('block')}</b></button><button onClick={() => setOpen(false)}>{t('cancel')}</button></div></div>;
}
