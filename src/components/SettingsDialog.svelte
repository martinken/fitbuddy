<script>
  import { getContext, tick } from 'svelte';
  import { APP_CONTEXT } from '../app/context.js';
  import { applySettings } from '../app/stores.js';
  import { FONT_LABELS, FONTS, THEME_LABELS, THEMES, UI_SIZES } from '../domain/constants.js';

  export let open = false;
  export let onExport = () => {};
  export let onImport = () => {};
  export let onImportExercises = () => {};
  export let pwaState = {};
  export let onInstall = () => {};
  export let onCheckForUpdate = () => {};
  export let onApplyUpdate = () => {};

  const { repositories, settingsStore, toast } = getContext(APP_CONTEXT);
  const version = import.meta.env.APP_VERSION;
  let dialog;
  let form = {};
  let previewing = false;

  $: if (open && dialog && !dialog.open) {
    form = { ...$settingsStore };
    previewing = true;
    tick().then(() => dialog.showModal());
  }
  $: if (previewing && form.theme) applySettings(form);
  $: if (!open && dialog?.open) dialog.close();
  $: updateMessage = pwaState.updateAvailable
    ? 'A new version is ready to install.'
    : pwaState.updateStatus === 'checking'
      ? 'Checking for an update…'
      : pwaState.updateStatus === 'current'
        ? `Version ${version} is up to date.`
        : pwaState.updateStatus === 'offline'
          ? 'Connect to the internet to check for updates.'
          : pwaState.updateStatus === 'error'
            ? 'FitBuddy could not check for updates. Try again when online.'
            : `Current version: ${version}`;

  function close() { previewing=false; applySettings($settingsStore); open=false; }
  async function save() {
    try {
      const value=await repositories.settings.save(form);
      settingsStore.set(value); toast.show('Settings saved.'); close();
    } catch (error) { toast.show(error.message,'error'); }
  }
</script>

<dialog bind:this={dialog} on:cancel|preventDefault={close} on:close={close} aria-labelledby="settings-title">
  <form class="stack" on:submit|preventDefault={save}>
    <div class="spread">
      <div><p class="eyebrow">Preferences</p><h2 id="settings-title">Settings</h2></div>
      <button type="button" class="icon ghost" on:click={close} aria-label="Close settings">×</button>
    </div>
    <label>Interface size<select bind:value={form.uiSize}>{#each UI_SIZES as value}<option value={value}>{value[0].toUpperCase()+value.slice(1)}</option>{/each}</select></label>
    <label>Theme<select bind:value={form.theme}>{#each THEMES as value}<option value={value}>{THEME_LABELS[value]}</option>{/each}</select></label>
    <label>Font<select bind:value={form.font}>{#each FONTS as value}<option value={value}>{FONT_LABELS[value]}</option>{/each}</select></label>
    <label>Weight unit<select bind:value={form.weightUnit}><option value="lb">Pounds (lb)</option><option value="kg">Kilograms (kg)</option></select></label>

    <section class="settings-panel">
      <h3>Your data</h3>
      <p>Backups include exercises, routines, and completed workout history. Settings and an active workout stay on this device.</p>
      <div class="row"><button type="button" on:click={() => { close(); onExport(); }}>Export backup</button><button type="button" on:click={() => { close(); onImport(); }}>Import backup</button><button type="button" on:click={() => { close(); onImportExercises(); }}>Import exercises</button></div>
    </section>

    <section class="settings-panel">
      <h3>Install &amp; updates</h3>
      <p>{updateMessage}</p>
      <div class="row">
        {#if !pwaState.installed}<button type="button" on:click={() => { close(); onInstall(); }}>Install FitBuddy</button>{/if}
        {#if pwaState.updateAvailable}
          <button type="button" class="primary" on:click={onApplyUpdate}>Update now</button>
        {:else}
          <button type="button" disabled={pwaState.updateStatus === 'checking'} on:click={onCheckForUpdate}>{pwaState.updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}</button>
        {/if}
      </div>
      {#if pwaState.installed}<small>Installed app</small>{/if}
    </section>

    <p class="muted">FitBuddy version {version} · Data is stored only on this device.</p>
    <div class="actions"><button type="button" class="ghost" on:click={close}>Cancel</button><button class="primary" type="submit">Save settings</button></div>
  </form>
</dialog>

<style>
  h2,h3,p{margin-bottom:0}.settings-panel{display:grid;gap:.7rem;border:1px solid var(--line);border-radius:14px;background:var(--raised);padding:1rem}.settings-panel p{color:var(--muted);line-height:1.45}.settings-panel .row{flex-wrap:wrap}.settings-panel small{color:var(--accent);font-weight:750}.actions{border-top:1px solid var(--line);padding-top:1rem}
</style>
