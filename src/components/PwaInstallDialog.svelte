<script>
  import { tick } from 'svelte';
  export let open = false;
  export let platform = 'other';
  let dialog;
  $: if (open && dialog && !dialog.open) tick().then(() => dialog.showModal());
  $: if (!open && dialog?.open) dialog.close();
  function close() { open = false; }
</script>

<dialog bind:this={dialog} on:close={close} on:cancel={close} aria-labelledby="install-fitbuddy-title">
  <div class="stack">
    <div class="spread">
      <div><p class="eyebrow">Use FitBuddy like an app</p><h2 id="install-fitbuddy-title">Install FitBuddy</h2></div>
      <button type="button" class="icon ghost" on:click={close} aria-label="Close installation instructions">×</button>
    </div>
    {#if platform === 'apple-mobile'}
      <ol>
        <li>Open FitBuddy in Safari.</li>
        <li>Tap the <strong>Share</strong> button.</li>
        <li>Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.</li>
      </ol>
      <p class="hint">After installation, open FitBuddy from its Home Screen icon. Future updates can be installed inside FitBuddy—there is no need to delete the app.</p>
    {:else}
      <p>Open your browser menu and choose <strong>Install FitBuddy</strong> or <strong>Add to Home Screen</strong>. The exact wording depends on your browser.</p>
      <p class="hint">Once installed, FitBuddy opens in its own window and remains available offline.</p>
    {/if}
    <div class="actions"><button type="button" class="primary" on:click={close}>Done</button></div>
  </div>
</dialog>

<style>
  h2, p { margin-bottom:0; }
  ol { display:grid; gap:.75rem; margin:0; padding-left:1.5rem; line-height:1.5; }
  .hint { border:1px solid var(--line); border-radius:14px; background:var(--bg); padding:.9rem; color:var(--muted); line-height:1.5; }
  .actions { display:flex; justify-content:flex-end; border-top:1px solid var(--line); padding-top:1rem; }
</style>
