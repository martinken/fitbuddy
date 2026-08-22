import { writable } from 'svelte/store';
export function applySettings(settings) { document.documentElement.dataset.theme=settings.theme;document.documentElement.dataset.font=settings.font;document.documentElement.dataset.size=settings.uiSize; }
export function createToastStore() { const {subscribe,set}=writable(null);let timer;return{subscribe,show(message,tone='info'){clearTimeout(timer);set({message,tone});timer=setTimeout(()=>set(null),3200);}}; }
