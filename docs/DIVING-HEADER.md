# Offline diving-header training

A header cannot be a valid penalty kick. The solo training menu therefore offers a separately labelled cross drill against an **empty goal**, at a fixed 75% training pace, with no coins, ranks, normal PK records, cards or rewards.

- A ball follows a lofted gravity arc from alternating sides of the penalty area, with varying arrival time. It cannot score on its own.
- Press left, centre or right shortly before the descending cross reaches the diving player's forehead; use keyboard keys 1/2/3 or gamepad menu selection/confirm. Once committed, the direction is locked.
- The humanoid uses the normal rig and fixed limb lengths for crouch, forward takeoff, extension and braced landing. A small forehead patch in bone-local coordinates is transformed into world space every 1/120 second. A contact can occur only during the diving movement when the ball sphere overlaps that actual patch in front of the head. Too early, late or absent input produces no header.
- Contact transfers the exact ball position and orientation to the existing Rapier world. The requested aim changes the physical launch velocity, then the normal gravity, drag, post, goal-line and net simulation decides whether the whole ball enters the goal. The ball continues after the counted result.
- The session score is temporary. Backgrounding or losing graphics discards an unjudged cross without changing the score; the next serve starts cleanly. Returning to standard PK restores its normal renderer and world, including the penalty spot.

This is an intentionally isolated training drill rather than a new ranked kick technique. Incoming crosses use a gravity-only training trajectory; the outgoing header reuses the normal flight model. No goalkeeper or corner/set-piece rules are simulated here.

## Optional five-cross target challenge
Choose the target challenge within the header practice screen. The first three lanes are shuffled so each is used once, followed by two more in a second shuffled bag. The marked left/centre/right third is the actual goal-line crossing area. A goal in a different third is explicitly a target miss; failed contact and other non-goals cannot score. Exactly five judged crosses finish the set, and a background interruption keeps the same unjudged target. Free practice and challenge tallies remain separate during the screen session, with no records, coins or other persistent state changes.
