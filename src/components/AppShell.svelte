<script>
  import { getContext } from 'svelte'; import { APP_CONTEXT } from '../app/context.js';
  export let title=''; export let hideNav=false; export let contained=false;
  const { router,openSettings,activeWorkout,toast }=getContext(APP_CONTEXT); $: active=$router.pathname;
</script>
<div class="frame" class:contained>
  <header><a use:router.link class="brand" href="/routines"><span class="mark" aria-hidden="true">F<span class="mark-letter">b</span></span><span>FitBuddy</span></a><div class="header-action"><slot name="header-action">{#if title}<strong>{title}</strong>{/if}</slot></div></header>
  <main><slot /></main>
  {#if !hideNav}
    {#if $activeWorkout}<a use:router.link class="resume" href="/workout/active"><span>Workout in progress</span><strong>Resume →</strong></a>{/if}
    <nav aria-label="Primary navigation">
      <a use:router.link class:active={active.startsWith('/routines')} href="/routines">Routines</a>
      <a use:router.link class:active={active.startsWith('/exercises')} href="/exercises">Exercises</a>
      <a use:router.link class:active={active.startsWith('/history')} href="/history">History</a>
      <button class="ghost" on:click={openSettings}>Settings</button>
    </nav>
  {/if}
  {#if $toast}<div class:error={$toast.tone==='error'} class="toast" role="status">{$toast.message}</div>{/if}
</div>
<style>
  /* Lock the outer page while the contained view owns its scroll areas. */
  :global(html:has(.frame.contained)),:global(body:has(.frame.contained)){overflow:hidden;overscroll-behavior:none}
  .frame.contained{position:fixed;inset:0;height:100dvh;min-height:0;grid-template-rows:auto minmax(0,1fr);overflow:hidden}
  .frame.contained main{min-height:0;display:grid;grid-template-rows:minmax(0,1fr);padding-bottom:0}
  .frame{width:min(100%,720px);min-height:100dvh;margin:auto;display:grid;grid-template-rows:auto 1fr auto;padding:max(.75rem,env(safe-area-inset-top)) 1rem 0}header{min-height:52px;display:flex;align-items:center;justify-content:space-between;gap:1rem;margin-bottom:.8rem}.header-action{min-width:0;display:flex;align-items:center;justify-content:flex-end}.header-action strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.brand{display:flex;align-items:center;gap:.55rem;text-decoration:none;font-weight:950}.mark{width:38px;height:38px;display:flex;align-items:center;justify-content:center;gap:.02em;border:1px solid var(--accent);border-radius:12px;color:var(--accent);font-size:1.35rem;line-height:1;font-weight:950}.mark-letter{font-size:.55em;line-height:1;margin-left:-.04em}main{min-width:0;padding-bottom:1rem}.resume{position:sticky;bottom:65px;z-index:15;display:flex;justify-content:space-between;align-items:center;border:1px solid var(--accent);border-radius:14px 14px 0 0;background:var(--selected);padding:.7rem 1rem;text-decoration:none;box-shadow:var(--shadow)}nav{position:sticky;bottom:0;z-index:20;display:grid;grid-template-columns:repeat(4,1fr);gap:.25rem;border-top:1px solid var(--line);background:color-mix(in srgb,var(--bg) 94%,transparent);padding:.5rem max(.25rem,env(safe-area-inset-right)) calc(.5rem + env(safe-area-inset-bottom)) max(.25rem,env(safe-area-inset-left));backdrop-filter:blur(12px)}nav a,nav button{min-width:0;min-height:52px;display:grid;place-items:center;border:0;border-radius:11px;background:transparent;padding:.35rem;color:var(--muted);font-size:.78rem;text-decoration:none;font-weight:800}nav .active{background:var(--selected);color:var(--text)}.toast{position:fixed;z-index:60;left:50%;bottom:5.5rem;transform:translateX(-50%);width:max-content;max-width:calc(100vw - 2rem);border:1px solid var(--accent);border-radius:13px;background:var(--raised);padding:.8rem 1rem;box-shadow:var(--shadow);font-weight:750}.toast.error{border-color:var(--danger)}
</style>
