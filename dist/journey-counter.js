import * as T from './assets/canteen/three.module.min.js';

export function roundedShape(width, depth, radius, offset=0) {
  const shape = new T.Shape(), x = width/2, z = depth/2, r = radius;
  shape.moveTo(offset-x+r,-z);shape.lineTo(offset+x-r,-z);shape.quadraticCurveTo(offset+x,-z,offset+x,-z+r);
  shape.lineTo(offset+x,z-r);shape.quadraticCurveTo(offset+x,z,offset+x-r,z);
  shape.lineTo(offset-x+r,z);shape.quadraticCurveTo(offset-x,z,offset-x,z-r);
  shape.lineTo(offset-x,-z+r);shape.quadraticCurveTo(offset-x,-z,offset-x+r,-z);
  return shape;
}

export function boardGeometry(width, depth, height, radius=.16, bevel=.024, shape=roundedShape(width,depth,radius)) {
  const geometry = new T.ExtrudeGeometry(shape,{depth:height,steps:1,bevelEnabled:true,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3,curveSegments:8});
  return geometry.rotateX(-Math.PI/2);
}

function mesh(group, geometry, material, x, y, z, shadow=true) {
  const object = new T.Mesh(geometry,material);
  object.position.set(x,y,z);
  object.castShadow = shadow;
  object.receiveShadow = true;
  group.add(object);
  return object;
}

export function board(group, material, x,y,z,width,depth,height,radius,bevel) {
  return mesh(group,boardGeometry(width,depth,height,radius,bevel),material,x,y,z);
}

function lettering(group, text, ink, x,y,z,width,depth) {
  const face=document.createElement('canvas');face.width=512;face.height=128;
  const ctx=face.getContext('2d');
  ctx.fillStyle=ink;ctx.font='800 60px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,256,64);
  const map=new T.CanvasTexture(face);map.colorSpace=T.SRGBColorSpace;
  const sign=mesh(group,new T.PlaneGeometry(width,depth),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),x,y,z,false);
  sign.rotation.x=-Math.PI/2;
}

export function buildCounterTray(root, m) {
  board(root,m.brushedDark,0,-.28,0,5.42,3.58,.16,.35,.036);
  board(root,m.brushed,0,-.082,0,5.47,3.61,.033,.36,.023);
  board(root,m.trayLine,0,-.121,0,5.45,3.59,.078,.35,.029);
  const chassis=roundedShape(5.42,3.54,.35), pockets=[-1.64,0,1.64];
  for(const x of pockets){
    chassis.holes.push(roundedShape(1.42,1.76,.25,x));
    board(root,m.brushedDark,x,-.079,0,1.52,1.86,.056,.28,.023);
    board(root,m.trayCream,x,-.018,0,1.28,1.61,.046,.24,.030);
    const inset=roundedShape(1.46,1.81,.27,x);
    inset.holes.push(roundedShape(1.31,1.65,.23,x));
    mesh(root,boardGeometry(1.46,1.81,.026,.26,.016,inset),m.trayCream,0,.126,0);
    board(root,m.trayCream,x,.037,0,1.21,1.48,.009,.22,.012);
  }
  mesh(root,boardGeometry(5.42,3.54,.095,.35,.037,chassis),m.enamel,0,.082,0);
  for(const side of [-1,1]) for(const z of [-1.35,1.35]){
    board(root,m.brushedDark,side*2.1,-.405,z,.65,.43,.105,.09,.013);
    board(root,m.brushedDark,side*2.53,.094,z,.12,.45,.033,.045,.012);
    board(root,m.trayLine,side*2.53,.137,z,.042,.26,.012,.015,.008);
  }
  for(const z of [-1.69,1.69])board(root,m.trayLine,0,.174,z,4.79,.045,.014,.018,.008);
  lettering(root,'郑大 · 选餐台','#fff0cd',0,.216,-1.35,2.79,.54);
  for(let i=0;i<3;i++)lettering(root,['左格','中格','右格'][i],'#e9dec1',pockets[i],.217,1.31,.98,.39);
  board(root,m.brushedDark,2.76,.015,0,.53,.93,.055,.19);
  board(root,m.brushed,2.87,.069,0,.60,.73,.067,.18);
  board(root,m.trayLine,2.97,.137,0,.42,.60,.076,.13);
  for(const z of [-.16,0,.16])board(root,m.enamel,2.97,.22,z,.20,.038,.012,.014,.004);
  for(const z of [-.28,.28])mesh(root,new T.CylinderGeometry(.043,.043,.02,12),m.brushed,2.71,.149,z,false);
  for(const z of [-1.41,1.41])board(root,m.brushedDark,0,-.414,z,3.4,.21,.018,.09,.009);
  return pockets.map(x=>new T.Vector3(x,.34,.09));
}

export function buildCounterDeck(root,m){
  board(root,m.wood,0,-1.38,.12,11.6,7.05,.57,.46,.06);
  board(root,m.brushedDark,0,-.99,3.59,10.2,.12,.053,.056,.013);
  board(root,m.counterTop,0,-.762,.1,11.63,7.09,.078,.46,.043);
  board(root,m.trayLine,0,-.935,3.66,10.95,.035,.024,.016,.006);
  for(const z of [-2.16,2.16]){
    board(root,m.brushedDark,0,-.649,z,10.24,.22,.027,.07,.012);
    board(root,m.brushed,0,-.610,z,10.18,.049,.018,.022,.008);
    for(const x of [-4.7,4.7])mesh(root,new T.CylinderGeometry(.035,.035,.023,12),m.brushed,x,-.599,z+.072,false);
  }
}
