# PK, free kick and cross finishing

The standard PK matches are unchanged in rules, scoring and online settlement. Solo practice now also offers **Free kick** and **Cross finishing**. These two activities are local practice, not ranked matches, and do not grant cards, coins, or competitive records.

## Arcade PK specialist

Maya Torpedo (three stars) is a fictional specialist who dives forward and strikes the stationary penalty ball with her forehead. This is deliberately an arcade form, not a regulation football penalty. Her low drive is her signature, and ordinary timing, aim, speed, skill, keeper reactions and ball-flight adjudication are retained. The 3D forehead's local contact surface is aligned to the stationary ball at the same deterministic strike time; the player does not receive a hidden change in target or result. The acquired card can be used in a normal PK lineup or previewed through its existing card trial.

## Free kick

Choose a high/low left/centre/right target, power and curl, start the run-up, then release during the timing window. The ball starts 20 metres from goal. Three training mannequins form a real collision wall; the goalkeeper reacts to the observed trajectory after the strike, not the selected input. The crossing, wall contact, goalkeeper save and goal are determined by the simulated physical ball. The score is session-only. This initial practice mode uses a fixed distance and neutral shooting ability; After a judged attempt, review the recorded ball and both players at 50% speed. Pause, scrub from the run-up start, jump to the accepted release (if any) or physical strike, and return to the same score. Review never simulates another shot or changes the result. Free-kick multiplayer and per-card abilities are not implemented.

## Cross finishing

Receive a lofted cross with a guarded goal, read the keeper's initial stance/lane, then time a diving header into open space. The keeper precommits to an independently chosen lane and cannot read the player's chosen aim. The actual forehead contact and existing goal/keeper collision model adjudicate the attempt. Empty-goal and five-target practice remain separate. See [diving-header training](DIVING-HEADER.md) for controls, retry and recordings.

## Release compatibility

The new card ID and special form require catalog revision 3 and room protocol 7. Older clients must update before starting new online games or mutating their accounts. Already-booked protocol 6 (or supported older) rooms can settle once or return an absent-match stake; legacy clients receive no card preview from the new catalog. The booking guard rejects unbooked results and future-protocol results. Existing catalog IDs and ordering are unchanged.

This code does not publish a new version by itself. For a future release, coordinate the client and server revision, wait for old active rooms to finish, verify the release gates and existing tag, and avoid rolling the server back to a catalog that cannot understand a stored new card. Verify the new client can sign in, the retired protocol cannot start a game, and already-booked results are settled. Do not re-use the existing v0.17.0 release tag for these changes.
