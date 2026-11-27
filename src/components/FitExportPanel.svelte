<script>
  import { getContext } from 'svelte';
  import { APP_CONTEXT } from '../app/context.js';
  import { exportWorkoutFit,fitExportFilename,broadFitExerciseNames,workoutExportDescription } from '../domain/fit-export.js';

  export let workout;
  const { settingsStore,toast } = getContext(APP_CONTEXT);
  let error = '';
  let copyHelp = '';
  let descriptionField;
  let descriptionDetails;
  $: description = workoutExportDescription(workout,$settingsStore.weightUnit);
  $: broadNames = broadFitExerciseNames(workout);
  $: hasSets = workout.entries.some(entry => entry.status === 'performed' && entry.sets.some(set => set.completed));

  function download() {
    error = '';
    try {
      const bytes = exportWorkoutFit(workout,$settingsStore.weightUnit);
      const url = URL.createObjectURL(new Blob([bytes],{ type:'application/octet-stream' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = fitExportFilename(workout);
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url),60000); }
      toast.show('FIT file exported.');
    } catch (exception) { error = exception.message; }
  }

  async function copyDescription() {
    copyHelp = '';
    try {
      await navigator.clipboard.writeText(description);
      toast.show('Workout description copied.');
    } catch {
      descriptionDetails.open = true;
      descriptionField.focus();
      descriptionField.select();
      copyHelp = 'Copy the selected text to paste into Strava’s activity description.';
    }
  }
</script>

<section class="card stack export-panel" aria-labelledby="fit-export-heading">
  <div>
    <h2 id="fit-export-heading">Export to Strava</h2>
    <p class="muted">Download a FIT file with completed sets, reps, weights, timed exercises, and total workout time including rests.</p>
  </div>
  {#if !hasSets}<p class="muted">This workout has no completed sets to export.</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <button class="primary" disabled={!hasSets} on:click={download}>Export to Strava (.fit)</button>
  <p class="muted">Upload the file on <a href="https://www.strava.com/upload/select" target="_blank" rel="noopener noreferrer">Strava’s website ↗</a>, then set the activity title to “{workout.sourceRoutineName}”. Paste the description below to keep your original exercise names and comments.</p>
  {#if broadNames.length}
    <details>
      <summary>Some exercises use broader or unknown categories</summary>
      <p class="muted mapping-names">{broadNames.join(', ')}. Their original names remain in the workout description.</p>
    </details>
  {/if}
  <details bind:this={descriptionDetails}>
    <summary>Workout description</summary>
    <label class="description">Text to paste into Strava
      <textarea bind:this={descriptionField} readonly value={description} rows="8"></textarea>
    </label>
  </details>
  <button on:click={copyDescription}>Copy workout description</button>
  {#if copyHelp}<p class="muted" role="status">{copyHelp}</p>{/if}
</section>

<style>
  h2{font-size:1.05rem}p{margin-bottom:0}summary{cursor:pointer;min-height:44px;padding:.65rem 0;color:var(--muted)}
  .description{margin-top:.5rem}.mapping-names{margin-top:.25rem}textarea{font-weight:400}
  .export-panel a{color:var(--accent);text-underline-offset:3px}
</style>
