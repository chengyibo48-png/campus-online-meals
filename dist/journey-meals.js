import {canonical, dayKey, mealNames, recommend} from './meal-engine.js';
import {escapeText as esc, icon, imageMarkup} from './assets.js';

export function journeyDraftKey(filters, date = dayKey()) {
  return JSON.stringify([date, filters.meal, [...new Set(filters.tastes??[])].sort(), [...new Set(filters.categories??[])].sort(), (filters.query??'').trim(), Boolean(filters.favoritesOnly)]);
}

export function validJourneyDraft(ids, eligible) {
  const records = new Map(eligible.map(dish => [dish.id, dish]));
  return ids.map(id => records.get(id)).filter(Boolean);
}

export function recommendJourneyGroup(filters, state, previous = [], options = {}) {
  const lead = recommend(filters, state, {...options, count:3, excludeIds:previous});
  if (!previous.length || lead.dishes.length === 3) return lead;
  const rest = recommend(filters, state, {...options, count:3-lead.dishes.length, excludeIds:lead.dishes.map(dish => dish.id)});
  return {dishes:[...lead.dishes,...rest.dishes], reasons:{...lead.reasons,...rest.reasons}, repeated:rest.dishes.length>0};
}

export const distinctMainCount = dishes => new Set(dishes.map(canonical)).size;

export function journeyTrayMarkup(dishes,decision){
  return dishes.slice(0,3).map((dish,i)=>`<button type="button" class="journey-tray-card" data-j-tray-slot="${i}" data-action="detail" data-id="${esc(dish.id)}" tabindex="-1" aria-label="查看${esc(dish.name)}详情" data-chosen="${decision?.dishId===dish.id}" hidden><span class="journey-tray-image">${imageMarkup(dish,{lazy:false})}</span><strong>${esc(dish.name)}</strong></button>`).join('');
}

export function journeyTicketState(decision, draft) {
  if (decision?.eatenAt) return {id:'eaten', label:'已用餐'};
  if (decision) return {id:'decided', label:'已决定'};
  return draft.length ? {id:'review', label:'待确认'} : {id:'empty', label:'待选'};
}

export function journeyMealsMarkup({meal, counts, draft, issue, decision, key, compared, activeFilters, canRestore, plateHref}) {
  const status = journeyTicketState(decision,draft);
  const meals = Object.entries(mealNames).map(([id,label]) => `<button type="button" data-action="journey-meal" data-value="${id}" aria-pressed="${id===meal}">${label}<span>${counts[id]} 道</span></button>`).join('');
  const pills = activeFilters.map(value=>`<span>${esc(value)}</span>`).join('');
  const ticket = `<div class="journey-inline-ticket" data-ticket-state="${status.id}"><span class="journey-inline-stamp">${status.label}</span><div><strong>${mealNames[meal]}饭票</strong><span>${decision?esc(decision.snapshot.name):draft.length?'从候选里定一道':'确认后会出现在这里'}</span></div>${decision&&!decision.eatenAt?`<button type="button" data-action="eaten" data-key="${esc(key)}">我吃过了</button>`:''}<a href="${esc(plateHref)}" data-action="journey-open-plate" aria-label="查看${mealNames[meal]}饭票">看饭票</a></div>`;
  const cards = draft.map(dish => {
    const picked = decision?.dishId===dish.id;
    return `<article class="journey-candidate" data-dish="${esc(dish.id)}"><div class="journey-candidate-photo">${imageMarkup(dish)}</div><div class="journey-candidate-main"><p>${esc(dish.category)}</p><h3><button type="button" data-action="detail" data-id="${esc(dish.id)}">${esc(dish.name)}</button></h3><div class="journey-candidate-tools"><button type="button" data-action="detail" data-id="${esc(dish.id)}" data-mode="more" aria-label="查看${esc(dish.name)}详情">详情</button><button type="button" data-action="compare-toggle" data-id="${esc(dish.id)}" aria-pressed="${compared.includes(dish.id)}">${compared.includes(dish.id)?'已加入对照':'加入对照'}</button></div></div><button type="button" class="journey-pick" data-action="journey-decide" data-id="${esc(dish.id)}" aria-label="${decision&&!picked?'换成':'就吃'}${esc(dish.name)}" ${picked?'disabled':''}>${picked?'这一餐已选':decision?'换成这道':'就吃这个'} ${icon('check')}</button></article>`;
  }).join('');
  const zero = counts[meal]===0;
  return `<div class="journey-meal-head"><h2>选${mealNames[meal]}</h2><span>${counts[meal]} 道符合条件的主餐</span></div><div class="journey-meals" role="group" aria-label="选餐餐次">${meals}</div>
    ${pills?`<div class="journey-active-filters" aria-label="当前筛选">${pills}</div>`:''}<div class="journey-meal-actions"><button type="button" class="journey-primary" data-action="journey-recommend" ${zero?'disabled':''}>${icon(draft.length?'shuffle':'bowl')}${draft.length?'换一组':'推荐一餐'}</button><button type="button" data-action="open-filters">${icon('filter')}筛选</button><button type="button" data-action="journey-compare">对照${compared.length?` <span>${compared.length}/2</span>`:''}</button></div>
    ${zero?`<div class="journey-zero"><p>当前条件没有适合${mealNames[meal]}的主餐。</p><button type="button" data-action="open-filters" data-mode="empty">调整筛选</button>${pills?'<button type="button" data-action="journey-clear">清除本次筛选</button>':''}${canRestore?'<button type="button" data-action="restore-all">恢复今天跳过的菜</button>':''}</div>`:''}
    ${issue?`<p class="journey-result-note">${esc(issue)}</p>`:''}${cards?`<div class="journey-candidates" aria-label="这餐的推荐">${cards}</div>`:''}${ticket}`;
}
