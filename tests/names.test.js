import test from 'node:test';import assert from 'node:assert/strict';import { cleanName,normalizeName } from '../src/domain/names.js';
test('names are trimmed, collapsed, and normalized',()=>{assert.equal(cleanName('  Lat   Pulldown  '),'Lat Pulldown');assert.equal(normalizeName(' LAT Pulldown '),'lat pulldown')});
