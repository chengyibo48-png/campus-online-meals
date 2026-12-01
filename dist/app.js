import {dishes,dishById,mealNames,restaurants,tastes,categories,dayKey,defaultFilters,isVerified,isPublished,isRecommendable,knownValues,suggestedTastes,getCandidates,recommend,generatePlan,weekStart,addDays,availability} from './meal-engine.js';
import {STORAGE_KEY,PREVIOUS_KEY,V2_KEY,LEGACY_KEY,exportBook,prepareImportedBook,createState,normalizeState,loadState,saveState,reduceState,parseImport,mergeStates} from './personal-state.js';
import {readRoute,routeUrl} from './router.js';
import {escapeText as esc,icon,imageMarkup,wireImages} from './assets.js';
import {loadWeather} from './weather.js';
import {menuMarkup} from './menu-view.js';
import {inspirationDetailMarkup} from './dish-detail.js';
import {detailPhotoMarkup,mountDetailPhoto} from './detail-photo.js';
import {drawMarkup} from './draw-view.js';
import {prepareTicketImage,runTicket} from './ticket-motion.js';
import {restaurantMarkup} from './restaurant-view.js';
import {roles} from './inspiration-model.js';
import {menuStatistics} from './catalog-stats.js';
import {venues,audit,locationClaims} from './venues.js';
import {calendarMarkup,shiftMonth} from './calendar.js';
import {createStateStore} from './state-store.js';
import {profileSummary,profileMarkup,assistantMarkup} from './profile-view.js';
import {validateProfile} from './health-profile.js';
import {playFeedback} from './feedback.js';
import {createUpdateGate} from './update-manager.js';
import {compareButton,compareTray,comparisonMarkup,weekOverview} from './decision-view.js';
import {beginVote,categoryDistribution,recentMarkup,recordVote,voteFrontRunners,voteMarkup} from './meal-table.js';
import {mountCanteen} from './canteen-window.js';
import {mountJourney} from './journey-view.js';
import {journeyNodeById,journeyStages} from './journey-data.js';
import {distinctMainCount,journeyDraftKey,journeyMealsMarkup,journeyTicketState,journeyTrayMarkup,recommendJourneyGroup,validJourneyDraft} from './journey-meals.js';
const $=id=>document.getElementById(id),motion=matchMedia('(prefers-reduced-motion:reduce)');
let storage;try{storage=window.localStorage;}catch{storage={getItem(){throw Error('unavailable')},setItem(){throw Error('unavailable')}};}
const stateStore=createStateStore(storage),loaded=stateStore.loaded;let state=loaded.state,raw=loaded.raw,readOnly=!!loaded.readOnly,filters={...state.preferences},route=readRoute(location.hash,filters),view=route.view,tab=route.tab,menuAllMeals=route.menuAllMeals,selection=[],reasons={},currentId=null,busy=false,drawToken=0,menuLimit=24,activeFolder='default',selectedDate='',calendarMonth=dayKey().slice(0,7),planStart=weekStart(),pickerSlot=null,undoAction=null,toastTimer,focusBeforeDialog=null,day=dayKey(),lastRoute=location.hash,nextRecommendation=null;
let drawPhase='idle',cancelTicket,unwatchImage,visibleImage,drawCounts,menuMainOnly=route.menuMainOnly,offlineGate=null,profileDirty=false;
const dialogFocus=new Map();let profileDraft=null;
let comparedIds=[];
let tableDraft=null, recentDishes=[], voteRound=null, voteSaving=false, tableMotion=[];
let canteen,journey;
const journeyDrafts=new Map();
let journeyMapNode=route.node;
function rememberProfileDraft(){const form=$('profileForm');if(!form)return;profileDirty=true;profileDraft=Object.fromEntries([...form.elements].filter(e=>e.name).map(e=>[e.name,e.type==='checkbox'?e.checked:e.value]));}
function restoreProfileDraft(){const form=$('profileForm');if(!form||!profileDirty||!profileDraft)return;for(const element of form.elements){if(!element.name||!Object.hasOwn(profileDraft,element.name))continue;if(element.type==='checkbox')element.checked=profileDraft[element.name];else element.value=profileDraft[element.name];}if(!form.querySelector('[data-action="discard-profile-draft"]'))form.querySelector('.profile-actions').insertAdjacentHTML('beforeend','<button type="button" class="text-button" data-action="discard-profile-draft">放弃本次填写</button>');if(pendingExternal)form.querySelector('[data-action="reload-profile"]').hidden=false;}

function replaceContent(root,html){
 const active=document.activeElement,inside=root.contains(active),keys=['action','id','key','index','tab','mode','value'],identity=inside?Object.fromEntries(keys.filter(k=>active.dataset?.[k]!==undefined).map(k=>[k,active.dataset[k]])):null;
 root.innerHTML=html;
 if(!inside)return;
 const match=active.id?root.querySelector('#'+CSS.escape(active.id)):identity&&Object.keys(identity).length?[...root.querySelectorAll('button,input,select,a')].find(el=>Object.entries(identity).every(([k,v])=>el.dataset[k]===v)):null;
 if(match&&!match.disabled)match.focus({preventScroll:true});else $('main').focus({preventScroll:true});
}
let venueArea=route.venueArea;
const scrollPositions=new Map(),publishedDishes=dishes.filter(isPublished),publishedGroups=new Set(publishedDishes.map(d=>d.dishGroupId)).size,published=()=>publishedDishes,candidates=(values=filters)=>getCandidates(view==='menu'&&menuAllMeals?{...values,meal:null}:values,state).filter(d=>!(view==='menu'&&menuMainOnly)||['breakfast','lunch','dinner'].some(m=>isRecommendable(d,m))),current=()=>dishById.get(currentId),countFilters=()=>filters.restaurants.length+filters.tastes.length+filters.categories.length+Number(filters.favoritesOnly);
filters={...filters,...route.filters};
function warn(message){$('storageWarning').hidden=!message;$('storageWarning').textContent=message;}
function announce(message){$('liveStatus').textContent='';requestAnimationFrame(()=>$('liveStatus').textContent=message);}
let lastWriteSession=false;
function toast(message,undo=null){clearTimeout(toastTimer);$('toast').hidden=false;$('toast').querySelector('span').textContent=message;undoAction=undo;$('undoBtn').hidden=!undo;toastTimer=setTimeout(()=>$('toast').hidden=true,undo?10000:4000);}
function savedToast(message,undo=null){toast(message+(lastWriteSession?'（仅本次会话有效，请导出备份）':''),undo);}
function persist(next,{recover=false}={}){const result=stateStore.save(next,{recover});if(result.conflict){lastWriteSession=false;undoAction=null;$('undoBtn').hidden=true;reloadExternal();warn('另一个页面更新了饭本。刚才的操作未执行，请重试。');toast('写入冲突，操作未执行。');return false;}state=stateStore.state;raw=stateStore.raw;readOnly=stateStore.readOnly;lastWriteSession=!!result.sessionOnly;warn(result.warning);return true;}
function commit(action){const ok=persist(reduceState(state,action));if(ok){nextRecommendation=null;}return ok;}
function reloadExternal(){const incoming=stateStore.reload();if(incoming.readOnly){readOnly=true;warn(incoming.warning);return false;}state=incoming.state;raw=incoming.raw;readOnly=false;lastWriteSession=false;tableDraft=null;filters=readRoute(location.hash,{...state.preferences}).filters;resetSelection();menuLimit=24;render();return true;}
function cancelDraw(){
 cancelTicket?.();cancelTicket=null;
 unwatchImage?.();unwatchImage=null;
 stopTableMotion();
 drawPhase='idle';busy=false;drawToken++;nextRecommendation=null;
}
function resetSelection(){
 cancelDraw();visibleImage=undefined;
 selection=[];currentId=null;reasons={};
}
function updateFilters(values,{write=true}={}){
 const next={...filters,...values};
 if(write&&!commit({type:'preferences',values:next}))return;
 tableDraft=null;resetSelection();filters=next;menuLimit=24;
 const extra=view==='journey'?{stage:route.stage,node:route.node}:view==='mine'?{tab}:view==='menu'?{scope:menuAllMeals?'all':null,main:menuMainOnly?'1':null}:view==='restaurants'?{area:venueArea==='all'?null:venueArea}:{};
 const hash=routeUrl(view,filters,extra);
 history.replaceState(null,'',hash);lastRoute=hash;route=readRoute(hash,filters);render();
}
function navigate(next,extra={}){scrollPositions.set(lastRoute,scrollY);location.hash=routeUrl(next,filters,{...(next==='menu'?{...(menuAllMeals?{scope:'all'}:{}),...(menuMainOnly?{main:'1'}:{})}:{}),...extra});}
function renderFilters(){document.body.classList.toggle('has-query',!!filters.query);$('clearSearch').hidden=!filters.query;document.querySelectorAll('[data-meal]').forEach(b=>b.setAttribute('aria-pressed',String(!(view==='menu'&&menuAllMeals)&&b.dataset.meal===filters.meal)));if($('searchInput').value!==filters.query)$('searchInput').value=filters.query??'';$('allMealsBtn').hidden=view!=='menu';$('allMealsBtn').setAttribute('aria-pressed',String(menuAllMeals));$('filterCount').textContent=countFilters()?` (${countFilters()})`:'';
 const chips=[];for(const key of ['restaurants','tastes','categories'])for(const value of filters[key])chips.push(`<button class="filter-chip" data-action="remove-filter" data-key="${key}" data-value="${esc(value)}">${esc(value)}${icon('close')}<span class="sr-only">，移除此条件</span></button>`);if(filters.favoritesOnly)chips.push('<button class="filter-chip" data-action="favorites-filter">仅看收藏 ×</button>');
 $('filterSummary').innerHTML=`<span>${view==='menu'&&menuAllMeals?'全部餐次':mealNames[filters.meal]} · ${view==='draw'?candidates().filter(d=>isRecommendable(d,filters.meal)).length:candidates().length} 道符合条件</span>${chips.join('')}${countFilters()?'<button class="text-button" data-action="clear-filters">清除筛选</button>':''}`;
}
function empty(title,text,actions=''){return `<div class="empty-state">${icon('bowl')}<h2>${title}</h2><p>${text}</p>${actions}</div>`;}
function card(d,{folder=false}={}){const favorite=state.favorites.includes(d.id);return `<article class="dish-card" data-id="${d.id}"><div class="card-photo"><button type="button" class="dish-image-button" data-action="detail" data-id="${d.id}" aria-label="查看${esc(d.name)}餐品示意">${imageMarkup(d)}</button><span class="card-role">${esc(roles[d.inspiration.mealRole])}</span><button class="icon-button favorite-button" data-action="favorite" data-id="${d.id}" aria-pressed="${favorite}" aria-label="${favorite?'取消收藏':'收藏'}${esc(d.name)}">${icon('heart')}</button></div><div class="card-body"><p class="card-category">${esc(d.category)}</p><h3><button data-action="detail" data-id="${d.id}">${esc(d.name)}</button></h3><p class="card-meta">${suggestedTastes(d).map(esc).join(' / ')||'随心选口味'}</p><div class="card-actions"><button class="text-button" data-action="${folder&&activeFolder!=='default'?'folder-remove':'exclude'}" data-id="${d.id}">${folder&&activeFolder!=='default'?'移出分组':'今天跳过'}</button>${compareButton(d)}</div></div></article>`;}
function ticket(){return '<div class="empty-ticket"><small>郑大吃什么 · 今日饭票</small><strong>下一餐<br>认真挑一挑</strong>'+icon('bowl')+'</div>';}
function tableCandidates(values=filters){
 return getCandidates(values,state).filter(dish=>isRecommendable(dish,values.meal));
}
function currentJourneyDraft(eligible=tableCandidates()){
 const saved=journeyDrafts.get(journeyDraftKey(filters));
 const dishes=validJourneyDraft(saved?.ids??(currentId?[currentId]:[]),eligible);
 const issue=saved&&dishes.length<saved.ids.length?'部分候选已不符合条件，可以重新推荐。':saved?.issue??'';
 return {dishes,issue};
}
function recommendOnJourney({reveal=false}={}){
 const key=journeyDraftKey(filters),eligible=tableCandidates();
 if(!eligible.length){renderJourney();announce('当前筛选没有可选主餐。');return;}
 const previous=journeyDrafts.get(key)?.ids??[];
 const result=recommendJourneyGroup(filters,state,previous);
 const issue=result.repeated?'可选主餐较少，这组包含刚才的菜品。':result.dishes.length<3?`当前筛选有 ${result.dishes.length} 道不同主餐。`:'';
 if(journeyDrafts.size>=24&&!journeyDrafts.has(key))journeyDrafts.delete(journeyDrafts.keys().next().value);
 journeyDrafts.set(key,{ids:result.dishes.map(dish=>dish.id),issue});
 render();
 if(reveal)focusJourneyMeals();
 announce(`已推荐 ${result.dishes.length} 道${mealNames[filters.meal]}主餐。`);
}
function focusJourneyMeals(){
 const target=$('journeyMealPanel');
 target?.scrollIntoView({block:'nearest',behavior:'instant'});
 target?.querySelector('[data-action="journey-recommend"]:not(:disabled),[data-action="open-filters"]')?.focus({preventScroll:true});
}
function rememberSuggestion(dish, basis){
 const group=dish.dishGroupId??dish.name;
 recentDishes=[{id:dish.id,group,meal:filters.meal,basis},...recentDishes.filter(entry=>entry.group!==group)].slice(0,3);
}
function renderRecent(eligible){
 const node=$('tableRecent');
 node.hidden=!recentDishes.length;
 if(recentDishes.length)replaceContent(node,recentMarkup(recentDishes,currentId,new Set(eligible.map(dish=>dish.id)),dishById));
}
function renderTableInstrument(eligible=tableCandidates()){
 const root=$('tableInstrument'),draft=tableDraft??filters;
 if(!root)return;
 const pending=tableDraft?tableCandidates(draft):eligible;
 const edited=['tastes','categories'].some(key=>draft[key].length!==filters[key].length||draft[key].some(value=>!filters[key].includes(value)))||draft.favoritesOnly!==filters.favoritesOnly;
 const quick=$('viewDraw').querySelector('.table-quick');
 for(const button of quick.querySelectorAll('[data-drag-taste]'))button.setAttribute('aria-pressed',String(draft.tastes.includes(button.dataset.value)));
 const pinned=$('pinnedTastes');
 const pins=draft.tastes.map(value=>`<button type="button" data-action="table-filter" data-key="tastes" data-value="${esc(value)}" aria-label="移除口味条件：${esc(value)}">${esc(value)} ×</button>`).join('');
 if(pinned.innerHTML!==pins)replaceContent(pinned,pins);
 pinned.parentElement.dataset.filled=String(draft.tastes.length>0);
 const max=Math.max(eligible.length,pending.length,1);
 for(const [stage,count] of [['before',eligible.length],['after',pending.length]]){
  root.querySelector('[data-table-count='+stage+']').textContent=count+' 道';
  root.querySelector('[data-table-meter='+stage+']').style.width=(count*100/max)+'%';
 }
 const delta=pending.length-eligible.length;
 const note=!pending.length?(edited?'暂无匹配，撤回修改或去掉一项条件。':'暂无匹配，可放宽条件再试。'):edited?(delta===0?'匹配数量相同':(delta>0?'增加 ':'减少 ')+Math.abs(delta)+' 道'):'';
 if($('tableDelta').textContent!==note)$('tableDelta').textContent=note;
 root.querySelector('[data-action=table-reset]').hidden=!edited;
 root.querySelector('[data-action=table-apply]').disabled=!edited;
 const lanes=$('tableCategories'),distribution=categoryDistribution(pending,draft.categories);
 const previous=new Map([...lanes.querySelectorAll('button')].map(button=>[button.dataset.value,button]));
 const used=new Set();
 for(const [category,count] of distribution){
  let button=previous.get(category);
  if(!button){
   button=document.createElement('button');
   button.type='button';button.dataset.action='table-filter';button.dataset.key='categories';button.dataset.value=category;
   button.innerHTML='<span></span><b></b><i aria-hidden="true"></i>';
   button.firstElementChild.textContent=category;
  }
  button.setAttribute('aria-pressed',String(draft.categories.includes(category)));
  button.querySelector('b').textContent=count;
  button.querySelector('i').style.width=(pending.length?count*100/pending.length:0)+'%';
  used.add(category);
  const position=lanes.children[used.size-1];
  if(position!==button)lanes.insertBefore(button,position??null);
 }
 for(const [category,button] of previous)if(!used.has(category)){
  const focused=document.activeElement===button;
  button.remove();
  if(focused)lanes.querySelector('button')?.focus({preventScroll:true});
 }
}
function stopTableMotion(){
 for(const animation of tableMotion)animation.cancel();
 tableMotion=[];
}
function playTableMotion(stage, phase){
 stopTableMotion();
 if(motion.matches||!stage.animate)return;
 const fade=phase==='meal'?[{opacity:.9,transform:'translateY(0)'},{opacity:0,transform:'translateY(-100%)'}]:[{opacity:.55,transform:'translateX(-20%)'},{opacity:0,transform:'translateX(90%)'}];
 tableMotion.push(stage.querySelector('.scene-shutter').animate(fade,{duration:phase==='meal'?400:335,easing:'cubic-bezier(.21,.71,.2,1)'}));
 if(phase==='meal')tableMotion.push(stage.querySelector('.dish-on-table').animate([{opacity:.35,transform:'scale(.91)'},{opacity:1,transform:'none'}],{duration:400,easing:'ease-out'}));
}
function fileTicket(){
 const stage=$('viewDraw').querySelector('.food-stage'),receipt=$('windowReceipt')?.querySelector('.table-receipt');
 if(view!=='draw'||motion.matches||!stage?.animate||!receipt)return;
 const stamp=stage.querySelector('.scene-stamp'),from=stamp.getBoundingClientRect(),to=receipt.getBoundingClientRect();
 if(from.bottom<=0||to.top>=innerHeight)return;
 const slip=stamp.cloneNode(true);
 slip.className='table-ticket-flight';slip.setAttribute('aria-hidden','true');
 Object.assign(slip.style,{left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px'});
 document.body.append(slip);
 const animation=slip.animate([{transform:'rotate(-6deg)',opacity:1},{transform:`translate(${to.left-from.left}px,${to.top-from.top}px) rotate(4deg) scale(.72)`,opacity:0}],{duration:340,easing:'cubic-bezier(.34,.6,.26,1)'});
 tableMotion.push(animation);animation.finished.then(()=>slip.remove(),()=>slip.remove());
 const mark=document.createElement('span');
 mark.className='receipt-ink-stamp';mark.textContent='已决定';mark.setAttribute('aria-hidden','true');
 receipt.append(mark);
 const ink=mark.animate([{opacity:0,transform:'scale(1.7) rotate(-17deg)',offset:0},{opacity:1,transform:'scale(.97) rotate(-9deg)',offset:.5},{opacity:0,transform:'scale(1) rotate(-9deg)'}],{duration:505,delay:205});
 tableMotion.push(ink);ink.finished.then(()=>mark.remove(),()=>mark.remove());
}
function renderDraw({reuseCounts=false}={}){
 const available=tableCandidates();
 if(!reuseCounts){
 if(currentId&&!available.some(d=>d.id===currentId))resetSelection();
 if(!currentId&&!busy&&available.length){const initial=recommend(filters,state,{count:1}),decided=available.find(d=>d.id===state.decisions[dayKey()+':'+filters.meal]?.dishId),seed=available.find(d=>d.id==='dish-1b135c928808');if(decided)initial.dishes=[decided];else if(!state.recentRecommendations.length&&!state.favorites.length&&!state.history.length&&!state.preferences.likedTastes.length&&seed)initial.dishes=[seed];selection=initial.dishes.map(d=>d.id);currentId=selection[0]??null;reasons=initial.reasons;if(current())rememberSuggestion(current(),reasons[currentId]);}
 drawCounts=new Set(available.map(d=>d.dishGroupId??d.name)).size;
 }
 const markup=drawMarkup({dish:current(),available:drawCounts,total:publishedDishes.length,groupCount:publishedGroups,filters,state,busy,reasons,phase:drawPhase,imageSource:visibleImage});
 const root=$('viewDraw'),stage=root.querySelector('.food-stage');
 if(!stage?.querySelector('.window-dish-button'))root.innerHTML=markup.html;
 else{
  const draft=document.createElement('template');draft.innerHTML=markup.html;
  const next=draft.content,nextStage=next.querySelector('.food-stage'),hero=root.querySelector('.hero');
  hero.dataset.longName=next.querySelector('.hero').dataset.longName;
  const mealChanged=stage.dataset.sceneMeal!==nextStage.dataset.sceneMeal;
  hero.dataset.sceneMeal=nextStage.dataset.sceneMeal;
  stage.dataset.sceneMeal=nextStage.dataset.sceneMeal;
  stage.querySelector('.scene-stamp').innerHTML=nextStage.querySelector('.scene-stamp').innerHTML;
  const meals=nextStage.querySelectorAll('[data-ticket-meal]');
  stage.querySelectorAll('[data-ticket-meal]').forEach((label,index)=>label.textContent=meals[index].textContent);
  const plate=stage.querySelector('.dish-on-table'),newPlate=nextStage.querySelector('.dish-on-table');
  for(const selector of ['.window-dish-button','.scene-caption']){
   const trigger=stage.querySelector(selector),replacement=nextStage.querySelector(selector);
   trigger.dataset.id=replacement.dataset.id;
   trigger.disabled=replacement.disabled;
   if(replacement.hasAttribute('aria-label'))trigger.setAttribute('aria-label',replacement.getAttribute('aria-label'));
  }
  if(plate.dataset.dish!==newPlate.dataset.dish||plate.dataset.source!==newPlate.dataset.source){
   plate.dataset.dish=newPlate.dataset.dish;plate.dataset.source=newPlate.dataset.source;
   plate.replaceChildren(...newPlate.childNodes);
  }
  for(const id of ['resultName','resultIntro','tableMealLabel'])$(id).textContent=next.querySelector('#'+id).textContent;
  $('exploration').value=state.preferences.exploration;
  syncDrawActions($('mainActions'),next.querySelector('#mainActions'));
  replaceContent($('windowReceipt'),next.querySelector('#windowReceipt').innerHTML);
   const oldBasis=$('recommendBasis'),sameDish=oldBasis?.dataset.dish===currentId;
   const basisOpen=sameDish&&oldBasis.open;
   replaceContent($('resultExtras'),next.querySelector('#resultExtras').innerHTML);
   if(!sameDish||$('tableRecipe').innerHTML!==next.querySelector('#tableRecipe').innerHTML){
    const wasOpen=sameDish&&$('tableRecipe').querySelector('details')?.open;
    replaceContent($('tableRecipe'),next.querySelector('#tableRecipe').innerHTML);
    if(wasOpen&&$('tableRecipe').querySelector('details'))$('tableRecipe').querySelector('details').open=true;
   }
   if($('recommendBasis'))$('recommendBasis').open=!!basisOpen;
  if(mealChanged)playTableMotion(stage,'meal');
 }
 if(!canteen){
  canteen=mountCanteen(root.querySelector('.canteen-hero'),{
   reducedMotion:motion,
   onOpen:()=>{announce(current()?'窗口已打开，推荐'+current().name:'窗口已打开，可调整筛选。');observeActions();},
   onClose:()=>{if(busy){cancelDraw();setDrawBusy();}observeActions();},
   onTaste:value=>toggleTableFilter('tastes',value),
  });
 }
 canteen.refresh();
 const floating=$('floatingActions');
 const controls=document.createElement('template');controls.innerHTML=markup.floating;
 if(!floating.firstElementChild||!markup.floating)floating.innerHTML=markup.floating;
 else syncDrawActions(floating,controls.content);
  if($('recommendBasis'))$('recommendBasis').dataset.dish=currentId;
  renderTableInstrument(available);
  renderRecent(available);
  renderWindowCompare();
  syncCompareButtons(root);
  wireImages(root);
 setDrawBusy();
 observeActions();
}
function syncDrawActions(target,source){
 const trigger=target.querySelector('[data-action="draw"]'),next=source.querySelector('[data-action="draw"]');
 const primary=target.querySelector('.draw-primary-slot'),nextPrimary=source.querySelector('.draw-primary-slot');
 if(primary.innerHTML!==nextPrimary.innerHTML){
  const hadFocus=primary.contains(document.activeElement);
  primary.innerHTML=nextPrimary.innerHTML;
  if(hadFocus)(primary.querySelector('button:not(:disabled)')??trigger).focus({preventScroll:true});
 }
 if(trigger.innerHTML!==next.innerHTML)trigger.innerHTML=next.innerHTML;
 trigger.dataset.idleLabel=next.dataset.idleLabel;
 trigger.disabled=next.disabled;
}
function setDrawBusy(){
 const hero=$('viewDraw').querySelector('.hero');
 if(!hero)return;
 hero.dataset.drawPhase=drawPhase;
 hero.setAttribute('aria-busy',String(busy));
 $('resultExtras').inert=busy;
 hero.querySelectorAll('.window-dish-button,.scene-caption').forEach(trigger=>{trigger.disabled=busy||!trigger.dataset.id;});
 for(const root of [$('mainActions'),$('floatingActions')]){
  const trigger=root.querySelector('[data-action="draw"]');
  if(trigger){
   trigger.setAttribute('aria-disabled',String(busy));
   trigger.lastChild.textContent=busy?'正在挑选…':trigger.dataset.idleLabel;
  }
  const primary=root.querySelector('.draw-primary-slot button');
  if(primary)primary.disabled=busy;
 }
}
let actionObserver;
function observeActions(){
 actionObserver?.disconnect();
 actionObserver=null;
 const actions=$('mainActions'),floating=$('floatingActions');
 if(view!=='draw'||!canteen?.isOpen()||!actions||!floating.childElementCount||document.querySelector('dialog[open]')){
  floating.hidden=true;return;
 }
 const nav=document.querySelector('.nav');
 const inset=getComputedStyle(nav).position==='fixed'?Math.max(0,Math.ceil(innerHeight-nav.getBoundingClientRect().top)):0;
 const update=visible=>{
  const hide=view!=='draw'||visible||!!document.querySelector('dialog[open]');
  if(hide&&floating.contains(document.activeElement)){
   actions.querySelector('[data-action="draw"]:not(:disabled)')?.focus({preventScroll:true});
  }
  floating.hidden=hide;
 };
 const rect=actions.getBoundingClientRect();
 update(rect.top>=0&&rect.bottom<=innerHeight-inset);
 const observer=new IntersectionObserver(([entry])=>{
  if(observer!==actionObserver||view!=='draw'||!entry.target.isConnected)return;
  update(entry.intersectionRatio>=0.95);
 },{threshold:[0,0.95],rootMargin:'0px 0px -'+inset+'px 0px'});
 actionObserver=observer;observer.observe(actions);
}
function renderMenu(){replaceContent($('viewMenu'),menuMarkup({items:candidates(),dishes,filters,allMeals:menuAllMeals,mainOnly:menuMainOnly,limit:menuLimit,card,empty,audit}));syncCompareButtons($('viewMenu'));updateCategoryOverflow();}
function comparedDishes(){return comparedIds.map(id=>dishById.get(id));}
function syncCompareButtons(root){
 for(const button of root.querySelectorAll('.compare-toggle')){
  const selected=comparedIds.includes(button.dataset.id);
  const label=selected?'已加入对照':'加入对照';
  button.textContent=label;
  button.setAttribute('aria-label',(selected?'移出对照：':'加入对照：')+dishById.get(button.dataset.id).name);
  button.setAttribute('aria-pressed',String(selected));
 }
}
function renderCompareTray(){
 const root=$('compareTray'),visible=view==='menu'||(view==='mine'&&tab==='favorites');
 const previous=root.contains(document.activeElement)?document.activeElement:null;
 root.innerHTML=visible?compareTray(comparedDishes(),view):'';
 root.hidden=!root.firstElementChild;
 if(previous){
  const replacement=[...root.querySelectorAll('button'),...$('main').querySelectorAll('.compare-toggle')].find(button=>button.dataset.action===previous.dataset.action&&button.dataset.id===previous.dataset.id&&button.getClientRects().length);
  (replacement??root.querySelector('button')??$('main')).focus({preventScroll:true});
 }
 if(view==='draw')renderWindowCompare();
}
function renderWindowCompare(){
 const root=$('windowCompare');
 if(!root)return;
 const picked=comparedDishes();
 const pockets=[0,1].map(index=>{
  const dish=picked[index];
  return dish?`<button type="button" class="window-slot is-filled" data-action="compare-toggle" data-id="${esc(dish.id)}" aria-label="移出${esc(dish.name)}"><span>${esc(dish.name)}</span>${icon('close')}</button>`
   :`<button type="button" class="window-slot" data-action="window-pair" data-value="${index}" aria-label="为对照位 ${index+1} 选择菜品"><span>＋ 菜签 ${index+1}</span></button>`;
 }).join('');
 replaceContent(root,`<div class="window-slots">${pockets}</div><button type="button" class="window-vote-link" data-action="table-together">${picked.length===2?'打开对照':'对照 / 轮投'} ${icon('arrow')}</button>`);
}
function toggleComparison(id){
 const dish=dishById.get(id);
 if(!isPublished(dish))return;
 const selected=comparedIds.includes(id);
 if(!selected&&comparedIds.length===2){toast('对照里已有两道，移出一道后再加。');return;}
 comparedIds=selected?comparedIds.filter(value=>value!==id):[...comparedIds,id];
 syncCompareButtons($('main'));
 renderCompareTray();
 if(view==='journey')render();
 announce(selected?'已移出对照：'+dish.name:comparedIds.length===2?'已选两道，可以查看对照。':'已加入对照：'+dish.name);
}
function openComparison(){
 if(comparedIds.length!==2||$('compareDialog').open)return;
 const content=$('compareContent');
 const pair=comparedDishes();
 content.innerHTML=comparisonMarkup(pair,{canVote:canVote(pair)});
 content.dataset.differences='false';
 wireImages(content);
 showDialog('compareDialog');
}
function canVote(pair,meal=filters.meal){
 if(view==='journey'){
  const eligible=new Set(tableCandidates({...filters,meal}).map(dish=>dish.id));
  return pair.length===2&&distinctMainCount(pair)===2&&pair.every(dish=>eligible.has(dish.id));
 }
 return pair.length===2&&pair[0]?.dishGroupId!==pair[1]?.dishGroupId&&pair.every(dish=>isRecommendable(dish,meal)&&!state.excluded.ids.includes(dish.id));
}
function startTableComparison(){
 if(view==='journey'){openWindowPair();return;}
 if(comparedIds.length===2){openComparison();return;}
 const dish=current();
 if(dish&&!comparedIds.includes(dish.id))toggleComparison(dish.id);
 if(comparedIds.length===2){openComparison();return;}
 openWindowPair();
}
function openWindowPair(){
 if(view!=='journey'&&comparedIds.length===2){openComparison();return;}
 const fromJourney=view==='journey';
 const eligible=tableCandidates();
 const picked=new Set(comparedDishes().map(dish=>dish.dishGroupId));
 const items=eligible.filter(dish=>!picked.has(dish.dishGroupId)&&!comparedIds.includes(dish.id));
 const lookup=new Map(items.map(dish=>[dish.id,dish]));
 const groups=new Set(picked);
 const choices=[...(fromJourney?currentJourneyDraft(eligible).dishes.map(dish=>dish.id):[currentId]),...recentDishes.map(entry=>entry.id),...items.map(dish=>dish.id)].flatMap(id=>{
  const dish=lookup.get(id);
  if(!dish||groups.has(dish.dishGroupId))return [];
  groups.add(dish.dishGroupId);return [dish];
 }).slice(0,6);
 const rows=choices.map(dish=>`<button type="button" class="window-pair-option" data-action="window-pair-add" data-id="${esc(dish.id)}"><span class="window-pair-photo">${imageMarkup({...dish,image:dish.thumbnail??dish.image,thumbnail:null})}</span><span><strong>${esc(dish.name)}</strong><small>${recentDishes.some(entry=>entry.id===dish.id)?'最近推荐':esc(dish.category)}</small></span><span aria-hidden="true">＋</span></button>`).join('');
 const content=$('windowPairContent');
 if(fromJourney){
  const validIds=new Set(eligible.map(dish=>dish.id));
  const selected=comparedDishes().map(dish=>`<li><span>${esc(dish.name)}${!validIds.has(dish.id)?'<small>不符合当前条件，请撤换</small>':''}</span><button type="button" class="text-button" data-action="journey-pair-remove" data-id="${esc(dish.id)}" aria-label="移出${esc(dish.name)}">移出</button></li>`).join('');
  const suggestions=comparedIds.length===2?'':choices.length?`<div class="window-pair-list">${rows}</div>`:'<p>当前条件下没有其他同餐主餐。可先调整筛选。</p>';
  replaceContent(content,`<p class="journey-pair-progress" role="status">${mealNames[filters.meal]} · 已选 ${comparedIds.length}/2 道</p>${selected?`<ul class="journey-pair-selected">${selected}</ul>`:''}${suggestions}<button type="button" class="button primary" data-action="journey-pair-compare" ${canVote(comparedDishes())?'':'disabled'}>查看两道对照</button>`);
 }else content.innerHTML=choices.length?`<p>从当前餐次选${comparedIds.length?'另一':'一'}道主餐。</p><div class="window-pair-list">${rows}</div>`:'<p>当前条件下没有其他同餐主餐。可以放宽条件或去菜单浏览。</p>';
 content.insertAdjacentHTML('beforeend','<button type="button" class="text-button" data-action="window-pair-menu">去菜单选</button>');
 wireImages(content);if(!$('windowPairDialog').open)showDialog('windowPairDialog');
}
function renderVote({focus=false,dropBallot=false}={}){
 const content=$('voteContent');
 const widths=[...content.querySelectorAll('.vote-meter span')].map(bar=>bar.style.getPropertyValue('--share'));
 const pair=voteRound?voteRound.ids.map(id=>dishById.get(id)):comparedDishes();
 replaceContent(content,voteMarkup(voteRound,pair,filters.meal,voteSaving,dropBallot));
 wireImages(content);
 if(!motion.matches)content.querySelectorAll('.vote-meter span').forEach((bar,i)=>{
  const width=bar.style.getPropertyValue('--share');
  if(widths[i]!==width)bar.animate?.([{width:widths[i]??'0%'},{width}],{duration:300,easing:'ease-out'});
 });
 if(focus)$('voteCurrent')?.focus({preventScroll:true});
}
function openVote(){
 if($('voteDialog').open)return;
 if(!canVote(comparedDishes())){toast('请先选两道适合本餐的不同主餐。');return;}
 voteRound=null;voteSaving=false;
 renderVote();
 showDialog('voteDialog');
}
async function saveVoteChoice(id){
 const round=voteRound;
 if(voteSaving||!round||!voteFrontRunners(round).includes(id))return;
 if(round.day!==dayKey()||round.meal!==filters.meal||!canVote(round.ids.map(value=>dishById.get(value)),round.meal)){
  $('voteDialog').close();toast('餐次或候选已变化，请重新发起投票。');return;
 }
 voteSaving=true;renderVote({focus:true});
 try{
  if(await decide(id,round.meal)){
   $('voteDialog').close();
   if($('compareDialog').open)$('compareDialog').close();
   toast('本餐已决定。吃完后可在今日饭票补记。');
  }
 }finally{
  if(voteRound===round){voteSaving=false;if($('voteDialog').open)renderVote({focus:true});}
 }
}
function renderRestaurants(){replaceContent($('viewRestaurants'),restaurantMarkup(venues,venueArea));}
function mineNav(){return `<div class="mine-tabs" role="tablist" aria-label="我的饭本"><button role="tab" data-tab="today" aria-selected="${tab==='today'}" tabindex="${tab==='today'?0:-1}">今日饭票</button><button role="tab" data-tab="profile" aria-selected="${tab==='profile'}" tabindex="${tab==='profile'?0:-1}">饮食助手</button><button role="tab" data-tab="plan" aria-selected="${tab==='plan'}" tabindex="${tab==='plan'?0:-1}">一周计划</button><button role="tab" data-tab="favorites" aria-selected="${tab==='favorites'}" tabindex="${tab==='favorites'?0:-1}">收藏夹</button><button role="tab" data-tab="history" aria-selected="${tab==='history'}" tabindex="${tab==='history'?0:-1}">用餐日历</button><button role="tab" data-tab="settings" aria-selected="${tab==='settings'}" tabindex="${tab==='settings'?0:-1}">设置与备份</button></div>`;}
function renderToday(){return `<div class="today-grid">${Object.entries(mealNames).map(([meal,name])=>{const key=dayKey()+':'+meal,e=state.decisions[key],d=e&&dishById.get(e.dishId);return `<article class="meal-ticket"><div class="meal-label"><span>${name}饭票</span>${icon('bowl')}</div><h3>${e?esc(e.snapshot.name):'还没有决定'}</h3><p>${e?`${!isPublished(d)?'灵感已归档':!isRecommendable(d,meal)?(d.mealSuitability?.note||'原决定保留，建议补充主食或搭配'):e.eatenAt?'已记入用餐记录':'决定好了，等着开饭'}`:'去选一餐，或者先留一点期待。'}</p>${e?`${!e.eatenAt?`<button class="button secondary" data-action="eaten" data-key="${key}">我吃过了</button>`:'<span class="small muted">已经认真吃过了</span>'}<button class="text-button" data-action="cancel-decision" data-key="${key}">取消决定</button>`:`<button class="button secondary" data-action="choose-meal" data-value="${meal}">选${name}${icon('arrow')}</button>`}</article>`;}).join('')}</div><div class="section-head"><h2>今天先跳过</h2>${state.excluded.ids.length?'<button class="text-button" data-action="restore-all">全部恢复</button>':''}</div>${state.excluded.ids.length?state.excluded.ids.map(id=>`<div class="unavailable"><span>${esc(dishById.get(id)?.name??'旧版餐品')}</span><button class="text-button" data-action="restore" data-id="${id}">恢复</button></div>`).join(''):'<p class="muted">还没有跳过的餐品。当天跳过只影响当天，次日自动恢复。</p>'}`;}
function renderPlan(){const days=Array.from({length:7},(_,i)=>addDays(planStart,i));return `<div class="plan-controls"><div><h2>这一周，提前想好</h2><p class="small muted">生成计划遵守当前筛选；锁定的餐次保持不变。</p></div><label>周起始日 <input id="planStart" type="date" value="${planStart}"></label><button class="button primary" data-action="generate-plan">${icon('shuffle')}生成未锁定餐次</button></div>${weekOverview(days,state.plan,dayKey())}<div class="plan-grid">${days.map(date=>`<section class="plan-day" id="plan-day-${date}" tabindex="-1"><h3 class="plan-date">${date.slice(5).replace('-','/')} ${['周日','周一','周二','周三','周四','周五','周六'][new Date(date+'T12:00:00+08:00').getUTCDay()]}</h3>${Object.entries(mealNames).map(([meal,name])=>{const key=date+':'+meal,x=state.plan[key],d=dishById.get(x?.dishId);return `<div class="plan-slot ${x?.locked?'locked':''}"><small>${name}${x?.locked?' · 已锁定':''}</small><strong>${d?esc(d.name):'还未安排'}</strong><small>${esc(x?.notice||(!d?'从主餐灵感里挑选':!isPublished(d)?'已归档，原计划保留':!isRecommendable(d,meal)?(d.mealSuitability?.note||'原计划保留，建议补充搭配'):''))}</small><div class="slot-actions"><button class="text-button" data-action="plan-lock" data-key="${key}" ${!x?'disabled':''}>${x?.locked?'解锁':'锁定'}</button><button class="text-button" data-action="plan-picker" data-key="${key}">替换</button><button class="text-button" data-action="plan-reroll" data-key="${key}" ${x?.locked?'disabled':''}>重选</button>${date===dayKey()&&isRecommendable(d,meal)?`<button class="text-button" data-action="plan-decide" data-key="${key}">作为今日决定</button>`:''}</div></div>`;}).join('')}</section>`).join('')}</div><p class="small muted" style="margin-top:18px">计划不等于已经吃过。实际用餐只在你确认后记录；候选不足时允许重复，没有候选时保留空位。</p>`;}
function renderFavorites(){const folder=state.collections.find(c=>c.id===activeFolder)??state.collections[0];activeFolder=folder.id;const ids=folder.id==='default'?state.favorites:folder.ids,available=ids.map(id=>dishById.get(id)).filter(d=>isPublished(d)),archived=ids.filter(id=>!isPublished(dishById.get(id)));return `<div class="folder-controls"><label class="sr-only" for="folderSelect">选择收藏夹</label><select id="folderSelect">${state.collections.map(c=>`<option value="${esc(c.id)}" ${c.id===activeFolder?'selected':''}>${esc(c.name)}（${c.id==='default'?state.favorites.length:c.ids.length}）</option>`).join('')}</select><button class="text-button" data-action="create-folder">新建收藏夹</button>${activeFolder!=='default'?'<button class="text-button danger" data-action="delete-folder">删除收藏夹</button>':''}</div>${available.length?`<div class="menu-grid">${available.map(d=>card(d,{folder:true})).join('')}</div>`:empty('把想吃的，慢慢收好','收藏的餐品会留在这里。已归档的旧收藏也会保留，随时可查看。','<a class="button secondary" href="#/menu">去逛菜单</a>')}${archived.length?'<h3 style="margin-top:22px">暂不可推荐的收藏</h3>'+archived.map(id=>`<div class="unavailable"><span>${dishById.has(id)?`<button class="text-button" data-action="detail" data-id="${esc(id)}">${esc(dishById.get(id).name)}</button>`:'已移除餐品'}<small>灵感已归档，原收藏保留</small></span><button class="text-button" data-action="favorite" data-id="${esc(id)}">取消收藏</button></div>`).join(''):''}`;}
function renderHistory(){const items=state.history.filter(e=>!selectedDate||e.date===selectedDate),types=new Set(state.history.map(e=>dishById.get(e.dishId)?.category).filter(Boolean));return `<div class="stats"><span><strong>${state.history.length}</strong>次实际用餐</span><span><strong>${new Set(state.history.map(e=>e.dishId)).size}</strong>道尝试过的餐品</span><span><strong>${types.size}</strong>种分类</span></div>${calendarMarkup(calendarMonth,state.history,selectedDate)}<div class="history-controls"><label>查看日期 <input type="date" id="historyDate" value="${selectedDate}"></label>${selectedDate?'<button class="text-button" data-action="all-history">查看全部日期</button>':''}</div>${items.length?items.map(e=>`<div class="history-row"><div>${e.date}<br>${mealNames[e.meal]}</div><div class="history-name"><strong>${esc(e.snapshot.name)}</strong>${e.snapshot.restaurant&&e.snapshot.restaurant!=='餐厅未指定'?`<small>原记录：${esc(e.snapshot.restaurant)}</small>`:''}</div><label class="rating-label">评分 <select data-rating="${esc(e.dishId)}" aria-label="为${esc(e.snapshot.name)}评分"><option value="0">未评分</option>${[1,2,3,4,5].map(r=>`<option value="${r}" ${state.ratings[e.dishId]===r?'selected':''}>${r} 分</option>`).join('')}</select></label><button class="text-button danger" data-action="delete-history" data-value="${esc(e.id)}">删除</button></div>`).join(''):empty(selectedDate?'这天还没有用餐记录':'把认真吃过的每一餐，记下来','“就吃这个”只保存决定；点击“我吃过了”才会写入记录。')}<p class="small muted" style="margin-top:15px">统计只来自你自己的饭本，最多保留最近200条实际用餐记录。</p>`;}
function checks(name,values,selected){return `<div class="checkbox-grid">${values.map(v=>`<label><input type="checkbox" name="${name}" value="${esc(v)}" ${selected?.includes(v)?'checked':''}>${esc(v)}</label>`).join('')}</div>`;}
function renderSettings(){return `<section class="settings-section"><h3>按你的习惯推荐</h3><p>这些偏好只影响排序；餐次、分类等明确筛选始终优先。</p><fieldset><legend>喜欢的口味</legend>${checks('likedTastes',tastes.filter(t=>t!=='未标注'),state.preferences.likedTastes)}</fieldset><button class="button primary" data-action="save-preferences">保存偏好</button></section><section class="settings-section"><h3>抽餐反馈</h3><label class="check-row"><input id="soundFeedback" type="checkbox" ${state.feedback.sound?'checked':''}>开启短促提示音（默认关闭）</label><label class="check-row"><input id="hapticFeedback" type="checkbox" ${state.feedback.haptics?'checked':''}>开启支持设备的轻震动</label><button class="button secondary" data-action="save-feedback">保存反馈设置</button></section><section class="settings-section"><h3>备份与恢复</h3><p>饭本保存在当前浏览器和网址。更换网址不会自动搬迁收藏和历史。换设备、换网址或清理浏览器前，先导出 JSON。导入时可先预览，再选择合并或替换。</p><label class="check-row"><input id="exportProfile" type="checkbox">导出时包含身体资料（默认不包含）</label><button class="button secondary" data-action="export">导出JSON备份</button><button class="button secondary" data-action="import">导入饭本</button></section><section class="settings-section"><h3>快捷访问与离线</h3><p>在浏览器菜单中选择“添加到主屏幕”或“安装应用”。首次联网访问后可离线查看已缓存的页面和资料；餐品图最多缓存30张。离线不代表餐厅或菜品仍在供应。</p><button class="button secondary" data-action="install">添加到主屏幕</button><button class="text-button" data-action="check-update">检查页面更新</button></section><section class="settings-section"><h3>清空个人数据</h3><p>会清除当前浏览器的v1至v4饭本及身体资料。不会影响其他访客；清空后不可撤销，请先备份。</p><button class="button secondary danger" data-action="clear-data">清空我的饭本</button></section>`;}
function renderMine(){replaceContent($('viewMine'),(tab==='profile'?profileSummary(state):'')+mineNav()+`<h2 class="sr-only">${{today:'今日饭票',profile:'饮食助手',plan:'一周计划',favorites:'收藏夹',history:'用餐日历',settings:'设置与备份'}[tab]}</h2><section role="tabpanel" aria-label="${{today:'今日饭票',profile:'饮食助手',plan:'一周计划',favorites:'收藏夹',history:'用餐日历',settings:'设置与备份'}[tab]}">${{today:renderToday,profile:()=>profileMarkup(state,dayKey())+assistantMarkup(state,dishes,getCandidates(filters,state).filter(d=>isRecommendable(d,filters.meal))),plan:renderPlan,favorites:renderFavorites,history:renderHistory,settings:renderSettings}[tab]()}</section>`);restoreProfileDraft();syncCompareButtons($('viewMine'));}
function journeyPlate(key,decision,draft){
 const meal=filters.meal,suggestion=draft[0],status=journeyTicketState(decision,draft);
 const dish=decision?dishById.get(decision.dishId):suggestion;
 const name=decision?.snapshot.name??(suggestion?'等你确认一道主餐':'这一餐还空着');
 const photo=decision&&isPublished(dish)?`<button type="button" class="journey-dish-photo" data-action="detail" data-id="${esc(dish.id)}" aria-label="查看${esc(dish.name)}详情">${imageMarkup(dish)}</button>`:'';
 return `<div class="journey-stub" data-ticket-state="${status.id}"><p>${esc(dayKey())} <span>${mealNames[meal]}饭票</span></p>${photo}<h3>${esc(name)}</h3><p>${decision?.eatenAt?'已用餐 · 已记入饭本':status.label}</p>
  <div class="journey-stub-actions">${decision&&!decision.eatenAt?`<button type="button" data-action="eaten" data-key="${key}">我吃过了 ${icon('check')}</button>`:''}<button type="button" data-action="journey-focus-meals">${decision?'回到选餐':suggestion?'查看候选':'去推荐一餐'} ${icon('arrow')}</button></div></div>`;
}
function renderJourney(){
 const root=$('viewJourney');
 if(!journey&&view==='journey')journey=mountJourney(root,{
  stage:route.stage,node:route.node,
  onStage(index){const stage=journeyStages[index];if(stage!==route.stage)navigate('journey',{stage,node:stage==='map'?journeyMapNode:null});},
  onNode(node){
   journeyMapNode=node;
   const item=journeyNodeById.get(node);
   if(item?.kind==='meal'&&filters.meal!==node){resetSelection();filters={...filters,meal:node};}
   const hash=routeUrl('journey',filters,{stage:'map',node});history.replaceState(null,'',hash);route=readRoute(hash,filters);lastRoute=hash;
   renderJourney();
  }
 });
 if(!journey)return;
 const show=view==='journey';
 if(!show){journey.update({show});return;}
 if(route.stage==='map')journeyMapNode=route.node;
 const date=dayKey(),key=date+':'+filters.meal,decision=state.decisions[key],eligible=tableCandidates();
 const counts=Object.fromEntries(Object.keys(mealNames).map(meal=>[meal,distinctMainCount(meal===filters.meal?eligible:tableCandidates({...filters,meal}))]));
 const {dishes:draft,issue}=currentJourneyDraft(eligible);
 const activeFilters=[...filters.tastes,...filters.categories,...(filters.query?[filters.query]:[]),...(filters.favoritesOnly?['只看收藏']:[])];
 const meals=journeyMealsMarkup({meal:filters.meal,counts,draft,issue:eligible.length?issue:'',decision,key,compared:comparedIds,activeFilters,canRestore:state.excluded.date===date&&state.excluded.ids.length>0,plateHref:routeUrl('journey',filters,{stage:'plate'})});
 const confirmed=dishById.get(decision?.dishId);
 const tray=journeyTrayMarkup(draft.length?draft:isPublished(confirmed)?[confirmed]:[],decision);
 journey.update({stage:route.stage,node:route.node,quick:routeUrl('draw',filters),plate:route.stage==='plate'?journeyPlate(key,decision,draft):'',show,renderArea:replaceContent,meals,tray,counts,status:decision?(decision.eatenAt?'eaten':'decided'):'',ticketKey:decision?`${key}:${decision.id}`:key,receipt:{meal:mealNames[filters.meal],dish:decision?.snapshot.name}});
 wireImages($('journeyMealPanel'));
}
function render(){
 renderFilters();$('filterBar').hidden=!['draw','menu'].includes(view);
 const titles={journey:['','今天吃哪道'],draw:['','食堂窗口'],menu:['','逛菜单'],restaurants:['郑州大学主校区','校内餐厅'],mine:['','我的饭本']};
 $('eyebrow').textContent=titles[view][0];$('eyebrow').hidden=!titles[view][0];$('pageTitle').textContent=titles[view][1];$('pageTitle').closest('.page-heading').hidden=view==='journey';
 for(const [key,id] of Object.entries({journey:'viewJourney',draw:'viewDraw',menu:'viewMenu',restaurants:'viewRestaurants',mine:'viewMine'}))$(id).hidden=key!==view;
 document.querySelectorAll('.nav a').forEach(a=>a.dataset.view===view||(a.dataset.view==='journey'&&view==='draw')?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 document.body.dataset.view=view;$('floatingActions').hidden=true;renderJourney();
 if(view==='draw')renderDraw();else observeActions();if(view==='menu')renderMenu();if(view==='restaurants')renderRestaurants();if(view==='mine')renderMine();renderCompareTray();wireImages($('main'));
}
function nextDraw(){
 const result=recommend(filters,{...state,recentRecommendations:[...state.recentRecommendations,...selection].slice(-3)},{count:1,excludeIds:currentId?[currentId]:[]});
 return {result,image:result.dishes.length?prepareTicketImage(result.dishes[0]):null};
}
function warmDraw(){
 if(view!=='draw'||busy||nextRecommendation)return;
 nextRecommendation=nextDraw();
}
function draw(){
 syncDay();
 if(busy)return;
 stopTableMotion();
 const {result,image}=nextRecommendation??nextDraw(),dish=result.dishes[0];
 if(!dish){openFilters();return;}
 unwatchImage?.();unwatchImage=null;
 const token=++drawToken,openedHash=location.hash,drawState=state;
 let announced=false;
 const valid=()=>token===drawToken&&view==='draw'&&location.hash===openedHash&&day===dayKey();
 busy=true;drawPhase='cover';setDrawBusy();
 image.prepareFallback();
 if(!motion.matches)playFeedback('flip',state.feedback);
 const cancel=runTicket({
  stage:$('viewDraw').querySelector('.food-stage'),
  image,title:dish.name,reduced:motion.matches,
  onReveal(source){
   if(!valid()){if(token===drawToken&&day!==dayKey())syncDay();return false;}
   if(drawState!==state||!isRecommendable(dish,filters.meal)){
    resetSelection();render();announce('条件已变化，请重新抽取。');return false;
   }
   if(!commit({type:'recommended',ids:[dish.id]}))return false;
   selection=[dish.id];currentId=dish.id;reasons=result.reasons;visibleImage=source;
   rememberSuggestion(dish,reasons[dish.id]);
   drawPhase='reveal';renderDraw({reuseCounts:true});
   const refreshImage=()=>{
    if(!valid()||currentId!==dish.id)return;
    const next=image.current();
    if(next&&next!==visibleImage){
     visibleImage=next;
     const plate=$('viewDraw').querySelector('.dish-on-table');
     plate.dataset.source=next;
     plate.innerHTML=imageMarkup({...dish,image:next,thumbnail:next===dish.thumbnail?null:dish.thumbnail},{lazy:false});
     wireImages(plate);
     const img=plate.querySelector("img");
     if(!motion.matches)img?.animate?.([{opacity:.45},{opacity:1}],{duration:135,easing:"ease-out"});
    }
    if(image.full()){unwatchImage?.();unwatchImage=null;}
   };
   if(!image.full())unwatchImage=image.watch(refreshImage);
   announced=true;
   return true;
  },
  onLand(){if(valid())playFeedback('reveal',state.feedback);},
  onSettle(){
   if(!valid())return;
   busy=false;drawPhase='idle';cancelTicket=null;setDrawBusy();
   if(announced)announce('抽到了'+dish.name);
   requestAnimationFrame(()=>setTimeout(()=>{if(valid())warmDraw();},0));
  }
 });
 if(busy)cancelTicket=cancel;
}
for(const eventName of ['pointerover','focusin']){
 document.addEventListener(eventName,event=>{if(event.target.closest('[data-action="draw"]'))warmDraw();});
}
function showDialog(id){
 const dialog=$(id);if(dialog.open)return;
 const source=document.activeElement;
 if(view==='draw'&&busy){cancelDraw();setDrawBusy();}
 dialogFocus.set(id,source);dialog.showModal();$('floatingActions').hidden=true;
}
function confirm(title,message,{label='确定',input=false,importChoices=false,allowProfile=false}={}){const openingRaw=stateStore.raw;const dialog=$('confirmDialog');if(dialog.open)return Promise.resolve(null);$('confirmTitle').textContent=title;$('confirmText').textContent=message;$('confirmButton').textContent=label;$('nameLabel').hidden=!input;$('nameInput').value='';$('importModeLabel').hidden=!importChoices;$('importMode').value='merge';$('importProfileLabel').hidden=!allowProfile;$('importProfileChoice').checked=false;return new Promise(resolve=>{dialog.addEventListener('close',()=>{if(dialog.returnValue==='confirm'&&openingRaw!==stateStore.raw){undoAction=null;$('undoBtn').hidden=true;toast('另一个页面更新了饭本，刚才的操作未执行，请重试。');resolve(null);return;}resolve(dialog.returnValue==='confirm'?(importChoices?{mode:$('importMode').value,includeProfile:allowProfile&&$('importProfileChoice').checked}:input?$('nameInput').value.trim():true):null);},{once:true});showDialog('confirmDialog');});}
async function decide(id,meal=filters.meal){
 if(busy){toast('正在揭晓，请稍后选择。');return false;}
 const d=dishById.get(id);
 if(!isRecommendable(d,meal)){toast('这道餐品当前无法用于该餐次。');return false;}
 const today=dayKey(),key=today+':'+meal,previous=state.decisions[key],openingHash=location.hash;
 if(previous?.dishId===id)return true;
 if(previous&&!await confirm('替换这餐的决定？',`把“${previous.snapshot.name}”换成“${d.name}”？已用餐记录仍保留在饭本。`,{label:'替换本餐'}))return false;
 if(today!==dayKey()||openingHash!==location.hash)return false;
 if(!commit({type:'decide',dishId:id,meal}))return false;
 render();if($('detailDialog').open)showDetail(id,false);playFeedback('decide',state.feedback);
 if(meal===filters.meal)fileTicket();
 if(view==='journey'&&!document.querySelector('dialog[open]')){
  $('journeyMealPanel').querySelector('[data-action="eaten"]')?.focus({preventScroll:true});
  announce('本餐已决定。吃完后可记入饭本。');
 }
 if(view==='draw'&&!document.querySelector('dialog[open]')&&currentId===id&&!lastWriteSession){
   const action=$('mainActions')?.querySelector('[data-action="eaten"]');
   if(action)action.focus({preventScroll:true});
   announce('本餐已决定。吃完后可记入饭本。');
 }else savedToast('决定已保存。吃完之后，再记一笔。');
 return true;
}
let catalogDetails,detailRequest,detailFailed=false,detailAttempt=0;
function showDetail(id,open=true){
 const record=dishById.get(id),metadata=catalogDetails?.[id],dialog=$('detailDialog'),content=$('detailContent');
 if(!record){toast('这条灵感已移除，历史摘要仍保留在饭本中。');return;}
 const d=metadata?{...record,referenceRecipe:metadata.referenceRecipe,inspiration:{...record.inspiration,description:metadata.description,choosingTip:metadata.choosingTip}}:record;
 const needsDetails=Object.hasOwn(record,'previewEnergy')&&!catalogDetails&&isPublished(d);
 const loading=needsDetails&&!detailFailed;
 const keep=dialog.open&&dialog.dataset.dishId===id?{meal:$('detailMeal')?.value,folder:$('detailFolder')?.value,scroll:dialog.scrollTop,sections:[...content.querySelectorAll('details')].map(x=>x.open)}:null;
 const markup=isPublished(d)?inspirationDetailMarkup(d,state,filters.meal,{loading,recipeFailed:needsDetails&&detailFailed}):`<div class="detail-image">${detailPhotoMarkup(d)}</div><div class="detail-body"><p class="kicker">归档灵感</p><h2 id="detailTitle">${esc(d.name)}</h2><p>暂不用于新推荐，原收藏和历史继续保留。</p>${state.favorites.includes(id)?`<button class="button secondary" data-action="favorite" data-id="${esc(id)}">取消收藏</button>`:''}</div>`;
 const body=keep&&content.querySelector('.detail-body');
 if(body){
  const template=document.createElement('template');template.innerHTML=markup;
  replaceContent(body,template.content.querySelector('.detail-body').innerHTML);
 }else replaceContent(content,markup);
 mountDetailPhoto(content);
 if(keep){for(const [key,value] of [['detailMeal',keep.meal],['detailFolder',keep.folder]]){const control=$(key);if(control&&[...control.options].some(o=>o.value===value))control.value=value;}content.querySelectorAll('details').forEach((section,i)=>section.open=!!keep.sections[i]);dialog.scrollTop=keep.scroll;}
 dialog.dataset.dishId=id;
 if(open){showDialog('detailDialog');if(!keep)dialog.scrollTop=0;}
 if(loading&&!detailRequest){
  const source=detailAttempt?import(`./catalog-details.js?retry=${detailAttempt}`):import('./catalog-details.js');
  detailRequest=source.then(module=>{catalogDetails=module.details;},()=>{detailFailed=true;}).finally(()=>{
   detailRequest=null;
   if(dialog.open)showDetail(dialog.dataset.dishId,false);
  });
 }
}
function openFilters(){
 if($('filterDialog').open)return;
 const draft=view==='draw'&&tableDraft?tableDraft:filters;
 const search=view==='journey'?`<label class="journey-filter-search">搜索菜名、口味或种类 <input id="journeyFilterQuery" type="search" maxlength="100" value="${esc(draft.query??'')}"></label>`:'';
 $('filterFields').innerHTML=`${search}<fieldset><legend>今天想要的口味</legend>${checks('tastes',tastes,draft.tastes)}</fieldset><fieldset><legend>餐品种类</legend>${checks('categories',categories.filter(c=>dishes.some(d=>isPublished(d)&&d.category===c)),draft.categories)}</fieldset><label class="only-favorites"><input type="checkbox" id="onlyFavorites" ${draft.favoritesOnly?'checked':''}> 只看我的收藏</label><p class="small muted">同组满足任一项，不同组同时满足。口味为灵感参考，菜品不绑定餐厅。</p>`;
 updateFilterPreview();showDialog('filterDialog');
}
function draftFilters(){
 const dialog=$('filterDialog');
 return {...filters,restaurants:[],tastes:checked('tastes',dialog),categories:checked('categories',dialog),favoritesOnly:$('onlyFavorites').checked,query:$('journeyFilterQuery')?.value.trim()??filters.query};
}
function updateFilterPreview(){
 const count=values=>{
  if(view==='journey')return distinctMainCount(tableCandidates(values));
  const items=candidates(values);
  return view==='draw'?items.filter(dish=>isRecommendable(dish,filters.meal)).length:items.length;
 };
 const before=count(filters),after=count(draftFilters()),max=Math.max(before,after,1);
 const root=$('filterPreview'),delta=after-before;
 root.querySelector('[data-filter-status]').textContent=after===0?'没有匹配结果，取消一项条件再试。':delta===0?'匹配数量没有变化':(delta>0?'比当前多 ':'比当前少 ')+Math.abs(delta)+' 道';
 for(const [name,value] of [['before',before],['after',after]]){
  const row=root.querySelector('[data-filter-count="'+name+'"]');
  row.querySelector('strong').textContent=value+' 道';
  row.querySelector('.measure-fill').style.width=(100*value/max)+'%';
 }
}
function checked(name,root=document){return [...root.querySelectorAll(`input[name="${name}"]:checked`)].map(e=>e.value);}
function toggleTableFilter(key,value){
 const draft=tableDraft??filters,values=draft[key];
 tableDraft={...draft,[key]:values.includes(value)?values.filter(item=>item!==value):[...values,value]};
 renderTableInstrument();
}
function openPicker(key){pickerSlot=key;const [date,meal]=key.split(':'),items=getCandidates({...filters,meal},state,new Date(date+'T12:00:00+08:00')).filter(d=>isRecommendable(d,meal));$('pickerTitle').textContent=`替换 ${date.slice(5)} ${mealNames[meal]}`;$('pickerContent').innerHTML=items.length?`<div class="picker-list">${items.map(d=>`<button data-action="picker-select" data-id="${d.id}">${imageMarkup(d)}<span><strong>${esc(d.name)}</strong><small>${esc(d.category)}</small></span></button>`).join('')}</div>`:empty('当前条件没有可选餐品','可先回到选餐页调整筛选条件。');wireImages($('pickerContent'));showDialog('pickerDialog');}
async function share(id){const d=dishById.get(id),url=new URL(location.href);url.search='';url.hash=routeUrl('draw',null,{dish:id});const title=d?.name??'郑大吃什么';try{if(navigator.share)await navigator.share({title,url:url.href});else if(navigator.clipboard){await navigator.clipboard.writeText(url.href);toast('菜品链接已复制，不包含个人饭本。');}else await confirm('复制菜品链接',url.href,{label:'知道了'});}catch(e){if(e.name!=='AbortError')toast('分享未完成，可复制地址栏链接。');}}
function download(){const includeProfile=!!$('exportProfile')?.checked,content=JSON.stringify(exportBook(state,{includeProfile}),null,2),url=URL.createObjectURL(new Blob([content],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download='郑大饭本-'+dayKey()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast(includeProfile?'饭本已导出，包含身体资料，请妥善保存。':'饭本已导出，不包含身体资料。');}
document.addEventListener('submit',event=>{if(event.target.id!=='profileForm')return;event.preventDefault();if(pendingExternal){$('profileError').textContent='另一个页面更新了饭本。当前填写尚未保存，请先载入最新记录再编辑。';document.querySelector('[data-action="reload-profile"]').hidden=false;return;}if(!event.target.reportValidity())return;const form=new FormData(event.target),number=key=>form.get(key)===''?null:Number(form.get(key));try{const value=validateProfile({heightCm:number('heightCm'),weightKg:number('weightKg'),ageYears:number('ageYears'),activity:form.get('activity'),goal:form.get('goal'),measuredAt:form.get('measuredAt'),generalAdult:form.has('generalAdult'),enabled:form.has('enabled')});if(!commit({type:'profile',value}))return;profileDirty=false;profileDraft=null;resetSelection();renderMine();savedToast('身体资料已保存到当前浏览器。');}catch(error){$('profileError').textContent=error.message;}});

document.addEventListener('click',async event=>{const close=event.target.closest('[data-close]');if(close){$(close.dataset.close).close();return;}const meal=event.target.closest('[data-meal]');if(meal){if(menuAllMeals||filters.meal!==meal.dataset.meal){menuAllMeals=false;updateFilters({meal:meal.dataset.meal});}return;}const mine=event.target.closest('[data-tab]');if(mine){navigate('mine',{tab:mine.dataset.tab});return;}const b=event.target.closest('[data-action]');if(!b||b.disabled)return;const {action,id,value,key,index}=b.dataset;syncDay();
 if(action==='journey-open-node'&&view==='journey'&&route.stage==='map'){
  const node=journeyNodeById.get(id);
  if(node?.kind==='venue')navigate('restaurants',{area:node.area});
  if(node?.kind==='meal'){
   if(filters.meal!==node.id)updateFilters({meal:node.id},{write:false});
   if(tableCandidates().length)recommendOnJourney({reveal:true});else openFilters();
  }
  if(node?.kind==='menu')navigate('menu',{scope:'all'});
  if(node?.kind==='vote')startTableComparison();
  if(node?.kind==='plate')navigate('journey',{stage:'plate'});
  if(node?.kind==='plan')navigate('mine',{tab:'plan'});
 }
 if(view==='journey'){
  if(action==='journey-meal'&&Object.hasOwn(mealNames,value)&&value!==filters.meal){
   if(route.stage==='map'&&journeyNodeById.get(route.node)?.kind==='meal')route={...route,node:value};
   updateFilters({meal:value},{write:false});
  }
  if(action==='journey-recommend')recommendOnJourney();
  if(action==='journey-clear')updateFilters({tastes:[],categories:[],query:'',favoritesOnly:false},{write:false});
  if(action==='journey-focus-meals')focusJourneyMeals();
  if(action==='journey-open-plate'&&event.button===0&&!event.ctrlKey&&!event.metaKey&&!event.shiftKey&&!event.altKey){
   event.preventDefault();if(route.stage!=='plate')navigate('journey',{stage:'plate'});
   const scene=$('viewJourney').querySelector('.journey-stage-column');
   scene.scrollIntoView({block:'nearest',behavior:'instant'});scene.querySelector('[data-j-stage="2"]').focus({preventScroll:true});
  }
  if(action==='journey-compare')openWindowPair();
  if(action==='journey-decide'&&currentJourneyDraft().dishes.some(dish=>dish.id===id))await decide(id);
 }
 if(action==='menu-scope'){menuAllMeals=true;history.replaceState(null,'',routeUrl('menu',filters,{...(menuAllMeals?{scope:'all'}:{}),...(menuMainOnly?{main:'1'}:{})}));lastRoute=location.hash;render();announce(menuAllMeals?'查看全部餐次，不改变抽餐偏好':'恢复指定餐次');}
 if(action==='draw')draw();
 if(action==='open-filters')openFilters();
 if(action==='table-filter')toggleTableFilter(key,value);
 if(action==='table-reset'){tableDraft=null;renderTableInstrument();$('tableInstrumentTitle').focus({preventScroll:true});}
 if(action==='table-apply'&&tableDraft){
  updateFilters(tableDraft);
  announce($('filterSummary').firstElementChild.textContent);
  if(!busy)playTableMotion($('viewDraw').querySelector('.food-stage'),'conditions');
 }
 if(action==='table-recall'){
  if(busy)return;
  canteen?.open({focus:false});
  const entry=recentDishes.find(item=>item.id===id);
  if(!entry||!tableCandidates().some(dish=>dish.id===id)){showDetail(id);return;}
  if(currentId!==id){
   resetSelection();currentId=id;selection=[id];reasons=entry.basis?{[id]:entry.basis}:{};
   renderDraw();playTableMotion($('viewDraw').querySelector('.food-stage'),'conditions');
   announce('已回到'+current().name);
  }
 }
 if(action==='table-together')startTableComparison();
 if(action==='window-pair')openWindowPair();
 if(action==='window-pair-add'){
  if(!tableCandidates().some(dish=>dish.id===id))return;
  toggleComparison(id);
  if(view==='journey'){
   openWindowPair();$('windowPairContent').querySelector(comparedIds.length===2?'[data-action="journey-pair-compare"]:not(:disabled),[data-action="journey-pair-remove"]':'[data-action="window-pair-add"],[data-action="journey-pair-remove"]')?.focus();
  }else{$('windowPairDialog').close();if(comparedIds.length===2)openComparison();}
 }
 if(action==='journey-pair-remove'&&view==='journey'&&comparedIds.includes(id)){toggleComparison(id);openWindowPair();$('windowPairContent').querySelector('[data-action="window-pair-add"]')?.focus();}
 if(action==='journey-pair-compare'&&view==='journey'&&canVote(comparedDishes())){
  const trigger=dialogFocus.get('windowPairDialog');$('windowPairDialog').close();openComparison();if(trigger)dialogFocus.set('compareDialog',trigger);
 }
 if(action==='window-pair-menu'){
  $('windowPairDialog').close();navigate('menu',{scope:'meal',main:'1'});
 }
 if(action==='compare-toggle')toggleComparison(id);
 if(action==='compare-open')openComparison();
 if(action==='compare-menu')navigate('menu',{scope:'all'});
 if(action==='compare-mode'){
  const only=value==='differences',panel=$('compareContent');
  panel.dataset.differences=String(only);
  for(const button of panel.querySelectorAll('[data-action=compare-mode]'))button.setAttribute('aria-pressed',String(button===b));
  for(const row of panel.querySelectorAll('[data-different=false]'))row.hidden=only;
  $('compareNoDifferences').hidden=!only||!!panel.querySelector('[data-different=true]');
 }
 if(action==='vote-open')openVote();
 if(action==='vote-begin'&&!voteRound&&canVote(comparedDishes())){
  voteRound=beginVote(Number($('voteSize').value),comparedIds,filters.meal,dayKey());
  if(voteRound)renderVote({focus:true});
 }
 if(action==='vote-record'&&voteRound){
  const next=recordVote(voteRound,id);
  if(next!==voteRound){voteRound=next;renderVote({focus:true,dropBallot:true});}
 }
 if(action==='vote-next'&&voteRound?.phase==='handoff'){
  voteRound={...voteRound,phase:'choosing'};renderVote({focus:true});
 }
 if(action==='vote-save')await saveVoteChoice(id);
 if(action==='plan-jump'){
  const day=$('plan-day-'+value);
  day?.scrollIntoView({block:'start',behavior:motion.matches?'instant':'smooth'});
  day?.focus({preventScroll:true});
 }
 if(action==='open-profile')navigate('mine',{tab:'profile'});
 if(action==='discard-profile-draft'){profileDirty=false;profileDraft=null;if(pendingExternal){pendingExternal=false;reloadExternal();}else renderMine();toast('本次填写已放弃，已保存的身体资料未改变。');}
 if(action==='reload-profile'&&await confirm('载入最新饭本？','这会放弃当前未保存的身体资料填写，其他页面已经保存的记录会保留。',{label:'载入最新饭本'})){profileDirty=false;profileDraft=null;pendingExternal=false;reloadExternal();}

 if(action==='clear-profile'&&await confirm('清除身体资料？','只清除身体资料和个性化饮食参考，不删除收藏、评分、历史和计划。',{label:'清除身体资料'})){if(commit({type:'clear-profile'})){profileDirty=false;profileDraft=null;resetSelection();renderMine();savedToast('身体资料已清除。');}}
 if(action==='save-feedback'){if(commit({type:'feedback',value:{sound:$('soundFeedback').checked,haptics:$('hapticFeedback').checked}})){savedToast('反馈设置已保存。');playFeedback('decide',state.feedback);}}
 if(action==='menu-main'){menuMainOnly=!menuMainOnly;menuLimit=24;history.replaceState(null,'',routeUrl('menu',filters,{...(menuAllMeals?{scope:'all'}:{}),...(menuMainOnly?{main:'1'}:{})}));lastRoute=location.hash;render();}

 if(action==='favorite'){if(commit({type:'favorite',dishId:id})){render();if(state.favorites.includes(id)){playFeedback('favorite',state.feedback);document.querySelectorAll('[data-action="favorite"][data-id="'+id+'"]').forEach(el=>{el.classList.add('favorite-confirmed');setTimeout(()=>el.classList.remove('favorite-confirmed'),170);});}if($('detailDialog').open)showDetail(id,false);savedToast(state.favorites.includes(id)?'已加入收藏':'已取消收藏');}}
 if(action==='exclude'){if(!commit({type:'exclude',dishId:id}))return;selection=selection.filter(x=>x!==id);if(currentId===id)currentId=selection[0]??null;render();savedToast('今天先跳过，次日自动恢复。',()=>{if(commit({type:'restore',dishId:id}))render();});}
 if(action==='restore'||action==='restore-all'){if(!commit({type:action,dishId:id}))return;render();savedToast('已放回今天的候选。');}
 if(action==='detail'||action==='compare-detail')showDetail(id);
 if(action==='detail-recipe-retry'&&$('detailDialog').open&&!detailRequest){detailFailed=false;detailAttempt++;showDetail($('detailDialog').dataset.dishId,false);}
 if(action==='decide')await decide(id,b.closest('#detailContent')?document.getElementById('detailMeal').value:filters.meal);
 if(action==='eaten'&&state.decisions[key]&&!state.decisions[key].eatenAt){if(commit({type:'eaten',key})){render();savedToast('实际用餐已记入饭本。');}}
 if(action==='cancel-decision'){const previous=state.decisions[key];if(!commit({type:'cancel-decision',key}))return;render();savedToast('已取消本餐决定。',()=>{if(previous){const next={...state,decisions:{...state.decisions,[key]:previous},revision:state.revision+1};if(persist(next))render();}});}
 if(action==='clear-filters')updateFilters({...defaultFilters(),meal:filters.meal,query:filters.query});
 if(action==='edit-search'){
  if(view==='draw'){document.body.classList.add('search-open');$('searchToggle').setAttribute('aria-expanded','true');}
  $('searchInput').focus();$('searchInput').select();
 }
 if(action==='widen-menu'){menuAllMeals=true;menuMainOnly=false;updateFilters({...defaultFilters(),meal:filters.meal,query:filters.query});}
 if(action==='remove-filter')updateFilters({[key]:filters[key].filter(x=>x!==value)});
 if(action==='favorites-filter')updateFilters({favoritesOnly:!filters.favoritesOnly});
 if(action==='category')updateFilters({categories:filters.categories.includes(value)?filters.categories.filter(x=>x!==value):[...filters.categories,value]});
 if(action==='all-categories')updateFilters({categories:[]});
 if(action==='load-more'){menuLimit+=24;renderMenu();wireImages($('viewMenu'));}
 if(action==='venue-area'&&venueArea!==value){venueArea=value;lastRoute=routeUrl('restaurants',filters,{area:value==='all'?null:value});history.replaceState(null,'',lastRoute);renderRestaurants();announce($('viewRestaurants').querySelector('.venue-result-heading').innerText.replace(/\n/g,'，'));}
 if(action==='choose-meal'){updateFilters({meal:value});navigate('draw');}
 if(action==='generate-plan'){const result=generatePlan(state,filters,{start:planStart});if(!commit({type:'plan-set',slots:result.slots}))return;renderMine();savedToast(`计划已更新${result.empty?'，'+result.empty+'餐没有候选，已保留空位':''}${result.repeated?'；候选较少时允许重复':''}。`);}
 if(action==='plan-lock'){if(!commit({type:'plan-lock',key}))return;renderMine();}
 if(action==='plan-picker')openPicker(key);
 if(action==='picker-select'){const [date,meal]=pickerSlot.split(':');if(!commit({type:'plan-replace',date,meal,dishId:id}))return;$('pickerDialog').close();renderMine();savedToast('这一餐的计划已替换。');}
 if(action==='plan-reroll'){const [date,meal]=key.split(':'),old=state.plan[key],result=recommend({...filters,meal},state,{excludeIds:old?.dishId?[old.dishId]:[],now:new Date(date+'T12:00:00+08:00')});if(result.dishes[0]){if(!commit({type:'plan-replace',date,meal,dishId:result.dishes[0].id}))return;renderMine();}else toast('没有其他候选，原计划已保留。');}
 if(action==='plan-decide'){const item=state.plan[key];await decide(item.dishId,item.meal);}
 if(action==='create-folder'){const name=await confirm('新建收藏夹','给喜欢的餐品分个组。',{input:true,label:'创建'});if(name){if(!commit({type:'collection-create',name}))return;renderMine();}}
 if(action==='delete-folder'&&await confirm('删除这个收藏夹？','只删除分组，不取消里面的收藏。',{label:'删除收藏夹'})){if(!commit({type:'collection-delete',collectionId:activeFolder}))return;activeFolder='default';renderMine();}
 if(action==='folder-add'){if(!commit({type:'collection-add',collectionId:$('detailFolder').value,dishId:id}))return;savedToast('已加入收藏夹。');render();if($('detailDialog').open)showDetail(id,false);}
 if(action==='folder-remove'){if(!commit({type:'collection-remove',collectionId:activeFolder,dishId:id}))return;renderMine();}
 if(action==='delete-history'){const entry=state.history.find(e=>e.id===value);if(!commit({type:'delete-history',id:value}))return;renderMine();savedToast('已删除这条用餐记录。',()=>{if(commit({type:'restore-history',entry}))renderMine();});}
 if(action==='calendar-prev'||action==='calendar-next'){calendarMonth=shiftMonth(calendarMonth,action==='calendar-prev'?-1:1);renderMine();document.querySelector('[data-action="'+action+'"]')?.focus({preventScroll:true});}
 if(action==='calendar-today'){calendarMonth=dayKey().slice(0,7);selectedDate=dayKey();renderMine();}
 if(action==='calendar-day'){selectedDate=value;calendarMonth=value.slice(0,7);renderMine();document.querySelector('[data-action="calendar-day"][data-value="'+value+'"]')?.focus({preventScroll:true});announce(value+'，'+state.history.filter(e=>e.date===value).length+'条实际用餐记录');}
 if(action==='all-history'){selectedDate='';renderMine();}
 if(action==='save-preferences'){if(!commit({type:'preferences',values:{likedTastes:checked('likedTastes'),frequentRestaurants:checked('frequentRestaurants')}}))return;savedToast('偏好已保存，只影响排序。');}
 if(action==='export')download();if(action==='import')$('importFile').click();if(action==='share')await share(id);
 if(action==='clear-data'&&await confirm('清空这台设备的饭本？','将删除旧版与新版的收藏、偏好、计划和实际记录。清空后无法撤销。建议先导出备份。',{label:'清空饭本'})){try{if(!readOnly&&storage.getItem(STORAGE_KEY)!==stateStore.raw){reloadExternal();toast('写入冲突，清空未执行。');return;}storage.removeItem(STORAGE_KEY);storage.removeItem(PREVIOUS_KEY);storage.removeItem(V2_KEY);storage.removeItem(LEGACY_KEY);state=createState();stateStore.reset(state);profileDirty=false;profileDraft=null;raw=null;readOnly=false;lastWriteSession=false;warn('');filters={...state.preferences};resetSelection();history.replaceState(null,'',routeUrl('mine',filters,{tab:'settings'}));render();toast('本机饭本已清空。');}catch{warn('浏览器拒绝删除数据，清空未完成。');}}
 if(action==='install'){if(installPrompt){await installPrompt.prompt();installPrompt=null;}else toast('请在浏览器菜单中选择“添加到主屏幕”或“安装应用”。');}
 if(action==='check-update'){const registration=await navigator.serviceWorker?.getRegistration();if(registration){await registration.update();toast('已检查更新；有新版本时会提示刷新。');}else toast('当前环境暂不支持离线安装，可继续在线使用。');}
});
document.addEventListener('change',event=>{const e=event.target;if(e.closest('#profileForm'))rememberProfileDraft();if(e.id==='exploration'){if(!commit({type:'preferences',values:{exploration:e.value}}))return;if(busy){resetSelection();renderDraw();}announce('推荐偏好已更新');}if(e.id==='folderSelect'){activeFolder=e.value;renderMine();wireImages($('viewMine'));}if(e.id==='planStart'){planStart=weekStart(e.value||dayKey());renderMine();}if(e.id==='historyDate'){selectedDate=e.value;if(selectedDate)calendarMonth=selectedDate.slice(0,7);renderMine();}if(e.dataset.rating){if(commit({type:'rate',dishId:e.dataset.rating,rating:Number(e.value)}))savedToast(Number(e.value)?'评分已保存。':'评分已清除。');}});
$('searchToggle').addEventListener('click',()=>{const open=!document.body.classList.contains('search-open');document.body.classList.toggle('search-open',open);$('searchToggle').setAttribute('aria-expanded',String(open));if(open)$('searchInput').focus();});
document.addEventListener('input',event=>{if(event.target.closest('#profileForm'))rememberProfileDraft();});
$('searchInput').addEventListener('input',event=>updateFilters({query:event.target.value}));$('filterBtn').addEventListener('click',openFilters);
$('applyFilters').addEventListener('click',()=>{const values=draftFilters();$('filterDialog').close();updateFilters(values,{write:view!=='journey'});announce(view==='journey'?`找到 ${distinctMainCount(tableCandidates())} 道符合条件的主餐。`:$('filterSummary').firstElementChild.textContent);});
$('clearSearch').addEventListener('click',()=>{
 if(view==='draw'){document.body.classList.add('search-open');$('searchToggle').setAttribute('aria-expanded','true');}
 updateFilters({query:''});
 $('searchInput').focus();
});
$('filterFields').addEventListener('change',updateFilterPreview);
$('filterFields').addEventListener('input',event=>{if(event.target.id==='journeyFilterQuery')updateFilterPreview();});
$('resetFilters').addEventListener('click',()=>{$('filterDialog').querySelectorAll('input[type=checkbox]').forEach(e=>e.checked=false);const search=$('journeyFilterQuery');if(search)search.value='';updateFilterPreview();});
function alignControls(){
 const viewport=window.visualViewport;
 document.body.dataset.keyboardOpen=String(!!viewport&&innerHeight-viewport.height-viewport.offsetTop>130&&document.activeElement?.matches('input,textarea'));
 observeActions();
 updateCategoryOverflow();
}
window.addEventListener('resize',alignControls);
window.visualViewport?.addEventListener('resize',alignControls);
function updateCategoryOverflow(){
 const rail=$('viewMenu').querySelector('.category-chips');
 if(rail){
  const overflow=rail.scrollWidth>rail.clientWidth+2;
  rail.dataset.overflow=String(overflow);
  if(overflow)rail.setAttribute('aria-describedby','categoryScrollHint');
  else rail.removeAttribute('aria-describedby');
 }
}
$('undoBtn').addEventListener('click',()=>{const action=undoAction;undoAction=null;$('toast').hidden=true;action?.();});
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>{const old=dialogFocus.get(d.id),replacement=old?.dataset?.id?[...document.querySelectorAll('button[data-id]')].find(b=>b.dataset.id===old.dataset.id&&b.dataset.action===old.dataset.action&&!b.closest('dialog')):null;const target=old?.isConnected&&old.getClientRects().length?old:replacement??$('main');if(!document.querySelector('dialog[open]')||target.closest('dialog[open]'))target.focus({preventScroll:true});observeActions();offlineGate?.resume();}));
$('importFile').addEventListener('change',async event=>{
 const file=event.target.files[0];if(!file)return;
 try{
  if(file.size>2_000_000)throw Error('请选择小于2MB的JSON备份');
  const incoming=parseImport(await file.text());
  const choice=await confirm('导入预览',incoming.summary+'。选择合并或替换；取消不会修改当前饭本。',{label:'导入饭本',importChoices:true,allowProfile:incoming.hasProfile});
  if(!choice)return;const {mode,includeProfile}=choice;
  if((mode==='replace'||readOnly)&&!await confirm('确认替换当前饭本？','这会覆盖当前新版饭本，请确认已经备份。原v1/v2数据会保留。',{label:'确认替换'}))return;
  const next=prepareImportedBook(state,incoming.state,{mode:mode==='merge'&&!readOnly?'merge':'replace',includeProfile});
  if(persist(next,{recover:readOnly})){filters={...state.preferences};resetSelection();render();savedToast('饭本已导入。');}
 }catch(error){toast(error instanceof SyntaxError?'JSON格式无效，未修改现有饭本。':error.message);}
 finally{event.target.value='';}
});
window.addEventListener('hashchange',()=>{document.querySelectorAll('dialog[open]').forEach(dialog=>dialog.close('cancel'));scrollPositions.set(lastRoute,scrollY);lastRoute=location.hash;const previousView=view;tableDraft=null;route=readRoute(location.hash,filters);view=route.view;tab=route.tab;venueArea=route.venueArea;menuAllMeals=route.menuAllMeals;menuMainOnly=route.menuMainOnly;const changed=JSON.stringify(route.filters)!==JSON.stringify(filters);filters={...filters,...route.filters};if(route.legacyRestaurantFilters?.length)warn('菜品不再绑定餐厅，旧链接的餐厅条件已移出；请到餐厅页查看位置资料。');if(changed||busy)resetSelection();else if(previousView!==view){stopTableMotion();unwatchImage?.();unwatchImage=null;}render();if(previousView!=='journey'||view!=='journey'){$('main').focus({preventScroll:true});window.scrollTo({top:scrollPositions.get(location.hash)??0,behavior:'instant'});}if(route.dishId)showDetail(route.dishId);});
window.addEventListener('storage',event=>{if(event.key!==STORAGE_KEY&&event.key!==null)return;if(document.querySelector('dialog[open]')||profileDirty){warn(profileDirty?'另一个页面更新了饭本，当前填写保留。请先载入最新记录再保存身体资料。':'另一个页面更新了饭本，关闭当前面板后将载入最新记录。');pendingExternal=true;if(profileDirty){const b=document.querySelector('[data-action="reload-profile"]');if(b)b.hidden=false;}}else{if(reloadExternal())toast('饭本已同步此浏览器的另一个页面。');}});let pendingExternal=false;
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('close',()=>{if(pendingExternal&&!profileDirty&&!document.querySelector('dialog[open]')){pendingExternal=false;reloadExternal();}}));
function syncDay(){if(day===dayKey())return;day=dayKey();tableDraft=null;journeyDrafts.clear();if($('voteDialog').open)$('voteDialog').close();state=normalizeState(state);stateStore.replaceMemory(state);filters=readRoute(location.hash,{...state.preferences}).filters;resetSelection();renderDate();loadWeather($('weatherLine'));render();}
$('voteDialog').addEventListener('close',()=>{if(!$('voteDialog').open){voteRound=null;voteSaving=false;}});
function renderDate(){$('dateText').textContent=new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',weekday:'short',timeZone:'Asia/Shanghai'}).format(new Date());}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncDay();offlineGate?.resume();}});window.addEventListener('pageshow',syncDay);setInterval(syncDay,60000);motion.addEventListener('change',()=>{if(busy){resetSelection();render();}});
let installPrompt;window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
async function offline(){
 if(!('serviceWorker'in navigator))return;let hadController=!!navigator.serviceWorker.controller;
 try{const r=await navigator.serviceWorker.register('./sw.js');let requested=false;
 const offer=()=>{$('updateNotice').hidden=false;$('reloadApp').onclick=()=>{if(document.querySelector('dialog[open]')){toast('关闭当前面板后再刷新，未保存内容将保留在当前页面。');return;}requested=true;if(r.waiting)r.waiting.postMessage({type:'ACTIVATE'});else offlineGate?.request();};};
 offlineGate=createUpdateGate({canRefresh:()=>document.visibilityState==='visible'&&!profileDirty&&!document.querySelector('dialog[open]'),refresh:()=>location.reload(),offer});
 if(r.waiting)offer();r.addEventListener('updatefound',()=>r.installing?.addEventListener('statechange',()=>{if(r.waiting&&navigator.serviceWorker.controller)offer();}));
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!hadController){hadController=true;return;}offlineGate.activated();if(requested)offlineGate.request();});
 }catch{}
}

warn([loaded.warning,route.legacyRestaurantFilters?.length?'旧链接的餐厅条件已移出菜品筛选：'+route.legacyRestaurantFilters.join('、')+'。餐厅资料可在餐厅页查看。':''].filter(Boolean).join(' '));renderDate();render();loadWeather($('weatherLine'));offline();if(route.dishId)showDetail(route.dishId);

document.addEventListener('keydown',event=>{const button=event.target.closest('[role="tab"]');if(!button||!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;event.preventDefault();const tabs=[...document.querySelectorAll('[role="tab"]')],index=tabs.indexOf(button),next=event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs[(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length],key=next.dataset.tab;next.click();setTimeout(()=>document.querySelector('[data-tab="'+key+'"]')?.focus(),50);});
