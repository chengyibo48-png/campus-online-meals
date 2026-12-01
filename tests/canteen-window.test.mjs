import test from 'node:test';
import assert from 'node:assert/strict';
import {pullProgress,opensOnRelease} from '../dist/canteen-window.js';

test('window pull stays within its physical travel and opens at the release threshold',()=>{
  assert.equal(pullProgress(-10,100),0);
  assert.equal(pullProgress(160,100),1);
  assert.equal(opensOnRelease(pullProgress(39,100)),false);
  assert.equal(opensOnRelease(pullProgress(40,100)),true);
  assert.equal(pullProgress(0,0),0);
});
