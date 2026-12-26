import { COURSES } from '../app/scenarios';
import { useGame } from '../app/store';
import { KICKS_EACH } from '../core/match';
import { cardOf } from '../core/cards';
import { DIFFICULTIES } from '../core/difficulty';
import { reasonText } from '../i18n';
import { Avatar } from './Avatar';
import { useCtl, useMenuNav, useT } from './hooks';
import { Feints, kickKey, KickPicker } from './Kicks';
import { DuelBits, Matchup, useTeamName, Versus } from './Online';

function Dots({ kicks, slots }: { kicks: readonly boolean[]; slots: number }) {
  const n = Math.max(slots, kicks.length), from = n > 10 ? n - 5 : slots === KICKS_EACH && n > KICKS_EACH ? n - KICKS_EACH : 0;
  return <span className="dots">{Array.from({ length: n - from }, (_, i) => { const k = kicks[i + from]; return <i key={i} data-k={k === undefined ? '' : k ? 'in' : 'out'} />; })}</span>;
}

function Score() {
  const t = useT(), named = useTeamName(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang), so = h.mode === 'shootout' || h.mode === 'duel', m = useGame((s) => s.duel?.match);
  const opp = cardOf(h.opponent)?.profile, count = (k: readonly boolean[]) => k.filter(Boolean).length, face = (seat: number) => { const p = m!.players[seat]!; return <Avatar avatar={p.avatar ?? ''} fallback={p.squad.takers[0]!} />; };
  if (h.mode === 'tutorial' || h.mode === 'practice') return <div className="score solo"><b>{t(h.mode)}</b><span className="who">{opp?.name[lang]}</span></div>;
  return (
    <div className="score">
      <div className="side you">{m && face(m.seat)}<b>{m ? m.players[m.seat].name : t('you')}</b><Dots kicks={h.you} slots={so ? KICKS_EACH : 10} /><strong>{count(h.you)}</strong></div>
      {so ? <div className="side cpu"><strong>{count(h.cpu)}</strong><Dots kicks={h.cpu} slots={KICKS_EACH} /><b>{m ? named(m.players[m.seat ? 0 : 1]) : t('cpu')}</b>{m && face(m.seat ? 0 : 1)}</div> : null}
      <div className="meta">{h.stake ? <em>{t(h.stake)}</em> : null}<span>{t('kickN', { n: h.kick })}</span>{m ? m.stake > 0 && <span className="coin">{(m.stake * 2).toLocaleString()}</span> : <span>{t(h.difficulty)}</span>}<span className="who">{opp?.name[lang]}</span></div>
    </div>
  );
}

function Banner() {
  const t = useT(), h = useGame((s) => s.hud), lang = useGame((s) => s.lang);
  if (!h.outcome || h.replay) return null;
  const w = DIFFICULTIES[h.difficulty].window * 1000, tm = h.timing;
  return (
    <div className={`banner ${h.success ? 'good' : 'bad'}`} role="status">
      <strong>{t(h.outcome)}</strong>
      {h.reason && <p>{reasonText(lang, h.reason)}</p>}
      <div className="chips">
        {h.signature && <span className="sig">{t('sigUsed')}</span>}<span>{t(kickKey(h.technique))}</span>
        {h.speed !== null && <span>{t('speed', { n: h.speed })}</span>}
        {h.reaction !== null && <span>{t('reaction', { n: h.reaction })}</span>}
        {tm !== null && <span>{t(tm < -280 ? 'early' : tm > w ? 'late' : 'perfect')}</span>}
      </div>
    </div>
  );
}

function TutorialCard() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), tu = h.tutorial;
  if (!tu) return null;
  const course = COURSES[tu.course], s = course[tu.step]!, last = tu.step === course.length - 1, over = h.outcome !== null;
  return (
    <aside className="tut" data-menu>
      <small>{tu.step + 1} / {course.length}</small><h3>{t(s.title)}</h3><p>{t(s.body)}</p>
      <div>{(tu.watch || tu.done) && <button data-primary onClick={() => ctl.tutorialNext()}>{t(!last ? 'next' : tu.course === 'first' ? 'toMatch' : 'tutDone')}</button>}{over && !tu.watch && !tu.done && <span>{t('tryAgain')}</span>}<button className="ghost" onClick={() => ctl.quit()}>{t('skip')}</button></div>
    </aside>
  );
}

export function Play() {
  const t = useT(), ctl = useCtl(), h = useGame((s) => s.hud), ja = useGame(s=>s.lang==='ja'), paused = useGame((s) => s.paused), versus = useGame((s) => s.duel?.phase === 'versus');
  if (versus) return <div className="hud"><Versus />{paused && <Pause />}</div>;
  return (
    <div className={`hud ${h.replay ? 'letter' : ''}`}>
      <Score />
      <button className="pause" aria-label={t('pause')} onClick={() => ctl.pause()}><i /><i /></button>
      {h.intro && !h.tutorial && <div className={h.taker ? 'intro up' : 'intro'}>{t(h.role === 'shooter' ? 'roleShoot' : 'roleKeep')}</div>}
      {h.hint && (h.keys || !h.choosing) && <div className="hint">{t(h.hint)}</div>}
      <Matchup /><KickPicker /><Feints /><DuelBits />
      <Banner />
      {h.mode === 'practice' && h.outcome && <div className="drill-controls" data-menu onPointerDown={e=>e.stopPropagation()}>{h.replay ? <>{h.reviewInfo&&<p className="review-info">{ja?'時間':'Time'} {h.reviewInfo.time} · {ja?'操作':'Input'} {h.reviewInfo.input} · {ja?'自分の横方向':'Your x'} {h.reviewInfo.mine} m · {ja?'相手の横方向':'Opponent x'} {h.reviewInfo.opponent} m</p>}<button onClick={()=>ctl.practiceToggle()}>{h.reviewPaused?(ja?'再生':'Play'):(ja?'停止':'Pause')}</button><button onClick={()=>ctl.practicePlant()}>{ja?'軸足付近':'Plant phase'}</button><button onClick={()=>ctl.practiceSeek(0)}>{ja?'キック':'Strike'}</button><button onClick={()=>ctl.practiceAngle()}>{ja?'視点':'Angle'}</button></> : <button onClick={()=>ctl.practiceReview()}>{ja?'見返す':'Review'}</button>}<button onClick={()=>ctl.practiceRetry()}>{ja?'同じ条件で再挑戦':'Retry same setup'}</button><button onClick={()=>ctl.practiceNext()}>{t('next')}</button></div>}
      {h.replay && h.mode !== 'practice' && <div className="replay"><b>{t('replay')}</b><span>{t('trueTell')}</span><small>{t('tapSkip')}</small></div>}
      <TutorialCard />
      {paused && <Pause />}
    </div>
  );
}

function Pause() {
  const t = useT(), ctl = useCtl(), duel = useGame((s) => s.duel !== null); useMenuNav(true);
  if (duel) return <div className="veil" data-menu><h2>{t('online')}</h2><button className="big" data-primary autoFocus onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button onClick={() => ctl.quit()}>{t('giveUp')}</button><p>{t('giveUpD')}</p></div>;
  return <div className="veil" data-menu><h2>{t('pause')}</h2><button className="big" data-primary autoFocus onClick={() => ctl.resume()}><b>{t('resume')}</b></button><button onClick={() => ctl.restart()}>{t('restart')}</button><button onClick={() => ctl.quit()}>{t('quit')}</button></div>;
}

