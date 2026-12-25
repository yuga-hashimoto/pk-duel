# Online duels, ranking, cards and packs - design

Approved by the user on 2026-12-24.

## Why
The game is about reading another person. Players collect takers and keepers they *want*, build a team of six, and fight other people with it for a place in the ranking. Cards give character and a small edge; **the read decides the kick**.

## Goals
- Live 1v1 shootouts between people, with both teams shown as cards before the first kick.
- A team of 1 keeper and 5 takers, used online and in the CPU shootout.
- About 60 original cards: people, samurai, ninja, robots, animals, spirits, monsters. Each differs in look, kicks or stance, celebration and effect.
- Packs bought with earned coins only. Published odds, guaranteed top rarity.
- Monthly seasons with tiers and a national table.
- Everything that existed keeps working offline.

## Not goals
Real money, trading, real players' names or likenesses, chat, more than two players.
**Failure would be:** the better card wins regardless of the read; an empty queue with nothing to do; a result that differs between the two screens.

## Approaches to the opponent
People only (empty queue when few play) / CPU-driven teams only (thin reading) / **both, chosen**: look for a person for about 10 s, then play another player's team driven by the CPU, clearly labelled, with a small effect on the rating. A friend match with a 4-digit code never counts.

## Rules of a duel
- 5 kicks each in turn, sudden death after that. Taker n kicks n-th; the order repeats.
- Time slows shortly before the strike for *both* players, by a curve that depends on the kick's time only. It gives room to read and shrinks the effect of network delay.
- Mind game, tuned with simulated people so that no plan always wins: going early can be read; waiting costs reach (keeper) or accuracy (taker); fakes punish waiting. Reference goal rate 65-82 %.
- The taker may fake a look to one side during the run-up (tap left or right); the keeper may fake a step. Both are truthful in hips and feet as before.
- 9 s to start the run-up, then it starts by itself. Gone for 15 s = lost.

## Fair network play
- The server owns the clock, the seed, the inputs and the verdict. Clients run the same fixed-step simulation, apply their own input at once and the other side's on arrival, replaying the kick from its start (inputs carry the step they belong to).
- The server accepts an input at most 0.4 s old, runs the kick to its end as soon as no input can matter, and sends the outcome with the ball's path; clients follow that path.
- CPU-driven opponents run inside the same simulation on both sides.

## Cards
Rarity 1-5. Six figures of 0-99 plus an overall. Takers: pace, accuracy, curve, tricks, timing, nerve. Keepers: reflexes, spring, reach, hands, tricks, nerve. A signature kick (takers) is truer and has its own ball trail. Duplicates raise the level (max 5, +1 to every figure each); more become coins.
Limit: with equal play, a team of five-star cards scores at most 8 points (percent) more per kick than the starting team.

## Economy
Single 100 coins, ten 1000 with at least one 3-star. Odds 40 / 33 / 19 / 6.5 / 1.5 %. A five-star at the latest every 80 draws. One featured five-star a week takes half of the five-star odds. New players get six starters, 500 coins and a free ten-pack.
Win 120, loss 50, CPU-driven rival half of that. CPU matches 20, five a day. Three goals a day at 100, daily visit 100. Season end: by best tier.

## Rating
Elo from 1000, K 32 (48 in the first ten), 10 against CPU-driven teams. Tiers: Bronze, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550, Legend 1700. New month (Japan time): halfway back to 1000.

## Server
One Cloudflare Worker that also serves the web app: `Hub` (Durable Object, SQLite: accounts, cards, coins, table, queue) and `Room` (one per duel). Accounts are created silently on the device: id plus secret, only its hash is stored. All draws, coins and results are decided there. Without a server the app still works with the cards last seen.

## Builder's choice
File layout, art technique, exact figures of each card, wording.

## Changed on 2026-12-25
Stakes, streaks, rematches, free refills and the road of the season were added after looking at rivals (`docs/RIVALS.md`). A person is now looked for for about 6 s instead of 10. Real money is still not part of it.
