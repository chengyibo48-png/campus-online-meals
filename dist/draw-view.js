import {escapeText as esc,icon,imageMarkup} from './assets.js';
import {suggestedTastes,inspirationSummary} from './inspiration-model.js';
import {mealNames,dayKey} from './menu-query.js';
import {recipeSummary} from './nutrition-view.js';
import {compareButton,mealTrail} from './decision-view.js';
import {tableInstrument,tableTasteControls} from './meal-table.js';

// There is one result throughout the UI; no hidden multi-draw mode or candidates.
export function drawMarkup({dish:d,available,total,groupCount,filters,state,busy,reasons,phase='idle',imageSource}){
 const decision=state.decisions[dayKey()+':'+filters.meal],same=!!d&&decision?.dishId===d.id;
 const basis=d&&(same?['这道是你已经保存的本餐决定']:reasons[d.id]??['符合当前餐次与筛选']);
 const idleLabel=available===1?'调整条件':d?'换一餐':'选一餐';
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
 const html=`<div class="hero meal-table canteen-hero" data-window="closed" data-scene-meal="${filters.meal}" data-long-name="${(d?.name.length??0)>10}" data-draw-phase="${phase}" aria-busy="${busy}">
  <div class="food-stage window-stage" data-renderer="flat" data-scene-meal="${filters.meal}">
   <div class="window-fallback" aria-hidden="true"><div class="window-fallback-structure"><i class="flat-awning"></i><i class="flat-light"></i><i class="flat-door"></i><i class="flat-rivet one"></i><i class="flat-rivet two"></i><i class="flat-rivet three"></i><i class="flat-rivet four"></i></div></div>
   <div id="canteenCanvas" class="window-canvas" aria-hidden="true"></div>
   <span class="window-plaque" aria-hidden="true">郑大选餐窗口</span>
   <span class="window-light" aria-hidden="true"></span><span class="scene-stamp">${icon('bowl')}${meal}饭票</span>
   <span class="window-printer-slot" aria-hidden="true"></span><span class="ticket-heat" aria-hidden="true"></span>
   <div class="scene-shutter" aria-hidden="true"></div>
   <div class="table-mat" aria-hidden="true"></div><div class="food-contact-shadow" aria-hidden="true"></div>
   <button type="button" class="dish-on-table window-dish-button" data-action="detail" data-id="${d?.id??''}" aria-label="查看${esc(d?.name??'')}餐品示意" ${!d||busy?'disabled':''} data-dish="${d?.id??''}" data-source="${esc(imageSource===undefined?d?.image??'':imageSource??'')}">${d&&imageSource!==null?imageMarkup({...d,image:imageSource??d.image,thumbnail:imageSource&&imageSource===d.thumbnail?null:d.thumbnail},{lazy:false}):`<span class="empty-plate">${icon('bowl')}<span>${d?'餐图暂未加载':'暂无符合条件的菜品'}</span></span>`}</button>
   <div class="reveal-ticket" aria-hidden="true">
    <div class="ticket-face">
     <div class="ticket-printline"><span>郑大吃什么</span><span data-ticket-meal>${meal}</span></div>
     <strong class="ticket-title">校园饭票 ${icon('bowl')}</strong><span class="ticket-dish-ink" data-ticket-food></span><span class="ticket-perf"></span><span class="ticket-sheen"></span>
    </div>
    <div class="ticket-face ticket-face--back">
     <div class="ticket-printline"><span>郑州大学 · 校园选餐</span><span data-ticket-meal>${meal}</span></div>
     <strong class="ticket-title">今日饭票 ${icon('bowl')}</strong><span class="ticket-perf"></span><span class="ticket-sheen"></span>
    </div>
    <span class="ticket-thickness"></span>
    <span class="ticket-emitter ticket-emitter--left"></span><span class="ticket-emitter ticket-emitter--right"></span>
   </div><canvas class="ticket-particles" aria-hidden="true" hidden></canvas><button type="button" class="scene-caption" data-action="detail" data-id="${d?.id??''}" ${!d||busy?'disabled':''}>餐品示意 ${icon('arrow')}</button>
   <button type="button" id="windowHandle" class="window-handle" aria-label="开窗选餐" aria-controls="windowLive" aria-expanded="false"><span>${icon('bowl')} 开窗选餐</span><small>拉一下或点击</small></button>
   <button type="button" id="windowClose" class="window-close" aria-label="收起取餐窗口">${icon('close')}</button>
  </div>
  <div class="story table-story">
   <div class="table-story-top"><span id="tableMealLabel">${meal}推荐</span><label class="mode-label"><span class="sr-only">选餐偏好</span><select id="exploration" aria-label="推荐偏好"><option value="steady" ${state.preferences.exploration==='steady'?'selected':''}>稳妥一点</option><option value="new" ${state.preferences.exploration==='new'?'selected':''}>尝点新的</option></select></label></div>
   <div class="window-invite"><h2>选一餐，<br>趁热吃。</h2><p>拉开窗口看看，或者先夹一张口味签。</p></div>
   <div id="windowLive" class="window-live" inert>
   <h2 id="resultName" tabindex="-1">${d?esc(d.name):'暂时没有合适的一餐'}</h2><p class="intro" id="resultIntro">${d?esc(inspirationSummary(d)):(filters.query?'试试更短的关键词，或减少筛选。':'试试减少筛选，或恢复今天跳过的餐品。')}</p>
   ${actions}<div id="windowCompare" class="window-compare" aria-label="对照与轮投"></div></div>
   ${tableTasteControls()}
   ${tableInstrument()}
   <div id="windowReceipt" class="window-only"><div class="table-receipt" data-saved="${!!decision}">${icon('book')}<span>${decision?esc(decision.snapshot.name)+' · '+(decision.eatenAt?'已记入饭本':'已决定'):'今日饭本等你开饭'}</span></div></div>
  </div>
 </div>
 <section class="window-desk-notes" aria-label="用餐记录与菜品信息">
   <div id="resultExtras">${mealTrail(decision,!!d)}${available===1?'<p class="draw-scope-note">当前条件只有一道可选主餐，调整条件可看到更多。</p>':''}
   ${same&&!decision.eatenAt?`<div class="decision-hint">本餐已决定<button class="text-button" data-action="cancel-decision" data-key="${key}">取消决定</button></div>`:''}
   ${d?`<div class="tags"><span class="tag category-tag">${esc(d.category)}</span>${suggestedTastes(d).map(t=>`<span class="tag">${esc(t)}</span>`).join('')}</div><details id="recommendBasis" class="recommend-basis"><summary>为什么推荐这道</summary><ul><li>同名合并后，${meal}有 ${available} 种符合条件的主餐</li>${basis.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul><button class="text-button" data-action="open-filters">查看筛选条件</button></details><div class="result-toolbar"><button class="text-button favorite-button" aria-pressed="${state.favorites.includes(d.id)}" data-action="favorite" data-id="${d.id}">${icon('heart')}${state.favorites.includes(d.id)?'已收藏':'收藏'}</button><button class="text-button" data-action="exclude" data-id="${d.id}">今天跳过</button><button class="text-button" data-action="detail" data-id="${d.id}">菜品详情</button>${compareButton(d)}</div>`:''}
   </div>
 </section>
 <div class="table-bench"><section id="tableRecent" class="table-recent" aria-label="最近推荐" hidden></section></div>
 <div id="tableRecipe">${d?recipeSummary(d,state):''}</div>
 <div class="draw-bottom"><div><strong>${groupCount}</strong><span>种不同菜名，慢慢挑喜欢的</span></div><a href="#/menu?scope=all">逛完整菜单 ${icon('arrow')}</a><span class="small muted">${total}份灵感 · 每条独立示意图</span></div>`;
 return {html,floating:d?`<span class="draw-primary-slot">${primary}</span>${secondary(true)}`:''};
}
