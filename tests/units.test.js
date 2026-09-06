import test from 'node:test';import assert from 'node:assert/strict';import { formatWeightInput,fromKilograms,toKilograms } from '../src/domain/units.js';
test('pound conversion round trips',()=>{const kg=toKilograms(135,'lb');assert.ok(Math.abs(fromKilograms(kg,'lb')-135)<1e-9)});test('blank weight remains unset',()=>assert.equal(toKilograms('','lb'),null));
test('weight input formatting removes floating point noise',()=>{assert.equal(formatWeightInput(10,'lb'),22.05);assert.equal(formatWeightInput(null,'lb'),'')});
