import {CanvasTexture,EquirectangularReflectionMapping,PMREMGenerator,RepeatWrapping,SRGBColorSpace} from './assets/canteen/three.module.min.js';

export function counterWoodTexture() {
 const canvas=document.createElement('canvas');
 canvas.width=512;canvas.height=256;
 const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(canvas.width,canvas.height);
 for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
  const along=x/canvas.width*Math.PI*2, across=y/canvas.height*Math.PI*2;
  const warp=.32*Math.sin(along*2+across*3)+.19*Math.cos(along*3-across*2);
  const grain=Math.sin(across*26+warp*4)+.33*Math.cos(across*63+warp*8);
  const plank=Math.sin(across*3+.14)*4;
  const pore=((Math.imul(x+13,2591)^Math.imul(y+7,3571))&31)/31;
  const value=164+grain*10+plank+pore*9;
  pixels.data.set([value+24,value-1,value-26,255],(y*canvas.width+x)*4);
 }
 ctx.putImageData(pixels,0,0);
 const map=new CanvasTexture(canvas);map.colorSpace=SRGBColorSpace;
 map.wrapS=map.wrapT=RepeatWrapping;
 return map;
}

export function lightWithCounterReflections(renderer,scene){
 const surface=document.createElement('canvas');surface.width=256;surface.height=128;
 const ctx=surface.getContext('2d');
 const room=ctx.createLinearGradient(0,0,0,128);
 room.addColorStop(0,'#575046');room.addColorStop(.45,'#835637');room.addColorStop(1,'#2f251e');
 ctx.fillStyle=room;ctx.fillRect(0,0,256,128);
 const fixtures=[[64,32,54,13,'#fff4da'],[197,46,34,18,'#e6d5a9'],[139,68,69,3,'#ebc083']];
 for(const [x,y,w,h,color] of fixtures){
  ctx.shadowColor=color;ctx.shadowBlur=11;ctx.fillStyle=color;ctx.fillRect(x-w/2,y-h/2,w,h);
 }
 const texture=new CanvasTexture(surface);texture.mapping=EquirectangularReflectionMapping;texture.colorSpace=SRGBColorSpace;
 const sampler=new PMREMGenerator(renderer),target=sampler.fromEquirectangular(texture);
 scene.environment=target.texture;scene.environmentIntensity=.72;
 sampler.dispose();texture.dispose();
}
