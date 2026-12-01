export const escapeText=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const icon=name=>'<svg aria-hidden="true"><use href="#'+escapeText(name)+'"/></svg>';

export function imageMarkup(d,{className='',lazy=true}={}){
 const full=d.image??d.thumbnail;
 if(!full)return '<span class="empty-plate" role="img" aria-label="'+escapeText(d.name)+'，暂缺示意图片">暂缺图片</span>';
 const thumb=d.thumbnail??full,distinct=thumb!==full,fit=d.imageFit??{};
 const num=(v,min,max,fallback)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback;
 const source=distinct?'srcset="'+escapeText(thumb)+' 320w, '+escapeText(full)+' 768w" sizes="(max-width:760px) 44vw, 250px" data-thumb="'+escapeText(thumb)+'"':'';
 const alt=escapeText(d.name)+'，餐品示意，非窗口实拍';
 const style='--food-scale:'+num(fit.scale,.9,1.14,1)+';--food-x:'+num(fit.x,-10,10,0)+'%;--food-y:'+num(fit.y,-10,10,0)+'%';
 return '<img src="'+escapeText(thumb)+'" '+source+' width="768" height="768" alt="'+alt+'" '+(lazy?'loading="lazy" ':'')+'decoding="async" class="'+escapeText(className)+'" style="'+style+'"><span class="image-failed" hidden>'+icon('bowl')+'<span>'+escapeText(d.name)+'的示意图暂未加载</span></span>';
}

export function wireImages(root){
 for(const img of root.querySelectorAll('img:not([data-wired])')){
  img.dataset.wired='1';
  let retried=false;
  const ready=()=>img.classList.remove('image-loading');
  function fail(){
   const thumb=img.dataset.thumb;
   if(!retried&&thumb&&img.currentSrc!==new URL(thumb,document.baseURI).href){
    retried=true;img.removeAttribute('srcset');img.removeAttribute('sizes');img.src=thumb;return;
   }
   ready();img.hidden=true;
   const fallback=img.nextElementSibling;
   if(fallback?.classList.contains('image-failed'))fallback.hidden=false;
  }
  if(!img.complete)img.classList.add('image-loading');
  img.addEventListener('load',ready,{once:true});
  img.addEventListener('error',fail);
  if(img.complete&&!img.naturalWidth)fail();
 }
}
