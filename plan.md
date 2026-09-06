# FitBuddy implementation plan

## Purpose

This plan implements `requirements.md` using the approved decisions and constraints
in `design.md`. The record shapes and workflow decisions are resolved.

FitBuddy is currently a greenfield repository containing only its requirements.
FitProf is a reference for toolchain, PWA setup, theme tokens, font stacks, and
settings behavior. Do not copy or adapt FitProf's exercise/routine/session domain
records, database schema, backup format, or repositories.

## Implementation principles

- Keep domain rules and persistence outside Svelte components.
- Make IndexedDB the source of truth; stores coordinate state and views.
- Use factory-created stores and dependency injection so business behavior is
  testable without rendering components.
- Use transactions for every multi-record mutation.
- Validate complete operations before writing and return structured errors.
- Make the active-workout path reliable before polishing secondary screens.
- Do not add a backend, CSS framework, TypeScript, or a chart library.
- Preserve phone performance by storing resized images and rendering small lists.
- Make the narrow portrait layout the default CSS, then enhance wider screens.

## Dependencies and configuration

Create `package.json` with FitProf-compatible versions:

```json
{
  "name": "fitbuddy",
  "private": true,
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview",
    "test": "node --test tests/**/*.test.js"
  },
  "dependencies": {
    "dexie": "^4.0.11"
  },
  "devDependencies": {
    "@sveltejs/vite-plugin-svelte": "^3.1.2",
    "@vitejs/plugin-basic-ssl": "^1.2.0",
    "svelte": "^4.2.19",
    "vite": "^5.4.14",
    "vite-plugin-pwa": "^0.20.5"
  }
}
```

Configure Vite with:

- origin-root base path for History API routing;
- app version injected from `package.json`;
- optional ignored mkcert files under `certs/`, basic SSL fallback;
- `server: { host: true, https, port: 5193 }`;
- `preview: { host: true, https, port: 5194 }`;
- prompt-based service-worker registration;
- development PWA enabled;
- FitBuddy manifest with standalone display and portrait orientation;
- precache patterns for HTML, JS, CSS, SVG, PNG, and local fonts if added;
- a separate real-browser database test harness entry.

Add `viewport-fit=cover` to the viewport meta tag. Ignore certificates, keys,
build output, and local test artifacts. Lock dependencies in `package-lock.json`.

## Proposed source layout

```text
fitbuddy/
  requirements.md
  design.md
  plan.md
  README.md
  package.json
  package-lock.json
  vite.config.js
  index.html
  db-harness.html
  public/
    favicon.svg
    icons/
  src/
    main.js
    App.svelte
    app/
      context.js
      router.js
      stores.js
    components/
      AppShell.svelte
      BottomNav.svelte
      ActiveWorkoutBanner.svelte
      ConfirmDialog.svelte
      SettingsDialog.svelte
      DataDialog.svelte
      ExercisePicker.svelte
      ExerciseCard.svelte
      SetEditor.svelte
      ProgressChart.svelte
      Toast.svelte
    data/
      database.js
      repositories.js
    domain/
      constants.js
      ids.js
      names.js
      validation.js
      ordering.js
      units.js
      workout.js
      progress.js
      import-export.js
    services/
      backup-service.js
      image-service.js
      pwa-service.js
    styles/
      tokens.css
      global.css
    testing/
      db-harness.js
    views/
      RoutineListView.svelte
      RoutineEditorView.svelte
      ExerciseListView.svelte
      ExerciseEditorView.svelte
      ExerciseDetailView.svelte
      ProgressView.svelte
      ActiveWorkoutView.svelte
      HistoryListView.svelte
      WorkoutDetailView.svelte
      NotFoundView.svelte
  tests/
    names.test.js
    validation.test.js
    ordering.test.js
    units.test.js
    workout.test.js
    progress.test.js
    import-export.test.js
```

Combine small modules when that is clearer. The goal is separation of concerns,
not a required file count.

## Persistence and repository contracts

### Schema version 1

Use the independent schema from `design.md`. Per-set defaults are represented as:

```js
defaultSets: [{ position, weightKg, reps, durationSeconds }]
```

This accurately prefills differing weights or rep counts. The displayed set count
is derived from the array length.

### Repository surface

`exerciseRepository`:

- list and search exercises;
- get by ID;
- create/update with normalized uniqueness and image payload;
- report routine and workout usages;
- delete only when unreferenced;
- update defaults inside a supplied workout-completion transaction.

`routineRepository`:

- list summaries and get ordered detail;
- create/update a routine and its complete ordered item list atomically;
- validate references before save/start;
- cascade-delete routine items;
- normalize positions without exposing temporary inconsistent state.

`workoutRepository`:

- return the single active workout with ordered entries;
- create from a routine snapshot;
- update header, entry status, and nested sets;
- insert an ad-hoc exercise snapshot at a position;
- checkpoint elapsed-time-related timestamps;
- complete workout and update defaults atomically;
- discard only an active workout;
- list completed summaries and return completed detail;
- query performed entries by exercise ID and date range for progress.

`settingsRepository`:

- load the singleton with defaults merged for forward compatibility;
- validate and save the complete settings record.

`backupRepository`:

- consistently read exercises, routines, routine items, completed workouts, and
  completed workout exercises while excluding settings and an active workout;
- replace all tables in one transaction after validation;
- preserve the existing database on any failure.

All repository errors should be typed/structured enough for a view to distinguish
validation, uniqueness, missing-reference, storage, and conflict failures.

## Pure domain behavior

Implement and test these modules before wiring views.

### Names and validation

- Trim display names and normalize with locale-stable lowercasing.
- Validate required values and the limits from `design.md`.
- Treat blank optional text as an empty string, not `null`.
- Parse numeric input explicitly; never rely on JavaScript coercion.
- Validate the inactive measurement field is `null` for each tracking mode.
- Return errors such as `{ field, code, message }`.

### Ordering

- Insert at position, remove, move up/down, and normalize.
- Repeated exercise IDs are allowed; routine-item/workout-entry IDs distinguish
  occurrences.
- Boundary moves are no-ops and their controls are disabled.

### Units

- Convert lb to canonical kg and kg to lb without repeatedly compounding rounding.
- Persist enough precision for a 0.5 lb or 0.25 kg plate increment.
- Format without meaningless trailing zeroes.
- Use the setting only for display/input; historical values stay canonical.

### Workout creation and editing

- Flatten routine items in position order.
- Resolve all exercise references before creating anything.
- Snapshot name, tracking mode, and approved default-set template.
- Refuse an empty routine and refuse to replace an active workout silently.
- Set `startedAt` and derive elapsed time from the clock.
- Editing a set does not mutate exercise defaults before completion.
- Skipping excludes the entry from completed totals and progress data.
- Restoring a skipped entry returns it to pending with its previous input values.
- Adding an exercise creates an independent snapshot with `origin: 'added'`.
- Completion validates every performed set and ignores incomplete pending entries
  only after the summary clearly presents them as skipped/unperformed.
- Determine the most recent defaults by the completed workout's ordered entry for
  each exercise; if an exercise occurs more than once, the last performed entry
  wins and the UI notes this behavior.

### Progress calculations

For each completed workout/exercise pair:

- maximum completed set weight;
- completed set count;
- total reps for rep-mode entries;
- total seconds for duration-mode entries.

If the same exercise appears twice in a workout, combine its entries for workout
totals and take maximum weight across both. Sort points by workout completion
timestamp. Filtering includes the boundary dates and operates on UTC instants.
Chart geometry functions receive explicit width/height/margins and return axes,
ticks, and points so they can be unit-tested without a browser.

### Backup validation

- Require the FitBuddy format marker and supported schema version.
- Validate every record and nested set before mutation.
- Verify unique IDs, normalized names, positions, and all references.
- Verify at most one active workout and consistent workout status timestamps.
- Decode only valid PNG data URLs under the selected decoded-size limit.
- Detect duplicate IDs across each table and duplicate unique-index values.
- Report all useful validation errors in one preview.
- Make serialization deterministic apart from `exportedAt`.

## Application state and routing

Build a custom router for the paths in `design.md`. Centralize path parsing and
generation. The router must handle `popstate`, same-origin links, missing records,
and focus restoration.

Create app stores once in `App.svelte` and provide them with Svelte context:

- `settings`: load, preview/apply, save;
- `routines`: list, selected detail, mutations;
- `exercises`: search/list, selected detail, mutations;
- `activeWorkout`: load, start, mutate, finish, discard;
- `history`: paged list and selected detail;
- `progress`: selected exercise, range, derived series;
- `toast`: short success/error feedback;
- `pwa`: install/update/offline state.

Each asynchronous store exposes idle/loading/ready/error status. Prevent stale
request results from replacing newer state. Store mutation methods await database
success before publishing success UI.

The active-workout store owns a lightweight one-second display ticker only while
rendered. The ticker derives elapsed time from `startedAt`/completion state and
does not write every second. Persist on actual workout mutations and lifecycle
checkpoints instead.

## Visual implementation

Start with the FitProf token values and theme/font choices documented in
`design.md`, then create FitBuddy-specific phone layouts. Do not import FitProf
component CSS wholesale.

Global rules:

- mobile-first centered content column;
- `min-height: 100dvh` and safe-area-aware padding;
- default 48-pixel controls; no target below 44 pixels;
- visible focus outline in every theme;
- sticky bottom navigation and active-workout footer;
- `overscroll-behavior` where it prevents accidental whole-page movement without
  breaking expected scrolling;
- numeric fields large enough to edit with the iPhone number keyboard;
- reduced motion and no hover-only affordances.

Verify the baseline at:

- 402x714: Safari with expanded browser chrome;
- 402x754: Safari with collapsed browser chrome;
- 402x874: installed/standalone display;
- 320x568: minimum supported fallback;
- 874x402: landscape functional check;
- 1024x768 and 1440x900: centered desktop/tablet enhancement;
- 200% browser zoom/reflow where supported.

## Implementation phases

### Phase 0 — Resolve schema decisions (complete)

Tasks:

- record the owner's decisions in `design.md`;
- confirm per-set tracking, exercise mode, unit conversion, most-recent defaults,
  start workflow, backup scope, history mutability, and ports;
- align record examples and acceptance criteria with those answers.

Exit criteria:

- exercise defaults, set result, tracking-mode, and unit semantics are unambiguous;
- no open decision can force a destructive schema rewrite during phase 3.

### Phase 1 — Scaffold and static mobile shell

Tasks:

- create package/config/entry files and install locked dependencies;
- configure HTTPS ports, PWA, injected version, and manifest;
- add FitBuddy icons and app metadata;
- implement route placeholders and mobile AppShell/BottomNav;
- add complete theme/font tokens and UI-size application;
- document local HTTPS, LAN testing, install, build, and checks in README.

Tests and verification:

- `npm test` and `npm run build` pass;
- every route loads without full navigation;
- manifest and service worker appear in production output;
- no horizontal overflow at the target viewport;
- safe-area padding is visible in device simulation.

### Phase 2 — Domain utilities

Tasks:

- IDs, normalized names, structured validation, ordering, and unit conversion;
- workout snapshot creation and workout mutation reducers;
- progress aggregation and SVG geometry helpers;
- versioned backup serialization and full validation.

Tests:

- normalization/uniqueness edge cases;
- every numeric boundary and tracking-mode combination;
- repeated routine exercises and ordering boundaries;
- lb/kg round trips and display rounding;
- workout create/edit/skip/restore/add/complete rules;
- progress aggregation with duplicate entries and skipped/incomplete sets;
- valid, malformed, orphaned, duplicate, and future-version backups.

Exit criteria: pure rules have no Svelte, Dexie, DOM, or wall-clock globals.

### Phase 3 — Database and repositories

Tasks:

- create `FitBuddyDatabase` with explicit schema version 1;
- implement repository factories and transactions;
- add real IndexedDB browser harness;
- implement bounded, resized PNG data-URL persistence and backup validation;
- request persistent storage after the first successful user write.

Browser-harness coverage:

- CRUD for every table;
- unique names and position indexes;
- routine save/reorder/cascade deletion;
- blocked exercise deletion with usage details;
- atomic workout start and single-active constraint;
- checkpoint reload and atomic completion/default update;
- complete backup restore and rollback on induced failure;
- initial schema creation and future migration harness pattern.

Exit criteria: closing/reopening the database preserves all records and every
multi-record failure rolls back completely.

### Phase 4 — Settings, backup, and app lifecycle

Tasks:

- settings store and theme/font/size application before main render;
- Settings dialog with live preview, version, units, data, install, and updates;
- export download and import file/validation/confirmation workflow;
- fatal storage state, toasts, confirmation dialog, and global error handling;
- PWA install/update prompts with active-workout update deferral.

Verification:

- canceling Settings restores the prior appearance;
- export/import round-trip includes images, routines, exercises, and completed
  history while leaving settings unchanged and excluding active workout state;
- invalid imports never write;
- update activation cannot reload an active workout without an explicit discard.

### Phase 5 — Exercise library and editor

Tasks:

- searchable exercise list and empty/loading/error states;
- create/edit/detail flows with explicit save;
- tracking-mode conditional fields and unit conversion;
- PNG choose, validate, crop/resize, preview, replace, and remove;
- usage details and safe deletion;
- reusable searchable ExercisePicker.

Verification:

- number keyboard and image picker work on iOS Safari;
- duplicate names and invalid values show inline errors;
- image dimensions/storage remain bounded;
- font and UI-size variants do not clip editor actions.

### Phase 6 — Routines

Tasks:

- routine summaries, empty state, create, and delete;
- routine editor with ordered repeated exercise placements;
- add/search, remove, and accessible move up/down controls;
- transactional save and start validation;
- start/resume/discard conflict dialog when a workout is active.

Verification:

- empty routines save but do not start;
- invalid references are surfaced without partial workout creation;
- repeated exercises retain independent ordering IDs;
- destructive actions identify the affected object.

### Phase 7 — Active workout

Tasks:

- create workout from routine and navigate to focused route;
- responsive workout header, elapsed timer, expanded/compact entry cards;
- edit/complete/add/remove sets;
- skip/restore and ad-hoc Add Exercise;
- sticky navigation between entries;
- finish summary, comment, save, continue, and discard;
- restore banner and route after refresh/relaunch;
- transactional default updates on completion.

Verification:

- use one hand at 402x714 without horizontal scrolling;
- keyboard opening keeps the edited set and primary continuation action reachable;
- rapid taps cannot duplicate entries or completion writes;
- background/foreground and reload show correct elapsed time;
- a failed completion write leaves a recoverable active workout;
- every required workout action works offline.

### Phase 8 — History and progress

Tasks:

- completed-workout list and read-only detail;
- exercise progress query and time filters;
- weight, reps/duration, and sets SVG charts;
- chart point focus/labels and equivalent data table;
- empty, one-point, and dense-history states.

Verification:

- charts agree with hand-calculated fixtures;
- skipped/incomplete sets never appear;
- unit changes redraw labels/values without altering stored history;
- long date ranges remain readable and horizontal-scroll only inside the chart
  region if absolutely necessary, never at the document level;
- charts are understandable with color removed and by screen-reader text.

### Phase 9 — PWA and device hardening

Tasks:

- test trusted mkcert LAN workflow on the physical iPhone;
- install from Safari and launch standalone;
- test offline reload after precache and IndexedDB persistence;
- exercise service-worker update availability and deferral;
- test safe areas, Dynamic Type/browser zoom, rotation, reduced motion, and focus;
- audit all themes for WCAG AA contrast;
- test a large realistic dataset and image-heavy library;
- finalize README backup/recovery guidance.

Exit criteria: all acceptance criteria below pass on a physical iPhone 17 Pro or
the closest available device plus a 402-pixel emulator, with device gaps recorded.

## Requirement traceability

| Requirement | Design/phase |
| --- | --- |
| Same FitProf stack, different port | Technical constraints; phases 1 and 9 |
| Same font/color options | Settings and Visual design; phases 1 and 4 |
| Independent data structures | Domain/Persistence design; phases 2 and 3 |
| iPhone 17 Pro portrait | Visual design; phases 1, 7, and 9 |
| Settings dialog/version | Settings view; phase 4 |
| Export/import database | Backup/restore; phases 2–4 |
| Create/edit exercises/defaults | Exercise model/views; phases 3 and 5 |
| Create/edit routines | Routine model/views; phase 6 |
| Start and edit workout values | Active workout; phase 7 |
| Add unplanned exercises | Workout exercise origin; phase 7 |
| Stop/save elapsed time | Workout model and finish flow; phase 7 |
| Skip exercise | Workout status; phases 2 and 7 |
| Weight/reps charts over time | Progress view; phases 2 and 8 |

## Final acceptance checklist

### Data integrity

- [ ] All entities have immutable unique IDs and validated fields.
- [ ] Routine and workout ordering is deterministic and contiguous.
- [ ] Historical snapshots remain readable after allowed library/routine edits.
- [ ] Only successful workout completion updates defaults.
- [ ] All multi-record writes and full restore are atomic.
- [ ] Export/import round-trips every exportable content table and PNG while
  excluding settings and an active workout.

### Workout workflow

- [ ] A valid routine prefills every exercise from its current defaults.
- [ ] Weight and reps/duration are editable per approved result model.
- [ ] Sets can be completed and changed without leaving the active screen.
- [ ] An unplanned library exercise can be added during the workout.
- [ ] Any exercise can be skipped and restored before saving.
- [ ] Finish records date/time, comment, elapsed time, entries, and sets.
- [ ] Reload/relaunch safely restores an active workout.

### Progress

- [ ] Each exercise shows correctly aggregated weight and reps/duration over time.
- [ ] The x-axis is time and values honor the selected display unit.
- [ ] Empty and one-point data are clear.
- [ ] An accessible data equivalent exists for every visual chart.

### UX and accessibility

- [ ] Core flows fit 402 CSS pixels without horizontal document scrolling.
- [ ] Active workout works at 402x714 and with the on-screen keyboard.
- [ ] Safe areas protect the header, sticky actions, and bottom navigation.
- [ ] Targets, contrast, labels, focus, dialogs, and zoom satisfy WCAG 2.2 AA.
- [ ] Every font, theme, and UI-size combination remains usable.

### PWA and delivery

- [ ] Development and preview use 5193/5194 over HTTPS and bind to the LAN.
- [ ] Production build and automated tests pass.
- [ ] The installed app launches in standalone portrait mode and works offline.
- [ ] Storage failures are visible and updates do not interrupt active workouts.
- [ ] README documents setup, device install/testing, backup, restore, and recovery.
