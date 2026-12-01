import {escapeText as esc, icon, imageMarkup} from './assets.js';
import {mealNames} from './menu-query.js';

export const quickTastes = ['清淡', '咸香', '香辣'];

export function tableTasteControls() {
  return `<div class="table-quick" role="group" aria-label="快捷口味">
    <div class="table-tastes">${quickTastes.map(taste=>`<button type="button" data-drag-taste data-action="table-filter" data-key="tastes" data-value="${taste}" aria-pressed="false">${taste}</button>`).join('')}</div>
    <div class="taste-dock" data-taste-dock role="group" aria-label="口味夹轨"><span class="taste-dock-prompt">夹轨 · 点或拖入口味签</span><span id="pinnedTastes" class="pinned-tastes"></span></div>
  </div>`;
}

export function tableInstrument() {
  return `<section id="tableInstrument" class="table-instrument" aria-labelledby="tableInstrumentTitle">
    <div class="table-controls">
      <div><h3 id="tableInstrumentTitle" tabindex="-1">候选主餐分布</h3><button type="button" class="text-button table-more" data-action="open-filters">更多条件 ${icon('filter')}</button></div>
      <div class="table-filter-actions"><button type="button" class="text-button" data-action="table-reset" hidden>撤回修改</button><button type="button" class="button table-apply" data-action="table-apply" disabled>应用条件</button></div>
    </div>
    <div class="table-meter" role="group" aria-label="主餐候选对比">
      <div><span>当前条件</span><strong data-table-count="before">—</strong><span class="table-measure"><i data-table-meter="before"></i></span></div>
      <div><span>待应用条件</span><strong data-table-count="after">—</strong><span class="table-measure"><i data-table-meter="after"></i></span></div>
      <p id="tableDelta" role="status"></p>
    </div>
    <div id="tableCategories" class="table-categories" role="group" aria-label="按类别筛选候选主餐"></div>
  </section>`;
}

export function categoryDistribution(items, selected) {
  const byCategory = new Map();
  for (const dish of items) byCategory.set(dish.category, (byCategory.get(dish.category) ?? 0) + 1);
  const leading = [...byCategory].sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0], 'zh-CN'));
  return [...new Set([...selected, ...leading.map(([category])=>category)])]
    .slice(0,5).map(category=>[category, byCategory.get(category) ?? 0]);
}

export function recentMarkup(entries, currentId, available, lookup) {
  return `<h3>最近推荐</h3><div class="table-recent-list">${entries.map(entry=>{
    const dish=lookup.get(entry.id), eligible=available.has(entry.id), current=entry.id===currentId;
    return `<button data-action="${eligible?'table-recall':'detail'}" data-id="${esc(dish.id)}" ${current?'aria-current="true"':''}
      aria-label="${eligible?'回到推荐':'查看详情'}：${esc(dish.name)}"><span class="recent-photo">${imageMarkup({...dish,image:dish.thumbnail??dish.image,thumbnail:null})}</span><span><strong>${esc(dish.name)}</strong><small>${current?'正在桌上':eligible?mealNames[entry.meal]:'查看详情'}</small></span></button>`;
  }).join('')}</div>`;
}

export function beginVote(size, ids, meal, day) {
  if (!Number.isInteger(size) || size<2 || size>6 || ids.length!==2 || ids[0]===ids[1]) return null;
  return {size, ids:[...ids], meal, day, ballots:[], phase:'choosing'};
}

export function recordVote(round, id) {
  if (round.phase!=='choosing' || round.ballots.length>=round.size || !round.ids.includes(id)) return round;
  const ballots=[...round.ballots,id];
  return {...round, ballots, phase:ballots.length===round.size?'result':'handoff'};
}

export function voteFrontRunners(round) {
  if (round.phase!=='result') return [];
  const first=round.ballots.filter(id=>id===round.ids[0]).length;
  const difference=first-(round.ballots.length-first);
  return difference===0?round.ids:[round.ids[difference>0?0:1]];
}

export function voteMarkup(round, dishes, meal, saving, dropBallot=false) {
  const box=(ballots=[])=>`<div class="vote-machine" aria-hidden="true"><div class="vote-machine-shadow"></div><div class="vote-box-body"><div class="vote-box-top"></div><div class="vote-box-slot"></div><span>饭搭子票箱</span><b>${ballots.length}</b>${dropBallot?'<i class="vote-ballot-slip">饭票</i>':''}</div></div>`;
  if (!round) return `<div class="vote-setup"><p>把这台设备轮流交给饭搭子，每人选一次。</p>
    ${box()}
    <div class="vote-setup-dishes">${dishes.map(d=>`<strong>${esc(d.name)}</strong>`).join('')}</div>
    <label for="voteSize">几个人一起选？</label><select id="voteSize">${[2,3,4,5,6].map(n=>`<option value="${n}" ${n===3?'selected':''}>${n} 人</option>`).join('')}</select>
    <button class="button primary" data-action="vote-begin">开始轮投</button></div>`;
  const count=round.ballots.length, leaders=voteFrontRunners(round);
  const result=leaders.length>0;
  const headline=result?(leaders.length===2?'平票，由发起人选定':`${dishes.find(d=>d.id===leaders[0]).name}胜出`)
    :round.phase==='handoff'?`已收第 ${count} 票`:`请第 ${count+1} 位选一餐`;
  return `<div class="vote-board">${result?'<span class="vote-result-tag">投票结果</span>':''}
    <p id="voteCurrent" class="vote-current" tabindex="-1">${esc(headline)}</p><p class="vote-progress">${mealNames[meal]} · 已投 ${count} / ${round.size} 人</p>
    ${box(round.ballots)}
    <div class="vote-options">${dishes.map((dish,i)=>{
      const votes=round.ballots.filter(id=>id===dish.id).length, percent=count?Math.round(votes*100/count):0;
      return `<section class="vote-option" data-leader="${leaders.includes(dish.id)}">
        <div class="vote-photo">${imageMarkup({...dish,image:dish.thumbnail??dish.image,thumbnail:null},{lazy:false})}</div>
        <h3>${esc(dish.name)}</h3><p>${votes} 票 <span>${percent}%</span></p>
        <div class="vote-meter" aria-hidden="true" data-side="${i}"><span style="--share:${percent}%"></span></div>
        ${round.phase==='choosing'?`<button class="button secondary" data-action="vote-record" data-id="${esc(dish.id)}" aria-label="投给${esc(dish.name)}">投这道</button>`:''}
        ${leaders.includes(dish.id)?`<button class="button primary" data-action="vote-save" data-id="${esc(dish.id)}" aria-label="就吃${esc(dish.name)}" ${saving?'disabled':''}>就吃这个</button>`:''}
      </section>`;
    }).join('')}</div>
    ${round.phase==='handoff'?'<button class="button primary vote-next" data-action="vote-next">交给下一位</button>':''}</div>`;
}
