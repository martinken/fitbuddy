<script>
  import { getContext, onMount } from 'svelte';
  import { APP_CONTEXT } from '../app/context.js';
  import AppShell from '../components/AppShell.svelte';
  import ExercisePicker from '../components/ExercisePicker.svelte';

  export let routineId = null;

  const { router, repositories, activeWorkout, toast } = getContext(APP_CONTEXT);
  let form = { name:'', items:[] };
  let errors = {};
  let loading = Boolean(routineId);
  let pickerOpen = false;

  onMount(async () => {
    if (!routineId) return;
    try {
      const value=await repositories.routines.get(routineId);
      if (!value) { toast.show('Routine not found.','error'); router.navigate('/routines'); return; }
      form={...value,items:value.items};
    } catch (error) { toast.show(error.message,'error'); router.navigate('/routines'); }
    finally { loading=false; }
  });

  function add(exercise) { form={...form,items:[...form.items,{id:crypto.randomUUID(),exerciseId:exercise.id,exercise}]}; }
  function move(index,delta) {
    const items=[...form.items],target=index+delta;
    if (target<0 || target>=items.length) return;
    [items[index],items[target]]=[items[target],items[index]];
    form={...form,items};
  }
  function remove(index) { form={...form,items:form.items.filter((_,itemIndex)=>itemIndex!==index)}; }

  async function save() {
    try {
      const result=await repositories.routines.save(form,form.items.map((item)=>item.exerciseId));
      if (!result.valid) { errors=result.errors; return; }
      toast.show('Routine saved.'); router.navigate(`/routines/${encodeURIComponent(result.value.id)}`,{replace:true});
    } catch (error) { toast.show(error.message,'error'); }
  }

  async function start() {
    try {
      const saved=await repositories.routines.save(form,form.items.map((item)=>item.exerciseId));
      if (!saved.valid) { errors=saved.errors; return; }
      if ($activeWorkout) { router.navigate('/workout/active'); return; }
      const workout=await repositories.workouts.start(saved.value.id);
      activeWorkout.set(workout); router.navigate('/workout/active');
    } catch (error) { toast.show(error.message,'error'); }
  }

  async function destroy() {
    if (!confirm(`Delete ${form.name || 'this routine'}?`)) return;
    try { await repositories.routines.remove(routineId);toast.show('Routine deleted.');router.navigate('/routines'); }
    catch (error) { toast.show(error.message,'error'); }
  }
</script>

<AppShell>
  <a slot="header-action" use:router.link class="header-back" href="/routines">← Routines</a>
  {#if loading}
    <p class="muted">Loading routine…</p>
  {:else}
    <div class="stack">
      <section class="form">
        <label>Routine name
          <input bind:value={form.name} maxlength="100" placeholder="Upper body at O2">
          {#if errors.name}<span class="field-error">{errors.name}</span>{/if}
        </label>

        <div class="spread">
          <div><h2>Exercises</h2><p class="muted">Order matters. Repeats are allowed.</p></div>
          <button on:click={() => pickerOpen=true}>Add</button>
        </div>
        {#if errors.items}<p class="error">{errors.items}</p>{/if}

        <div class="items">
          {#each form.items as item,index}
            <article class:has-image={Boolean(item.exercise?.imageDataUrl)}>
              {#if item.exercise?.imageDataUrl}<img src={item.exercise.imageDataUrl} alt="">{/if}
              <div class="exercise-content">
                <div class="exercise-details">
                  <span class="position">{index+1}</span>
                  <span class="exercise-copy">
                    <strong>{item.exercise?.name ?? 'Missing exercise'}</strong>
                    <small>{item.exercise?.defaultSets?.length ?? 0} sets · {item.exercise?.trackingMode}</small>
                  </span>
                </div>
                <div class="moves">
                  <button class="icon" disabled={index===0} on:click={() => move(index,-1)} aria-label={`Move ${item.exercise?.name} up`}>↑</button>
                  <button class="icon" disabled={index===form.items.length-1} on:click={() => move(index,1)} aria-label={`Move ${item.exercise?.name} down`}>↓</button>
                  <button class="icon danger" on:click={() => remove(index)} aria-label={`Remove ${item.exercise?.name}`}>×</button>
                </div>
              </div>
            </article>
          {:else}
            <p class="muted empty-row">No exercises yet.</p>
          {/each}
        </div>
      </section>

      <div class="footer-actions">
        {#if routineId}<button class="danger" on:click={destroy}>Delete</button>{/if}
        <span></span>
        <button on:click={save}>Save</button>
        <button class="primary" disabled={!form.items.length} on:click={start}>Start workout</button>
      </div>
    </div>
  {/if}
</AppShell>

<ExercisePicker bind:open={pickerOpen} onSelect={add}/>

<style>
  .header-back{min-height:48px;display:flex;align-items:center;border-radius:12px;padding:.55rem .75rem;color:var(--text);font-size:1.05rem;font-weight:850;text-decoration:none}
  .header-back:hover{background:var(--raised)}
  .form{display:grid;gap:1.2rem}
  .form h2,.form p{margin-bottom:0}
  .items{display:grid;gap:.7rem}
  .items article{display:grid;border:1px solid var(--line);border-radius:14px;background:var(--raised);overflow:hidden}
  .items article.has-image{grid-template-columns:104px minmax(0,1fr)}
  .items img{width:104px;height:100%;min-height:104px;object-fit:cover;align-self:stretch}
  .exercise-content{min-width:0;display:grid;gap:.65rem;padding:.65rem}
  .exercise-details{min-width:0;display:grid;grid-template-columns:32px minmax(0,1fr);align-items:center;gap:.55rem}
  .exercise-copy{min-width:0;display:grid;gap:.15rem}
  .exercise-copy strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .exercise-copy small{color:var(--muted)}
  .position{color:var(--accent);font-weight:900;text-align:center}
  .moves{display:flex;justify-content:flex-end;gap:.3rem;border-top:1px solid var(--line);padding-top:.55rem}
  .moves button{width:42px;min-height:42px}
  .footer-actions{position:sticky;bottom:70px;display:grid;grid-template-columns:auto 1fr auto auto;gap:.5rem;border:1px solid var(--line);border-radius:16px;background:color-mix(in srgb,var(--panel) 96%,transparent);padding:.6rem;box-shadow:var(--shadow);backdrop-filter:blur(12px)}

  @media(max-width:520px){
    .items article.has-image{grid-template-columns:96px minmax(0,1fr)}
    .items img{width:96px;min-height:112px}
    .footer-actions{grid-template-columns:1fr 1fr}
    .footer-actions span{display:none}
  }
</style>
