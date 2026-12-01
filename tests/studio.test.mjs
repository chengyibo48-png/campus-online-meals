import test from 'node:test';
import assert from 'node:assert/strict';
import {dishes,defaultFilters} from '../dist/meal-engine.js';
import {createState} from '../dist/personal-state.js';
import {detailPhotoMarkup,detailPhotoSources} from '../dist/detail-photo.js';
import {inspirationDetailMarkup} from '../dist/dish-detail.js';
import {drawMarkup} from '../dist/draw-view.js';
import {comparisonMarkup} from '../dist/decision-view.js';
import {sampleJourneyMotion} from '../dist/journey-data.js';

test('detail photo retains both distinct sources and a named retry placeholder',()=>{
 const dish={name:'汤 <面>',image:'full.webp',thumbnail:'thumb.webp'};
 assert.deepEqual(detailPhotoSources(dish.image,dish.thumbnail),['thumb.webp','full.webp']);
 assert.deepEqual(detailPhotoSources('one.webp','one.webp'),['one.webp']);
 assert.deepEqual(detailPhotoSources('',null),[]);
 assert.match(detailPhotoMarkup(dish),/汤 &lt;面&gt;/);
 assert.match(detailPhotoMarkup(dish),/data-photo-retry/);
});

test('a metadata failure leaves the illustrated dish and core content intact',()=>{
 const meal=defaultFilters().meal,dish=dishes[0];
 const markup=inspirationDetailMarkup(dish,createState(),meal,{recipeFailed:true});
 assert.match(markup,/id="detailTitle"/);
 assert.match(markup,/data-detail-photo/);
 assert.match(markup,/data-action="detail-recipe-retry"/);
});

test('window photo and caption use the same dish whether its image is ready or not',()=>{
 const dish=dishes[0],state=createState(),filters=defaultFilters();
 const output=drawMarkup({dish,available:9,total:260,groupCount:252,filters,state,busy:false,reasons:{},imageSource:null}).html;
 const targets=[...output.matchAll(/class="(?:dish-on-table window-dish-button|scene-caption)" data-action="detail" data-id="([^"]+)"/g)];
 assert.deepEqual(targets.map(match=>match[1]),[dish.id,dish.id]);
 assert.match(output,/餐图暂未加载/);
});

test('image and text are individual detail actions for each compared dish',()=>{
 const pair=dishes.slice(0,2),html=comparisonMarkup(pair);
 const buttons=[...html.matchAll(/data-action="compare-detail" data-id="([^"]+)"/g)].map(match=>match[1]);
 assert.deepEqual(buttons,pair.flatMap(dish=>[dish.id,dish.id]));
});

test('an interrupted scene resumes at the current pose and brakes at the stop',()=>{
 const middle=sampleJourneyMotion(0,1,.48);
 assert.equal(sampleJourneyMotion(middle.position,2,0,1).position,middle.position);
 assert.equal(sampleJourneyMotion(middle.position,2,1,1).derivative,0);
 const points=Array.from({length:41},(_,index)=>sampleJourneyMotion(1.7,1,index/40,2.6).position);
 assert.equal(points[0],1.7);
 assert.equal(points.at(-1),1);
 assert.ok(points.every((value,i)=>i===0||value<=points[i-1]));
});
