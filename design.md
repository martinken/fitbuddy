# FitBuddy application design

## Status

This document translates `requirements.md` into the approved product and technical
design. The owner's answers are recorded in the final section and incorporated
throughout this document.

## Product goal

FitBuddy is an offline-first, single-user strength-training tracker. It lets a
person maintain an exercise library, assemble ordered routines, record a workout
quickly while at the gym, and review exercise performance over time.

The primary target is an iPhone 17 Pro in portrait orientation. [Apple specifies
a 1206 by 2622 physical-pixel display](https://www.apple.com/iphone-17-pro/specs/);
the [measured CSS layout is 402 pixels wide](https://effectiveviewport.com/devices/apple-iphone-17-pro/)
and the usable browser height changes as Safari chrome expands and collapses. The
UI must therefore be verified at 402 by 714 CSS pixels (constrained Safari), 402
by 874 CSS pixels (standalone/full display), and with iOS safe-area insets.

The app has no backend, account, cloud synchronization, social features, workout
recommendations, or wearable integration in the first release. All data is kept
on the current device and can be moved through a versioned backup file.

## Technical constraints

FitBuddy uses the FitProf stack and engineering approach, but not its domain
entities, database, repository code, or backup schema.

| Area | Choice |
| --- | --- |
| Framework | Svelte 4.2.x |
| Language | Plain JavaScript; no TypeScript |
| Build | Vite 5.4.x and npm |
| Styling | Vanilla CSS, CSS custom properties, scoped component styles |
| Persistence | Dexie 4 over IndexedDB |
| PWA | vite-plugin-pwa 0.20 with Workbox |
| Development HTTPS | @vitejs/plugin-basic-ssl with optional local mkcert files |
| Routing | Small History API router exposed as a Svelte store |
| State | Factory-created Svelte stores and Svelte context |
| Charts | Accessible, responsive SVG built in-app; no chart dependency initially |

Use development port `5193` and preview port `5194`, which do not conflict with
FitProf's `5183` and `5184`. Use certificate names `fitbuddy-cert.pem` and
`fitbuddy-key.pem`. The Vite server binds to the LAN for testing on the phone.

The app must work offline after its first successful load. It must never silently
fall back to volatile storage if IndexedDB is unavailable.

## Product language

- **Exercise**: a reusable movement, such as Lat Pulldown.
- **Routine**: an ordered plan containing exercise references.
- **Workout**: one recorded gym visit, optionally started from a routine.
- **Workout exercise**: a snapshot of an exercise inside one workout.
- **Set result**: the weight and reps or duration recorded for one performed set.
- **Defaults**: values used to prefill the next workout. They start as manually
  entered exercise defaults and then become the most recently completed values.

## Domain model

Every entity has an application-generated immutable UUID. Names are display
values, not identifiers. Timestamps are stored as ISO-8601 UTC values and shown
in the device's current local timezone.

### Exercise

```js
{
  id,
  name,
  normalizedName,
  description,
  imageDataUrl: null | 'data:image/png;base64,...',
  trackingMode: 'reps' | 'duration',
  defaultSets: [
    { position, weightKg, reps, durationSeconds }
  ],
  lastPerformanceAt,
  createdAt,
  updatedAt
}
```

- Name is required, trimmed, unique case-insensitively, and at most 100
  characters.
- Description is optional plain text and at most 2,000 characters.
- `trackingMode` determines whether a set records reps or elapsed duration.
- `defaultSets` contains 1 through 99 ordered rows. This preserves different
  weights or rep counts across sets when prefilling a future workout.
- Weight is optional, non-negative, and stored canonically in kilograms. The UI
  converts it to the user's display unit. `null` means no external weight;
  zero remains a valid explicitly recorded value.
- Reps are whole numbers from 0 through 999. Duration is a whole number of
  seconds from 0 through 35,999 and is displayed as minutes/seconds.
- A selected PNG is center-cropped to a square and resized client-side to 320 by
  320 pixels before storage as a bounded PNG data URL. List thumbnails render at
  64 by 64; detail screens may render up to 160 by 160. Reject files that cannot
  be decoded as PNG.
- Defaults are editable before an exercise has history. Completing a workout
  updates them from the final performed, non-skipped workout entry in the same
  transaction used to save the workout.

The single `trackingMode` per exercise avoids an ambiguous `reps/minutes` field
and keeps inputs and graphs clear. Changing the mode affects future workout
entries only; saved workout snapshots remain unchanged.

### Routine

```js
{
  id,
  name,
  normalizedName,
  createdAt,
  updatedAt
}
```

Routine names are required, globally unique case-insensitively, and at most 100
characters. An empty routine may be saved but cannot start a workout.

### Routine item

```js
{
  id,
  routineId,
  exerciseId,
  position,
  createdAt
}
```

Routine items form the routine's ordered exercise list. The same exercise may
appear more than once. `position` is zero-based and contiguous within a routine.
Each placement has its own ID so repeated exercises can be reordered or removed
unambiguously.

### Workout

```js
{
  id,
  sourceRoutineId,
  sourceRoutineName,
  status: 'active' | 'completed',
  comment,
  startedAt,
  completedAt,
  elapsedMs,
  createdAt,
  updatedAt
}
```

- Starting from a routine copies its ordered exercise data into workout entries.
  Later changes to the source routine do not affect the workout.
- There can be at most one active workout.
- Elapsed time is based on timestamps, not timer callback counts. The active
  workout is checkpointed after every meaningful edit and restored after reload.
- Completing a workout freezes `completedAt` and `elapsedMs`. A workout with all
  entries skipped is still valid if the user confirms saving it.
- Canceling an active workout deletes the draft after confirmation and does not
  update exercise defaults.

### Workout exercise

```js
{
  id,
  workoutId,
  exerciseId,
  exerciseName,
  trackingMode,
  position,
  origin: 'routine' | 'added',
  status: 'pending' | 'performed' | 'skipped',
  sets: [
    {
      id,
      position,
      completed,
      weightKg,
      reps,
      durationSeconds
    }
  ],
  createdAt,
  updatedAt
}
```

The entry snapshots the exercise name and tracking mode so history remains
readable if the library exercise changes. A reference to the live exercise ID is
retained for querying history and updating defaults.

The proposed design records individual sets. At workout start, `sets` is
prefilled using the exercise defaults. The user can change weight and reps or
duration on any set, mark sets complete, add or remove sets, skip the exercise,
or add another library exercise that was not in the routine. Skipping preserves
the entry with `status: 'skipped'`, clears completion flags, and excludes it from
defaults and chart calculations.

### Settings

Use a singleton record rather than FitProf's domain schema:

```js
{
  id: 'app',
  uiSize: 'small' | 'medium' | 'large',
  theme: 'granite' | 'mocha' | 'sage' | 'slate' | 'dusk' | 'aurora',
  font: 'system-sans' | 'humanist-sans' | 'geometric-sans' |
        'system-serif' | 'book-serif' | 'slab-serif' | 'monospace',
  weightUnit: 'lb' | 'kg',
  updatedAt
}
```

The default is medium size, Granite, System Sans, and pounds. Fonts are system
font stacks and never require a network request. Theme and font choices mirror
FitProf's current options. The dialog previews appearance changes; Cancel restores
the saved values, and Save persists them. It also shows app version, install and
update status, local-data guidance, Export, and Import.

## Persistence design

FitBuddy uses its own IndexedDB database name, `fitbuddy`, and its own versioned
schema:

```js
db.version(1).stores({
  exercises: '&id,&normalizedName,lastPerformanceAt,updatedAt',
  routines: '&id,&normalizedName,updatedAt',
  routineItems: '&id,routineId,exerciseId,&[routineId+position]',
  workouts: '&id,status,startedAt,completedAt,sourceRoutineId',
  workoutExercises: '&id,workoutId,exerciseId,&[workoutId+position]',
  settings: '&id'
});
```

Nested set results remain inside a workout-exercise record because they are
small, always edited and displayed with their parent, and need no independent
query. Repository methods own all Dexie calls. Multi-record operations use one
transaction, including reordering, routine deletion, workout creation, workout
completion, default updates, and restore.

Referential rules:

- Deleting a routine cascades only to its routine items. Historical workouts
  retain the source routine name and ID snapshot.
- Removing a routine item never deletes its exercise.
- Deleting an exercise that is used by a current routine is blocked and lists
  the affected routines.
- Deleting an exercise that has workout history is blocked in the first release
  so history queries and charts remain connected. The user may rename it instead.
- Reordering normalizes sibling positions to a contiguous sequence in one
  transaction.
- Workout snapshots are never rewritten when library or routine records change.
- An invalid reference prevents starting a routine and is surfaced as a repair
  error; migrations and imports may not create orphaned current-plan references.

## Primary navigation and information architecture

A four-item bottom navigation is optimized for one-handed portrait use:

1. **Routines** — default route; select or start a routine.
2. **Exercises** — exercise library, editor, and performance charts.
3. **History** — completed workouts, newest first, with workout detail.
4. **Settings** — opens the settings bottom sheet/dialog.

The active workout is a focused full-screen route. A persistent compact banner
above the bottom navigation offers **Resume workout** if the user navigates away.
Settings remains a dialog so it can be opened without losing the current route.

Proposed routes:

```text
/                         -> /routines
/routines
/routines/new
/routines/:routineId
/exercises
/exercises/new
/exercises/:exerciseId
/exercises/:exerciseId/progress
/workout/active
/history
/history/:workoutId
```

Use real links for navigation and the History API for in-app transitions. Browser
Back/Forward must work. Unsaved invalid editor fields require confirmation before
leaving; valid changes are explicitly saved rather than silently discarded.

## Views and interaction

### Routine list

- Header: FitBuddy wordmark, page title, and New Routine action.
- Routine cards show name, exercise count, and the first few exercise names.
- Each card has a prominent Start action and a secondary Edit action.
- Starting an empty or broken routine shows actionable validation errors.
- Starting while another workout is active offers Resume or Discard and Start;
  it never overwrites the active workout silently.
- Empty state explains routines and links to Create Routine and Exercises.

### Routine editor

- Edit the routine name.
- Show an ordered, drag-free list of exercise rows with thumbnail, defaults, and
  Move Up, Move Down, and Remove actions. Boundary actions are disabled.
- Add Exercise opens a searchable picker and permits repeated exercise entries.
- Save validates the whole routine and writes name plus ordered items atomically.
- Delete requires confirmation. Start Workout is available after a valid save.
- Prefer explicit move controls over drag-and-drop for touch accessibility and
  predictable scrolling on a narrow phone.

### Exercise library and detail/editor

- Search by exercise name case-insensitively.
- List rows show optional thumbnail, name, current default prescription, and last
  completed date.
- Exercise detail provides Edit, View Progress, and usage in routines.
- The editor supports name, PNG image, description, tracking mode, initial/latest
  sets, reps or duration, and weight.
- A tracking-mode change warns that it changes only future workout prefills.
- Destructive deletion shows the routines/history preventing deletion.

### Active workout

This is the highest-priority screen and must remain fast with one hand.

- Sticky header: routine name, live elapsed time, and Finish.
- A vertically scrolling sequence of exercise cards; the current incomplete
  exercise is expanded and completed/skipped cards are compact.
- Expanded card: name, origin badge when added ad hoc, one row per set, large
  numeric inputs for weight and reps/duration, completion checkbox, Add Set,
  Skip Exercise, and Next Exercise.
- Numeric inputs use appropriate `inputmode` values. Inputs are directly editable;
  small plus/minus controls are optional helpers, not the only input method.
- Add Exercise opens the same searchable picker and inserts after the currently
  focused entry (or at the end if none is focused).
- Skipped routine exercises remain visible and can be restored before finishing.
- Finish shows a summary with performed/skipped counts, elapsed time, and comment.
  Save Workout commits it; Continue returns to editing; Discard is destructive.
- Completing/saving updates exercise defaults only from performed entries.
- Reloading or relaunching restores the active workout and calculates elapsed
  time from `startedAt`. Time away from the app counts toward elapsed time.

### Workout history

- List completed workouts newest first with date/time, routine snapshot name,
  elapsed time, and performed count.
- Detail is read-only and shows the comment, every performed/skipped exercise,
  and individual sets.
- Editing or deleting completed history is out of scope unless explicitly added.

### Exercise progress

The progress view has an exercise selector/title, time-range control (all time,
12 months, 3 months), summary cards, and separate responsive charts:

- **Weight over time**: maximum completed weight in each workout.
- **Reps over time** for rep exercises: total completed reps in each workout.
- **Duration over time** for duration exercises: total completed duration in each
  workout.
- **Sets over time**: number of completed sets in each workout.

The x-axis is local workout date/time. The y-axis begins at zero unless that
would make small changes illegible; any truncated scale must be explicitly
labeled. Each SVG chart includes accessible text, visible point focus targets,
and a data table or list immediately below it. Empty and single-point datasets
get useful non-chart states. Skipped exercises and incomplete sets are excluded.

### Settings, backup, and restore

Export creates UTF-8 JSON named `fitbuddy-backup-YYYY-MM-DD.json` with:

```json
{
  "format": "fitbuddy-backup",
  "schemaVersion": 1,
  "appVersion": "1.0.0",
  "exportedAt": "ISO-8601 timestamp",
  "data": {
    "exercises": [],
    "routines": [],
    "routineItems": [],
    "workouts": [],
    "workoutExercises": []
  }
}
```

PNG images are encoded as base64 data URLs in the exported JSON. Export reads a
consistent transaction snapshot and includes exercises, routines, routine items,
completed workouts, and their exercise results. Per the approved product decision,
settings and an active workout are excluded.

Import is a complete restore:

1. Read and parse the selected JSON without writing.
2. Validate format, schema, field limits, normalized uniqueness, order, IDs,
   references, nested sets, and image type/size.
3. Show object counts, backup date, and every validation error.
4. Warn that restore replaces the complete local database.
5. Require confirmation, then replace all tables in one transaction.
6. If any step fails, roll back and keep all existing data.

Restore is blocked while a workout is active; the user must finish or discard it.
Unknown top-level fields are ignored for forward compatibility, while missing or
invalid required fields are rejected.

## Visual design

Reuse FitProf's basic visual language without copying its layouts:

- dark green-black radial background;
- rounded, bordered dark panels;
- bright lime primary actions and selections;
- muted gray-green secondary text;
- coral/red destructive states;
- high-weight compact headings;
- the same Granite, Mocha, Sage, Slate, Dusk, and Aurora themes;
- the same System Sans, Humanist Sans, Geometric Sans, System Serif, Book Serif,
  Slab Serif, and Monospace stacks.

FitBuddy's phone layout uses tighter radii and spacing than FitProf's iPad layout.
Suggested defaults:

```css
--bg: #101315;
--bg-gradient: #151a17;
--panel: #1b211e;
--raised: #252d29;
--selected: #293727;
--line: #303a34;
--text: #f8faf8;
--muted: #96a09a;
--accent: #caff63;
--accent-ink: #15200e;
--danger: #ff8f86;
--radius-panel: 18px;
--radius-control: 12px;
--touch-target: 48px;
```

The layout uses `viewport-fit=cover`, `100dvh`, and padding based on
`env(safe-area-inset-*)`. Important controls stay clear of the Dynamic Island and
home indicator. Bottom navigation and sticky actions include the bottom inset.
No essential workflow relies on hover.

At 402 CSS pixels wide:

- use a 16-pixel page gutter and 12-pixel card gap;
- keep one primary action per visual group;
- stack labels above numeric inputs when horizontal room is insufficient;
- never create document-level horizontal scrolling;
- use at least 48 by 48 CSS-pixel touch targets with 8 pixels between unrelated
  targets;
- ensure active-workout editing remains usable at 402 by 714 with the keyboard
  closed and while zoomed to 200 percent through reflow/scrolling.

The UI remains functional from 320 CSS pixels upward and reflows to a centered
phone-width column on tablet/desktop. The target is portrait, but landscape must
remain usable rather than display an orientation blocker.

## Accessibility

- Meet WCAG 2.2 AA contrast for every theme.
- Do not use color alone for completed, skipped, error, or selected states.
- Use semantic headings, forms, lists, tables, and buttons.
- Every field has a persistent label and inline validation tied with
  `aria-describedby`.
- Dialogs trap focus, have a labeled title, close on Escape when safe, and return
  focus to their trigger.
- Route changes move focus to the page heading.
- Charts have an accessible name and equivalent data list/table.
- Respect reduced-motion settings; no required gesture or animation.
- Preserve legibility with Dynamic Type/browser zoom and all three UI sizes.

## PWA, storage, and update behavior

- Manifest name and short name are FitBuddy; orientation is `portrait`.
- Include 192, 512, maskable 512, and Apple touch icons.
- Precache the application shell and all local static assets.
- Request persistent storage after the first successful data write; denial is
  nonfatal and Settings explains the backup risk.
- Register updates with a prompt. Never activate a new service worker during an
  active workout. Offer Update after the workout is completed/discarded.
- Surface offline-ready, storage failure, and update states in plain language.
- Local development and preview use HTTPS; production requires a normally trusted
  certificate.

## Error and edge-case behavior

- Prevent duplicate exercise and routine names after trim/case normalization.
- Reject non-finite, negative, or out-of-range numeric values.
- Keep invalid field text visible without committing it.
- Disable duplicate Finish/Save requests and all buttons while their transaction
  is pending.
- A failed save leaves the active workout intact and offers Retry.
- Background timer throttling cannot corrupt elapsed time because it is derived
  from timestamps.
- Database migrations are explicit and tested; a migration failure displays a
  blocking recovery message with Export guidance when possible.
- Imports and routine starts validate all references before any mutation.
- Dates around DST/timezone changes display correctly because UTC instants are
  stored; the chart uses the current local display timezone.

## Out of scope for version 1

- Accounts, cloud sync, multi-device merge, or sharing.
- Rest timers, prescribed tempo, RPE/RIR, supersets, plates, or warm-up-set types.
- Live HealthKit/watch integration.
- Automatic programs or coaching recommendations.
- Editing/deleting completed workouts.
- Camera capture or non-PNG image formats.
- Drag-and-drop ordering.

## Resolved decisions

These owner-approved answers define the implemented data model and workflow.

1. **Per-set or one aggregate result per exercise?** Use individual set rows, as
   designed above; this supports
   changing weight/reps during an exercise and produces better history.
2. **How should timed exercises work?** Every exercise chooses either
   Reps or Duration, with duration stored in seconds and displayed as minutes.
3. **Weight units?** Add lb/kg to Settings, default to lb, store a
   canonical kilogram value, and convert only for display/input.
4. **What does “most recent” mean when sets differ?** Copy all
   completed sets from the most recently performed workout entry as the next
   workout's `defaultSets` template, while the Exercise screen shows a compact
   summary.
5. **Should a workout be startable without a routine?** No for v1;
   start from a routine, then add ad-hoc exercises. This stays within the stated
   workflow and avoids another start path.
6. **Should settings and an active workout be included in export?** No. Export
   exercises, routines, and completed workout history only.
7. **Can completed workouts be edited or deleted?** They are read-only for v1.
   Corrections would require rules for recalculating “most recent” defaults.
8. **Ports?** Use 5193 for development and 5194 for preview.
