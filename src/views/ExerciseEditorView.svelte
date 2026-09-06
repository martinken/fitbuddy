<script>
  import { getContext, onMount, tick } from 'svelte';
  import { APP_CONTEXT } from '../app/context.js';
  import AppShell from '../components/AppShell.svelte';
  import { resizePng } from '../services/image-service.js';
  import { formatWeightInput, toKilograms } from '../domain/units.js';
  import { formatDuration, parseDuration } from '../domain/validation.js';

  export let exerciseId = null;

  const { router, repositories, settingsStore, toast } = getContext(APP_CONTEXT);
  let form = {
    name: '', description: '', imageDataUrl: null, trackingMode: 'reps',
    defaultSets: [{ position: 0, weightInput: '', reps: 10, durationInput: '1:00' }]
  };
  let errors = {};
  let loading = Boolean(exerciseId);
  let imageError = '';
  let fileInput;
  let photoDialog;
  let photoOpen = false;

  $: if (photoOpen && photoDialog && !photoDialog.open) {
    tick().then(() => photoDialog?.showModal());
  }

  function closePhoto() {
    photoOpen = false;
    if (photoDialog?.open) photoDialog.close();
  }

  onMount(async () => {
    if (!exerciseId) return;
    try {
      const value = await repositories.exercises.get(exerciseId);
      if (!value) { router.navigate('/exercises'); return; }
      form = {
        ...value,
        defaultSets: value.defaultSets.map((set) => ({
          ...set,
          weightInput: formatWeightInput(set.weightKg, $settingsStore.weightUnit),
          durationInput: formatDuration(set.durationSeconds)
        }))
      };
    } catch (error) { toast.show(error.message,'error'); router.navigate('/exercises'); }
    finally { loading = false; }
  });

  function addSet() {
    const last = form.defaultSets.at(-1) ?? { weightInput: '', reps: 10, durationInput: '1:00' };
    form = { ...form, defaultSets: [...form.defaultSets, { ...last, position: form.defaultSets.length }] };
  }

  function removeSet(index) {
    if (form.defaultSets.length === 1) return;
    form = { ...form, defaultSets: form.defaultSets.filter((_, i) => i !== index).map((set, position) => ({ ...set, position })) };
  }

  async function chooseImage(event) {
    imageError = '';
    const file = event.target.files?.[0];
    if (!file) return;
    try { form = { ...form, imageDataUrl: await resizePng(file) }; }
    catch (error) { imageError = error.message; }
    finally { event.target.value = ''; }
  }

  async function save() {
    const defaultSets = form.defaultSets.map((set, position) => ({
      position,
      weightKg: toKilograms(set.weightInput, $settingsStore.weightUnit),
      reps: form.trackingMode === 'reps' ? Number(set.reps) : null,
      durationSeconds: form.trackingMode === 'duration' ? parseDuration(set.durationInput) : null
    }));
    try {
      const result = await repositories.exercises.save({ ...form, defaultSets });
      if (!result.valid) { errors = result.errors; return; }
      toast.show('Exercise saved.');
      router.navigate(`/exercises/${encodeURIComponent(result.value.id)}`, { replace: true });
    } catch (error) { toast.show(error.message,'error'); }
  }

  async function destroy() {
    if (!confirm(`Delete ${form.name}?`)) return;
    try {
      const result = await repositories.exercises.remove(exerciseId);
      if (!result.ok) {
        const routineNames = result.usage.routines.map((item) => item.name).join(', ');
        toast.show(`Cannot delete: used by ${routineNames || `${result.usage.workoutCount} saved workout(s)`}.`, 'error');
        return;
      }
      toast.show('Exercise deleted.');router.navigate('/exercises');
    } catch (error) { toast.show(error.message,'error'); }
  }
</script>

<AppShell>
  <a slot="header-action" use:router.link class="header-back" href="/exercises">← Exercises</a>
  {#if loading}
    <p class="muted">Loading exercise…</p>
  {:else}
    <div class="stack">
      <section class="form">
        <label>Name
          <input bind:value={form.name} maxlength="100" placeholder="Lat pulldown">
          {#if errors.name}<span class="field-error">{errors.name}</span>{/if}
        </label>

        <label>Description
          <textarea bind:value={form.description} maxlength="2000" placeholder="Machine setup, grip, and form notes"></textarea>
          {#if errors.description}<span class="field-error">{errors.description}</span>{/if}
        </label>

        <div class="photo">
          <div class="photo-preview">
            {#if form.imageDataUrl}
              <button class="photo-button" on:click={() => photoOpen = true} aria-label="View exercise photo full size">
                <img src={form.imageDataUrl} alt="Exercise preview">
              </button>
            {:else}<span>PNG</span>{/if}
          </div>
          <div class="photo-control">
            <input bind:this={fileInput} class="sr-only" type="file" accept="image/png" on:change={chooseImage}>
            {#if form.imageDataUrl}
              <button class="danger" on:click={() => form = { ...form, imageDataUrl: null }}>Remove</button>
            {:else}
              <button on:click={() => fileInput?.click()}>Choose file</button>
            {/if}
            {#if imageError}<span class="field-error">{imageError}</span>{/if}
          </div>
        </div>

        <label class="tracking"><span>Track by</span>
          <select bind:value={form.trackingMode}>
            <option value="reps">Repetitions</option>
            <option value="duration">Duration</option>
          </select>
        </label>

        <div class="spread">
          <div><h2>Workout defaults</h2><p class="muted">These update after a completed workout.</p></div>
          <button on:click={addSet}>Add set</button>
        </div>
        {#if errors.defaultSets}<p class="error">{errors.defaultSets}</p>{/if}

        <div class="sets">
          {#each form.defaultSets as set, index}
            <div class="set">
              <strong>Set {index + 1}</strong>
              <label>Weight ({$settingsStore.weightUnit})
                <input type="number" inputmode="decimal" min="0" step="any" bind:value={set.weightInput} placeholder="Not set">
              </label>
              {#if form.trackingMode === 'reps'}
                <label>Reps<input type="number" inputmode="numeric" min="0" max="999" bind:value={set.reps}></label>
              {:else}
                <label>Minutes (M:SS)<input inputmode="decimal" bind:value={set.durationInput} placeholder="1:00"></label>
              {/if}
              <button class="icon danger" disabled={form.defaultSets.length === 1} on:click={() => removeSet(index)} aria-label={`Remove set ${index + 1}`}>×</button>
            </div>
          {/each}
        </div>
      </section>

      <div class="footer-actions">
        {#if exerciseId}
          <button class="danger" on:click={destroy}>Delete</button>
          <a use:router.link class="button" href={`/exercises/${encodeURIComponent(exerciseId)}/progress`}>Progress</a>
        {/if}
        <span></span>
        <button class="primary" on:click={save}>Save exercise</button>
      </div>
    </div>
  {/if}
</AppShell>

<dialog
  bind:this={photoDialog}
  class="photo-dialog"
  on:close={() => photoOpen = false}
  aria-label="Full-size exercise photo"
>
  <button class="photo-close" on:click={closePhoto} aria-label="Close full-size photo">×</button>
  {#if form.imageDataUrl}<img src={form.imageDataUrl} alt={`${form.name || 'Exercise'} full-size`}>{/if}
</dialog>

<style>
  .header-back { min-height:48px; display:flex; align-items:center; border-radius:12px; padding:.55rem .75rem; color:var(--text); font-size:1.05rem; font-weight:850; text-decoration:none; }
  .header-back:hover { background:var(--raised); }
  .form { display:grid; gap:1.15rem; }
  .form h2, .form p { margin-bottom:0; }
  .photo { display:grid; grid-template-columns:140px 1fr; align-items:center; gap:1rem; }
  .photo-preview { width:140px; height:140px; display:grid; place-items:center; border:1px dashed var(--line); border-radius:18px; background:var(--raised); color:var(--muted); overflow:hidden; }
  .photo-button { width:100%; height:100%; min-height:0; border:0; border-radius:0; padding:0; overflow:hidden; background:transparent; }
  .photo-preview img { width:100%; height:100%; display:block; object-fit:cover; }
  .photo-control { display:grid; justify-items:start; gap:.4rem; }
  .photo-dialog { width:100vw; max-width:none; height:100dvh; max-height:none; margin:0; border:0; border-radius:0; overflow:hidden; background:rgb(0 0 0 / 94%); padding:0; }
  .photo-dialog::backdrop { background:rgb(0 0 0 / 94%); }
  .photo-dialog img { width:100%; height:100%; display:block; object-fit:contain; }
  .photo-close { position:absolute; z-index:1; top:max(1rem,env(safe-area-inset-top)); right:max(1rem,env(safe-area-inset-right)); width:52px; min-height:52px; border-color:rgb(255 255 255 / 45%); border-radius:999px; background:rgb(0 0 0 / 65%); padding:0; color:white; font-size:2rem; line-height:1; }
  .tracking { grid-template-columns:auto minmax(0, 190px); align-items:center; justify-content:space-between; gap:1rem; }
  .sets { display:grid; gap:.6rem; }
  .set { display:grid; grid-template-columns:auto 1fr 1fr 48px; align-items:end; gap:.55rem; border:1px solid var(--line); border-radius:14px; background:var(--raised); padding:.7rem; }
  .set > strong { align-self:center; }
  .footer-actions { position:sticky; bottom:70px; display:flex; gap:.5rem; border:1px solid var(--line); border-radius:16px; background:var(--panel); padding:.6rem; box-shadow:var(--shadow); }
  .footer-actions span { flex:1; }

  @media (max-width:520px) {
    .photo { grid-template-columns:124px 1fr; }
    .photo-preview { width:124px; height:124px; }
    .set { grid-template-columns:1fr 1fr 48px; }
    .set > strong { grid-column:1/-1; }
    .footer-actions { flex-wrap:wrap; }
    .footer-actions span { display:none; }
  }
</style>
