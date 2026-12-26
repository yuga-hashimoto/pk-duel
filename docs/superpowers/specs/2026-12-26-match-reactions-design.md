# Reactions during a match

Asked for on 2026-12-26: react while a match is being played. Online matches already had six stamps; the choice made was
that the players on the pitch act them out, in every match.

## Goals
- The six stamps (👋 😎 🔥 😱 👏 🤔) each have a gesture: wave, beckon ("come on"), fists pumping, hands to the head,
  applause, chin in hand.
- They work in every match: online, against the CPU online, and without a connection. Not in the tutorial or practice.
- The CPU answers and, now and then, reacts to a result.

## Non-goals
- No new messages and no change on the server: the stamp that is already relayed is all the other side needs.
- A gesture never touches the simulation, the verdict or a replay.

## Approaches
1. **A layer over the drawn pose** (picked): built from the pose about to be drawn, legs as they are, then blended in.
   The simulation stays deterministic and the server knows nothing about it.
2. New moods inside `ShooterMotion` / `KeeperMotion`: reuses the celebrations, but the gesture would become part of the
   simulated state that the server and the replay share.

## Rules
- A body is only borrowed while nothing can be read from it: before the run-up and after the verdict, and only when the
  person is on their feet. A stamp sent in between waits up to 4 s; a run-up that begins cuts the gesture off.
- The close-up after a kick turns to whoever is reacting, your own person first.
- One stamp every 1.2 s.
- In goal you look through your own eyes, so your own gesture is seen only by the other player and in the close-up.
