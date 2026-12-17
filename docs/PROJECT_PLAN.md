# Project plan

> Current implementation status and the one-time Supabase/native build setup are documented in [MVP_BUILD_GUIDE.md](MVP_BUILD_GUIDE.md). Auth, local persistence, user-scoped cloud state, and HealthKit/Health Connect readers are now wired in the app.

## Product promise

Make walking feel rewarding and easy to repeat. The primary audience is people who like lightweight game progression and want encouragement to move more.

## MVP screens

1. **Home:** step count and goal ring; XP and level; companion; today’s quest; streak.
2. **Quests:** short step-based challenges with visible progress and XP rewards.
3. **Rewards:** achievements and companion unlocks.
4. **Profile:** weekly history, settings, permissions, and privacy information.

Keep the first release focused. Defer GPS routes, chat, real-time multiplayer, AI coaching, and monetization until core daily use is validated.

## Architecture boundaries

`StepSource` should provide authorized daily totals and a sync operation. UI and game logic consume normalized daily totals, never platform-specific health records. The native adapters should be separate for iOS HealthKit and Android Health Connect. Until those adapters exist, the app uses clearly labeled mock data.

Game progression should be deterministic and testable:

- XP is awarded only for newly observed eligible steps.
- Re-syncing the same health data never duplicates XP.
- Quest and streak calculations use the user’s local calendar day.
- Missing permissions, unavailable providers, and empty records have explicit UI states.

## Initial data model

- `daily_activity`: local date, total steps, source sync timestamp
- `xp_ledger`: idempotency key, amount, reason, local date, created timestamp
- `quest_definitions`: key, title, target, reward XP, active dates
- `quest_progress`: quest key, local date, progress, completion timestamp
- `achievements`: key, criteria, reward metadata
- `user_achievements`: achievement key, unlocked timestamp

Use local persistence first. Add profiles and server synchronization only when accounts or multi-device continuity are part of the release scope.

## Non-goals for the first milestone

- Ads, subscriptions, and social features
- Guaranteed real-time updates while the app is closed
- Treating a JavaScript pedometer loop as the durable source of truth
- Uploading raw health samples to the backend

## Definition of a useful first milestone

A polished dashboard renders from a typed activity model, supports loading/empty/error/permission states, and can be previewed with mock step totals on both platforms. Native health access is a follow-up milestone requiring physical-device validation and platform permission configuration.
