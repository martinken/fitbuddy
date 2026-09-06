import { readable } from 'svelte/store';

const routes = [
  ['routine-list', /^\/routines\/?$/], ['routine-new', /^\/routines\/new\/?$/], ['routine-editor', /^\/routines\/([^/]+)\/?$/, ['routineId']],
  ['exercise-list', /^\/exercises\/?$/], ['exercise-new', /^\/exercises\/new\/?$/], ['exercise-progress', /^\/exercises\/([^/]+)\/progress\/?$/, ['exerciseId']], ['exercise-editor', /^\/exercises\/([^/]+)\/?$/, ['exerciseId']],
  ['active-workout', /^\/workout\/active\/?$/], ['history-list', /^\/history\/?$/], ['history-detail', /^\/history\/([^/]+)\/?$/, ['workoutId']]
];
export function matchRoute(pathname) {
  if (!pathname || pathname === '/') return { name:'routine-list',pathname:'/routines',params:{} };
  for (const [name,pattern,keys=[]] of routes) {
    const match = pathname.match(pattern);
    if (!match) continue;
    try { return { name,pathname,params:Object.fromEntries(keys.map((key,index) => [key,decodeURIComponent(match[index+1])])) }; }
    catch { return { name:'not-found',pathname,params:{} }; }
  }
  return { name:'not-found',pathname,params:{} };
}
export function createRouter() {
  let publish;
  const store = readable(matchRoute(window.location.pathname),(set) => { publish=()=>set(matchRoute(window.location.pathname)); const listener=()=>publish(); window.addEventListener('popstate',listener); if (window.location.pathname === '/') history.replaceState({},'', '/routines'); publish(); return()=>window.removeEventListener('popstate',listener); });
  function navigate(path,{replace=false}={}) { history[replace?'replaceState':'pushState']({},'',path); publish?.(); window.scrollTo(0,0); }
  function link(node) { const click=(event)=>{ if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return; const url=new URL(node.href);if(url.origin!==location.origin)return;event.preventDefault();navigate(url.pathname);};node.addEventListener('click',click);return{destroy:()=>node.removeEventListener('click',click)}; }
  return { subscribe:store.subscribe,navigate,link };
}
