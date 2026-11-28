import {escapeText as esc,icon,imageMarkup} from './assets.js';
import {suggestedTastes,inspirationSummary} from './inspiration-model.js';
import {mealNames,dayKey} from './menu-query.js';
import {recipeSummary} from './nutrition-view.js';

// There is one result throughout the UI; no hidden multi-draw mode or candidates.
export function drawMarkup({dish:d,available,total,groupCount,filters,state,busy,reasons,phase='idle',imageSource}){
 const decision=d&&state.decisions[dayKey()+':'+filters.meal],same=!!d&&decision?.dishId===d.id;
 const idleLabel=available===1?'调整条件':d?'换个灵感':'选一餐';
 const drawText=busy?'正在挑选…':idleLabel;
 const meal=mealNames[filters.meal];
 const key=dayKey()+':'+filters.meal;
 const primary=same
  ? decision.eatenAt
    ? '<span class="decision-status">已记入用餐记录</span>'
    : `<button class="button ticket-button" data-action="eaten" data-key="${key}">${icon('check')}我吃过了</button>`
  : d?`<button class="button ticket-button" data-action="decide" data-id="${d.id}" ${busy?'disabled':''}>${icon('check')}${decision?'替换本餐':'就吃这个'}</button>`
  : filters.query
    ? '<button class="button secondary" data-action="edit-search">修改关键词</button>'
    : '<button class="button secondary" data-action="clear-filters">清除筛选</button>';
 const secondary=(floating=false)=>`<button ${floating?'':'id="drawBtn"'} data-action="draw" class="button secondary" ${!available?'disabled':''} aria-disabled="${busy}" data-idle-label="${idleLabel}">${icon('shuffle')}${drawText}</button>`;
 const actions=`<div class="main-actions" id="mainActions"><span class="draw-primary-slot">${primary}</span>${secondary()}</div>`;
 const html=`<div class="mode-bar"><label class="mode-label"><span>选餐偏好</span><select id="exploration" aria-label="推荐偏好"><option value="steady" ${state.preferences.exploration==='steady'?'selected':''}>稳妥一点</option><option value="new" ${state.preferences.exploration==='new'?'selected':''}>尝点新的</option></select></label></div>
 <div class="hero" data-long-name="${(d?.name.length??0)>10}" data-draw-phase="${phase}" aria-busy="${busy}">
  <div class="food-stage" data-scene-meal="${filters.meal}">
   <span class="window-light" aria-hidden="true"></span><span class="scene-stamp">${icon('bowl')}${mealNames[filters.meal]}饭票</span>
   <div class="table-mat" aria-hidden="true"></div><div class="food-contact-shadow" aria-hidden="true"></div>
   <div class="dish-on-table" data-dish="${d?.id??''}" data-source="${esc(imageSource===undefined?d?.image??'':imageSource??'')}">${d&&imageSource!==null?imageMarkup({...d,image:imageSource??d.image,thumbnail:null},{lazy:false}):`<div class="empty-plate">${icon('bowl')}<span>${d?'餐图暂未加载':'暂无符合条件的菜品'}</span></div>`}</div>
   <div class="reveal-ticket" aria-hidden="true">
    <div class="ticket-face">
     <div class="ticket-printline"><span>郑大吃什么</span><span data-ticket-meal>${meal}</span></div>
     <strong class="ticket-title">校园饭票 ${icon('bowl')}</strong><span class="ticket-perf"></span><span class="ticket-sheen"></span>
    </div>
    <div class="ticket-face ticket-face--back">
     <div class="ticket-printline"><span>郑州大学 · 校园选餐</span><span data-ticket-meal>${meal}</span></div>
     <strong class="ticket-title">今日饭票 ${icon('bowl')}</strong><span class="ticket-perf"></span><span class="ticket-sheen"></span>
    </div>
    <span class="ticket-thickness"></span>
    <span class="ticket-emitter ticket-emitter--left"></span><span class="ticket-emitter ticket-emitter--right"></span>
   </div><canvas class="ticket-particles" aria-hidden="true" hidden></canvas><span class="scene-caption">餐品示意</span>
  </div>
  <div class="story">
   <h2 id="resultName">${d?esc(d.name):'暂时没有合适的一餐'}</h2><p class="intro" id="resultIntro">${d?esc(inspirationSummary(d)):(filters.query?'试试更短的关键词，或减少筛选。':'试试减少筛选，或恢复今天跳过的餐品。')}</p>
   ${actions}
   <div id="resultExtras">${available===1?'<p class="draw-scope-note">当前条件只有一道可选主餐，调整条件可看到更多。</p>':''}
   ${same&&!decision.eatenAt?`<div class="decision-hint">本餐已决定<button class="text-button" data-action="cancel-decision" data-key="${key}">取消决定</button></div>`:''}
   ${d?`<div class="tags"><span class="tag category-tag">${esc(d.category)}</span>${suggestedTastes(d).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><p class="recommend-note">${icon('check')}${esc((reasons[d.id]??['给今天一个新的选餐灵感'])[0])}</p><div class="result-toolbar"><button class="text-button favorite-button" aria-pressed="${state.favorites.includes(d.id)}" data-action="favorite" data-id="${d.id}">${icon('heart')}${state.favorites.includes(d.id)?'已收藏':'先收藏'}</button><button class="text-button" data-action="exclude" data-id="${d.id}">今天跳过</button><button class="text-button" data-action="detail" data-id="${d.id}">菜品详情</button></div>`:''}
   <p class="under-actions">餐品示意，供应未核对。决定后，吃过再记一笔。</p>${d?recipeSummary(d,state):''}</div>
  </div>
 </div>
 <div class="draw-bottom"><div><strong>${groupCount}</strong><span>种不同菜名，慢慢挑喜欢的</span></div><a href="#/menu?scope=all">逛完整菜单 ${icon('arrow')}</a><span class="small muted">${total}份灵感 · 每条独立示意图</span></div>`;
 return {html,floating:d?`<span class="draw-primary-slot">${primary}</span>${secondary(true)}`:''};
}
