# PK, free kick and cross finishing

The standard PK matches are unchanged in rules, scoring and online settlement. Solo practice now also offers **Free kick** and **Cross finishing**. These two activities are local practice, not ranked matches, and do not grant cards, coins, or competitive records.

## Arcade PK specialist

Maya Torpedo (three stars) is a fictional specialist who dives forward and strikes the stationary penalty ball with her forehead. This is deliberately an arcade form, not a regulation football penalty. Her low drive is her signature, and ordinary timing, aim, speed, skill, keeper reactions and ball-flight adjudication are retained. The 3D forehead's local contact surface is aligned to the stationary ball at the same deterministic strike time; the player does not receive a hidden change in target or result. The acquired card can be used in a normal PK lineup or previewed through its existing card trial.

## Free kick

Choose a high/low left/centre/right target, power and curl, start the run-up, then release during the timing window. Choose the original 20-metre centre spot or a 24-metre left/right flank. The ball, aligned run-up rig, camera and physical three-mannequin wall rotate to the chosen spot; the nearest mannequin remains 9.15 metres away. Positions can change only between attempts; the score stays in the current session and the old recording is discarded when changing spots. The goalkeeper reacts to the observed trajectory after the strike, not the selected input. The crossing, wall contact, goalkeeper save and goal are determined by the simulated physical ball. An unattended run-up produces a wide physical mishit instead of a potentially scoring deflection; all selectable power steps were tested at each position. A separate five-kick challenge commits all five starting spots in advance, covers the three positions, counts only actual goals, and prepares the next wall and ball before aiming. It retains the same spot on interruption and leaves the free-practice score unchanged. The challenge is session-only. This practice mode uses neutral shooting ability. After a judged attempt, review the recorded ball and both players at 50% speed. Pause, scrub from the run-up start, jump to the accepted release (if any) or physical strike, and return to the same score. Review never simulates another shot or changes the result. Free-kick multiplayer and per-card abilities are not implemented.

## Cross finishing

Receive a lofted cross with a guarded goal, read the keeper's initial stance/lane, then time a diving header into open space. The keeper precommits to an independently chosen lane and cannot read the player's chosen aim. The actual forehead contact and existing goal/keeper collision model adjudicate the attempt. Empty-goal and five-target practice remain separate. A separate guarded five-cross challenge locks five varied feeds (covering every keeper lane), counts only actual goals, runs at full speed and keeps free scores unchanged. An interruption repeats the same committed feed; review never changes the judged progress. The set is session-only, with no rewards or saved ranking. See [diving-header training](DIVING-HEADER.md) for controls, retry and recordings.

## Release compatibility

The new card ID and special form require catalog revision 3 and room protocol 7. Older clients must update before starting new online games or mutating their accounts. Already-booked protocol 6 (or supported older) rooms can settle once or return an absent-match stake; legacy clients receive no card preview from the new catalog. The booking guard rejects unbooked results and future-protocol results. Existing catalog IDs and ordering are unchanged.

This code does not publish a new version by itself. For a future release, coordinate the client and server revision, wait for old active rooms to finish, verify the release gates and existing tag, and avoid rolling the server back to a catalog that cannot understand a stored new card. Verify the new client can sign in, the retired protocol cannot start a game, and already-booked results are settled. Do not re-use the existing v0.17.0 release tag for these changes.
