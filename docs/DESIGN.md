# PK DUEL — design contract

A 3D penalty-kick game whose core skill is **reading the opponent's body**. Browser / PWA / Android / iOS from one codebase.

## 0. Non-negotiable principles
1. **One source of truth for motion.** The same cue values drive (a) the rendered skeleton, (b) the CPU opponent's perception. Nobody - CPU included - sees anything that is not visible on the body.
2. **Early tells may lie, late tells may not.** Gaze, shoulders, stutter, arm gestures can be faked. The plant foot (after it lands) and the hips (last 120 ms), and a keeper's push-leg load + hip drop, are always truthful, at every difficulty. Difficulty scales amplitude and lead time, never truthfulness.
3. **No after-the-fact decisions.** CPU decisions are locked at a recorded time and are a function only of observations older than its reaction delay. Once `lockedAt` is set nothing changes. Every kick stores `DecisionLog` so tests can prove this.
4. **What you see is what is judged.** Save = Rapier contact between the ball and capsules placed on the keeper's rendered skeleton. Goal = ball centre + radius fully past the line, inside the frame. No dice roll decides an outcome after contact.
5. Fixed step 1/120 s, seeded RNG, no `Math.random`/`Date.now` in `src/core`. Core runs headless in Node.
6. Original names, kits, sponsors, stadium. No real teams, players or brands. No external asset downloads: geometry, textures and audio are generated in code.

## 1. World
Metres, y up. Goal line z=0, goal centre (0,0,0), posts x=±3.66, crossbar y=2.44 (inner faces), post radius 0.06, net back to z=-2.0. Pitch is +z. Penalty spot (0,0.11,11). Ball r=0.11, m=0.43.
Shooter looks toward -z, so **shooter's right = +x**. Keeper looks toward +z, so **on the keeper camera screen-right = -x**. All core code uses world x; only the input layer mirrors.
Time `t` is relative to contact: contact is t=0, run-up is negative.

## 2. Shooter
Body cues (`ShooterCues`): gazeYaw, shoulderYaw, hipYaw, plantFootYaw, approachAngle, trunkLean, backswing, stride. Yaw is radians toward +x (positive = aims at +x).
- Real biomechanics: plant foot points roughly at the target; hips open to push the ball to the kicking-foot side... concretely a right-footer opening the hips sends the ball to +x (own right), closing/wrapping across sends it to -x. Trunk leaning back = high ball, over the ball = low ball. Longer backswing + faster last strides = power. Straighter approach = instep, wider = inside foot.
- `ShooterMotion.step(dt, input)` integrates smoothed cues toward the current aim: weight of the true aim grows over time (gaze first unless faked, then shoulders, hips, plant foot), so aiming early leaks early.
- Phases: address, run-up (stride cycle, optional stutter), plant lands at t=-0.20, contact t=0, follow-through.
- A CPU shooter locks at t=-0.30, before the plant foot lands. A human may still move the aim until the release; the plant foot then keeps its old direction, which disguises the shot but costs accuracy.

### Player input (shooter mode), identical on every device
Run-up starts by tap/Space/A. During the run-up **press-and-hold charges power** (ideal hold about 0.55 s, 0.75 s = max, beyond = overcharge that lifts the ball), **drag/mouse/stick/arrows moves the aim**, **release = strike command**. Release sets the aim. Ideal release is t=-0.12. Contact itself always happens at t=0, in the animation.
- Early release: locks (and so shows) the aim early and adds error. Late: up to t=-0.02 accepted with growing error. No release: weak, inaccurate shot at the current aim.
- Moving the aim fast in the last 150 ms adds error (late switch is possible but costs precision).

## 3. Keeper
Cues (`KeeperCues`): weightShift (-1..1, +x positive), hipDrop, pushLegLoad, shoulderLean, gazeYaw, armSpread, stepPhase, footTurn.
- Real dive: load phase (small step to the dive side, hips drop, push leg bends, foot turns out), then ballistic launch, body goes horizontal, hands reach, landing on forearm/shoulder/hip, slide, recover.
- Feint: shoulderLean/gaze/arms/partial weightShift (<=60 %) that returns; never pushLegLoad+footTurn.
- Dive is parametrised by target (x,y) on the plane z≈0.35. COM is ballistic after launch; reach and time are physical (hand to a corner ~0.65-0.8 s after command). Hands may micro-adjust toward the ball at limited speed (max 0.25 m), visibly.
- Player keeper: swipe / click / keys + commit gives target; the load phase starts on the next step (visible immediately). Kick speeds 18-30 m/s give 0.40-0.62 s flight, so corners need a commit around t=-0.25..+0.05.
- If the player commits before the shooter locked, the CPU shooter may see it (its own reaction delay applies) and switch sides; the switch shows in plant foot and hips.

## 4. CPU
- Keeper: strategies `early`, `read`, `hold`, plus feints by trickery; it shifts its weight when it decides and pushes off in time with the ball; personality + memory of the player's zones (3x2, recency weighted) give a prior; delayed noisy cues give a likelihood; commit at strategy time on best expected value.
- Shooter: personality (favourite zones, technique, composure, trickery) + memory of player's dive side/timing; feints chosen by trickery; can punish early dives.
- 5 difficulties: beginner, amateur, pro, world, legend. Config scales: tell amplitude, tell lead, feint rate, reaction delay, noise, shot error, ball speed, timing window, assists. Legend stays readable: truthful late tells last >= 0.20 s for the keeper mode and CPU keeper's load is >= 0.16 s visible before its launch, reaction delay >= 0.18 s.

## 5. Layout
```
src/core/      pure TS: constants, types, rng, mathx, ball, world (Rapier), rig, motion/, ai/, difficulty, roster, match, stats, session (KickSim)
src/render/    three.js scene: character, stadium, goal net, cameras, quality
src/audio/     WebAudio synth
src/input/     pointer, keyboard, gamepad -> InputFrame
src/storage/   IndexedDB
src/i18n/      ja, en
src/ui/        React screens, HUD
src/app/       zustand store, glue
```
`src/core` imports nothing from the other folders. `three` math classes are allowed in core, three rendering is not.
