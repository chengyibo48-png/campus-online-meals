const printMs=288;
const serveMs=356;
const maxHoldMs=120;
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

function steam(canvas,stage,plate){
 if(!canvas||!plate)return ()=>{};
 const bounds=stage.getBoundingClientRect(),dish=plate.getBoundingClientRect(),ctx=canvas.getContext('2d');
 if(!ctx||!bounds.width||!bounds.height)return ()=>{};
 const dpr=Math.min(devicePixelRatio||1,1.5);
 canvas.width=Math.round(bounds.width*dpr);canvas.height=Math.round(bounds.height*dpr);
 ctx.setTransform(dpr,0,0,dpr,0,0);canvas.hidden=false;
 const originX=dish.left-bounds.left+dish.width/2,originY=dish.top-bounds.top+dish.height*.54;
 const wisps=Array.from({length:bounds.width<500?6:10},(_,i)=>({offset:(i%5-2)*dish.width*.091,drift:(i%3-1)*13,delay:i*11,radius:7+i%4*2}));
 let frame=0;
 const start=performance.now();
 const stop=()=>{
  cancelAnimationFrame(frame);
  ctx.clearRect(0,0,bounds.width,bounds.height);canvas.hidden=true;
 };
 const paint=now=>{
  ctx.clearRect(0,0,bounds.width,bounds.height);
  let active=false;
  for(const {offset,drift,delay,radius:base} of wisps){
   const age=now-start-delay;
   if(age<0){active=true;continue;}
   if(age>=205)continue;
   active=true;
   const p=age/205,radius=base+p*9;
   const x=originX+offset+Math.sin(p*Math.PI)*drift,y=originY-p*58;
   const glow=ctx.createRadialGradient(x,y,1,x,y,radius);
   glow.addColorStop(0,'rgba(255,243,216,'+(Math.sin(p*Math.PI)*.30)+')');
   glow.addColorStop(1,'rgba(255,224,168,0)');
   ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  }
  if(active)frame=requestAnimationFrame(paint);
  else stop();
 };
 frame=requestAnimationFrame(paint);
 return stop;
}

export function runTicket({stage,image,title,reduced,onReveal,onLand,onSettle}){
 const card=stage.querySelector('.reveal-ticket'),plate=stage.querySelector('.dish-on-table');
 const source=stage.querySelector('.window-printer-slot'),shade=stage.querySelector('.food-contact-shadow');
 const ink=card?.querySelector('[data-ticket-food]'),heat=stage.querySelector('.ticket-heat');
 const animations=[];
 let wait,land,settle,off=()=>{},stopSteam=()=>{},cancelled=false,revealed=false;
 const play=(node,keys,duration,easing='linear')=>{
  if(!node?.animate)return;
  animations.push(node.animate(keys,{duration,easing,fill:'both'}));
 };
 function cancel(){
  cancelled=true;
  clearTimeout(wait);clearTimeout(land);clearTimeout(settle);off();stopSteam();
  animations.forEach(animation=>animation.cancel());
  delete stage.dataset.ticketBeat;
 }
 function finish(){
  if(cancelled)return;
  cancel();onSettle();
 }
 function reveal(){
  if(cancelled||revealed)return;
  revealed=true;clearTimeout(wait);off();
  if(onReveal(image?.current())===false){cancel();return;}
  if(reduced||!card?.animate){onLand();finish();return;}
  stage.dataset.ticketBeat='reveal';
  play(card,[{transform:'translate3d(0,0,0) rotate(-5deg)',opacity:1},{offset:.55,transform:'translate3d(-42px,18px,0) rotate(-9deg) scale(.82)',opacity:.81},{transform:'translate3d(-96px,54px,0) rotate(-13deg) scale(.56)',opacity:0}],serveMs,'cubic-bezier(.24,.76,.24,1)');
  play(plate,[{transform:'translateY(-22px) scale(.92)',opacity:.19},{offset:.56,transform:'translateY(3px) scale(1.026)',opacity:1},{transform:'none',opacity:1}],serveMs,'cubic-bezier(.25,.64,.28,1)');
  play(shade,[{transform:'scale(.80,.62)',opacity:.32},{offset:.65,transform:'scale(1.05,1.01)',opacity:1},{transform:'none',opacity:1}],serveMs,'ease-out');
  play(heat,[{opacity:0,transform:'scale(.84)'},{offset:.55,opacity:.83},{opacity:0,transform:'scale(1.12)'}],serveMs,'ease-in-out');
  land=setTimeout(()=>{
   if(cancelled)return;
   onLand();stopSteam=steam(stage.querySelector('.ticket-particles'),stage,plate);
  },131);
  settle=setTimeout(finish,serveMs+8);
 }
 if(reduced||!card?.animate){reveal();return cancel;}
 if(ink)ink.textContent=title??'';
 stage.dataset.ticketBeat='print';
 const bounds=stage.getBoundingClientRect(),slot=(source??stage.querySelector('.scene-stamp')).getBoundingClientRect();
 const dx=slot.left+slot.width/2-bounds.left-bounds.width/2;
 const dy=slot.top+slot.height/2-bounds.top-bounds.height/2;
 play(card,[
  {transform:'translate3d('+dx+'px,'+dy+'px,0) rotate(-1deg) scale(.34,.42)',clipPath:'inset(0 0 96% 0)',opacity:.8},
  {offset:.42,transform:'translate3d('+dx*.74+'px,'+(dy*.43+17)+'px,0) rotate(-3deg) scale(.59)',clipPath:'inset(0 0 27% 0)',opacity:1},
  {transform:'translate3d(0,0,0) rotate(-5deg)',clipPath:'inset(0 0 0 0)',opacity:1},
 ],printMs,'cubic-bezier(.2,.68,.21,1)');
 play(plate,[{opacity:1,transform:'none'},{opacity:.20,transform:'scale(.96)'}],printMs,'ease-out');
 play(card.querySelector('.ticket-sheen'),[{opacity:0,transform:'translateX(-65%)'},{offset:.40,opacity:.73},{opacity:0,transform:'translateX(71%)'}],printMs,'ease-out');
 wait=setTimeout(()=>{
  if(!image||image.current()){reveal();return;}
  wait=setTimeout(reveal,maxHoldMs);
  off=image.watch(()=>{if(image.current())reveal();});
 },printMs);
 return cancel;
}
export const ticketTimings={coverMs:printMs,revealMs:serveMs,maxHoldMs};