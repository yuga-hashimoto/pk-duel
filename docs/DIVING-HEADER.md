# Offline diving-header training

The solo training menu offers two independently labelled offline cross activities: **Diving header** against an empty goal and **Cross finishing** against a goalkeeper. Empty-goal practice starts at 75% speed; guarded cross finishing starts at 100%. Both can switch between 75% and 100% between attempts, with separate session scores and no coins, ranks, normal PK records, cards or rewards.

- A ball follows a lofted gravity arc from alternating sides of the penalty area, with varying arrival time. It cannot score on its own.
- Press left, centre or right shortly before the descending cross reaches the diving player's forehead; use keyboard keys 1/2/3 or gamepad menu selection/confirm. Once committed, the direction is locked.
- The humanoid uses the normal rig and fixed limb lengths for crouch, forward takeoff, extension and braced landing. A small forehead patch in bone-local coordinates is transformed into world space every 1/120 second. A contact can occur only during the diving movement when the ball sphere overlaps that actual patch in front of the head. Too early, late or absent input produces no header.
- Contact transfers the exact ball position and orientation to the existing Rapier world. The requested aim changes the physical launch velocity, then the normal gravity, drag, post, goal-line and net simulation decides whether the whole ball enters the goal. The ball continues after the counted result.
- The session score is temporary. Backgrounding or losing graphics discards an unjudged cross without changing the score; the next serve starts cleanly. Returning to standard PK restores its normal renderer and world, including the penalty spot.

These offline activities are separate from ranked PKs. Incoming crosses use a gravity-only training trajectory; the outgoing header reuses the normal flight model.

## Cross finishing with a goalkeeper
Each serve independently selects a guarding lane. The goalkeeper visibly starts towards that lane, then commits to it near the cross arrival. That commitment cannot read or change in response to the player's selected aim. Read the starting position and send the header to an open lane. The keeper uses the same animated skeleton and collision capsules as PK; a save or deflected goal comes only from the physics verdict, not a scripted result. Repeating a setup keeps the original feed and guarding lane. The guarded recording keeps both players' exact input/contact pose and the full adjudication interval, available in the replay and time scrubber. No defensive field players, crosser animation or volley are simulated yet.

## Optional five-cross target challenge
Choose the target challenge within the header practice screen. The first three lanes are shuffled so each is used once, followed by two more in a second shuffled bag. The marked left/centre/right third is the actual goal-line crossing area. A goal in a different third is explicitly a target miss; failed contact and other non-goals cannot score. Exactly five judged crosses finish the set, and a background interruption keeps the same unjudged target. Free practice and challenge tallies remain separate during the screen session. A completed target set may update its own personal best, but not PK records, coins or rankings.
