import {escapeText as esc, icon, wireImages} from './assets.js';
import {commitsPull, journeyCopy, journeyNodeById, journeyNodes, pullRatio, sampleJourneyMotion, stageIndex} from './journey-data.js';
import {posterPins,posterSlots} from './journey-posters.js';

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const mix = (a, b, t) => a + (b - a) * t;
const img = name => `assets/canteen/journey-${name}.webp`;
const angles = [0,.52,1.04,2.08,3.12,-2.08,-1.04,-.52];
const posterNodeIndex = new Map(journeyNodes.map((node, i) => [node.id,i]));

const groups = ['按餐次选','校园地点','饭本工具'];
const groupLabels = ['餐次','校园地点','饭本工具'];
const groupPrompts = ['选一个餐次，查看可推荐的主餐。','选一个生活区，查看餐厅资料。','选一个工具，打开菜单、对照或饭本。'];
const gripLabels = ['滑动看导览','打开饭票','回到导览'];
const sceneMarkup = `
 <header class="journey-heading"><div><p class="journey-kicker">郑州大学 <span></span> 主校区</p><h1>今天吃哪道</h1></div>
 <a class="journey-quick" data-j-quick href="#/draw">抽餐窗口 ${icon('arrow')}</a></header>
 <div class="journey-layout">
  <section id="journeyMealPanel" class="journey-meal-panel" aria-label="今天选一餐"></section>
  <div class="journey-stage-column">
   <div class="journey-stage" data-j-scene data-engine="illustration" data-act="roll">
    <div class="journey-art" aria-hidden="true">
     <img data-poster="0" data-wired src="${img('roll')}" alt="" fetchpriority="high" decoding="async">
     <img data-poster="1" data-wired alt="" decoding="async"><img data-poster="2" data-wired alt="" decoding="async">
     <span class="journey-fallback-stamp" data-j-fallback-stamp hidden></span>
     <span class="journey-fallback-receipt" data-j-fallback-receipt hidden></span>
    </div><div class="journey-canvas" aria-hidden="true"></div>
    <div class="journey-orbit" tabindex="0" role="group" aria-label="转动模型。左右方向键旋转，上下方向键缩放。"></div>
    <div class="journey-stage-top"><span data-j-scene-name>选餐托盘</span><span class="journey-map-caption" hidden>生活区示意</span></div>
    <div class="journey-tray-layer" data-j-tray></div>
    <button type="button" class="journey-tray-knob" data-j-knob hidden tabindex="-1" aria-label="向左拉开托盘" title="向左拉开托盘"></button>
    <div class="journey-pins" hidden>${journeyNodes.map(node => `<button type="button" tabindex="-1" aria-label="${node.label}" data-j-node="${node.id}" style="--mark:${node.color}">${node.label}${node.kind==='meal'?'<span data-j-count></span>':''}</button>`).join('')}</div>
    <button type="button" class="journey-grip" data-j-pull><span class="journey-grip-stitch" aria-hidden="true">↘</span><span data-j-pull-label>滑动看导览</span></button>
    <div class="journey-progress" aria-hidden="true"><i></i></div>
   </div>
   <div class="journey-navigation"><nav class="journey-stops" aria-label="场景">${['选餐托盘','校园导览','今日饭票'].map((label,i)=>`<button type="button" data-j-stage="${i}">${label}</button>`).join('')}</nav>
   <div class="journey-camera" role="group" aria-label="镜头控制"><button type="button" data-j-camera="left" aria-label="向左旋转">‹</button><button type="button" data-j-camera="right" aria-label="向右旋转">›</button><button type="button" data-j-camera="out" aria-label="缩小">−</button><button type="button" data-j-camera="in" aria-label="放大">＋</button><button type="button" data-j-camera="reset" aria-label="复位镜头">↺</button></div></div>
   <div class="journey-index" data-j-index hidden>
    <div class="journey-groups" role="group" aria-label="地图分组">${groupLabels.map((label,i)=>`<button type="button" data-j-group="${i}" aria-pressed="${i===0}">${label}</button>`).join('')}</div>
    ${groups.map((group,i) => `<div class="journey-node-group" data-j-node-group="${i}" role="group" aria-label="${groupLabels[i]}" ${i?'hidden':''}><div>${journeyNodes.filter(n => n.group === group).map(n => `<button type="button" data-j-node="${n.id}" style="--mark:${n.color}">${n.label}${n.kind==='meal'?'<span data-j-count></span>':''}</button>`).join('')}</div></div>`).join('')}
    <div class="journey-node-info" data-j-info aria-live="polite"></div>
   </div><div class="journey-plate-controls" data-j-plate hidden></div><p class="journey-scene-hint" data-j-hint></p>
  </div>
 </div>`;

export function mountJourney(root, {stage, node, onStage, onNode}) {
  root.innerHTML = sceneMarkup;
  const find = selector => root.querySelector(selector);
  const scene = find('[data-j-scene]'), canvas = find('.journey-canvas'), orbit = find('.journey-orbit');
  const grip = find('[data-j-pull]'), knob = find('[data-j-knob]'), pinLayer = find('.journey-pins'), info = find('[data-j-info]');
  const stops = [...root.querySelectorAll('.journey-stops button')];
  const groupsUI = [...root.querySelectorAll('[data-j-group]')];
  const groupPanels = [...root.querySelectorAll('[data-j-node-group]')];
  const mealPanel = find('#journeyMealPanel');
  const stageColumn = find('.journey-stage-column');
  const trayLayer = find('[data-j-tray]');
  const posters = [...root.querySelectorAll('[data-poster]')];
  const pins = [...pinLayer.children];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const stacked = matchMedia('(max-width: 900px)');
  const homeCamera = {yaw:0,pitch:0,zoom:1,focus:0,x:0,z:0};
  const camera = {...homeCamera};
  let targetCamera = {...camera}, mapCamera = {...camera}, selected = node, stageNumber = stageIndex(stage), p = stageNumber;
  let mapCameraNode = node;
  let groupNumber = Math.max(0,groups.indexOf(journeyNodeById.get(node)?.group)), scheduled = false, wantedMap = -1, readyMap = 0;
  let model, frame = 0, transition, pull, handoff, tapUntil = 0, visible = false, active = true, modelPending = false, modelAttempts = 0, last = 0, idleUntil = 0, velocity = 0;
  let mealCounts = {}, receipt, ticketStatus = '', ticketKey = '', ticketInkAt = 0, routeInkAt = 0, lastMeals, lastPlate, lastTray;
  const pointers = new Map();
  const failedPosters = new Map();
  const size = () => scene.getBoundingClientRect();
  const posterView = () => {
    const yaw = targetCamera.yaw;
    return angles.reduce((closest,angle,index) => Math.cos(yaw-angle)>Math.cos(yaw-angles[closest])?index:closest,0);
  };
  const runnable = () => active && visible && !document.hidden;
  const zoomLimit = value => clamp(value,stageNumber===1?.43:.65,1.48);

  function targetNode(id) {
    const node=journeyNodeById.get(id);
    const venue=node?.kind==='venue';
    targetCamera={...targetCamera,focus:Number(Boolean(node)),x:(node?.x??0)*(venue?.93:.47),z:(node?.z??0)*(venue?.89:.45)};
    if(venue)Object.assign(targetCamera,{yaw:Math.sin(targetCamera.yaw)*.22+.13,pitch:-.25,zoom:.48});
  }

  function options() {
    const node = journeyNodeById.get(selected);
    const count = node?.kind === 'meal' ? `<strong class="journey-live-count">${mealCounts[node.id]??0} 道可选主餐</strong>` : '';
    const action = node?.kind==='meal' ? (mealCounts[node.id]?`推荐${node.label}`:'调整筛选') : node?.action;
    const markup = node ? `<div><h3>${esc(node.label)}</h3>${count}<p>${esc(node.note)}</p></div><div class="journey-node-actions"><button type="button" data-action="journey-open-node" data-id="${node.id}">${esc(action)} ${icon('arrow')}</button>${node.kind==='venue'?'<button type="button" data-j-enter>去抽餐窗口</button>':''}</div>` : `<p>${groupPrompts[groupNumber]}</p>`;
    if(info.dataset.markup!==markup){info.dataset.markup=markup;info.innerHTML=markup;}
    info.dataset.selected = String(Boolean(node));
    groupsUI.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===groupNumber)));
    groupPanels.forEach((panel,i)=>{panel.hidden=i!==groupNumber;});
    root.querySelectorAll('[data-j-node]').forEach(button => {
      const node=journeyNodeById.get(button.dataset.jNode);
      button.setAttribute('aria-pressed', String(node.id === selected));
      if(node.kind==='meal'){
        const count=mealCounts[node.id]??0, value=button.querySelector('[data-j-count]');
        if(value)value.textContent=`${count} 道`;
        button.setAttribute('aria-label',`${node.label}，${count} 道可选主餐`);
      }
    });
  }

  function arrangePanels(keepSceneInView = false) {
    const sceneFirst = stacked.matches && stageNumber !== 0;
    if (sceneFirst === (mealPanel.previousElementSibling === stageColumn)) return;
    const focus = mealPanel.contains(document.activeElement) ? document.activeElement : null;
    if (sceneFirst) stageColumn.after(mealPanel);
    else stageColumn.before(mealPanel);
    focus?.focus({preventScroll:true});
    if (keepSceneInView) stageColumn.scrollIntoView({block:'start',behavior:'instant'});
  }

  function syncUI() {
    const copy = journeyCopy[stageNumber];
    scene.dataset.act = ['roll','map','plate'][stageNumber];
    find('[data-j-hint]').textContent = copy.hint;
    find('[data-j-scene-name]').textContent = copy.name;
    find('[data-j-pull-label]').textContent = gripLabels[stageNumber];
    grip.setAttribute('aria-label', copy.action);
    find('[data-j-index]').hidden = stageNumber !== 1;
    find('[data-j-plate]').hidden = stageNumber !== 2;
    find('.journey-map-caption').hidden = stageNumber !== 1;
    stops.forEach((button, i) => i === stageNumber ? button.setAttribute('aria-current','step') : button.removeAttribute('aria-current'));
    options();
  }

  function loadModel() {
    if (modelPending || model || modelAttempts >= 2 || !runnable()) return;
    modelPending = true;
    modelAttempts++;
    import('./journey-scene.js').then(({createJourneyScene}) => {
      model = createJourneyScene(canvas, () => {
        scene.dataset.engine = 'illustration';
        request();
      });
      model.canvas.addEventListener('webglcontextrestored', () => {scene.dataset.engine = 'webgl';request();});
      request();
    }).catch(() => {
      scene.dataset.engine = 'illustration';
      if (modelAttempts < 2) setTimeout(loadModel,650);
    }).finally(() => {modelPending = false;});
  }

  function queueModel(){
    if(scheduled||model||modelPending||modelAttempts>=2||!runnable())return;
    scheduled=true;
    const start=()=>{scheduled=false;loadModel();};
    if(window.requestIdleCallback)window.requestIdleCallback(start,{timeout:900});
    else setTimeout(start,110);
  }

  function loadPoster(layer,key){
    if(posters[layer].dataset.image===key){delete posters[layer].dataset.pending;return;}
    if(posters[layer].dataset.pending===key)return;
    if((failedPosters.get(key)??0)>performance.now())return;
    const old=posters[layer],next=new Image();
    old.dataset.pending=key;
    next.alt='';next.decoding='async';next.fetchPriority='low';
    next.dataset.poster=String(layer);next.dataset.wired='';next.dataset.image=key;
    next.src=img(key);
    next.decode().then(()=>{
      if(old!==posters[layer]||old.dataset.pending!==key)return;
      next.style.cssText=old.style.cssText;
      old.replaceWith(next);posters[layer]=next;
      if(layer===1){readyMap=Number(key.slice(3));wantedMap=readyMap;}
      failedPosters.delete(key);
      request();
    }).catch(()=>{
      failedPosters.set(key,performance.now()+2500);
      if(old.dataset.pending===key){delete old.dataset.pending;if(layer===1)wantedMap=-1;}
    });
  }

  function placePins(project, width, height, hot) {
    pinLayer.hidden = stageNumber !== 1 || p < .76 || p > 1.12;
    if (pinLayer.hidden) return;
    const placed = [];
    for (const button of pins.toSorted((a,b) => Number(b.dataset.jNode === selected) - Number(a.dataset.jNode === selected))) {
      const node = journeyNodeById.get(button.dataset.jNode), location = project(node);
      const [x,y,available = true] = location;
      const edge = Math.max(23,node.label.length*6+10);
      const room = x > edge && x < width - edge && y > 50 && y < height - 58;
      button.hidden = node.group!==groups[groupNumber] || !room || !available || placed.some(([a,b,r]) => Math.abs(x-a)<edge+r && Math.abs(y-b)<42);
      if (!button.hidden) {button.style.translate = `${x}px ${y}px`;placed.push([x,y,edge]);}
      button.style.setProperty('--pin-alpha', hot ? 1 : clamp((p-.76)*5,0,1));
    }
  }

  function placeTray(coordinates,width,height){
    for(const button of trayLayer.children){
      const [x,y]=coordinates[Number(button.dataset.jTraySlot)]??[-100,-100];
      button.hidden=p>.17||stageNumber!==0||x<27||x>width-27||y<53||y>height-51;
      if(!button.hidden)button.style.translate=`${x}px ${y}px`;
    }
  }

  function posterFrames(width, height) {
    const angle = posterView();
    if(p<1.98 && wantedMap!==angle&&(failedPosters.get(`map${angle}`)??0)<=performance.now()){
      wantedMap=angle;loadPoster(1,`map${angle}`);
    }
    if(stageNumber>0||p>.6)loadPoster(2,'plate');
    const ready=posters.map((poster,i)=>poster.naturalWidth?i:-1).filter(i=>i>=0);
    const closest=ready.reduce((best,i)=>Math.abs(p-i)<Math.abs(p-best)?i:best,ready[0]);
    const targetReady=posters[Math.round(p)].naturalWidth>0;
    posters.forEach((poster,i) => {poster.style.opacity = targetReady?clamp(1-Math.abs(p-i),0,1):Number(closest===i);});
    const opened = clamp(p,0,1), folded = clamp(p-1,0,1);
    posters[0].style.transform = `scale(${1-opened*.27})`;
    posters[1].style.clipPath = targetReady?`ellipse(${Math.min(opened,1-folded)*79}% ${Math.min(opened,1-folded)*79}% at 50% 50%)`:'none';
    posters[2].style.transform = `scale(${.73+folded*.27})`;
    const stamp = find('[data-j-fallback-stamp]');
    const printed=find('[data-j-fallback-receipt]');
    printed.hidden=folded<.97||!posters[2].naturalWidth||!receipt?.meal;
    printed.textContent=receipt?.meal?receipt.meal+' · '+(receipt.dish||'待选'):'';
    stamp.hidden = !ticketStatus || folded < .97 || !posters[2].naturalWidth;
    stamp.dataset.state=ticketStatus;
    stamp.textContent = ticketStatus === 'eaten' ? '已用餐' : '已决定';
    stamp.style.opacity = reduce.matches || !ticketInkAt ? 1 : clamp((performance.now()-ticketInkAt)/240,0,1);
    const zoom = clamp(1/Math.sqrt(camera.zoom),.80,1.53), scale = Math.min(width/960,height/640);
    const focus = journeyNodeById.get(selected);
    let shiftX = 0, shiftY = 0;
    if (p > .8 && p < 1.2 && focus) {
      shiftX = (-focus.x * width * .02) * camera.focus;
      shiftY = (-focus.z * height * .025) * camera.focus;
    }
    find('.journey-art').style.transform = `translate(${shiftX}px, ${shiftY}px) scale(${zoom})`;
    placeTray(posterSlots.map(([x,y])=>[width/2+(x-480)*scale*zoom,height/2+(y-320)*scale*zoom]),width,height);
    placePins(node => {
      const [x,y] = posterPins[readyMap][posterNodeIndex.get(node.id)];
      return [width/2+(x-480)*scale*zoom+shiftX,height/2+(y-320)*scale*zoom+shiftY,Boolean(posters[1].naturalWidth)];
    },width,height,!transition && !pull);
  }

  function paint(now) {
    frame = 0;
    if (!runnable()) return;
    const delta = last ? Math.min(55, now-last) : 16;
    last = now;
    if (transition) {
      const elapsed = clamp((now-transition.time)/transition.duration,0,1);
      const pose=sampleJourneyMotion(transition.from,transition.to,elapsed,transition.slope);
      p=pose.position;velocity=pose.derivative/transition.duration;
      if (elapsed === 1) {transition = null;idleUntil = now+1050;}
    }
    const factor = reduce.matches ? 1 : 1 - Math.exp(-delta/95);
    for (const key of Object.keys(camera)) camera[key] = mix(camera[key],targetCamera[key],factor);
    const {width,height} = size();
    scene.dataset.progress = p.toFixed(3);
    scene.dataset.cameraDistance = camera.zoom.toFixed(3);
    scene.style.setProperty('--progress',p/2);
    grip.style.setProperty('--pull-x',`${pull?.moveX ?? 0}px`);
    grip.style.setProperty('--pull-y',`${pull?.moveY ?? 0}px`);
    grip.style.setProperty('--pull-fill',clamp((pull?.ratio??0)/.4,0,1));
    const armed=Boolean(pull&&commitsPull(pull.ratio));
    grip.dataset.armed=String(armed);
    const label=armed?'松手打开':gripLabels[stageNumber];
    const gripLabel=find('[data-j-pull-label]');if(gripLabel.textContent!==label)gripLabel.textContent=label;
    if (model && !model.isLost()) {
      const project = model.render({p,camera,selected,now:reduce.matches?0:now,width,height,mealCounts,ticketStatus,receipt,
        ink:reduce.matches||!ticketInkAt?1:clamp((now-ticketInkAt)/500,0,1),
        highlight:reduce.matches||!routeInkAt?1:clamp((now-routeInkAt)/440,0,1)});
      scene.dataset.engine = 'webgl';
      placeTray(project.slots,width,height);
      placePins(project,width,height,!transition && !pull);
      const [x,y]=project.handle;
      knob.hidden=pull?.handle!==knob&&(stageNumber!==0||Math.abs(p)>.03||x<27||x>width-27||y<52||y>height-48);
      knob.style.translate=`${x}px ${y}px`;
    } else {knob.hidden=true;posterFrames(width,height);}
    const animateNear=Boolean(model&&scene.dataset.engine==='webgl'&&stageNumber===1&&camera.zoom<.78);
    if (transition || (!reduce.matches && (now < idleUntil || animateNear || Object.keys(camera).some(key => Math.abs(camera[key]-targetCamera[key])>.001)))) request();
  }

  function request() {if (!frame && runnable()) frame = requestAnimationFrame(paint);}

  function move(to, duration) {
    if (reduce.matches || !runnable() || Math.abs(to-p)<=.001) {p=to;transition=null;velocity=0;}
    else transition={from:p,to,time:performance.now(),duration,slope:velocity*duration/(to-p)};
    request();
  }

  function setStage(value, nextNode) {
    const next = stageIndex(value), was = stageNumber;
    if(was===1&&next!==1){mapCamera={...targetCamera};mapCameraNode=selected;}
    stageNumber = next;
    const changedNode=selected!==nextNode;
    if(changedNode)selected=nextNode;
    const nextGroup=groups.indexOf(journeyNodeById.get(selected)?.group);if(nextGroup>=0)groupNumber=nextGroup;
    if (was !== next) {
      cancelHandoff();
      pull=null;
      targetCamera = next===1?{...mapCamera}:{...homeCamera};
      if(next===1&&selected!==mapCameraNode)targetNode(selected);
      move(next, Math.max(240,(next===1&&was===0?990:735)*Math.sqrt(Math.abs(p-next))));
    } else if(changedNode) {
      targetNode(selected);
    }
    arrangePanels(was !== next && stageColumn.contains(document.activeElement));
    syncUI();
    request();
  }

  function turn(action) {
    cancelHandoff();
    if (action === 'reset') targetCamera = {...homeCamera};
    if (action === 'left' || action === 'right') targetCamera.yaw += action === 'left' ? -.52 : .52;
    if (action === 'in' || action === 'out') targetCamera.zoom = zoomLimit(targetCamera.zoom*(action === 'in' ? .82 : 1.22));
    request();
  }

  function startPull(event) {
    if (stageNumber === 2 || Math.abs(p-stageNumber)>.027 || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    transition = null;
    velocity=0;
    pull = {handle:event.currentTarget,id:event.pointerId,x:event.clientX,y:event.clientY,ratio:0,moveX:0,moveY:0,at:event.timeStamp};
  }
  function movePull(event) {
    if (pull?.id !== event.pointerId) return;
    const dx = event.clientX-pull.x, dy = event.clientY-pull.y;
    pull.ratio = pullRatio(pull.handle===knob?-dx:dx,dy,size().width);
    pull.moveX = clamp(dx,-52,92)*.42;
    pull.moveY = clamp(dy,-32,72)*.42;
    const position=stageNumber+pull.ratio*.8;
    velocity=(position-p)/Math.max(12,event.timeStamp-pull.at);pull.at=event.timeStamp;p=position;
    request();
  }
  function release(event) {
    if (pull?.id !== event.pointerId) return;
    const {ratio, x, y, at} = pull;
    if(event.timeStamp-at>90)velocity=0;
    pull = null;
    const moved = Math.hypot(event.clientX-x,event.clientY-y) > 7;
    if (moved || event.type !== 'pointerup') tapUntil = performance.now()+360;
    if (event.type === 'pointerup' && commitsPull(ratio)) onStage(stageNumber+1);
    else move(stageNumber,220);
  }
  for(const handle of [grip,knob]){
    handle.addEventListener('pointerdown',startPull);
    handle.addEventListener('pointermove',movePull);
    for(const name of ['pointerup','pointercancel','lostpointercapture'])handle.addEventListener(name,release);
  }

  orbit.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    const wasEntering=Boolean(handoff);
    cancelHandoff();
    if(wasEntering)targetCamera={...camera};
    orbit.setPointerCapture(event.pointerId);
    const pinch=pointers.size>0;
    if(pinch){
      targetCamera={...camera};
      for(const touch of pointers.values())touch.moved=true;
    }
    pointers.set(event.pointerId,{x:event.clientX,y:event.clientY,moved:pinch,along:false,originX:event.clientX,originY:event.clientY});
  });
  orbit.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const current = {...previous,x:event.clientX,y:event.clientY};
    const second = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    const distance = ({x,y}) => Math.hypot(x-second.x,y-second.y);
    const across=Math.abs(current.x-current.originX),down=Math.abs(current.y-current.originY);
    current.moved ||= Math.hypot(across,down)>5;
    if (second && distance(current)>8) targetCamera.zoom = zoomLimit(targetCamera.zoom * distance(previous)/distance(current));
    else {
      if(!current.along&&current.moved&&(event.pointerType!=='touch'||across>down)){
        current.along=true;
        targetCamera={...camera};
      }
      if(current.along)targetCamera.yaw-=(current.x-previous.x)*.009;
      if(current.along&&event.pointerType!=='touch')targetCamera.pitch=clamp(targetCamera.pitch+(current.y-previous.y)*.005,-.34,.35);
    }
    pointers.set(event.pointerId,current);
    request();
  });
  for (const name of ['pointerup','pointercancel','lostpointercapture']) orbit.addEventListener(name,event => {
    const touch=pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if(event.type!=='pointerup'||!touch||touch.moved||pointers.size||stageNumber!==1||Math.abs(p-1)>.05||!model||model.isLost())return;
    const rect=size();
    const id=model.pick((event.clientX-rect.left)/rect.width,(event.clientY-rect.top)/rect.height);
    if(id)selectNode(id);
  });
  orbit.addEventListener('wheel', event => {if (document.activeElement === orbit || event.ctrlKey) {event.preventDefault();turn(event.deltaY < 0 ? 'in' : 'out');}}, {passive:false});
  orbit.addEventListener('keydown',event => {
    const action = {ArrowLeft:'left',ArrowRight:'right',ArrowUp:'in',ArrowDown:'out',Home:'reset'}[event.key];
    if (action) {event.preventDefault();turn(action);}
    if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault();
      onStage(clamp(stageNumber+(event.key==='PageUp'?-1:1),0,2));
    }
  });

  function cancelHandoff(){
    if(!handoff)return;
    clearTimeout(handoff);
    handoff=0;
    delete scene.dataset.entering;
  }

  function selectNode(id){
    cancelHandoff();
    selected=id;
    groupNumber=groups.indexOf(journeyNodeById.get(id).group);
    targetNode(id);
    routeInkAt=performance.now();
    idleUntil=routeInkAt+550;
    options();
    if(!reduce.matches)info.animate?.([{opacity:.77,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],{delay:140,duration:340,easing:'ease-out'});
    onNode(id);
    request();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if ((button===grip||button===knob)&&(event.detail===0||performance.now()>tapUntil))onStage(stageNumber===2?1:stageNumber+1);
    if (button.dataset.jStage !== undefined) onStage(Number(button.dataset.jStage));
    if (button.dataset.jCamera) turn(button.dataset.jCamera);
    if(button.dataset.jGroup!==undefined&&Number(button.dataset.jGroup)!==groupNumber){
      cancelHandoff();
      groupNumber=Number(button.dataset.jGroup);selected=null;targetCamera={...homeCamera};
      options();onNode(null);request();
    }
    if (button.dataset.jNode)selectNode(button.dataset.jNode);
    if (button.hasAttribute('data-j-enter')&&!handoff){
      const href=find('[data-j-quick]').hash;
      if(reduce.matches||!runnable()){location.hash=href;return;}
      scene.dataset.entering='true';
      targetCamera={...targetCamera,zoom:.43,pitch:-.33};
      handoff=setTimeout(()=>{
        handoff=0;
        if(!active||stageNumber!==1){delete scene.dataset.entering;return;}
        if(!document.startViewTransition){delete scene.dataset.entering;location.hash=href;return;}
        document.body.dataset.counterHandoff='true';
        const swap=document.startViewTransition(()=>new Promise(resolve=>{
          delete scene.dataset.entering;
          if(location.hash===href){resolve();return;}
          window.addEventListener('hashchange',resolve,{once:true});
          location.hash=href;
        }));
        void swap.finished.catch(()=>{}).finally(()=>{delete document.body.dataset.counterHandoff;});
      },410);
      request();
    }
  });

  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) {queueModel();request();}
  });
  posters.forEach(poster => poster.addEventListener('load',request));
  observer.observe(scene);
  new ResizeObserver(request).observe(scene);
  document.addEventListener('visibilitychange',() => {queueModel();request();});
  reduce.addEventListener('change', () => {if (reduce.matches) {p=stageNumber;transition=null;velocity=0;}request();});
  stacked.addEventListener('change', () => arrangePanels());
  arrangePanels();
  syncUI();
  if (selected) targetNode(selected);
  return {
    update({stage,node,quick,plate,show,renderArea,meals,tray,counts,status,ticketKey:nextKey,receipt:nextReceipt}) {
      active = show;
      if (!show) {cancelHandoff();cancelAnimationFrame(frame);frame=0;return;}
      receipt=nextReceipt;
      if (Object.keys(counts).some(key => counts[key] !== mealCounts[key])) {
        mealCounts = counts;
        if(stageIndex(stage) === 1)options();
      }
      queueModel();
      if (stageIndex(stage) !== stageNumber || node !== selected) setStage(stage,node);
      const link = find('[data-j-quick]');
      link.href = quick;
      if(lastMeals!==meals){lastMeals=meals;renderArea(mealPanel,meals);}
      if(lastTray!==tray){
        lastTray=tray;renderArea(trayLayer,tray);wireImages(trayLayer);
      }
      const pane = find('[data-j-plate]');
      if (stageNumber === 2 && lastPlate !== plate) {lastPlate=plate;renderArea(pane,plate);}
      if (ticketStatus !== status || ticketKey!==nextKey) {
        const changedThisMeal=ticketKey&&nextKey.split(':').slice(0,2).join(':')===ticketKey.split(':').slice(0,2).join(':');
        ticketKey=nextKey;
        ticketStatus = status;
        ticketInkAt = changedThisMeal&&status?performance.now():0;
        if(ticketInkAt){
          idleUntil = ticketInkAt + 550;
          if(!reduce.matches)mealPanel.querySelector('.journey-inline-stamp')?.animate?.([{transform:'rotate(-12deg) scale(1.35)',opacity:.3},{transform:'rotate(-7deg) scale(1)',opacity:1}],{duration:360,easing:'cubic-bezier(.2,.8,.3,1)'});
        }
      }
      request();
    }
  };

}
