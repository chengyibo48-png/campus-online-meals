import test from 'node:test';
import assert from 'node:assert/strict';
import {beginVote,categoryDistribution,recordVote,voteFrontRunners} from '../dist/meal-table.js';

test('same-device voting counts one choice per handoff and exposes only the winning dish',()=>{
  let round=beginVote(3,['noodles','rice'],'lunch','2026-12-01');
  assert.equal(recordVote(round,'somewhere-else'),round);
  round=recordVote(round,'rice');
  assert.equal(round.phase,'handoff');
  assert.equal(recordVote(round,'rice'),round);
  assert.deepEqual(voteFrontRunners(round),[]);
  round=recordVote({...round,phase:'choosing'},'noodles');
  round=recordVote({...round,phase:'choosing'},'rice');
  assert.equal(round.phase,'result');
  assert.deepEqual(voteFrontRunners(round),['rice']);
  assert.equal(recordVote(round,'noodles'),round);
});

test('round setup validates participation and a tie offers both original dishes',()=>{
  assert.equal(beginVote(1,['a','b'],'lunch','2026-12-01'),null);
  assert.equal(beginVote(7,['a','b'],'lunch','2026-12-01'),null);
  assert.equal(beginVote(2,['a','a'],'lunch','2026-12-01'),null);
  const round=beginVote(2,['a','b'],'lunch','2026-12-01');
  assert.deepEqual(voteFrontRunners(recordVote({...recordVote(round,'a'),phase:'choosing'},'b')),['a','b']);
});

test('an empty category remains visible when it is actively restricting the draft',()=>{
  const items=[{category:'面食'},{category:'面食'},{category:'米饭'}];
  assert.deepEqual(categoryDistribution(items,['汤粥']),[['汤粥',0],['面食',2],['米饭',1]]);
  assert.deepEqual(categoryDistribution([],['米饭']),[['米饭',0]]);
});
