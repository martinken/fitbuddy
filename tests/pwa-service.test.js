import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'svelte/store';
import { createPwaService, installPlatform, isStandaloneApp } from '../src/services/pwa-service.js';

test('standalone detection supports display mode and legacy iOS navigator state', () => {
  assert.equal(isStandaloneApp({ matchMedia: () => ({ matches:true }) }, {}), true);
  assert.equal(isStandaloneApp({ matchMedia: () => ({ matches:false }) }, { standalone:true }), true);
  assert.equal(isStandaloneApp({ matchMedia: () => ({ matches:false }) }, {}), false);
});

test('install instructions recognize iPhone, iPad, and touch-capable iPad desktop mode', () => {
  assert.equal(installPlatform({ userAgent:'Mozilla/5.0 (iPhone)', platform:'iPhone' }), 'apple-mobile');
  assert.equal(installPlatform({ userAgent:'Mozilla/5.0 (Macintosh)', platform:'MacIntel', maxTouchPoints:5 }), 'apple-mobile');
  assert.equal(installPlatform({ userAgent:'Mozilla/5.0 (Windows NT 10.0)', platform:'Win32' }), 'other');
});

test('manual update checks bypass the HTTP cache and surface a waiting update', async () => {
  let registrationOptions, fetchedUrl, fetchOptions, updateCalls=0;
  const registration={ active:{ scriptURL:'https://fitbuddy.test/sw.js' }, installing:null,waiting:null,async update(){updateCalls+=1;} };
  const eventTarget={ addEventListener(){},removeEventListener(){} };
  const service=createPwaService({
    registerSW(options){registrationOptions=options;return async()=>{};},
    windowTarget:{...eventTarget,matchMedia:()=>({matches:false})},
    documentTarget:{...eventTarget,visibilityState:'visible'}, navigatorTarget:{onLine:true},
    fetcher:async(url,options)=>{fetchedUrl=url;fetchOptions=options;return{ok:true};},
    now:(()=>{let value=1000;return()=>++value;})()
  });
  service.start(); registrationOptions.onRegisteredSW('/routines/abc/sw.js',registration);
  assert.equal(await service.checkForUpdate({force:true}),'current');
  assert.equal(fetchedUrl,'https://fitbuddy.test/sw.js');
  assert.equal(updateCalls,1); assert.equal(fetchOptions.cache,'no-store');
  registration.waiting={}; registrationOptions.onNeedRefresh();
  assert.equal(get(service).updateAvailable,true); assert.equal(get(service).updateStatus,'ready');
  service.stop();
});

test('manual update checks time out when the service-worker update stalls', async () => {
  let registrationOptions;
  const registration={ active:{ scriptURL:'https://fitbuddy.test/sw.js' }, installing:null,waiting:null,async update(){ return new Promise(() => {}); } };
  const eventTarget={ addEventListener(){},removeEventListener(){},setTimeout,clearTimeout };
  const service=createPwaService({
    registerSW(options){registrationOptions=options;return async()=>{};},
    windowTarget:{...eventTarget,matchMedia:()=>({matches:false})},
    documentTarget:{...eventTarget,visibilityState:'visible'}, navigatorTarget:{onLine:true},
    fetcher:async()=>({ok:true}), updateCheckTimeoutMs:20
  });
  service.start(); registrationOptions.onRegisteredSW('/sw.js',registration);
  const result=await service.checkForUpdate({force:true});
  assert.equal(result,'error');
  assert.equal(get(service).updateStatus,'error');
  service.stop();
});
