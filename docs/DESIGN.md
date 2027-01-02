# PK DUEL — design contract

A 3D penalty-kick game whose core skill is **reading the opponent's body**. Browser / PWA / Android / iOS from one codebase.

## 0. Non-negotiable principles
1. **One source of truth for motion.** The same cue values drive (a) the rendered skeleton, (b) the CPU opponent's perception. Nobody - CPU included - sees anything that is not visible on the body.
2. **Early tells may lie, late tells may not.** Gaze, shoulders, stutter, arm gestures can be faked. The plant foot (after it lands) and the hips (last 120 ms), and a keeper's push-leg load + hip drop, are always truthful, at every difficulty. Difficulty scales amplitude and lead time, never truthfulness.
3. **No after-the-fact decisions.** CPU decisions are locked at a recorded time and are a function only of observations older than its reaction delay. Once `lockedAt` is set nothing changes. Every kick stores `DecisionLog` so tests can prove this.
4. **What you see is what is judged.** Save = Rapier contact between the ball and capsules placed on the keeper's rendered skeleton. Goal = ball centre + radius fully past the line, inside the frame. No dice roll decides an outcome after contact.
5. Fixed step 1/120 s, seeded RNG, no `Math.random`/`Date.now` in `src/core`. Core runs headless in Node.
6. Original names, kits, sponsors, stadium. No real teams, players or brands. No external assets apart from the public-domain recordings of the whistle and the crowd ([SOUNDS.md](SOUNDS.md)): geometry, textures and the other sounds are generated in code.

## 1. World
Metres, y up. Goal line z=0, goal centre (0,0,0), posts x=±3.66, crossbar y=2.44 (inner faces), post radius 0.06, net back to z=-2.0. Pitch is +z. Penalty spot (0,0.11,11). Ball r=0.11, m=0.43.
Shooter looks toward -z, so **shooter's right = +x**. Keeper looks toward +z, so **on the keeper camera screen-right = -x**. All core code uses world x; only the input layer mirrors.
Time `t` is relative to contact: contact is t=0, run-up is negative.

## 2. Shooter
Body cues (`ShooterCues`): gazeYaw, shoulderYaw, hipYaw, plantFootYaw, approachAngle, trunkLean, backswing, stride. Yaw is radians toward +x (positive = aims at +x).
- Real biomechanics: plant foot points roughly at the target; hips open to push the ball to the kicking-foot side... concretely a right-footer opening the hips sends the ball to +x (own right), closing/wrapping across sends it to -x. Trunk leaning back = high ball, over the ball = low ball. Longer backswing + faster last strides = power. Straighter approach = instep, wider = inside foot.
- `ShooterMotion.step(dt, input)` integrates smoothed cues toward the current aim: weight of the true aim grows over time (gaze first unless faked, then shoulders, hips, plant foot), so aiming early leaks early.
- Phases: address, run-up (stride cycle, optional stutter), plant lands at t=-0.20, contact t=0, follow-through.
- A CPU shooter locks at t=-0.30, before the plant foot lands. A human may flick after that; the plant foot then points nowhere, which disguises the shot.

### Player input (shooter mode)
The eyes belong on the keeper, so nothing on screen has to be aimed at. **One swipe** (`input/flick.ts`) starts the run-up and decides the whole kick. A line from the ball to the goal is taken literally: the ball goes where the finger left (`Sight` maps the screen to the goal plane). Anywhere else on the screen the older rule holds; whoever taps (or holds) first starts running and swipes later. The older rule: direction = side (as a line drawn from the ball in the camera's perspective), length = height, speed = pace, shape = technique (bent = curl or outside, S = knuckle, short and quick = low, long and gentle = chip, hard = laces). Resting, pulling back first and lifting late are ignored. Keys and gamepads: direction + button, hold = pace, kick from the list.
- `input/hub.ts` turns events into what the hands did, `input/intent.ts` decides what that means at this moment. A swipe made before t=-0.72 is a plan: another one replaces it, otherwise it is struck at t=-0.40 (earlier than somebody who waits, so it is easier to read: 91/88/76/71/69 % goals from beginner to legend, against about 90 % at t=-0.15). While the ball waits only lifting the finger counts, so there is time to aim. A ring on the goal shows where the kick would go.
- Flicks count from t=-1.0 to -0.02 and are clean until about -0.05; later ones scatter. No flick: the ball is skied over the bar, so doing nothing never scores. Every ball that is struck gets as far as the goal; none dies on the grass. In a duel a flick that a slow frame or a lost line delivers late still is the kick (`lastShot`). Contact always happens at t=0 in the animation.
- Before the flick the body is neutral and gives nothing away. After it, hips and plant foot tell the truth, so an early decision can be read.
- From t=-0.72 the shooter's time slows to `cfg.focus` (0.32-0.35) until the flick. The simulation itself is unchanged: CPU reactions are in simulation time, the player's are measured in real time (`KickSim.rate`).
- High balls scatter more (`HIGH_RISK`): under the bar they cannot be reached, so precision is the price. Easier levels pull a flick that just misses back to the frame.
- Against a player the keeper ignores a neutral body, sometimes waits until the last moment, picks a height, and adjusts the gloves further (`VERSUS_YOU`).
- Simulated players with 5 degrees / 12 % thumb error, 600 kicks per level, watching vs guessing: 99/91, 96/86, 91/81, 86/78, 83/72 %.

### Kicks, run-ups and forms
`core/kick.ts` holds one table for both sides. Seven techniques differ in pace, spread, spin, tell strength, run-up angle and swing (`SWINGS` in `shooterMotion.ts`). Curl and outside spin opposite ways (Magnus); a knuckleball has no spin but a smooth deterministic side force fixed at the strike; the low drive skims (`solveSkim`), so its height cannot be chosen. Five run-ups change duration, stops, a hop, pace, spread and how late the tells start. Nobody picks a run-up: it belongs to the card. Each of the 26 forms (`core/motion/forms.ts`) names one of the five run-ups, sometimes an angle of approach, and a show for arms, trunk and feet before, during and after the kick; `flairOf(id)` makes two cards with the same form move a little differently. A form is theatre only: `ShooterCues`, the clock of the run, the hop and the hold, and the foot at contact are the same as without it, and arms and trunk are back to the usual swing by t=-0.2 (`forms.test.ts`). Both sides derive the run-up from the taker's card (`setupOf`), so the server ignores anything a client says about it. Only staged practice may name another (`KickOptions.runUp`). The technique comes from the flick.

### Calibration with real penalties
`core/realData.ts`: totals from 1026 penalties in StatsBomb Open Data, plus published figures (sources in the file). The eight takers' zone weights average to the real distribution. Reference level is *world class*: CPU v CPU goal rate, corners, distance from the centre and pace are compared with the real numbers in `variety.test.ts`. Measured over 640 kicks: goals 69 % (real 72 %), off target or frame 8 % (9 %), median pace 21.4 m/s (21.3). Known gap: shots at the low natural corner are saved more often (38 % against 24 %), because a CPU keeper reads a CPU taker better than people read people.

## 3. Keeper
Bodies are 1.79-2.01 m (`scalePose`), stances are data (`STANCES`), and there are four kinds of save: two-handed dive, one-handed stretch for the corners, a spread that uses the legs, and a standing block. Clean catches are rare, as in real matches. At push-off the player's jump is timed to the ball that can already be seen.
**Straight at him** (`KeeperMotion.meet`): a ball within 0.85 m of a keeper who is still on his feet is met without any input, body and both hands behind it, at any height under the bar, for people and the CPU alike. It is still a contact, not a rule: whoever has thrown himself to a side has left the middle open. `saves.test.ts` fires balls of every kind, pace and height at every keeper.
Cues (`KeeperCues`): weightShift (-1..1, +x positive), hipDrop, pushLegLoad, shoulderLean, gazeYaw, armSpread, stepPhase, footTurn.
- Real dive: load phase (small step to the dive side, hips drop, push leg bends, foot turns out), then ballistic launch, body goes horizontal, hands reach, landing on forearm/shoulder/hip, slide, recover.
- Feint: shoulderLean/gaze/arms/partial weightShift (<=60 %) that returns; never pushLegLoad+footTurn.
- Player input: a swipe counts wherever and with whichever finger it begins, on the buttons as well. Before t=-0.75 it is only a fake step and the dive is kept; a tap means "hold the middle" from t=-0.35. In a duel a dive after `LAST_INPUT` is not judged, but the player still sees it.
- The keeper sees their own gloves (`render/ownHands.ts`), which reach out in the frame of the command, before the body leaves the ground.
- Dive is parametrised by target (x,y) on the plane z≈0.35. COM is ballistic after launch; reach and time are physical (hand to a corner ~0.65-0.8 s after command). Hands may micro-adjust toward the ball at limited speed (max 0.25 m), visibly.
- Player keeper: swipe / click / keys + commit gives target; the load phase starts on the next step (visible immediately). Kick speeds 18-30 m/s give 0.40-0.62 s flight, so corners need a commit around t=-0.25..+0.05.
- If the player commits before the shooter locked, the CPU shooter may see it (its own reaction delay applies) and switch sides; the switch shows in plant foot and hips.

## 4. CPU
- Keeper: strategies `early`, `read`, `late`, `hold`; early divers may be drawn out by a run-up that stops or hops (they see the pause with their normal delay); every keeper remembers balls down the middle; plus feints by trickery; it shifts its weight when it decides and pushes off in time with the ball; personality + memory of the player's zones (3x2, recency weighted) give a prior; delayed noisy cues give a likelihood; commit at strategy time on best expected value.
- Shooter: personality (favourite zones, technique, composure, trickery) + memory of player's dive side/timing; feints chosen by trickery; can punish early dives.
- A shooter who sees a fake step (weight goes, leg not loaded) may fall for it and choose the other side: `bait`.
- 5 difficulties: beginner, amateur, pro, world, legend. Config scales: tell amplitude, tell lead, feint rate, reaction delay, noise, shot error, ball speed, timing window, assists. Legend stays readable: truthful late tells last >= 0.20 s for the keeper mode and CPU keeper's load is >= 0.16 s visible before its launch, reaction delay >= 0.18 s.

## 4b. Duels between people
Design: `docs/superpowers/specs/2026-12-24-online-cards-design.md`.
- `core/duel/timeline.ts` maps steps to real time; the slow part before the strike is the same for both and depends on nothing else. `HEAVY` makes a dive as slow as in reality, so a corner has to be chosen before the strike.
- `DuelKick` is a kick plus the list of moves with the step they belong to. A late move replays the kick from its first step (about 27 us per step on a laptop), so the order of arrival cannot matter. Clients blend the correction over 0.16 s.
- `DuelRoom` (server, no sockets inside) opens kicks, stamps moves (at most 0.4 s old, never from the future), judges 0.2 s after the last useful moment and sends moves, outcome and the ball's path. `DuelClient` is the other end.
- `people.ts` models two humans (0.26 s to see, 0.13 s to act, network on top). Goals in percent, 140-300 kicks each: watch v late 74, watch v early guess 90, early decision v late 45, fake look v reader 90, fake step v watcher 51, v patient watcher 65. The best mix for both sides is about 68. `mindgame.test.ts` pins the order, `edge.test.ts` the size of the card advantage and that every figure does something.
- A side driven by the CPU runs inside the simulation on both ends (`cpuConfig(level)`); watching it scores 90 % at level 0 and 74 % at level 1.
- That keeper and taker remember what you did at this table (`KickSpec.seen`, `trait`): the same kick every time falls from about 95 % to 15 % within seven kicks at a middling level. Without this, kicking down the middle beat every CPU-driven team, and now coins are at stake.
- Figures of a card become a `ShooterSkill` or `KeeperSkill` (`core/cards/skills.ts`). Every level adds `PER_LEVEL` to all six, up to `MAX_LEVEL`, and nothing is capped at 99. Goals per kick, everybody at 66: about 67 %; a taker at 112: 78 %; a keeper at 112: 61 %. Matches against the starting team with equal reads: starting team at level 10 62 %, three stars at level 3 60 %, four at 5 70 %, five at 10 75 %. Pace beats a keeper who waits (84 %); reflexes or spring take it back (75 %), both together 70 %. CPU takers and keepers keep using their personality.
- Accounts, draws and results live in `server/accounts.ts` only. Settling a match and drawing are idempotent.
- Reactions (`core/reactions.ts`, `core/motion/reactionMotion.ts`): the six stamps are also gestures, laid over the pose just before drawing, so neither the simulation, the server nor the replay knows of them. A body is borrowed only before the run-up and after the verdict. The CPU answers on the device (`cpuAnswer`, `cpuMood`); between people the relayed stamp is all that is sent.
- `DuelTable` owns one pair of people and as many matches as they want: after a match both may ask for another one (`AGAIN.wait`), the other side kicks first, and every match has its own id (`room#n`) and its own stake.
- Stakes (`VENUES`) are taken before a match starts and kept in the table `stakes` until it is settled. A match that never began (`absent`) and one without a result for 30 minutes give them back, so nobody loses coins to a broken line on our side. Leaving loses, and so does a player without contact for 10 s: 4 s without any message already counts as away, socket open or not. If both are gone when it runs out, that is `absent` too. Arriving before the start may take 15 s.
- The first ten matches (`ROOKIE`) are played in the cheapest place without a stake: a loss costs nothing, a win brings the usual amount and every goal pays. Whoever plays more has more, until the stakes begin.
- Coins become strength in two ways: `TRAIN` (a sure level, dearer each time and for rarer cards) and cards (`draw`, or `SHELF`, three of the day). `train` names the level it starts from and `buy` works once a day per card, so a repeated request cannot pay twice. `PIGGY` fills with matches, won or lost, and opens with a card of three stars or better.
- A draw, the piggy bank and the road name the odds the app shows and the number of cards it knows (`ODDS_SHOWN`); if they are not the server's, the answer is `old` and nothing is given or taken, so an old app never receives a player it cannot show.
- Limits come from the purse, not from a stamina bar: no coins, no ranked match. `REFILL` and five CPU matches a day are the way back.
- The road of a season (`ROAD`) belongs to the account and is free. Gifts nobody collected are handed over when the month changes.

## 4c. Screens
Five places at the bottom (`Dock`: home, friends, cards, ranking, shop), a dot where something is waiting. Home has one button that starts a match, the stake above it, the streak below it, the free coins, the season and one line to practice; on a phone held upright your first taker stands behind it. Anything new has to fit into one of the five or replace something. Coins are earned (or won by watching a video) and never sold. Money buys gems and the season pass, in the apps only; gems are never staked and never become coins (`core/shop.ts`). The first visit is two kicks long; the ten-step course is under practice. In a match there is one button for help. No pop-ups at the start and no forced advertising: a video plays only when its button is pressed. Why: `docs/RIVALS.md`.
Screens say as little as possible: names, numbers and buttons, no sentences that explain them. What stays in words is what a player must know before deciding (odds, what money buys, losing the stake, a team driven by the CPU, privacy) and what went wrong. An explanation that is wanted sits behind a tap.
A card (`ui/Card.tsx`) shows the player, the colour of the rarity (steel, green, blue, violet, gold) and one number, the strength. Name, stars, level and figures are on its page.

## 5. Picture
Special characters are the same rigged body with costume parts welded to its bones (`render/gear`), so they move, dive and collide exactly like everybody else; costumes never change what is judged. `render/fx.ts` draws the trail of a signature kick. Card portraits are photographs of the same models (`dev/portraits.ts`, `npm run portraits`): take them again whenever bodies, faces or costumes change.

- **Faces** (`face.ts`): one parametric skull with real measures (nose, brow, jaw, lips, ears, neck). `faceOf(look)` gives everybody their own, always the same. Lids and jaw turn in the vertex shader (`Character.express`, `Character.shout`): blinking, effort at the strike and in the dive, shouting after a goal. Hair and beard are eleven thin shells of strands (`hair.ts`, high tier only); below that they are painted.
- **Bodies**: relief and gloss maps painted from code (`surface.ts`), ambient shading per vertex, hems that trail the movement, a dark spot under every boot that touches the grass.
- **Film** (`post.ts`, medium and high): the scene is drawn into a linear half-float target; bloom, vignette, tone mapping, a grade per ambience and a little grain are applied once at the end. The low tier draws straight to the screen, so nothing may depend on this pass to be readable.
- **Stands** (`stadium.ts`, `fans.ts`): sixteen painted spectators, calm and cheering, in blocks with aisles; flags, LED boards and roof lamps. They and the sky are a separate scene, rendered small, blurred like a long lens (radius from focal length and focus distance) and laid behind the play (`backdrop.ts`).
- **Everybody else** (`extras.ts`): both teams arm in arm on the halfway line, referee, assistant, photographers and stewards. Baked once into plain triangles without skeletons. They react to a goal or a save, never before it: nothing outside the two players may hint at what happens. Budget: 70 000 triangles together, tested.
- **Pitch** (`pitch.ts`): one shader with analytic lines, mowing stripes that depend on the viewing angle, wear, and thin shells of real-height blades near the play.
- **Ambience** (`ambience.ts`): four skies set light, reflections, rain, grade and the light on the crowd.
- **Camera** (`cameras.ts`): the taker's view keeps the whole goal on the screen from the walk to the ball until the shot is over, on a tall phone as well as on a wide screen (tested). The pan after the ball is small, and nothing zooms in on the keeper.

## 5b. Sound
At the first tap the recorded whistle and voices are fetched from `public/audio` (cached for offline play) and everything else is synthesised in small slices (`audio.ts`). Two stretches of recorded murmur of different length lie left and right, a quiet song before the kick, a whistle for every kick, whistles from the stands at a taker who is not yours, silence while the taker runs, then what `cues.ts` says: the whistle for a goal, a roar and applause when it is good for the player, an ooh or a groan with the other end cheering far away when it is not. The roar dies down before the next kick, and three blasts end the match. Contacts, voices and the whistle go through a synthetic echo of the bowl; interface clicks and the heartbeat stay dry. Contacts are placed left or right where the camera sees them. Rain only falls when it is chosen in the settings.

## 5c. Ball
`ball.ts` holds the single flight model for prediction, play and server: gravity, Magnus force, and drag that doubles below about 12 m/s (drag crisis). `solveLaunch` compensates, so aim is unaffected; what changes is the time of flight and how a parried ball dies. On the ground the ball loses about 0.75 m/s per second.

## 6. Layout
```
src/core/      pure TS: constants, types, rng, mathx, ball, world (Rapier), rig, motion/, ai/, difficulty, roster, match, stats, session (KickSim)
src/render/    three.js scene: character, stadium, goal net, cameras, quality
src/audio/     WebAudio: synth and recordings
src/input/     pointer, keyboard, gamepad -> InputFrame
src/storage/   IndexedDB
src/i18n/      ja, en in the source; 30 more in locales/, fetched when used; RTL turns text only
src/ui/        React screens, HUD
src/app/       zustand stores, glue, account (club.ts), match sockets (duelLink.ts)
server/        Cloudflare Worker: Hub (accounts, table, queue), Room (one match)
```
`src/core` imports nothing from the other folders. `three` math classes are allowed in core, three rendering is not.
