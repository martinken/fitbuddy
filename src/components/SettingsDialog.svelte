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
  const appBuildId = import.meta.env.APP_BUILD_ID;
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

  function formatTimestamp(value) { return value ? new Date(value).toLocaleString() : 'Never'; }
  function messageForUpdateState(state) {
    if (state.updateAvailable) return `Version ${state.serverVersion ?? 'new'} is ready to install.`;
    if (state.updateStatus === 'checking') {
      if (state.checkStage === 'checking-server') return 'Contacting the server for version information…';
      if (state.checkStage === 'finding-worker') return 'Finding the iOS update service…';
      if (state.checkStage === 'checking-worker') return 'Asking iOS to download the latest app…';
      if (state.checkStage === 'installing-worker') return 'iOS is preparing the update…';
      return 'Starting the update check…';
    }
    if (state.updateStatus === 'current') return state.warning
      ? `Version ${version} matches the server, but the iOS update service reported: ${state.warning.message}`
      : `Version ${version} is up to date.`;
    if (state.updateStatus === 'offline') return 'This device reports that it is offline. Connect to the internet and try again.';
    if (state.updateStatus === 'unavailable') return `Update checking is unavailable: ${state.error?.message ?? 'service workers are not available.'}`;
    if (state.updateStatus === 'error') {
      const available = state.serverUpdateAvailable && state.serverVersion ? `Version ${state.serverVersion} is available, but iOS could not prepare it. ` : '';
      return `${available}${state.error?.message ?? 'The update check failed for an unknown reason.'}`;
    }
    return `Current version: ${version}`;
  }

  $: updateMessage = messageForUpdateState(pwaState);
  $: updateFailed = ['error', 'offline', 'unavailable'].includes(pwaState.updateStatus);
  $: diagnosticLog = JSON.stringify(pwaState.diagnostics ?? [], null, 2);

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
      <p id="update-status" class:error-message={updateFailed} role="status" aria-live="polite">{updateMessage}</p>
      <div class="row">
        {#if !pwaState.installed}<button type="button" on:click={() => { close(); onInstall(); }}>Install FitBuddy</button>{/if}
        {#if pwaState.updateAvailable}
          <button type="button" class="primary" on:click={onApplyUpdate}>Update now</button>
        {:else}
          <button type="button" aria-describedby="update-status" disabled={pwaState.updateStatus === 'checking'} on:click={onCheckForUpdate}>{pwaState.updateStatus === 'checking' ? 'Checking…' : 'Check for updates'}</button>
        {/if}
      </div>
      {#if pwaState.installed}<small>Installed app</small>{/if}
      <small>Last completed check: {formatTimestamp(pwaState.lastCheckedAt)}</small>
      <details class="diagnostics">
        <summary>Update diagnostics</summary>
        <dl>
          <div><dt>Running version</dt><dd>{version}</dd></div>
          <div><dt>Running build</dt><dd><code>{appBuildId}</code></dd></div>
          <div><dt>Server version</dt><dd>{pwaState.serverVersion ?? 'Not received'}</dd></div>
          <div><dt>Server build</dt><dd><code>{pwaState.serverBuildId ?? 'Not received'}</code></dd></div>
          <div><dt>Result</dt><dd>{pwaState.lastCheckResult ?? pwaState.updateStatus ?? 'idle'}</dd></div>
          <div><dt>Stage</dt><dd>{pwaState.checkStage ?? 'idle'}</dd></div>
          <div><dt>Duration</dt><dd>{pwaState.lastCheckDurationMs == null ? 'Not completed' : `${pwaState.lastCheckDurationMs} ms`}</dd></div>
          <div><dt>Worker support</dt><dd>{pwaState.serviceWorkerSupported ? 'Yes' : 'No'}</dd></div>
          <div><dt>Worker registered</dt><dd>{pwaState.serviceWorkerRegistered ? 'Yes' : 'No'}</dd></div>
          <div><dt>Worker script</dt><dd><code>{pwaState.serviceWorkerUrl ?? 'None'}</code></dd></div>
          <div><dt>Worker scope</dt><dd><code>{pwaState.serviceWorkerScope ?? 'None'}</code></dd></div>
          <div><dt>Controller</dt><dd><code>{pwaState.controllerUrl ?? 'None'}</code></dd></div>
          {#if pwaState.error}<div><dt>Error</dt><dd><code>{pwaState.error.code}</code>: {pwaState.error.message}</dd></div>{/if}
          {#if pwaState.warning}<div><dt>Warning</dt><dd><code>{pwaState.warning.code}</code>: {pwaState.warning.message}</dd></div>{/if}
        </dl>
        <details class="diagnostic-log"><summary>Diagnostic event log</summary><pre>{diagnosticLog}</pre></details>
      </details>
    </section>

    <p class="muted">FitBuddy version {version} · Data is stored only on this device.</p>
    <div class="actions"><button type="button" class="ghost" on:click={close}>Cancel</button><button class="primary" type="submit">Save settings</button></div>
  </form>
</dialog>

<style>
  h2,h3,p{margin-bottom:0}.settings-panel{display:grid;gap:.7rem;border:1px solid var(--line);border-radius:14px;background:var(--raised);padding:1rem}.settings-panel p{color:var(--muted);line-height:1.45}.settings-panel .error-message{color:var(--danger,#b42318);font-weight:700}.settings-panel .row{flex-wrap:wrap}.settings-panel small{color:var(--accent);font-weight:750}.diagnostics{border:1px solid var(--line);border-radius:12px;padding:.7rem}.diagnostics summary{cursor:pointer;font-weight:800}.diagnostics dl{display:grid;gap:.45rem;margin-bottom:0}.diagnostics dl div{display:grid;grid-template-columns:minmax(7rem,.45fr) 1fr;gap:.6rem}.diagnostics dt{color:var(--muted);font-weight:700}.diagnostics dd{margin:0;min-width:0;overflow-wrap:anywhere}.diagnostic-log{margin-top:.7rem}.diagnostic-log pre{max-height:14rem;overflow:auto;white-space:pre-wrap;font-size:.75rem}.actions{border-top:1px solid var(--line);padding-top:1rem}
</style>
