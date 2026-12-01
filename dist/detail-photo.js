import {escapeText as esc,icon} from './assets.js';

export function detailPhotoMarkup(dish){
 const name=esc(dish.name);
 const initial=dish.image||dish.thumbnail?'正在准备示意图…':'这道菜暂缺图片';
 return `<figure class="dish-detail-figure" data-detail-photo data-full="${esc(dish.image)}" data-thumb="${esc(dish.thumbnail)}" data-name="${name}"><div class="dish-detail-frame"><div class="dish-detail-media" data-photo-media></div><div class="dish-detail-fallback" data-photo-fallback><div aria-hidden="true">${icon('bowl')}</div><strong>${name}</strong><span data-photo-status role="status">${initial}</span><button type="button" class="button secondary" data-photo-retry hidden>重试图片</button></div></div><figcaption>餐品示意 · 供应未核对</figcaption></figure>`;
}

export function detailPhotoSources(full,thumb){
 return [thumb,full].filter((url,index,urls)=>url&&urls.indexOf(url)===index);
}

export function mountDetailPhoto(root){
 const figure=root.querySelector('[data-detail-photo]:not([data-ready])');
 if(!figure)return;
 figure.dataset.ready='true';
 const media=figure.querySelector('[data-photo-media]'), fallback=figure.querySelector('[data-photo-fallback]');
 const status=figure.querySelector('[data-photo-status]'), retry=figure.querySelector('[data-photo-retry]');
 const sources=detailPhotoSources(figure.dataset.full,figure.dataset.thumb);
 let attempt=0;
 function start(){
  const revision=++attempt;
  let outstanding=sources.length, quality=-1;
  retry.hidden=true;
  function settle(){
   if(--outstanding<=0&&quality<0){status.textContent='示意图暂时无法加载';retry.hidden=!sources.length;}
  }
  if(!sources.length){status.textContent='暂缺这道菜的示意图';return;}
  status.textContent='正在准备示意图…';
  sources.forEach((url,index)=>{
   const image=new Image();
   image.dataset.wired='true';image.alt=figure.dataset.name+'，餐品示意';image.decoding='async';
   let done=false;
   const deadline=setTimeout(()=>complete(false),6500);
   function complete(ok){
    if(done)return;
    done=true;clearTimeout(deadline);
    if(revision!==attempt||!figure.isConnected||figure.closest('dialog')?.open===false)return;
    if(ok&&index>quality){
     const previous=media.lastElementChild;
     quality=index;media.append(image);fallback.hidden=true;
     if(previous){
      previous.alt='';previous.setAttribute('aria-hidden','true');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&image.animate){
       const reveal=image.animate([{opacity:0},{opacity:1}],{duration:170,easing:'ease-out'});
       reveal.finished.then(()=>previous.remove(),()=>previous.remove());
      }else previous.remove();
     }
    }
    settle();
   }
   if(!image.decode)image.onload=()=>complete(true);
   image.onerror=()=>complete(false);
   const target=new URL(url,document.baseURI);
   if(revision>1)target.searchParams.set('photo-retry',String(revision));
   image.src=target.href;
   if(image.decode)image.decode().then(()=>complete(true),()=>complete(false));
  });
 }
 retry.addEventListener('click',start);
 start();
}
