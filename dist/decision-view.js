import {escapeText as esc, icon, imageMarkup} from './assets.js';
import {mealNames} from './menu-query.js';
import {roles, suggestedMeals, suggestedTastes} from './inspiration-model.js';
import {estimateEnergy} from './nutrition.js';

export function compareButton(dish) {
  return `<button class="text-button compare-toggle" data-action="compare-toggle" data-id="${esc(dish.id)}" aria-label="加入对照：${esc(dish.name)}" aria-pressed="false">加入对照</button>`;
}

export function compareTray(dishes, view) {
  const [first, second] = dishes;
  if (!first) return '';
  return `<div class="compare-tray-inner">
    <div class="compare-slots">
      ${[first, second].map(dish => dish
        ? `<button class="compare-chip" data-action="compare-toggle" data-id="${esc(dish.id)}" aria-label="移出对照：${esc(dish.name)}"><span>${esc(dish.name)}</span>${icon('close')}</button>`
        : '<span class="compare-slot-empty">再选一道</span>').join('')}
    </div>
    ${second ? '<button class="button primary" data-action="compare-open">查看对照</button>' : view === 'draw' ? '<button class="text-button" data-action="compare-menu">去菜单选</button>' : ''}
  </div>`;
}

function compareValue(dish, key) {
  if (key === 'flavors') return suggestedTastes(dish).join('、') || '暂无口味标注';
  if (key === 'meals') return suggestedMeals(dish).map(meal => mealNames[meal]).join('、') || '暂无餐次建议';
  if (key === 'role') return roles[dish.inspiration.mealRole];
  return dish.recipePreview?.portion ?? dish.referenceRecipe?.portion ?? '暂无参考份量';
}

export function comparisonMarkup(dishes, {canVote=false}={}) {
  const ranges = dishes.map(dish => dish.previewEnergy ?? estimateEnergy(dish.referenceRecipe));
  const max = Math.max(100, Math.ceil(Math.max(...ranges.map(value => value?.high ?? 0)) / 100) * 100);
  const fields = [['role', '餐品类型'], ['flavors', '口味'], ['meals', '建议餐次'], ['portion', '参考份量']];
  const rangeDiffers=ranges[0]?.low!==ranges[1]?.low||ranges[0]?.high!==ranges[1]?.high;
  return `<div class="compare-tools">
    <div class="compare-view-options" role="group" aria-label="对照项目"><button data-action="compare-mode" data-value="all" aria-pressed="true">全部项目</button><button data-action="compare-mode" data-value="differences" aria-pressed="false">只看差异</button></div>
    ${canVote?'<button class="button primary" data-action="vote-open">发起轮投</button>':'<p class="small muted">选择两道适合本餐的不同主餐，即可发起轮投。</p>'}</div>
  <div class="compare-table-wrap"><table class="compare-table">
    <thead><tr><th scope="col" class="compare-side-label"><span class="sr-only">对照项目</span></th>${dishes.map(dish => `<th scope="col"><button type="button" class="compare-photo dish-image-button" data-action="compare-detail" data-id="${esc(dish.id)}" aria-label="查看${esc(dish.name)}餐品示意">${imageMarkup(dish)}</button><span>${esc(dish.name)}</span><button class="text-button" data-action="compare-detail" data-id="${esc(dish.id)}">看菜品详情<span class="sr-only">：${esc(dish.name)}</span></button></th>`).join('')}</tr></thead>
    <tbody>${fields.map(([key,label]) => {
      const values = dishes.map(dish => compareValue(dish, key));
      return `<tr data-different="${values[0] !== values[1]}"><th scope="row">${label}</th>${values.map(value => `<td>${esc(value)}</td>`).join('')}</tr>`;
    }).join('')}</tbody>
  </table></div>
  <p id="compareNoDifferences" hidden>两道菜的这些参考项目相同。</p>
  <section class="compare-energy" data-different="${rangeDiffers}" aria-labelledby="compareEnergy">
    <h3 id="compareEnergy">每参考份能量</h3>
    ${ranges.some(Boolean) ? `<div class="compare-scale" aria-hidden="true"><span>0</span><span>${max} 千卡</span></div>` : ''}
    ${dishes.map((dish,index) => {
      const value = ranges[index];
      return `<div class="compare-energy-row"><div><strong>${esc(dish.name)}</strong><span>${value ? `${value.low}–${value.high} 千卡` : '暂无可靠估算'}</span></div>${value ? `<div class="measure-track" aria-hidden="true"><span class="energy-interval" style="--start:${100 * value.low / max}%;--end:${100 * value.high / max}%"></span></div>` : ''}</div>`;
    }).join('')}
    <p class="small muted">按各菜品的参考配方和份量估算。实际用油、酱料与份量以窗口为准。</p>
  </section>`;
}

export function mealTrail(decision, hasCandidate) {
  const step = decision?.eatenAt ? 2 : decision ? 1 : 0;
  const steps = ['选餐', '已决定', '已记入饭本'];
  return `<ol class="meal-trail" aria-label="本餐进度">
    ${steps.map((label, index) => `<li ${index === step ? 'aria-current="step"' : ''} data-stage="${index < step ? 'past' : index === step ? 'current' : 'next'}"><span>${index < step || step === 2 ? icon('check') : ''}</span>${index === 0 && !hasCandidate && !decision ? '等待候选' : label}</li>`).join('')}
  </ol>`;
}

export function weekOverview(days, plan, today) {
  const meals = Object.keys(mealNames);
  const slots = days.flatMap(date => meals.map(meal => plan[date + ':' + meal]));
  const filled = slots.filter(slot => slot?.dishId).length;
  const locked = slots.filter(slot => slot?.locked).length;
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `<section class="week-overview" aria-label="一周餐次概览">
    <p><strong>已安排 ${filled} / ${slots.length} 餐</strong> <span>已锁定 ${locked} 餐</span></p>
    <div class="week-overview-grid">${days.map(date => {
      const day = weekdays[new Date(date+'T12:00:00+08:00').getUTCDay()];
      const statuses = meals.map(meal => {
        const slot = plan[date + ':' + meal];
        if (slot?.locked) return slot.dishId ? 'locked' : 'locked-empty';
        return slot?.dishId ? 'planned' : 'empty';
      });
      const labels = {locked:'已安排并锁定', 'locked-empty':'锁定空位', planned:'已安排', empty:'未安排'};
      return `<button data-action="plan-jump" data-value="${date}" ${date === today ? 'aria-current="date"' : ''}
        aria-label="${day} ${date.slice(5)}，${statuses.map((status,i) => mealNames[meals[i]]+labels[status]).join('，')}">
        <span>${day}${date === today ? '<small>今天</small>' : ''}</span><span class="week-dots" aria-hidden="true">${statuses.map(status => `<i data-status="${status}">${status.startsWith('locked')?icon('check'):''}</i>`).join('')}</span>
      </button>`;
    }).join('')}</div>
    <p class="week-legend"><span>每列依次是早、午、晚餐</span><span>实心为已安排，带勾为已锁定</span></p>
  </section>`;
}
