import test from 'node:test';
import assert from 'node:assert/strict';
import {commitsPull, journeyNodes, pullRatio, pullTravel, stageIndex} from '../dist/journey-data.js';
import {posterPins,posterSlots} from '../dist/journey-posters.js';
import {readRoute, routeUrl} from '../dist/router.js';
import {journeyDraftKey,journeyTicketState,recommendJourneyGroup,validJourneyDraft} from '../dist/journey-meals.js';
import {canonical,dayKey,defaultFilters,dishes,getCandidates,isRecommendable} from '../dist/meal-engine.js';
import {createState,reduceState} from '../dist/personal-state.js';

test('journey opens at the tray and keeps the quick order and share routes readable', () => {
  assert.equal(readRoute('').view, 'journey');
  assert.equal(stageIndex(readRoute('').stage), 0);
  assert.equal(readRoute('#/draw').view, 'draw');
  assert.equal(readRoute('#/draw?dish=dish-example').dishId, 'dish-example');
  assert.equal(readRoute('#/journey?stage=unknown&node=lunch').node, null);
});

test('a selected map stop round-trips without carrying an invalid venue or plate node', () => {
  const filters = readRoute('#/draw?meal=dinner').filters;
  const map = readRoute(routeUrl('journey', filters, {stage:'map',node:'vote'}));
  assert.equal(map.node, 'vote');
  assert.equal(map.filters.meal, 'dinner');
  assert.equal(readRoute('#/journey?stage=plate&node=vote').node, null);
  assert.equal(readRoute('#/restaurants?area=commercial').venueArea, 'commercial');
  assert.equal(readRoute('#/restaurants?area=missing').venueArea, 'all');
  assert.equal(readRoute('#/mine?tab=plan').tab, 'plan');
});

test('the release threshold is 40 percent on desktop and narrow touch screens', () => {
  for (const width of [288, 358, 926]) {
    const travel = pullTravel(width);
    assert.equal(pullRatio(-travel, -travel, width), 0);
    assert.equal(pullRatio(travel*2, travel, width), 1);
    assert.equal(commitsPull(pullRatio(travel*.3999/.76, 0, width)), false);
    assert.equal(commitsPull(pullRatio(travel*.4001/.76, 0, width)), true);
  }
});

test('fallback poses contain projected anchors for all 12 distinct business nodes', () => {
  assert.equal(new Set(journeyNodes.map(node => node.id)).size, 12);
  assert.equal(posterPins.length, 8);
  assert.ok(posterPins.every(pose => pose.length === 12 && pose.every(([x,y])=>x>0&&x<960&&y>0&&y<640)));
  assert.equal(posterSlots.length,3);
  assert.ok(posterSlots.every(([x,y])=>x>0&&x<960&&y>0&&y<640));
});

test('journey drafts isolate meal, Shanghai day and hard filters, regardless of filter order', () => {
  const before = new Date('2026-11-30T15:59:59Z'), after = new Date('2026-11-30T16:00:00Z');
  const filters = {...defaultFilters(before),meal:'lunch',tastes:['清淡','咸香']};
  const key = journeyDraftKey(filters,'2026-11-30');
  assert.equal(journeyDraftKey({...filters,tastes:['咸香','清淡']},'2026-11-30'),key);
  assert.notEqual(journeyDraftKey({...filters,meal:'dinner'},'2026-11-30'),key);
  assert.notEqual(journeyDraftKey({...filters,favoritesOnly:true},'2026-11-30'),key);
  assert.equal(journeyDraftKey(filters,dayKey(before)),key);
  assert.notEqual(journeyDraftKey(filters,dayKey(after)),key);
});

test('reroll chooses unused main dishes first, then fills from the same qualifying set', () => {
  const now = new Date('2026-12-01T04:00:00Z'),state=createState(now);
  const filters={...defaultFilters(now),meal:'lunch'};
  const pool=[];
  for(const dish of dishes)if(isRecommendable(dish,'lunch')&&pool.every(item=>canonical(item)!==canonical(dish)))pool.push(dish);
  const records=pool.slice(0,5),options={now,records,random:()=>0};
  const first=recommendJourneyGroup(filters,state,[],options).dishes;
  const next=recommendJourneyGroup(filters,state,first.map(dish=>dish.id),options);
  assert.equal(next.dishes.length,3);
  assert.ok(next.dishes.slice(0,2).every(dish=>!first.includes(dish)));
  assert.equal(new Set(next.dishes.map(canonical)).size,3);
  assert.equal(next.repeated,true);
  assert.equal(recommendJourneyGroup({...filters,favoritesOnly:true},state,[],options).dishes.length,0);
});

test('journey draft rechecks exclusions and recording an already eaten lunch stays idempotent', () => {
  const now=new Date('2026-12-01T04:00:00Z'),filters={...defaultFilters(now),meal:'lunch'};
  const state=createState(now),dish=getCandidates(filters,state,now).find(item=>isRecommendable(item,'lunch'));
  const key='2026-12-01:lunch';
  assert.equal(journeyTicketState(null,[]).id,'empty');
  assert.equal(journeyTicketState(null,[dish]).id,'review');
  const excluded=reduceState(state,{type:'exclude',dishId:dish.id},now);
  assert.deepEqual(validJourneyDraft([dish.id],getCandidates(filters,excluded,now)),[]);
  const decided=reduceState(state,{type:'decide',dishId:dish.id,meal:'lunch'},now);
  assert.equal(journeyTicketState(decided.decisions[key],[]).id,'decided');
  const eaten=reduceState(decided,{type:'eaten',key},now);
  const duplicate=reduceState(eaten,{type:'eaten',key},new Date(now.getTime()+60000));
  assert.equal(journeyTicketState(duplicate.decisions[key],[]).id,'eaten');
  assert.deepEqual(duplicate.history,eaten.history);
});
