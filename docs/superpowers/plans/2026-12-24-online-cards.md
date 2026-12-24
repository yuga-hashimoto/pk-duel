# Online duels, ranking, cards and packs - plan

**Goal:** turn PK DUEL into a card-collecting, ranked, live 1v1 penalty game.
**Architecture:** all rules stay in headless `src/core`; `core/duel` holds the shared kick timeline, rollback and the room logic, wrapped by a Cloudflare Durable Object in `server/`. Cards are data in `core/cards`; looks are built from code in `render/gear`.
**Tech:** existing stack + wrangler (dev) and Workers types.
**Spec:** `docs/superpowers/specs/2026-12-24-online-cards-design.md`. Carried out in this session by Claude.

## Constraints
No randomness or clocks in `src/core` except those passed in. Original names only. Existing balance tests stay green. ja and en for every text. Nothing is deployed without the user's word.

## Review focus
1. A phone locks or loses the network mid-kick: match resumes within 15 s, otherwise is lost, never stuck. (task 5)
2. Both flick and dive in the same instant: same outcome on both screens. (tasks 1, 5)
3. A double tap on "draw" or a repeated request: coins are taken once. (task 4)
4. First start without network: starter team, CPU play, clear message on the online screens. (tasks 3, 4)
5. A client sends rubbish, others' cards, or stamps from the future: rejected, match goes on. (tasks 4, 5)

## Tasks
- [x] **1 Team skills and two-human kicks.** `core/cards/types.ts` (`Card`, `Figures`, `figuresAt(card, level)`, `shooterSkill`, `keeperSkill`), `core/session.ts` (`human: Role | 'both' | null`, `skill`, `look` input), `core/duel/timeline.ts` (`paceAt(t)`, `Timeline.realAt(step)`, `stepAt(real)`), `core/duel/duelKick.ts` (`DuelKick.add(step, side, input)`, `advance(step)`). Tests: same inputs in any arrival order give the same path; strategy table of simulated people has no dominant plan and 65-82 % goals; five-star edge <= 8 points.
- [x] **2 Sixty cards and their looks.** `core/cards/{shooters,keepers,index}.ts`, `render/gear/*`, `render/fx.ts`. Tests: ids unique, 6+ starters, every rarity filled on both sides, every gear builds under the triangle budget.
- [x] **3 Card art and screens.** `scripts/portraits.mjs` -> `public/cards/*.webp`; `ui/Card.tsx`, `ui/Collection.tsx`, `ui/Team.tsx`; CPU shootout uses the team.
- [x] **4 Server, accounts, packs.** `server/{index,hub,room}.ts`, `core/economy.ts` (`draw(rng, state, n, week)`), `app/online.ts`, `ui/Packs.tsx`. Tests: odds over 200k draws, pity, idempotent draw, wrong token refused.
- [x] **5 Live duels.** `core/duel/room.ts` (`DuelRoom` with injected clock and sender), `server/room.ts`, `app/duelFlow.ts`, `ui/Duel.tsx`. Tests: full matches with 0-300 ms delay and jitter end equal on both sides; drop, return, give up; rubbish input.
- [x] **6 Ranking, seasons, daily goals.** `core/rating.ts`, hub queries, `ui/Ranking.tsx`. Tests: Elo, tiers, month change, table order.
- [ ] **7 Polish and checks.** title screen, sounds, tutorial texts, README and DESIGN, all tests, two real browsers against a local server, Android emulator.
