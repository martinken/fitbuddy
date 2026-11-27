<script>
  import { onDestroy, onMount, setContext } from 'svelte';
  import { writable } from 'svelte/store';
  import { registerSW } from 'virtual:pwa-register';
  import { APP_CONTEXT } from './app/context.js';
  import { createRouter } from './app/router.js';
  import { applySettings, createToastStore } from './app/stores.js';
  import { db } from './data/database.js';
  import { createRepositories } from './data/repositories.js';
  import { ensureBundledExercises } from './data/seed-data.js';
  import { createPwaService } from './services/pwa-service.js';
  import SettingsDialog from './components/SettingsDialog.svelte';
  import DataDialog from './components/DataDialog.svelte';
  import PwaInstallDialog from './components/PwaInstallDialog.svelte';
  import RoutineListView from './views/RoutineListView.svelte';
  import RoutineEditorView from './views/RoutineEditorView.svelte';
  import ExerciseListView from './views/ExerciseListView.svelte';
  import ExerciseEditorView from './views/ExerciseEditorView.svelte';
  import ProgressView from './views/ProgressView.svelte';
  import ActiveWorkoutView from './views/ActiveWorkoutView.svelte';
  import HistoryListView from './views/HistoryListView.svelte';
  import WorkoutDetailView from './views/WorkoutDetailView.svelte';
  import NotFoundView from './views/NotFoundView.svelte';

  const router = createRouter();
  const repositories = createRepositories(db);
  const settingsStore = writable({});
  const activeWorkout = writable(null);
  const dataRevision = writable(0);
  const toast = createToastStore();
  const pwaService = createPwaService({
    registerSW,
    appName: 'FitBuddy',
    appVersion: import.meta.env.APP_VERSION,
    appBuildId: import.meta.env.APP_BUILD_ID
  });
  let initialized = false;
  let fatalError = '';
  let settingsOpen = false;
  let dataOpen = false;
  let dataMode = 'import';
  let updatePromptDismissed = false;
  let installPromptDismissed = false;
  let installInstructionsOpen = false;
  let installInstructionPlatform = 'other';

  async function refreshAll() { activeWorkout.set(await repositories.workouts.active()); dataRevision.update((value) => value + 1); }
  setContext(APP_CONTEXT, { router,repositories,settingsStore,activeWorkout,toast,refreshAll,openSettings:() => settingsOpen=true });

  onMount(async () => {
    try {
      await db.open();
      await ensureBundledExercises(db,repositories);
      const settings=await repositories.settings.get();
      settingsStore.set(settings); applySettings(settings);
      await refreshAll();
      navigator.storage?.persist?.().catch(() => false);
      pwaService.start({
        onOfflineReady() { toast.show('FitBuddy is ready offline.'); },
        onUpdateReady() { updatePromptDismissed=false; }
      });
    } catch (error) { fatalError=error.message; }
    finally { initialized=true; }
  });
  onDestroy(() => pwaService.stop());

  function getActiveWorkout() { let value; activeWorkout.subscribe((current) => value=current)(); return value; }
  function openData(mode) { dataMode=mode; dataOpen=true; }

  async function updateApp() {
    if (getActiveWorkout()) {
      toast.show('Finish or discard the active workout before updating.', 'error');
      return;
    }
    const applied = await pwaService.applyUpdate();
    if (!applied) toast.show('FitBuddy could not activate the update. Open Update diagnostics for details.', 'error');
  }

  async function checkForUpdates() {
    const result=await pwaService.checkForUpdate({ force:true });
    if (result === 'ready') toast.show('A FitBuddy update is ready to install.');
    else if (result === 'current') toast.show('FitBuddy is up to date.');
    else if (result === 'offline') toast.show('Connect to the internet to check for updates.', 'error');
    else if (result === 'skipped') toast.show('FitBuddy checked recently.');
    else if (result === 'error' || result === 'unavailable') toast.show('Unable to check for updates. Open Update diagnostics for details.', 'error');
  }

  async function installApp() {
    const result=await pwaService.install();
    if (result.status === 'instructions') {
      installInstructionPlatform=result.platform;
      installInstructionsOpen=true;
    } else if (result.status === 'dismissed') {
      installPromptDismissed=true;
    }
  }
</script>

{#if !initialized}
  <main class="loading"><span class="logo" aria-hidden="true">F<span class="logo-letter">b</span></span><div><p class="eyebrow">FitBuddy</p><h1>Loading your training…</h1></div></main>
{:else if fatalError}
  <main class="loading"><section class="panel error-card"><p class="eyebrow">Storage unavailable</p><h1>FitBuddy could not open its database.</h1><p>{fatalError}</p><button on:click={() => location.reload()}>Try again</button></section></main>
{:else}
  {#key `${$router.pathname}:${$dataRevision}`}
    {#if $router.name === 'routine-list'}<RoutineListView/>
    {:else if $router.name === 'routine-new'}<RoutineEditorView/>
    {:else if $router.name === 'routine-editor'}<RoutineEditorView routineId={$router.params.routineId}/>
    {:else if $router.name === 'exercise-list'}<ExerciseListView/>
    {:else if $router.name === 'exercise-new'}<ExerciseEditorView/>
    {:else if $router.name === 'exercise-editor'}<ExerciseEditorView exerciseId={$router.params.exerciseId}/>
    {:else if $router.name === 'exercise-progress'}<ProgressView exerciseId={$router.params.exerciseId}/>
    {:else if $router.name === 'active-workout'}<ActiveWorkoutView/>
    {:else if $router.name === 'history-list'}<HistoryListView/>
    {:else if $router.name === 'history-detail'}<WorkoutDetailView workoutId={$router.params.workoutId}/>
    {:else}<NotFoundView/>{/if}
  {/key}

  <SettingsDialog bind:open={settingsOpen} onExport={() => openData('export')} onImport={() => openData('import')} onImportExercises={() => openData('exercise-pack')} pwaState={$pwaService} onInstall={installApp} onCheckForUpdate={checkForUpdates} onApplyUpdate={updateApp}/>
  <DataDialog bind:open={dataOpen} mode={dataMode}/>
  <PwaInstallDialog bind:open={installInstructionsOpen} platform={installInstructionPlatform}/>

  {#if $pwaService.updateAvailable && !updatePromptDismissed}
    <aside class="pwa-prompt" role="status"><span>A FitBuddy update is ready.</span><button class="primary" on:click={updateApp}>Update now</button><button class="ghost" on:click={() => updatePromptDismissed=true}>Later</button></aside>
  {:else if !$pwaService.installed && !installPromptDismissed}
    <aside class="pwa-prompt" role="status"><span>Install FitBuddy for quick access and offline use.</span><button class="primary" on:click={installApp}>Install FitBuddy</button><button class="ghost" on:click={() => installPromptDismissed=true}>Not now</button></aside>
  {/if}
{/if}

<style>
  .loading{min-height:100dvh;display:flex;align-items:center;justify-content:center;gap:1rem;padding:2rem}.loading h1,.loading p{margin:0}.logo{width:72px;height:72px;display:flex;align-items:center;justify-content:center;gap:.02em;border:2px solid var(--accent);border-radius:22px;color:var(--accent);font-size:2.5rem;line-height:1;font-weight:950}.logo-letter{font-size:.55em;line-height:1;margin-left:-.04em}.error-card{max-width:36rem;padding:1.5rem}.error-card p:not(.eyebrow){color:var(--muted)}
  .pwa-prompt{position:fixed;z-index:70;right:1rem;bottom:1rem;display:flex;align-items:center;gap:.6rem;border:1px solid var(--accent);border-radius:16px;background:var(--panel);padding:.7rem;box-shadow:var(--shadow)}
  @media(max-width:720px){.pwa-prompt{left:1rem;right:1rem;bottom:calc(5.25rem + env(safe-area-inset-bottom));flex-wrap:wrap}.pwa-prompt span{flex:1 0 100%}}
</style>
