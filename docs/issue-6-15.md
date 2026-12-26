# PR #4 follow-up / release checklist

- #6: original rectangular goal-frame card and pack, consistent dark information panel, rarity accent and role/foot indicator. Existing player artwork, attributes, ID and odds unchanged.
- #7: sponsor strings removed from game, previews and render scripts. Stadium advertisements are generic football/game terms. All 62 WebP portraits regenerated using the existing procedural character renderer. Portrait URL revision helps invalidate cached prior artwork. The original fictional club names and store art still need trademark/visual clearance before distribution; this change is not legal clearance.
- #8: entry cost displayed separately from rewards; server accepts a maximum quoted amount from each peer (protocol 3, old clients must update). Server rejects higher actual charge and insufficient balance.
- #9: one shared queue, bounded rating and squad-strength spread, stricter newcomer threshold, nearest eligible opponent and 6-second CPU fallback. Thresholds are initial tuning values; live queue metrics and user testing are needed.
- #10: player-scoped recent 20 receipts, pending/settled/returned totals and reasons; expired wagers refunded once and late settlement rejected.
- #11: request from completed friend game, mutual approval, opt-in presence, targeted code invitation, decline, removal and block. No public lookup/chat/contact sync. Presence is based on recent friend-list activity; invites expire with host's waiting socket. Multi-device and simultaneous-invite integration tests remain necessary.
- #12: three offline shootouts with fixed opponents and difficulty, per-match checkpoint, repeatable medal and best stage. Restart resumes the current stage; individual shots inside an interrupted match are not checkpointed. No economy changes.
- #13: practice stops on result, retry stored kick options, replay/pause/angle/plant phase and strike selection; recorded cue markers and input vs opponent x positions. Full mobile gesture and cue-accuracy test matrix remains necessary.
- #14: server-run weekly challenge, fixed loan cards and weekly seed sequence, ten kicks, server verifies result and week, separate best-score leaderboard (equal score shares rank). No economy or rank updates.
- #15: original local colors and ball accent choices unlocked by first cup win, persisted and resettable. No networked rival cosmetics; opponents always display default colors. Visual accessibility and deterministic gameplay regression across styles remain to be validated.

## Deployment
Client and Worker protocol must move together (2 → 3). SQLite tables are additive. No live deployment, migration or merge is performed by this PR. Existing historic matches cannot be reconstructed into detailed receipts; receipts are generated for new matches only.

## Browser screenshots
Actual Chromium view, local offline profile (no external accounts at test time).
- [320px portrait / Japanese](review/cards-320-ja.jpg)
- [800×450 landscape / English](review/cards-landscape-en.jpg)
- [Rarity 1–5, both roles, unowned and unopened pack (Japanese)](review/card-rarities-ja.jpg)
- [Rarity 1–5, both roles, unowned and unopened pack (English)](review/card-rarities-en.jpg)

Rarity screenshots are a controlled visual fixture using the shipped CardFace component (not a live account with all cards).
