# StepMaxing: Day-to-Day MVP

## Current application

StepMaxing now has an account-gated daily app flow:

- Google sign-in, persistent Supabase session, and sign-out. Google OAuth requires provider setup in Google Cloud and Supabase.
- SQLite cache for each account and cloud sync for profile, game state, and daily step summaries.
- iOS HealthKit and Android Health Connect readers for the current local day's aggregate steps; adapters load only when requested/previously connected.
- A 6,000-step daily goal and a 10,000-step stretch goal, step rewards, a daily quest, and a named growing companion.
- Supabase SQL migration with row-level security.

The app is configured for native modules and **must run in a development build for real phone step access**. Expo Go is suitable for checking the UI and auth only. Sync happens when the app opens and when the user taps the refresh button. Background refresh remains subject to iOS/Android scheduling and permissions.

## Connect the backend once

1. Create or select a Supabase project.
2. Open the Supabase SQL Editor and run `supabase/migrations/202612160001_stepmaxing.sql`.
3. Copy `.env.example` to `.env.local`.
4. Add `EXPO_PUBLIC_SUPABASE_URL` and the project's publishable key in `.env.local`.
5. Restart Expo. Never place a Supabase secret key or database password in app environment variables.
6. For browser testing, allow the exact web origin in Supabase Redirect URLs.
7. To enable Google sign-in, create a Google OAuth web client, register the Supabase Auth callback URI shown in the Google provider settings, and paste the client ID and secret into Supabase Auth. Add `stepmaxing://auth/callback` to Supabase's Additional Redirect URLs. Use a signed development build for native Google sign-in.

The client includes only the public publishable key. All user tables enforce `auth.uid() = user_id` through RLS, so a signed-in user can only access their own records.

## Run locally

Use Node.js 22.13 or newer:

```powershell
npm install
npx expo start
```

For Android real step reads, install Android Studio and its SDK, then run:

```powershell
npx expo run:android
```

For iOS, use macOS with Xcode and run `npx expo run:ios`. Native HealthKit/Health Connect packages are not included in Expo Go. After changing native packages or plugins, rebuild the development client.

## How activity and progression work

1. The platform provider returns the current day's total count; the app does not run a fake/mock step counter.
2. Locally, game state is cached by user ID in SQLite. Daily summaries are also stored by user and local date.
3. The app syncs the profile, game state JSON, and aggregate daily total to Supabase. Raw health samples are never uploaded.
4. Each new 1,000-step threshold awards 10 XP and 2 coins. Repeated syncs of the same or lower total do not award the same threshold again that day.
5. The 6,000-step quest can be claimed once per local day for 50 XP and 20 coins.
6. The pet's stage follows earned XP. Profile shows both step targets and lets the user sign out.

## Backend schema

The migration creates three user-owned tables:

- `profiles`: account display name.
- `game_state`: current game and progression state.
- `daily_activity`: one aggregate daily step total per account and local date.

RLS is enabled on every table with user-owned select/insert/update/delete policies. Before a public multi-device release, move XP and coin mutations into an append-only award ledger with unique idempotency keys and transactional updates. The current game-state JSON upsert is suitable for the first single-user MVP, but simultaneous play on multiple devices can race.

## Release work after the first usable build

- Validate HealthKit permissions on a real iPhone and Health Connect permissions on supported Android devices.
- Add robust offline reconciliation and retry feedback for failed cloud sync.
- Add an append-only award ledger and server-side transaction/RPC for XP, coins, and quest claims.
- Derive weekly history and streaks from saved daily records instead of the current compact state fields.
- Add password reset, account deletion, and privacy/data export flows.
- Test local-midnight/timezone changes, revoked permissions, no activity records, reinstall, and two-device sync.
- Publish accurate App Store/Google Play health-data declarations and a privacy policy.

## Files to start with

- `app/index.tsx`: Google authentication, callback handling, and primary app screens.
- `lib/supabase.ts`: persistent Supabase client.
- `lib/store.ts`: local cache and cloud sync.
- `lib/health.ts`: lazy platform loader; `lib/healthkit.ts` / `lib/healthconnect.ts`: platform step providers.
- `supabase/migrations/202612160001_stepmaxing.sql`: backend tables and security policies.
