<script>
  import { getContext,onDestroy,onMount } from 'svelte';
  import { APP_CONTEXT } from '../app/context.js';
  import AppShell from '../components/AppShell.svelte';
  import ExercisePicker from '../components/ExercisePicker.svelte';
  import { formatDuration,parseDuration } from '../domain/validation.js';
  import { formatWeightInput,toKilograms } from '../domain/units.js';

  const { router,repositories,settingsStore,activeWorkout,toast }=getContext(APP_CONTEXT);
  let workout=null;let loading=true;let nowMs=Date.now();let timer;let pickerOpen=false;let insertPosition=0;let finishing=false;let saving=false;let comment='';let commentInitialized=false;let collapsedEntryIds=new Set();let writeChain=Promise.resolve();let checkpointError='';
  $:elapsed=workout?Math.max(0,nowMs-new Date(workout.startedAt).getTime()):0;
  $:performed=workout?.entries.filter((entry)=>entry.status==='performed').length??0;
  $:skipped=workout?.entries.filter((entry)=>entry.status==='skipped').length??0;

  onMount(async()=>{try{await reload();timer=setInterval(()=>nowMs=Date.now(),1000)}catch(e){toast.show(e.message,'error');loading=false}});
  onDestroy(()=>clearInterval(timer));

  async function reload(){
    workout=await repositories.workouts.active();activeWorkout.set(workout);loading=false;
    if(workout&&!commentInitialized){comment=workout.comment??'';commentInitialized=true}
    if(!workout)router.navigate('/routines',{replace:true});
  }
  function toggleEntry(entryId){const next=new Set(collapsedEntryIds);if(next.has(entryId))next.delete(entryId);else next.add(entryId);collapsedEntryIds=next}
  function enqueueCheckpoint(operation){
    writeChain=writeChain.then(operation).then(()=>{checkpointError=''}).catch((error)=>{checkpointError=error.message;if(checkpointError)toast.show(`Could not checkpoint workout: ${checkpointError}`,'error')});
    return writeChain;
  }
  function commit(index,mutate){
    const entries=[...workout.entries],entry={...entries[index],sets:entries[index].sets.map((set)=>({...set}))};
    mutate(entry);entry.sets=entry.sets.map((set,position)=>({...set,position}));
    if(entry.status!=='skipped')entry.status=entry.sets.some((set)=>set.completed)?'performed':'pending';
    entries[index]=entry;workout={...workout,entries};
    enqueueCheckpoint(()=>repositories.workouts.saveEntry(entry));
  }
  function changeWeight(entryIndex,setIndex,event,reportInvalid=false){const raw=event.currentTarget.value;const value=raw===''?null:toKilograms(raw,$settingsStore.weightUnit);if(value!==null&&(!Number.isFinite(value)||value<0||value>2000)){if(reportInvalid)toast.show('Enter a valid non-negative weight.','error');return}commit(entryIndex,(entry)=>entry.sets[setIndex].weightKg=value)}
  function changeReps(entryIndex,setIndex,event,reportInvalid=false){const raw=event.currentTarget.value;const value=Number(raw);if(raw===''||!Number.isInteger(value)||value<0||value>999){if(reportInvalid)toast.show('Enter a whole number from 0 to 999.','error');return}commit(entryIndex,(entry)=>entry.sets[setIndex].reps=value)}
  function changeDuration(entryIndex,setIndex,event,reportInvalid=false){const seconds=parseDuration(event.currentTarget.value);if(!Number.isInteger(seconds)||seconds<0||seconds>35999){if(reportInvalid)toast.show('Enter duration as minutes or M:SS, up to 9:59:59.','error');return}commit(entryIndex,(entry)=>entry.sets[setIndex].durationSeconds=seconds)}
  function toggleSet(entryIndex,setIndex,event){commit(entryIndex,(entry)=>entry.sets[setIndex].completed=event.currentTarget.checked)}
  function addSet(index){commit(index,(entry)=>{const source=entry.sets.at(-1)??{weightKg:null,reps:10,durationSeconds:60};entry.sets.push({...source,id:crypto.randomUUID(),position:entry.sets.length,completed:false})})}
  function removeSet(entryIndex,setIndex){commit(entryIndex,(entry)=>{if(entry.sets.length>1)entry.sets.splice(setIndex,1)})}
  function skip(index){commit(index,(entry)=>{entry.status='skipped';entry.sets=entry.sets.map((set)=>({...set,completed:false}))})}
  function restore(index){commit(index,(entry)=>entry.status='pending')}
  function checkpointComment(value){comment=value;enqueueCheckpoint(()=>repositories.workouts.updateComment(workout.id,value))}
  function openPicker(index){insertPosition=index+1;pickerOpen=true}
  async function addExercise(exercise){try{await writeChain;await repositories.workouts.addExercise(workout.id,exercise,insertPosition);await reload();toast.show(`${exercise.name} added.`)}catch(e){toast.show(e.message,'error')}}
  async function saveWorkout(){saving=true;try{await writeChain;for(const entry of workout.entries)await repositories.workouts.saveEntry(entry);await repositories.workouts.updateComment(workout.id,comment);await repositories.workouts.complete(workout.id,comment);activeWorkout.set(null);toast.show('Workout saved.');router.navigate('/history')}catch(e){toast.show(e.message,'error')}finally{saving=false}}
  async function discard(){if(!confirm('Discard this active workout? This cannot be undone.'))return;try{await writeChain;await repositories.workouts.discard(workout.id);activeWorkout.set(null);router.navigate('/routines')}catch(e){toast.show(e.message,'error')}}
</script>
<AppShell title="Active workout" hideNav={true} contained={true}>
  {#if loading}
    <p class="muted">Restoring workout…</p>
  {:else if workout}
    <div class="workout">
      <header class="workout-head">
        <div><h1>{workout.sourceRoutineName}</h1><p>{formatDuration(elapsed/1000)} elapsed</p></div>
        <button class="primary" on:click={()=>finishing=true}>Finish</button>
      </header>
      <div class="progress">
        <span><strong>{performed}</strong> performed</span>
        <span><strong>{skipped}</strong> skipped</span>
        <span><strong>{workout.entries.length}</strong> total</span>
      </div>
      <div class="entries">
        {#each workout.entries as entry,entryIndex}
          <article class:skipped={entry.status==='skipped'} class:performed={entry.status==='performed'} class:collapsed={collapsedEntryIds.has(entry.id)} class="entry panel">
            <button type="button" class="entry-head-toggle" aria-expanded={!collapsedEntryIds.has(entry.id)} aria-controls={`entry-${entry.id}-content`} on:click={()=>toggleEntry(entry.id)}>
              <span class="number">{entryIndex+1}</span><span class="entry-name">{entry.exerciseName}</span>
              <span class="entry-status"><span class="badge">{entry.status!=='skipped' && entry.sets.length > 0 && entry.sets.every((set)=>set.completed) ? 'complete' : entry.status}</span></span>
            </button>
            <div class="entry-body" id={`entry-${entry.id}-content`} hidden={collapsedEntryIds.has(entry.id)}>
              {#if entry.status==='skipped'}
                <button class="restore" on:click={()=>restore(entryIndex)}>Restore exercise</button>
              {:else}
                <div class="sets">
                  {#each entry.sets as set,setIndex}
                    <div class:done={set.completed} class="set-row">
                      <label class="check">
                        <input class="sr-only" type="checkbox" checked={set.completed} on:change={(event)=>toggleSet(entryIndex,setIndex,event)}>
                        <span class="check-mark" aria-hidden="true">✓</span>
                        <span class="sr-only">Complete set {setIndex+1}</span>
                      </label>
                      <strong class="set-name">Set {setIndex+1}</strong>
                      <div class="measure">
                        <input aria-label={`Set ${setIndex+1} weight in ${$settingsStore.weightUnit}`} type="number" inputmode="decimal" min="0" step="any" value={formatWeightInput(set.weightKg,$settingsStore.weightUnit)} placeholder="—" on:input={(event)=>changeWeight(entryIndex,setIndex,event)} on:change={(event)=>changeWeight(entryIndex,setIndex,event,true)}>
                        <span>{$settingsStore.weightUnit==='lb'?'lbs':'kg'}</span><span class="times">×</span>
                        {#if entry.trackingMode==='reps'}
                          <input aria-label={`Set ${setIndex+1} repetitions`} type="number" inputmode="numeric" min="0" max="999" value={set.reps} on:input={(event)=>changeReps(entryIndex,setIndex,event)} on:change={(event)=>changeReps(entryIndex,setIndex,event,true)}><span>reps</span>
                        {:else}
                          <input aria-label={`Set ${setIndex+1} duration`} inputmode="decimal" value={formatDuration(set.durationSeconds)} on:input={(event)=>changeDuration(entryIndex,setIndex,event)} on:change={(event)=>changeDuration(entryIndex,setIndex,event,true)}><span>time</span>
                        {/if}
                      </div>
                      <button class="remove danger" disabled={entry.sets.length===1} on:click={()=>removeSet(entryIndex,setIndex)} aria-label={`Remove set ${setIndex+1}`}>×</button>
                    </div>
                  {/each}
                </div>
                <div class="entry-actions"><button on:click={()=>addSet(entryIndex)}>Add set</button><button on:click={()=>openPicker(entryIndex)}>Add exercise after</button><button class="danger" on:click={()=>skip(entryIndex)}>Skip</button></div>
              {/if}
            </div>
          </article>
        {/each}
      </div>
      <div class="workout-actions"><button class="danger" on:click={discard}>Discard</button><button on:click={()=>{insertPosition=workout.entries.length;pickerOpen=true}}>Add exercise</button><button class="primary" on:click={()=>finishing=true}>Finish workout</button></div>
    </div>
  {/if}
</AppShell>
<ExercisePicker bind:open={pickerOpen} onSelect={addExercise}/>
{#if finishing}<div class="finish-backdrop" role="presentation"><section class="finish panel" role="dialog" aria-modal="true" aria-labelledby="finish-title"><div class="spread"><div><p class="eyebrow">Review and save</p><h2 id="finish-title">Finish workout?</h2></div><button class="icon ghost" disabled={saving} on:click={()=>finishing=false} aria-label="Close">×</button></div><div class="finish-summary"><span><strong>{formatDuration(elapsed/1000)}</strong>elapsed</span><span><strong>{performed}</strong>performed</span><span><strong>{workout.entries.length-performed}</strong>skipped / incomplete</span></div><label>Workout comment<textarea value={comment} maxlength="4000" placeholder="How did it feel?" on:input={(event)=>checkpointComment(event.currentTarget.value)}></textarea></label>{#if checkpointError}<p class="error">The latest edit could not be checkpointed. Saving will retry it.</p>{/if}<p class="muted">Incomplete exercises will be saved as skipped. Completed sets become the defaults for your next workout.</p><div class="actions"><button disabled={saving} on:click={()=>finishing=false}>Continue workout</button><button class="primary" disabled={saving} on:click={saveWorkout}>{saving?'Saving…':'Save workout'}</button></div></section></div>{/if}
<style>
  /* Only the exercise list scrolls; the header and actions have their own rows. */
  .workout{min-height:0;display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;gap:.7rem}
  .workout-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;background:transparent;padding:.25rem 0 .35rem}
  .workout-head h1,.workout-head p{margin-bottom:0}
  .workout-head>div>p:last-child{color:var(--accent);font-weight:900}
  .progress{display:grid;grid-template-columns:repeat(3,1fr);overflow:hidden;border:1px solid var(--line);border-radius:14px;background:var(--panel);color:var(--muted);font-size:.8rem;font-weight:750}
  .progress span{display:flex;align-items:baseline;justify-content:center;gap:.28rem;padding:.48rem .6rem;white-space:nowrap}
  .progress strong{color:var(--text);font-size:1rem}
  .entries{min-height:0;overflow-y:auto;overscroll-behavior-y:contain;display:grid;grid-auto-rows:max-content;align-content:start;gap:.65rem;scroll-padding-block:.25rem}
  .entry{display:grid;gap:0;overflow:hidden;padding:0;box-shadow:none}
  .entry.performed{border-color:color-mix(in srgb,var(--accent) 45%,var(--line))}
  .entry.skipped{opacity:.72}
  .entry-head-toggle{display:grid;grid-template-columns:minmax(48px,10%) minmax(0,1fr) auto;align-items:center;gap:.65rem;width:100%;min-height:50px;border:0;border-radius:0;background:transparent;padding:0;text-align:left}
  .entry-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:1.12rem;font-weight:800;letter-spacing:-.025em}
  .entry-status{display:flex;align-items:center;gap:.45rem;flex-shrink:0;margin-right:.75rem}
  .entry-body{border-top:1px solid var(--line)}
  .entry-body[hidden]{display:none}
  .number{justify-self:center;display:grid;place-items:center;color:var(--accent);font-size:1.3rem;font-weight:900}
  .sets{display:grid;gap:0}
  .set-row{min-height:60px;display:grid;grid-template-columns:minmax(48px,10%) minmax(52px,1fr) auto 38px;align-items:stretch;background:var(--raised)}
  .set-row+.set-row{border-top:1px solid var(--line)}
  .set-row.done{background:var(--selected)}
  .check{min-height:60px;display:grid;place-items:center;border-right:3px solid var(--line);background:color-mix(in srgb,var(--bg) 55%,transparent);cursor:pointer}
  .check-mark{width:28px;height:28px;display:grid;place-items:center;border:2px solid var(--muted);border-radius:8px;color:transparent;font-size:1.05rem;font-weight:900}
  .done .check{border-right-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,transparent)}
  .done .check-mark{border-color:var(--accent);background:var(--accent);color:var(--accent-ink)}
  .set-name{align-self:center;padding-left:.7rem;font-size:.8rem}
  .measure{align-self:center;display:flex;align-items:center;justify-content:flex-end;gap:.32rem;padding:.35rem .25rem;color:var(--muted);font-size:.82rem;font-weight:750;white-space:nowrap}
  .measure input{width:6.25ch;min-height:36px;border-radius:9px;padding:.1rem .25rem;font-size:1.12rem;font-weight:800;text-align:center}
  .measure .times{margin-inline:.18rem;color:var(--text);font-size:1rem}
  .remove{align-self:center;justify-self:end;width:34px;min-height:38px;margin-right:0;border:0;background:transparent;padding:0;color:var(--danger);font-size:1.25rem}
  .entry-actions{display:flex;gap:.45rem;flex-wrap:wrap;border-top:1px solid var(--line);padding:.55rem .65rem}
  .entry-actions button{min-height:40px;font-size:.78rem}
  .restore{margin:.65rem}
  .workout-actions{touch-action:pinch-zoom;display:grid;grid-template-columns:auto 1fr 1.2fr;gap:.5rem;background:color-mix(in srgb,var(--bg) 94%,transparent);padding:.6rem 0 calc(.6rem + env(safe-area-inset-bottom))}
  .finish-backdrop{position:fixed;inset:0;z-index:80;display:grid;align-items:end;background:rgb(0 0 0 / 74%);padding:1rem}
  .finish{width:min(100%,520px);max-height:calc(100dvh - 2rem);margin:0 auto;overflow:auto;padding:1rem}
  .finish h2,.finish p{margin-bottom:0}
  .finish-summary{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem;margin:1rem 0}
  .finish-summary span{display:grid;gap:.2rem;border:1px solid var(--line);border-radius:12px;background:var(--raised);padding:.7rem;color:var(--muted);font-size:.7rem}
  .finish-summary strong{color:var(--text);font-size:1.1rem}
  .finish label,.finish>p{margin-top:1rem}
  .finish .actions{margin-top:1rem}
  @media(max-width:430px){
    .entry-head-toggle{grid-template-columns:minmax(46px,10%) minmax(0,1fr) auto}
    .measure{gap:.22rem;font-size:.76rem}
    .set-row{grid-template-columns:minmax(46px,10%) 72px minmax(0,1fr) 42px;padding-right:2px}
    .measure input{width:5ch}
    .remove{width:38px}
    .workout-actions{grid-template-columns:1fr 1fr}
    .workout-actions .primary{grid-column:1/-1;grid-row:1}
    .finish-summary{grid-template-columns:1fr}
  }
  @media(max-width:360px){
    .entry-head-toggle{grid-template-columns:42px minmax(0,1fr) auto}
    .set-row{grid-template-columns:42px 42px minmax(0,1fr) 38px}
    .set-name{padding-left:.45rem;font-size:.75rem}
    .measure{gap:.12rem;padding-inline:.1rem;font-size:.68rem}
    .measure input{width:5ch;font-size:1rem}
    .measure .times{margin-inline:.05rem}
    .remove{width:36px}
  }
</style>
