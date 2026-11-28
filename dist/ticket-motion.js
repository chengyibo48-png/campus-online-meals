const coverMs = 194;
const revealMs = 260;
const maxHoldMs = 120;
const timings = {coverMs, revealMs, maxHoldMs};
const liftEase = 'cubic-bezier(.24,.78,.26,1)';
const fallEase = 'cubic-bezier(.19,.75,.29,1)';
const covered = 'perspective(700px) translate3d(0,0,0) rotateX(-5deg) rotateZ(-6deg) scale(1)';
const tucked = 'translate3d(0,12px,0) scale(.974)';

function imageSource(url, changed) {
 if (!url) return;
 const img = new Image();
 const source = {url, ready:false, failed:false};
 const done = success => {
  source.ready = success;
  source.failed = !success;
  changed();
 };
 img.src = url;
 if (typeof img.decode === 'function') img.decode().then(()=>done(true),()=>done(false));
 else if (img.complete) done(Boolean(img.naturalWidth));
 else {
  img.addEventListener('load', ()=>done(true), {once:true});
  img.addEventListener('error', ()=>done(false), {once:true});
 }
 return source;
}

export function prepareTicketImage(dish) {
 let notify = ()=>{};
 const main = imageSource(dish?.image, ()=>notify());
 let thumb;
 const usable = source => source?.ready && !source.failed;
 const current = ()=>usable(main)?main.url:usable(thumb)?thumb.url:null;
 return {
  id:dish?.id,
  current,
  full:()=>usable(main)?main.url:null,
  prepareFallback(){
   if (!usable(main)&&!thumb&&dish?.thumbnail&&dish.thumbnail!==dish.image) {
    thumb=imageSource(dish.thumbnail, ()=>notify());
   }
  },
  watch(callback){notify=callback;return ()=>{if(notify===callback)notify=()=>{};};},
 };
}

function burst(canvas, stage, card) {
 if(!canvas)return ()=>{};
 const bounds=stage.getBoundingClientRect();
 const left=card.querySelector('.ticket-emitter--left')?.getBoundingClientRect();
 const right=card.querySelector('.ticket-emitter--right')?.getBoundingClientRect();
 if(!left||!right)return ()=>{};
 const dx=right.left-left.left,dy=right.top-left.top;
 const length=Math.hypot(dx,dy)||1, tx=dx/length,ty=dy/length;
 if (!bounds.width || !bounds.height) return ()=>{};
 const ctx = canvas.getContext('2d');
 if (!ctx) return ()=>{};
 const ratio = Math.min(devicePixelRatio || 1, 2);
 canvas.width = Math.round(bounds.width * ratio);
 canvas.height = Math.round(bounds.height * ratio);
 ctx.setTransform(ratio,0,0,ratio,0,0);
 canvas.hidden = false;
 const count = bounds.width < 520 ? 24 : 40;
 const reach = Math.min(bounds.width,500)/400;
 const flakes = Array.from({length:count},(_,i)=>{
  const band=i%3;
  const t=Math.min(.98,[.19,.50,.80][band]+(Math.random()-.5)*.28);
  const spark=i%4===0, along=(t-.5)*136, lift=65+Math.random()*102;
  return {
   x:left.left-bounds.left+dx*t,
   y:left.top-bounds.top+dy*t,
   vx:(tx*along+ty*lift)*reach,
   vy:(ty*along-tx*lift)*reach,
   angle:Math.random()*Math.PI,
   turn:(Math.random()-.5)*15,
   size:spark?1+Math.random()*1.5:1.6+Math.random()*4.4,
   life:spark?65+Math.random()*35:107+Math.random()*44,
   delay:band*6+Math.random()*10,
   spark,
   color:['#fff2bc','#ae823b','#dec089','#678571'][i%4],
  };
 });
 let frame, start=performance.now();
 const stop=()=>{
  cancelAnimationFrame(frame);
  ctx.clearRect(0,0,bounds.width,bounds.height);
  canvas.hidden=true;
 };
 const paint=now=>{
  ctx.clearRect(0,0,bounds.width,bounds.height);
  let active=false;
  for (const flake of flakes) {
   const age=now-start-flake.delay;
   if (age<0) {active=true;continue;}
   if (age>=flake.life) continue;
   active=true;
   const t=age/1000, p=age/flake.life;
   ctx.save();
   ctx.translate(flake.x+flake.vx*t,flake.y+flake.vy*t+310*t*t);
   ctx.rotate(flake.angle+flake.turn*t);
   ctx.globalAlpha=(1-p)*(flake.spark?.85:.72);
   ctx.fillStyle=flake.color;
   const size=flake.size;
   ctx.beginPath();
   ctx.moveTo(-size*.6,0);
   ctx.lineTo(0,-size*.46);
   ctx.lineTo(size*.64,size*.26);
   ctx.lineTo(-size*.12,size*.43);
   ctx.fill();
   ctx.restore();
  }
  if (active) frame=requestAnimationFrame(paint);
  else stop();
 };
 frame=requestAnimationFrame(paint);
 return stop;
}

// Start both beats from the same scene. The cover remains in place while image decoding catches up.
export function runTicket({stage, image, reduced, onReveal, onLand, onSettle}) {
 const card=stage.querySelector('.reveal-ticket'), plate=stage.querySelector('.dish-on-table');
 const shade=stage.querySelector('.food-contact-shadow'),faces=[...card.querySelectorAll('.ticket-face')];
 const stub=stage.querySelector('.scene-stamp'), canvas=stage.querySelector('.ticket-particles');
 const animations=[];
 let timer, landTimer, emitterFrame, off=()=>{}, stopBurst=()=>{}, cancelled=false, revealed=false;
 const play=(node,frames,duration,easing)=>{
  if(!node?.animate)return;
  const animation=node.animate(frames,{duration,easing,fill:'both'});
  animations.push(animation);
  return animation;
 };
 function cancel(){
  cancelled=true;
  clearTimeout(timer);clearTimeout(landTimer);cancelAnimationFrame(emitterFrame);
  off();
  stopBurst();
  for(const animation of animations) animation.cancel();
  stage.removeAttribute('data-ticket-beat');
 }
 function finish(){
  if(cancelled)return;
  cancel();
  onSettle();
 }
 function reveal(){
  if(cancelled||revealed)return;
  revealed=true;
  clearTimeout(timer);
  off();
  if(onReveal(image?.current())===false){cancel();return;}
  if(reduced||!card.animate){onLand();finish();return;}
  stage.dataset.ticketBeat='reveal';
  const turn=play(card,[
   {transform:covered,easing:'cubic-bezier(.48,.06,.62,.94)'},
   {offset:.32,transform:'perspective(700px) translate3d(2px,-10px,0) rotateX(-59deg) rotateZ(-8deg) scale(1.015)',easing:'cubic-bezier(.26,.44,.45,1)'},
   {offset:.54,transform:'perspective(700px) translate3d(8px,-22px,0) rotateX(-109deg) rotateZ(-10deg) scale(.98)',easing:'ease-out'},
   {offset:.76,transform:'perspective(700px) translate3d(13px,-32px,0) rotateX(-133deg) rotateZ(-12deg) scale(.92)',easing:'ease-in'},
   {transform:'perspective(700px) translate3d(22px,-84px,0) rotateX(-153deg) rotateZ(-14deg) scale(.84)'},
  ],revealMs,'linear');
  for(const surface of [...faces,card.querySelector('.ticket-thickness')]){
   play(surface,[{opacity:1},{offset:.78,opacity:1},{opacity:0}],revealMs,'linear');
  }
  play(plate,[
   {transform:'translate3d(0,-10px,0) scale(.973)',opacity:.58,easing:fallEase},
   {offset:.65,transform:'translate3d(0,2px,0) scale(1.014)',opacity:1,easing:'ease-out'},
   {transform:'none',opacity:1},
  ],revealMs,'linear');
  play(shade,[
   {transform:'scale(.86,.72)',opacity:.56,easing:fallEase},
   {offset:.65,transform:'scale(1.07,1.02)',opacity:1,easing:'ease-out'},
   {transform:'none',opacity:1},
  ],revealMs,'linear');
  for(const face of faces){
   play(face.querySelector('.ticket-sheen'),[
    {opacity:0,transform:'scaleX(.18)'},
    {offset:.23,opacity:0,transform:'scaleX(.24)'},
    {offset:.43,opacity:.95,transform:'scaleX(.92)'},
    {offset:.68,opacity:.1,transform:'scaleX(1)'},
    {opacity:0,transform:'scaleX(1)'},
   ],revealMs,'linear');
  }
  const release=()=>{
   if(cancelled)return;
   const time=turn?.currentTime??0;
   if(time<revealMs*.32){emitterFrame=requestAnimationFrame(release);return;}
   if(time<=revealMs*.76)stopBurst=burst(canvas,stage,card);
  };
  emitterFrame=requestAnimationFrame(release);
  landTimer=setTimeout(onLand,Math.round(revealMs*.65));
  timer=setTimeout(finish,revealMs+2);
 }
 if(reduced||!card.animate){reveal();return cancel;}
 stage.dataset.ticketBeat='cover';
 const stageBox=stage.getBoundingClientRect(), stubBox=stub.getBoundingClientRect();
 const dx=stubBox.left+stubBox.width/2-(stageBox.left+stageBox.width/2);
 const dy=stubBox.top+stubBox.height/2-(stageBox.top+stageBox.height/2);
 play(card,[
  {transform:`perspective(700px) translate3d(${dx}px,${dy}px,0) rotateX(5deg) rotateZ(-11deg) scale(.29)`},
  {offset:.74,transform:'perspective(700px) translate3d(0,-4px,0) rotateX(-14deg) rotateZ(-7deg) scale(1.035)'},
  {transform:covered},
 ],coverMs,liftEase);
 play(faces[0],[{opacity:0},{opacity:1}],65,'ease-out');
 play(plate,[{transform:'none',opacity:1},{transform:tucked,opacity:.36}],coverMs,'ease-in-out');
 play(shade,[{transform:'none',opacity:1},{transform:'scale(.92,.82)',opacity:.63}],coverMs,'ease-in-out');
 timer=setTimeout(()=>{
  if(image?.current()||!image){reveal();return;}
  timer=setTimeout(reveal,maxHoldMs);
  off=image.watch(()=>{if(image.current())reveal();});
 },coverMs);
 return cancel;
}
export {timings as ticketTimings};
