import test from 'node:test';import assert from 'node:assert/strict';import { matchRoute } from '../src/app/router.js';
test('matches specific routes before id routes',()=>{assert.equal(matchRoute('/routines/new').name,'routine-new');assert.equal(matchRoute('/exercises/abc/progress').params.exerciseId,'abc');assert.equal(matchRoute('/history/w1').name,'history-detail')});
