# StepMaxing

StepMaxing is a walking game for iOS, Android, and web. Players sign in with Google, adopt a companion, and earn XP and coins by walking. They can review past walks, play fetch, and unlock new pet appearances and playgrounds.

The app uses **Expo SDK 58, React Native 0.88, React 19, TypeScript, and Supabase**. The Expo client runs the game. Supabase handles identity, database access, and storage across devices. The repository contains the client and the SQL migration for the hosted backend.

[Setup](#setup) · [Architecture](#architecture) · [File guide](#file-guide) · [Data and sync](#data-and-sync) · [Game rules](#game-rules) · [Troubleshooting](#troubleshooting)

## Setup

### 1. Install dependencies

Use Node.js **22.13.0 or newer** and npm. From the directory containing [package.json](package.json), run the following in PowerShell.

```powershell
node --version
npm ci
```

`npm ci` installs the dependency versions in the lockfile. Use `npm install` when intentionally changing dependencies.

### 2. Connect Supabase

1. Create or open a Supabase project. For a new database, run [the initial migration](supabase/migrations/202612160001_stepmaxing.sql) in the Supabase SQL Editor. It creates the three application tables, grants, and ownership policies.
2. Get the project URL and **publishable key** from the same project.
3. If you already have a working `.env` or `.env.local`, use that file. Otherwise, run `Copy-Item .env.example .env.local` and replace the placeholders.

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Expo embeds `EXPO_PUBLIC_*` values in the client. Keep the Google client secret, Supabase service role key, and database password out of these files. Restart Metro after editing the environment. Configure the same two public values in the environment used for any remote build.

### 3. Configure Google sign-in

There are two redirects. Google returns to Supabase, then Supabase returns to StepMaxing. Mixing up these destinations can send a phone browser to `localhost`.

1. In Google Cloud, configure the OAuth consent screen and create a **Web application** OAuth client for the browser flow used here.
2. In Supabase, open **Authentication → Sign In / Providers → Google**. Copy the displayed callback URL into Google's **Authorized redirect URIs**. Its format is `https://your-project-ref.supabase.co/auth/v1/callback`.
3. Copy the client ID and secret from that same Google client into the Supabase Google provider. Enable it and save.
4. In Supabase **Authentication → URL Configuration**, set **Site URL** to your default web address. Add the return addresses you use to **Redirect URLs**. Use the terminal's actual port and hostname.

| Where you run StepMaxing | Return address requested by the client |
| --- | --- |
| Desktop browser | Current browser origin, for example `http://localhost:8081` |
| Phone browser | Exact HTTPS tunnel origin, or the deployed web origin |
| Installed iOS or Android app | `stepmaxing://auth/callback` |
| iPhone in Expo Go | The active sign-in window requests `stepmaxing://auth/callback` |
| Android in Expo Go | The generated address printed as `Google return address`, for example `exp://192.168.1.151:8081/--/auth/callback` |

For browser development, add the web origin under **Authorized JavaScript origins** in Google Cloud. A web origin includes the scheme, host, and port, with no path. A tunnel address can change when restarted. Use a development build to verify native callbacks, including a cold start. Expo Go has limited support for custom URL schemes.

Further reading · [Supabase Google setup](https://supabase.com/docs/guides/auth/social-sign-in/auth-google) · [Supabase redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls) · [Expo authentication](https://docs.expo.dev/guides/authentication/)

### 4. Choose a runtime

Run one start command for the environment you want. Metro is the development server that bundles and serves the app.

| Command | Purpose |
| --- | --- |
| `npm start` | Start Expo with its default client selection |
| `npx expo start --go --clear` | Start Metro for Expo Go and clear the bundle cache |
| `npm run web` | Open the web app locally |
| `npx expo start --web --tunnel` | Serve the web app through a tunnel for phone browser testing |
| `npm run android` | Build and run Android locally with Android Studio and the Android SDK |
| `npm run ios` | Build and run iOS locally on macOS with Xcode |
| `npx expo start --dev-client` | Start Metro for an installed development build |
| `npm run typecheck` | Check TypeScript without generating JavaScript |
| `npx expo export --platform web` | Generate the web bundle in `dist/` |

For an EAS development build, run `npx eas-cli@latest build --profile development --platform ios` or substitute `android`. A physical iPhone build through EAS requires an Apple developer team and signing credentials. Install the build before starting Metro with `--dev-client`. Rebuild after changing native plugins, entitlements, or native dependencies.

### 5. First walk

Sign in with Google. A new account sees the adoption screen. Pick one companion and confirm **Adopt**. On Home, tap **Connect / refresh steps** and grant read access. Open **History** to see the resulting daily record. Existing accounts with saved progress go straight to Home.

| Runtime | Step source | What it reads |
| --- | --- | --- |
| Expo Go on iPhone | Expo Pedometer | Phone motion data since local midnight, with Motion & Fitness permission |
| Native iOS build | HealthKit | Cumulative Apple Health step count for today |
| Native Android build | Health Connect | Aggregate step count after initialization and read permission |
| Expo Go on Android | Unavailable | Install a development build for Health Connect |
| Web | Saved activity | Browse synced history and play with the pet. Collect steps on a supported phone. |

## Architecture

```mermaid
flowchart TD
  Entry["Expo Router entry"] --> Root["Root layout and stack"]
  Root --> Home["HomeScreen at /"]
  Root --> Callback["/auth/callback"]
  Callback --> Google["Google code exchange"]
  Home --> Google
  Google --> Auth["Supabase Auth"]
  Auth -->|Session events| Home
  Home --> Tabs["Home · History · Quests · Pet · Profile"]
  Home --> Health["Health provider selection"]
  Health --> Sensor["Pedometer / HealthKit / Health Connect"]
  Sensor -->|Today's total| Steps["recordSteps"]
  Steps -->|applySteps| Game["GameState in React"]
  Steps -->|saveActivity| Store["Persistence functions"]
  Game -->|saveState after 500 ms| Store
  Store --> Local["SQLite or browser localStorage"]
  Store --> Cloud["Supabase Postgres"]
  Tabs --> History["loadHistory"]
  Local --> History
  Cloud --> History
```

### How a session reaches Home

1. `expo-router/entry` loads the root stack. The main route subscribes to `onAuthStateChange`. While it waits for the initial session, it displays a loading indicator.
2. On web, Supabase handles the return URL automatically. On native, `googleAuthAction` opens a browser authentication session and checks the returned address. Expo Router can also receive a deep link through the callback route.
3. Both native paths use `finishGoogleLogin`. It passes the code and optional `sb_flow_id` to Supabase. A shared promise prevents two handlers from exchanging the same single-use code twice.
4. `loadState` looks for the signed-in user's saved game. A missing game opens `PetPicker`. An error with no usable cache shows a loading failure instead of starting a new game.
5. `chooseFirstPet` inserts a game using the user's ID as the unique key. Conflicting inserts are ignored and the saved row is read back. This keeps the first confirmed choice if two sign-ins overlap.
6. Once `loadedUser` matches the session user, the app enables game saves and shows the tabs. Sign-out clears the in-memory game, resets navigation to Home, and leaves account-scoped cache entries on the device.

### How a walk becomes progress

`HomeScreen` owns the active tab and game state. It attempts a step read when an account loads with a saved health connection. A manual refresh also calls the appropriate provider. Each returns today's cumulative number of steps.

`recordSteps` timestamps the reading once, then starts two independent operations. `applySteps` updates the in-memory game and awards eligible rewards. `saveActivity` writes the daily total. A separate effect waits 500 ms after the latest game change before calling `saveState`. Renaming a pet therefore saves game progress without creating a step record.

The five tabs are local React state inside `app/index.tsx`. Switching tabs remounts the scroll view. Pet names, unlocks, and catches live in the saved game. Temporary animation positions and the selected History period live in their respective components.

## File guide

### Routes and screens

| File | Responsibility |
| --- | --- |
| [app/_layout.tsx](app/_layout.tsx) | Wraps routes in the Expo Router stack, hides native headers, and sets the status bar and dark background. |
| [app/index.tsx](app/index.tsx) | Main route and state owner. Contains the sign-in screen, session subscription, adoption gate, tab bar, Home, Quests, Profile, step refresh, reward calculations, and save scheduling. Start here to trace a button press. |
| [app/auth/callback.tsx](app/auth/callback.tsx) | Receives native redirect parameters, finishes sign-in, then replaces the route with `/`. Offers a return link on failure. The web branch returns to the root route. |

### Reusable interface components

| File | Responsibility |
| --- | --- |
| [components/PetPicker.tsx](components/PetPicker.tsx) | Displays four adoption options, tracks selection, disables repeated confirmation while saving, and shows a retry message on failure. |
| [components/PetSprite.tsx](components/PetSprite.tsx) | Draws each pet from a grid of color codes. Adjacent pixels of one color share a view. Level and coat preferences control the collar, leaves, wings, crown, and sparkles. |
| [components/PetPark.tsx](components/PetPark.tsx) | Renders the meadow and grove, handles touch targets and pet naming, animates wandering, cuddling, fetch, and tricks, and records completed catches and appearance preferences. |
| [components/LevelUp.tsx](components/LevelUp.tsx) | Shows an animated modal with bonus coins and all milestones crossed since the last dismissal. The parent records dismissal in the saved game. |
| [components/StepHistory.tsx](components/StepHistory.tsx) | Owns period selection, date navigation, totals, averages, goal counts, weekly bars, monthly calendar, and day details. Handles loading, missing records, and cloud retry. |

### Authentication and device integrations

| File | Responsibility |
| --- | --- |
| [lib/supabase.ts](lib/supabase.ts) | Creates one client when both environment values exist. Persists sessions, enables PKCE, detects web callbacks, and starts or stops native token refresh as app visibility changes. |
| [lib/pkce.ts](lib/pkce.ts) | Supplies missing native random values and SHA-256 digest support through Expo Crypto. PKCE binds the returned authorization code to the client that started sign-in. This module loads before Supabase initialization. |
| [lib/google.ts](lib/google.ts) | Converts provider errors into user messages, coordinates the native code exchange, and checks for a returned session. |
| [lib/health.ts](lib/health.ts) | Selects a provider by operating system and Expo Go status. Lazy imports keep unsupported native modules out of the startup path. Exposes `connectHealth`, `readTodaySteps`, and `stepSource`. |
| [lib/pedometer.ts](lib/pedometer.ts) | Checks sensor availability and Motion & Fitness access. Requests permission on connect and queries the iPhone pedometer from midnight to now. |
| [lib/healthkit.ts](lib/healthkit.ts) | Requests read access to the HealthKit step quantity, asks for a cumulative sum, and rounds it to a nonnegative integer. |
| [lib/healthconnect.ts](lib/healthconnect.ts) | Initializes Android Health Connect, requests read access for Steps, and returns the aggregate `COUNT_TOTAL`. |

### Game and persistence

| File | Responsibility |
| --- | --- |
| [lib/store.ts](lib/store.ts) | Defines `GameState`, defaults, goal constants, local date keys, compatibility with older saves, adoption, game loading and saving, and activity writes. |
| [lib/game-cache.ts](lib/game-cache.ts) | Opens `stepmaxing.db` on native devices and creates local tables on first use. Provides parameterized SQLite reads and writes for snapshots, health connections, and daily totals. |
| [lib/game-cache.web.ts](lib/game-cache.web.ts) | Implements the same cache operations with browser `localStorage`. Metro selects the `.web.ts` implementation for imports of `./game-cache` on web. |
| [lib/history.ts](lib/history.ts) | Builds day, week, and month ranges using local calendar arithmetic. Fetches local and remote rows concurrently and selects the newest reading per date. |
| [lib/levels.ts](lib/levels.ts) | Defines the XP-to-level formula, level bonus, milestone labels, and logic for paying previously uncredited levels. |
| [lib/pets.ts](lib/pets.ts) | Defines the pet IDs, species, default names, colors, and per-pet progress type. The four defaults are Pip the fox, Miso the cat, Biscuit the puppy, and Clover the bunny. |
| [supabase/migrations/202612160001_stepmaxing.sql](supabase/migrations/202612160001_stepmaxing.sql) | Defines the hosted tables, foreign keys, constraints, row-level security policies, and grants to authenticated users. |

### Configuration and documentation

| File | Responsibility |
| --- | --- |
| [package.json](package.json) | Declares the Expo Router entry, Node engine requirement, npm scripts, runtime dependencies, and development tools. |
| [package-lock.json](package-lock.json) | Records resolved package versions and integrity information for reproducible installs. Commit it alongside dependency changes. |
| [.npmrc](.npmrc) | Places npm's cache in the project-local `.npm-cache/` directory. |
| [.env.example](.env.example) | Provides placeholders for the two public Supabase settings. Copy it for local development. |
| [.gitignore](.gitignore) | Excludes installed dependencies, caches, exports, and private environment files while keeping `.env.example` under version control. |
| [app.json](app.json) | Sets the app identity, `stepmaxing` URL scheme, native plugins, iOS HealthKit entitlement, Android permissions and SDK settings, EAS project link, update URL, and runtime version policy. |
| [eas.json](eas.json) | Defines the internal development client, internal preview build, and production build with automatic version increments. Each has its own update channel. |
| [babel.config.js](babel.config.js) | Uses the Expo Babel preset to transform application code for Metro. |
| [metro.config.js](metro.config.js) | Extends Metro's asset list with WebAssembly and adds cross-origin isolation headers to development responses. The current browser game cache uses localStorage. |
| [tsconfig.json](tsconfig.json) | Extends Expo's TypeScript defaults, enables strict checks, includes TS and TSX files, and maps `@/*` to the project root. |
| [README.md](README.md) | Setup instructions, architecture, current behavior, and file reference. |
| [docs/MVP_BUILD_GUIDE.md](docs/MVP_BUILD_GUIDE.md) | Earlier MVP setup walkthrough, schema overview, and release checklist. Some items reflect earlier development stages. |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Product goals, initial data model, design boundaries, and proposed milestones. Use the SQL migration for the implemented schema. |

Local `.env` and `.env.local` contain machine-specific settings. `node_modules/` holds installed dependencies, `.expo/` holds local Expo state, and `dist/` contains generated web exports. The `.git/` directory stores repository history. These are outside the source file guide.

## Data and sync

### Hosted database

Each application table references `auth.users(id)` through `user_id` with cascading deletion. Row-level security checks `auth.uid() = user_id` for access and writes. The migration grants authenticated users select, insert, update, and delete access subject to those policies.

| Table | Primary key | Stored values and write behavior |
| --- | --- | --- |
| `profiles` | `user_id` | Display name and creation/update timestamps. Game saves derive the name from the email prefix, falling back to `Walker`. |
| `game_state` | `user_id` | One JSONB snapshot in `state` and an `updated_at` timestamp. Each save replaces the snapshot. |
| `daily_activity` | `user_id, local_date` | Nonnegative step total, source, and `synced_at` timestamp. Repeated readings update the same day's row. The writer uses `health_provider` for every adapter. |

The app stores aggregate counts. Raw health samples stay with the device provider. The health connection flag is specific to an account on a device. A second phone must grant its own permissions.

### What gets saved locally

| Data | Native SQLite | Browser storage key |
| --- | --- | --- |
| Game snapshot | `game_state(user_id, value)` | `stepmaxing:<userId>:game` |
| Daily total | `daily_activity(user_id, local_date, steps, synced_at)` | `stepmaxing:<userId>:activity:<YYYY-MM-DD>` |
| Connection flag | `health_connection(user_id, connected)` | `stepmaxing:<userId>:health` |

Supabase manages its own session keys through the `localStorage` interface. Expo SQLite installs that interface on native devices. Browser storage is scoped to an origin, so switching from localhost to a tunnel creates a separate browser cache.

### Reads, writes, and failure cases

- **Game load.** `loadState` reads the local snapshot and queries Supabase. A cloud row takes priority even if a local edit is newer. A missing cloud row or failed query can fall back to the local snapshot. If the query fails and no snapshot exists, the app reports an error.
- **Game save.** `saveState` writes locally, retrieves the current account, then upserts the profile and game in order. These are independent writes. A later failure can leave the local copy ahead of the cloud.
- **Activity save.** `saveActivity` writes a successful sensor reading locally, then upserts the matching cloud date. Failed cloud writes have no automatic retry queue. Refreshing steps retries today's reading.
- **History read.** `loadHistory` compares `synced_at` per date. The cloud row wins a timestamp tie. Today's newer in-memory reading can appear while a write completes. Reading history merges results for display without uploading missing rows or downloading the full history into the cache.
- **Calendar boundaries.** Dates use the device's local `YYYY-MM-DD`. Weeks run Monday through Sunday. Monthly views follow calendar months. A recorded zero counts toward the daily average. A missing date is excluded. Future days are disabled.
- **Coverage.** History starts with saved activity. The app reads steps on connect, manual refresh, and eligible account loads. It has no scheduled background collection or automatic import of previous days. A day with no reading may be missing, and the last sync may precede the end of the day.

## Game rules

### Saved fields

| Fields | Meaning |
| --- | --- |
| `steps`, `lastStepDate`, `stepReadAt` | Latest count, local activity date, and timestamp of the sensor reading. |
| `goal`, `stepBlocks`, `claimedDate` | Daily target, highest number of rewarded 1,000-step blocks for the day, and date the quest was claimed. |
| `streak`, `lastGoalDate` | Number of credited goal days and most recent credited date. The current counter increases at most once per date during ordinary use. It does **not** reset after a missed day. |
| `xp`, `coins` | Cumulative experience and coin balance. Level is derived from XP. |
| `rewardedLevel`, `celebratedLevel` | Highest level paid and highest celebration dismissed. Keeping these separate allows the modal to appear after rewards have been credited. |
| `activePet`, `companions` | Chosen species and per-pet names and catch counts. The UI allows one adoption per account. Older saves can still contain entries for previous pets. |
| `moonlit`, `aurora`, `bow` | Playground and coat preferences, plus a legacy bow flag with no current UI control. |

`restoreState` fills missing defaults, maps the old `petName` field to the fox, normalizes the daily goal to 6,000, and credits eligible level bonuses. It can also credit today's walk when a previous higher goal prevented it from earning a goal day.

### Steps, quests, and levels

- Every new 1,000-step block earns **10 XP and 2 coins**. A lower or repeated sensor total cannot re-award a block already counted in that day's snapshot.
- At **6,000 steps**, the daily meter fills and the player earns a goal day. Claiming the neighborhood loop adds **50 XP and 20 coins** once per local date.
- At **10,000 steps**, the stretch goal completes. Step counts and block rewards continue above 10,000. The trophy is a visual milestone.
- Level starts at 1 and equals `1 + floor(xp / 200)`. Each level gained awards **25 coins**. A single sync can credit several levels.
- The daily fields reset when loading a different local date or applying a new day's reading. An open screen can still show yesterday's total until it reloads or syncs.

**Example.** A new player syncs 6,400 steps and earns 60 XP and 12 coins. Claiming the quest brings the balance to 110 XP and 32 coins. Syncing 6,400 again adds nothing. A later reading of 10,200 awards four more blocks, bringing the total to 150 XP and 40 coins.

### Pet progression

Pets begin as Hatchlings and become Sprouts at 300 XP. The first visual evolution arrives at level 5. Fetch increments the pet's catch count when the animation finishes. Play actions do not grant walking XP.

| Level | Minimum XP | Unlock |
| --- | ---: | --- |
| 2 | 200 | Ruby collar |
| 5 | 800 | Leaf Scout evolution |
| 10 | 1,800 | Moonlit Grove and the option to return to Sunny Meadow |
| 15 | 2,800 | Backflip and dance controls |
| 20 | 3,800 | Sky Guardian evolution with wings and crown |
| 30 | 5,800 | Aurora coat and the option to wear the original coat |

### Where to make changes

| Change | Files to update together |
| --- | --- |
| Add a pet | Add its ID, default name, and palette in `lib/pets.ts` and pixel rows in `components/PetSprite.tsx`. The picker enumerates `petIds`. |
| Change goals or quest payouts | Update `lib/store.ts` constants, `applySteps` and `claimQuest` in `app/index.tsx`, and the labels and legend in `components/StepHistory.tsx`. |
| Change level thresholds | Update `lib/levels.ts`, the progress and stage calculations in `app/index.tsx`, and the unlock conditions in `PetPark` and `PetSprite`. |
| Add activity fields | Coordinate a new SQL migration, both cache adapters, `saveActivity`, `loadHistory`, and the history view. Existing SQLite installations need an explicit schema upgrade for new columns. |

**Consistency limits.** The client calculates rewards and writes complete game snapshots. Ownership policies protect each user's rows, but the database does not validate the reward math or enforce an immutable pet choice. Concurrent devices can overwrite each other's updates. Server-side transactions and an award ledger are potential future improvements.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `URL.parse is not a function` when Metro starts | Run `node --version` in the same terminal and confirm it meets the version in `package.json`. |
| Google button disabled | Verify both public environment variables, then restart Metro. |
| Safari opens localhost on an iPhone | Check the exact return address in Supabase Redirect URLs. On a phone, localhost points to the phone. Use the HTTPS tunnel origin for Safari. |
| `Unable to exchange external code` | Inspect the latest Supabase Auth callback error. Verify the Google Web client ID and active secret belong together, then start a fresh login. |
| `NitroModules` missing | Check which provider `lib/health.ts` selected. Expo Go on iPhone should use the pedometer. HealthKit needs a native build containing its dependencies. |
| History shows “No record” | Check whether a successful reading exists for that local date in `daily_activity`. A game snapshot alone does not populate prior dates. |
| A native configuration change has no effect | Rebuild and reinstall the development app. For stale JavaScript, restart Metro with `--clear` and reload the client. |

When sharing diagnostic information, omit authorization codes, tokens, and secrets. The provider error name, runtime, and return hostname are usually sufficient to start debugging.
