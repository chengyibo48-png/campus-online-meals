import * as T from './assets/canteen/three.module.min.js';
import {journeyNodes} from './journey-data.js';
import {board, boardGeometry, buildCounterDeck, buildCounterTray, roundedShape} from './journey-counter.js';
import {counterWoodTexture,lightWithCounterReflections} from './studio-light.js';

const vec = (x,y,z) => new T.Vector3(x,y,z);
const clamp = (value, a=0, b=1) => Math.min(b,Math.max(a,value));
const blend = (a,b,t) => a+(b-a)*t;
const smooth = (a,b,t) => {const q=clamp((t-a)/(b-a));return q*q*(3-2*q);};
const TAU=Math.PI*2;

function random(seed) {
  return () => {seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}

function texture(size, draw, color=false) {
  const surface=document.createElement('canvas');
  surface.width=surface.height=size;
  draw(surface.getContext('2d'),size);
  const result=new T.CanvasTexture(surface);
  result.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;
  return result;
}

function machinedTexture() {
  return texture(256,(ctx,size)=>{
    const next=random(29), data=ctx.createImageData(size,size);
    for(let y=0;y<size;y++) for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const striation=Math.sin(y*2.9)+.48*Math.cos(y*5.9+x*.07);
      const value=clamp(186+striation*16+(next()-.5)*41,95,244);
      data.data.set([value,value,value,255],i);
    }
    ctx.putImageData(data,0,0);
  });
}

const miniSphere=new T.SphereGeometry(1,11,7);
const cube=new T.BoxGeometry(1,1,1);
const cylinder=new T.CylinderGeometry(1,1,1,20);

function piece(group,geometry,material,x,y,z,sx,sy,sz,shadow=true) {
  const object=new T.Mesh(geometry,material);
  object.position.set(x,y,z);
  object.scale.set(sx,sy,sz);
  object.castShadow=shadow;
  object.receiveShadow=true;
  group.add(object);
  return object;
}
const box=(group,mat,x,y,z,sx,sy,sz,shadow)=>piece(group,cube,mat,x,y,z,sx,sy,sz,shadow);
const ellipsoid=(group,mat,x,y,z,sx,sy,sz,shadow)=>piece(group,miniSphere,mat,x,y,z,sx,sy,sz,shadow);
const column=(group,mat,x,y,z,r,h,shadow)=>piece(group,cylinder,mat,x,y,z,r,h,r,shadow);
function routeBand(group,points,material){
  const positions=[],indices=[];
  for(let segment=1;segment<points.length;segment++){
    const [a,b]=[points[segment-1],points[segment]];
    const count=Math.max(1,Math.round(a.distanceTo(b)*9));
    const across=vec(b.z-a.z,0,a.x-b.x).normalize().multiplyScalar(.037);
    for(let i=0;i<=count;i++){
      const point=a.clone().lerp(b,i/count),base=positions.length/3;
      positions.push(...point.clone().add(across).toArray(),...point.clone().sub(across).toArray());
      if(i)indices.push(base-2,base-1,base,base,base-1,base+1);
    }
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);
  return piece(group,geometry,material,0,0,0,1,1,1,false);
}

function revealedMaterial(material,limit,cloth=false) {
  const vertex='varying vec2 vUnrollPosition;\n';
  const snippet='float dUnroll=clamp((5.15-vUnrollPosition.x)/10.3,0.0,1.0); if(dUnroll>uUnroll)discard;\n';
  material.onBeforeCompile=shader=>{
    shader.uniforms.uUnroll=limit;
    shader.vertexShader=vertex+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvec4 boardPosition=vec4(transformed,1.0);\n#ifdef USE_INSTANCING\nboardPosition=instanceMatrix*boardPosition;\n#endif\nvUnrollPosition=(modelMatrix*boardPosition).xz;');
    shader.fragmentShader=vertex+'uniform float uUnroll;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\n'+snippet);
    if(cloth)shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 cloth = vUnrollPosition;
      float rows = smoothstep(.964,.99,fract(cloth.x*2.2))+smoothstep(.964,.99,fract(cloth.y*2.2));
      float grain = sin(cloth.x*61.0+sin(cloth.y*22.2))*cos(cloth.y*41.0);
      float binding = (1.0-smoothstep(.0,.065,abs(dUnroll-uUnroll)))*smoothstep(.01,.15,uUnroll)*(1.0-smoothstep(.98,1.05,uUnroll));
      diffuseColor.rgb *= 1.0 - rows*.13 + grain*.038;
      diffuseColor.rgb += vec3(.51,.23,.055)*binding;
    `);
  };
  material.customProgramCacheKey=()=>cloth?'journey-cloth':'journey-reveal';
  return material;
}

function terrain(group,m,unroll) {
  const layers=[
    [m.brushedDark,10.04,6.39,-.18,.20],
    [m.brushed,9.88,6.27,.013,.148],
    [m.mapBase,9.67,6.04,.153,.054]
  ];
  for(const [source,width,depth,y,height] of layers){
    const cover=piece(group,boardGeometry(width,depth,height,.29),revealedMaterial(source.clone(),unroll,source===m.mapBase),0,y,0,1,1,1);
    cover.customDepthMaterial=revealedMaterial(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),unroll);
  }
}

function structure(group,m,node,compact) {
  const color=m.matte(node.color,2);
  const ink=m.roof;
  const deck=()=>box(group,m.foundation,0,.07,0,1.15,.14,.92);
  const glow=(x,y,z,w=.15)=>box(group,m.windows,x,y,z,w,.16,.026,false);
  const eave=(x,y,z,w,d,which=ink)=>box(group,which,x,y,z,w,.09,d).rotation.z=.015;
  const roof=(x,y,z,w,h,d,which=ink)=>{
    const lobes=[[-.53,-.28,-.54],[.53,-.28,-.54],[.53,-.28,.54],[-.53,-.28,.54],[-.34,.46,0],[.34,.46,0]];
    const faces=[0,4,5,0,5,1,3,2,5,3,5,4,0,3,4,1,5,2,0,1,2,0,2,3];
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(faces.flatMap(i=>lobes[i]),3));
    geo.computeVertexNormals();
    piece(group,geo,which,x,y,z,w,h,d);
    const from=vec(0,0,0),to=vec(0,0,0),axis=vec(0,1,0);
    const ribs=compact?4:9;
    for(const side of [-1,1])for(let i=0;i<ribs;i++){
      const t=(i/(ribs-1)-.5)*2;
      from.set(x+t*w*.49,y-h*.28+.013,z+side*d*.51);
      to.set(x+t*w*.33,y+h*.43+.013,z+side*d*.019);
      const center=from.clone().lerp(to,.5),direction=to.clone().sub(from);
      const batten=box(group,which,center.x,center.y,center.z,.013,direction.length(),.016,false);
      batten.quaternion.setFromUnitVectors(axis,direction.normalize());
    }
    box(group,which,x,y+h*.47,z,w*.70,.034,.038,false);
  };
  if(node.style==='tower'){
    deck();
    for(let i=0;i<3;i++){
      const wide=1-i*.19,y=.26+i*.29;
      box(group,color,0,y,0,wide,.28,wide*.67);
      eave(0,y+.14,0,wide+.12,wide*.82);
      for(let j=-1;j<=1;j++)glow(j*wide*.24,y,wide*.34,.11);
    }
    roof(0,1.09,0,.45,.43,.41,m.crimson);
    ellipsoid(group,m.ochre,0,1.31,0,.04,.07,.04);
  } else if(node.style==='hall'){
    deck();
    box(group,color,0,.33,0,1.1,.46,.62);
    roof(0,.72,0,.91,.42,.62,m.brown);
    for(let j=-2;j<=2;j++){glow(j*.19,.39,.32,.12);column(group,m.scarlet,j*.22,.30,.41,.025,.38,false);}
    eave(0,.56,.02,1.37,.87,m.brown);
    box(group,m.ivory,0,.14,.55,.44,.09,.27);
  } else if(node.style==='pavilion'){
    for(let i=0;i<3;i++) {
      const wide=1.1-i*.14;
      column(group,m.foundation,0,.045+i*.05,0,wide*.51,.1,false);
    }
    for(const x of [-.34,.34])for(const z of [-.31,.31])column(group,color,x,.40,z,.053,.52);
    ellipsoid(group,m.ochre,0,.47,0,.095,.13,.095);
    roof(0,.78,0,.79,.42,.72,m.pine);
    roof(0,1,0,.48,.33,.45,m.pine);
    eave(0,.60,0,1.14,.90,m.pine);
  } else if(node.style==='twin'){
    deck();
    for(const [x,h] of [[-.30,.81],[.30,.63]]){
      box(group,color,x,.14+h*.5,0,.48,h,.61);
      eave(x,h+.15,0,.56,.71,m.pine);
      for(let i=0;i<3;i++)for(let j=0;j<2;j++)glow(x-.105+j*.21,.30+i*h*.25,.32,.11);
      box(group,m.ivory,x,h+.23,-.11,.25,.06,.25,false);
    }
    box(group,m.foundation,0,.3,.15,.18,.26,.48);
  } else if(node.style==='street'){
    deck();
    for(let i=-1;i<=1;i++){
      const x=i*.38;
      box(group,color,x,.28,0,.32,.34,.56);
      glow(x,.27,.29,.20);
      for(let j=-2;j<=2;j++){
        const awning=box(group,j%2?m.ivory:m.crimson,x+j*.064,.47,.24,.064,.055,.44,false);
        awning.rotation.x=.18;
      }
    }
  } else {
    column(group,m.foundation,0,.075,0,.47,.15);
    column(group,color,0,.175,0,.37,.07);
    if(node.style==='sun'||node.style==='moon'){
      const sun=ellipsoid(group,node.style==='sun'?m.ochre:color,0,.46,0,.21,.22,.20);
      sun.rotation.z=-.2;
      for(let i=0;i<8;i++){
        const a=i/8*TAU;
        const sliver=box(group,node.style==='moon'?m.stitch:m.ochre,Math.sin(a)*.29,.46+Math.cos(a)*.27,.008,.037,.095,.032,false);
        sliver.rotation.z=-a;
      }
    } else if(node.style==='bowl'){
      column(group,m.ivory,0,.245,0,.14,.09);
      piece(group,new T.CylinderGeometry(.28,.13,.21,20),m.crimson,0,.37,0,1,1,1);
      ellipsoid(group,m.ochre,0,.48,0,.24,.04,.20,false);
      for(const x of [-.06,.06])box(group,m.ivory,x,.57,.02,.027,.31,.028,false).rotation.z=-.40;
    } else if(node.style==='book'||node.style==='plan'){
      for(let i=0;i<3;i++){
        const y=.25+i*.10;
        box(group,i===1?m.ivory:color,0,y,0,.53,.082,.37).rotation.y=i*.16;
        box(group,m.stitch,.012,y,.184,.36,.039,.027,false).rotation.y=i*.16;
      }
    } else if(node.style==='vote'){
      for(const x of [-.15,.15]){
        box(group,color,x,.4,0,.2,.39,.27).rotation.z=x*1.7;
        box(group,m.roof,x,.48,.14,.105,.08,.013,false);
      }
    } else {
      const tag=box(group,m.ivory,0,.48,0,.44,.39,.11);
      tag.rotation.z=-.31;
      box(group,m.crimson,0,.49,.064,.28,.07,.024,false).rotation.z=-.31;
    }
  }
  if(node.kind==='venue'){
    const entrance=node.style==='street'?.38:.47;
    board(group,m.brushedDark,0,.040,entrance,.75,.27,.035,.04,.012);
    board(group,m.ivory,0,.078,entrance,.57,.20,.032,.04,.01);
    for(const x of [-.22,.22])box(group,m.brushed,x,.295,entrance+.02,.028,.35,.03,false);
    box(group,m.recess,0,.277,entrance-.03,.42,.27,.064,false);
    box(group,m.windows,0,.302,entrance-.006,.35,.14,.020,false);
    box(group,m.brushed,0,.45,entrance+.025,.50,.034,.045,false);
    board(group,m.ochre,0,.405,entrance+.13,.64,.29,.032,.028,.012);
    board(group,m.foundation,0,.027,entrance+.22,.59,.22,.026,.035,.009);
    const name=texture(192,(ctx,size)=>{
      ctx.fillStyle='#eee1bb';ctx.fillRect(0,0,size,size);
      ctx.font='750 27px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillStyle='#433c2d';ctx.fillText(node.label,size/2,size/2,174);
    },true);
    name.repeat.y=.35;name.offset.y=.325;
    piece(group,new T.PlaneGeometry(.49,.081),new T.MeshBasicMaterial({map:name}),0,.402,entrance+.284,1,1,1,false);
    if(!compact){
      for(const x of [-.14,.14])box(group,m.brushed,x,.331,entrance+.034,.02,.22,.025,false);
      box(group,m.windows,0,.474,entrance+.019,.29,.032,.033,false);
    }
  }
}

function garden(group,m,compact) {
  board(group,m.foundation,0,.011,0,.68,.40,.043,.09);
  const canopy=new T.Group();
  canopy.position.set(-.18,.05,0);
  group.add(canopy);
  column(canopy,m.wood,0,.19,0,.031,.39);
  for(const [x,y,z,s,i] of [[0,.46,0,.22,1],[-.13,.38,.05,.15,2],[.13,.38,.02,.15,0],[.04,.49,-.09,.13,3]]){
    ellipsoid(canopy,m.leaves[i],x,y,z,s,s*.85,s*.9);
  }
  const detail=new T.Group();
  group.add(detail);
  for(let i=0;i<(compact?3:6);i++){
    const x=.03+i*.04,z=Math.sin(i*2.6)*.12;
    column(detail,m.leaves[1],x,.117,z,.009,.15,false);
    ellipsoid(detail,m.flower[i%3],x,.20,z,.036,.022,.035,false);
  }
  return {canopy,detail};
}

function makeMap(root,m,unroll,compact) {
  terrain(root,m,unroll);
  const decorations=[];
  const add=(x,z,build)=>{
    const object=new T.Group();
    object.position.set(x,.22,z);
    root.add(object);
    build(object);
    decorations.push({object,reach:(5.15-x)/10.3});
    return object;
  };
  const anchors=new Map(), facades=new Map(), gardens=[], noteHeights={tower:1.39,hall:1.05,pavilion:1.25,twin:1.18,street:.71};
  const outline=roundedShape(1.62,1.18,.17);
  outline.holes.push(roundedShape(1.54,1.10,.14));
  const outlineGeometry=boardGeometry(1.62,1.18,.007,.17,.003,outline);
  const outlineInk=new T.MeshBasicMaterial({color:'#e9bd73',transparent:true,opacity:.89,depthWrite:false});
  const servingRings=new Map();
  for(const node of journeyNodes) {
    const object=add(node.x,node.z,group=>{
      if(node.kind==='venue'){
        const colors={tower:'#9b7356',hall:'#918257',pavilion:'#668d64',twin:'#527e8e',street:'#926459'};
        const seam=m.matte(colors[node.style],4);
        board(group,m.foundation,0,.008,0,1.68,1.23,.033,.18);
        board(group,seam,0,.046,0,1.56,1.13,.012,.15);

      }
      structure(group,m,node,compact);
      if(node.kind==='venue'){
        const z=node.style==='street'?.54:.63;
        const lit=m.windows.clone();
        board(group,lit,0,.085,z,.32,.052,.012,.018,.007);
        const ring=piece(group,outlineGeometry,outlineInk,0,.070,.006,1,1,1,false);
        ring.visible=false;
        facades.set(node.id,{lit,ring});
      }
      if(node.kind==='meal'){
        const shape=new T.TorusGeometry(.44,.028,6,40);
        const strips=[];
        for(let arc=0;arc<40;arc++)for(let side=0;side<6;side++){
          const offset=(side*40+arc)*6;
          strips.push(...shape.index.array.subarray(offset,offset+6));
        }
        shape.setIndex(strips);
        const meter=piece(group,shape,new T.MeshStandardMaterial({color:node.color,roughness:.56,emissive:node.color,emissiveIntensity:.32}),0,.152,0,1,1,1,false);
        meter.rotation.x=-Math.PI/2;
        meter.visible=false;
        servingRings.set(node.id,meter);
      }
    });
    anchors.set(node.id,{object,height:noteHeights[node.style]??.69});
  }
  // Model the guide as a counter display with parallel aisles and compact seating bays.
  const tileMaterial=revealedMaterial(m.aisle.clone(),unroll);
  const paintMaterial=revealedMaterial(m.trayLine.clone(),unroll);
  const tiles=new T.InstancedMesh(cube,tileMaterial,36),marks=new T.InstancedMesh(cube,paintMaterial,36);
  const matrix=new T.Matrix4();
  for(let i=0;i<36;i++){
    const x=-4.45+(i%18)*.52,z=i<18?-.87:1.02;
    tiles.setMatrixAt(i,matrix.makeScale(.518,.025,.35).setPosition(x,.236,z));
    marks.setMatrixAt(i,matrix.makeScale(.28,.012,.027).setPosition(x,.252,z));
  }
  tiles.receiveShadow=true;root.add(tiles,marks);
  for(const [x,z] of [[-4.34,-2.77],[-2.38,-2.52],[.02,-2.58],[2.30,-2.65],[4.33,-2.30],[-4.38,2.37],[4.34,1.88]]){
    const object=add(x,z,group=>gardens.push({group,...garden(group,m,compact)}));
    object.rotation.y=x*.20;
  }
  for(const x of [-3.9,-1.15,1.18,3.86])add(x,-.56,group=>{
    column(group,m.brushedDark,0,.23,0,.021,.44);
    box(group,m.ochre,0,.46,0,.11,.055,.075);
    box(group,m.windows,0,.424,0,.085,.025,.055,false);
  });
  for(const x of [-4.15,4.17]){
    for(const z of [-.08,1.52])add(x,z,group=>{
      board(group,m.foundation,0,.01,0,.46,.54,.035,.10);
      box(group,m.brushedDark,-.13,.10,0,.032,.16,.36,false);
      box(group,m.brushedDark,.13,.10,0,.032,.16,.36,false);
      board(group,m.ochre,0,.169,0,.34,.37,.028,.05);
    });
  }
  for(const x of [1.95,2.37]){
    add(x,.38,group=>{
      board(group,m.foundation,0,.017,0,.36,.61,.08,.10);
      board(group,m.leaves[2],0,.092,0,.29,.54,.016,.09);
      for(const z of [-.14,.14])ellipsoid(group,m.leaves[0],0,.154,z,.083,.067,.084,false);
    });
  }
  const routes=new Map();
  for(const node of journeyNodes){
    const upper=node.z<0,corridor=upper?-.87:1.02,y=.258;
    const points=[vec(-4.49,y,corridor),vec(node.x,y,corridor),vec(node.x,y,node.z+(node.z>corridor?-.27:.27))];
    const path=routeBand(root,points,m.glowingTrail);
    path.visible=false;
    routes.set(node.id,path);
  }
  return {decorations,routes,anchors,servingRings,facades,gardens};
}

function ticketTexture() {
  return texture(512,(ctx,size)=>{
    const next=random(88);
    ctx.fillStyle='#eee3c8';
    ctx.fillRect(0,0,size,size);
    for(let i=0;i<5700;i++){
      ctx.fillStyle=i%3?'#fff7cb2b':'#a35a3127';
      ctx.fillRect(next()*size,next()*size,1+next()*9,1+next()*3);
    }
    ctx.strokeStyle='#a14d36';
    ctx.lineWidth=4;
    ctx.strokeRect(33,38,446,436);
    ctx.setLineDash([7,5]);ctx.strokeRect(44,53,424,406);ctx.setLineDash([]);
    ctx.textAlign='center';
    ctx.fillStyle='#992e24';ctx.font='900 100px "Microsoft YaHei",sans-serif';
    ctx.fillText('今日饭票',256,176);
    ctx.font='700 37px "Microsoft YaHei",sans-serif';ctx.fillText('郑州大学 · 用餐记录',256,229);
    for(let i=0;i<28;i++){ctx.lineWidth=i%3===0?5:2;ctx.beginPath();ctx.moveTo(68+i*5,322);ctx.lineTo(68+i*5,377);ctx.stroke();}
    ctx.lineWidth=3;ctx.beginPath();ctx.arc(256,376,40,0,TAU);ctx.stroke();
    ctx.beginPath();ctx.moveTo(229,369);ctx.lineTo(282,369);ctx.quadraticCurveTo(256,415,229,369);ctx.stroke();
  },true);
}

function stampTexture(label,color) {
  return texture(192,(ctx,size)=>{
    const mid=size/2;
    ctx.strokeStyle=color;
    ctx.fillStyle=color;
    ctx.lineWidth=6;
    ctx.beginPath();ctx.arc(mid,mid,82,0,TAU);ctx.stroke();
    ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(mid,mid,71,0,TAU);ctx.stroke();
    ctx.font='900 41px "Microsoft YaHei",sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillText(label,mid,mid+3);
  },true);
}

function makePlate(root,m) {
  const arrangement=new T.Group();
  arrangement.position.set(-.40,.04,0);
  root.add(arrangement);
  board(arrangement,m.brushedDark,.34,-.08,0,4.82,3.25,.19,.28,.038);
  board(arrangement,m.brushed,.34,.113,0,4.62,3.04,.075,.25);
  board(arrangement,m.trayLine,.34,.19,0,4.30,2.78,.026,.21);
  const ticket=new T.Group();
  ticket.position.set(.28,.32,.14);
  ticket.rotation.set(0,-.085,-.015);
  arrangement.add(ticket);
  board(ticket,m.paper,0,-.027,0,3.82,2.36,.032,.11,.018);
  const paperInk=ticketTexture(),ctx=paperInk.image.getContext('2d');
  const blank=ctx.getImageData(0,242,512,72);
  let printed='';
  function setReceipt(receipt){
    const line=receipt?.meal?receipt.meal+' · '+(receipt.dish||'待选'):'选餐记录';
    if(line===printed)return;
    printed=line;ctx.putImageData(blank,0,242);
    ctx.font='800 34px "Microsoft YaHei",sans-serif';ctx.fillStyle='#463729';ctx.textAlign='center';
    ctx.fillText(line,256,288,397);paperInk.needsUpdate=true;
  }
  const top=piece(ticket,new T.PlaneGeometry(3.79,2.34),new T.MeshStandardMaterial({map:paperInk,roughness:.84}),0,.027,0,1,1,1,false);
  top.rotation.x=-Math.PI/2;
  for(let i=0;i<18;i++)column(ticket,m.brushedDark,-1.70+i*.2,.028,1.10,.023,.005,false);
  board(arrangement,m.brushed,.15,.36,-1.17,1.38,.31,.06,.07,.019);
  board(arrangement,m.scarlet,.15,.419,-1.20,1.19,.226,.076,.06,.021);
  for(const x of [-.43,.74])column(arrangement,m.ivory,x,.409,-1.17,.048,.043,false);
  const stampMaps={decided:stampTexture('已决定','#a2322c'),eaten:stampTexture('已用餐','#215785')};
  const stamp=piece(ticket,new T.PlaneGeometry(.81,.78),new T.MeshBasicMaterial({map:stampMaps.decided,transparent:true,opacity:0,depthWrite:false}),1.13,.035,.52,1,1,1,false);
  stamp.rotation.set(-Math.PI/2,0,-.17);
  stamp.visible=false;
  const printHead=new T.Group();ticket.add(printHead);
  board(printHead,m.brushedDark,0,.27,0,.18,2.28,.13,.047,.018);
  box(printHead,new T.MeshBasicMaterial({color:'#ffe1aa'}),.12,.248,0,.026,.013,2.05,false);
  return {ticket,stamp,stampMaps,printHead,setReceipt};
}

function createMaterials() {
  const fiber=machinedTexture();
  const grain=counterWoodTexture();
  const standard=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.84,...extra});
  const matte=(color,repeat=1,extra={})=>{
    const bump=fiber.clone();
    bump.wrapS=bump.wrapT=T.RepeatWrapping;bump.repeat.set(repeat,repeat);bump.needsUpdate=true;
    return standard(color,{bumpMap:bump,bumpScale:.042,...extra});
  };
  return {matte,brushed:standard('#c7b9a3',{metalness:.55,roughness:.31,bumpMap:fiber,bumpScale:.012}),brushedDark:standard('#514c42',{metalness:.32,roughness:.48}),
    enamel:new T.MeshPhysicalMaterial({color:'#306654',roughness:.37,clearcoat:.48,clearcoatRoughness:.28,bumpMap:fiber,bumpScale:.004}),trayCream:standard('#fff1ca',{roughness:.34}),trayLine:standard('#62937c',{roughness:.36}),
    mapBase:standard('#bcaa7f',{roughness:.85}),aisle:matte('#6f7063',3),recess:standard('#302922'),
    crimson:matte('#953c36'),scarlet:matte('#aa4a35'),stitch:matte('#d5b887'),ochre:matte('#d7a15a'),
    wood:standard('#956547',{map:grain,roughness:.69}),ivory:matte('#fff0cb'),roof:matte('#4b6859',2),pine:matte('#385b4d',2),
    leaves:['#809367','#658252','#547255','#a0ac70','#657d5f'].map(c=>matte(c)),flower:['#edb073','#bb665a','#eee6b4'].map(c=>standard(c)),
    foundation:matte('#696b54'),glowingTrail:new T.MeshBasicMaterial({color:'#ffe18d',side:T.DoubleSide}),
    windows:standard('#ffd79a',{emissive:'#f59a3d',emissiveIntensity:.36}),brown:matte('#984936'),paper:matte('#eedcc0',2),
    counterTop:standard('#bd976e',{map:grain,roughness:.65}),ground:matte('#2e2421',8)};
}

export function createJourneyScene(host,onLost) {
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('webgl2',{antialias:true,alpha:false});
  if(!context)throw Error('WebGL2 unavailable');
  canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();onLost();});
  const renderer=new T.WebGLRenderer({canvas,context,antialias:true});
  const scene=new T.Scene();
  scene.background=new T.Color('#342923');
  scene.fog=new T.FogExp2('#342923',.019);
  lightWithCounterReflections(renderer,scene);
  const camera=new T.PerspectiveCamera(38,1,.08,120);
  const compact=host.clientWidth<560||(navigator.deviceMemory??8)<=4||(navigator.hardwareConcurrency??8)<=4;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,compact?1:1.5));
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.03;
  host.replaceChildren(canvas);
  const materials=createMaterials();
  const ground=piece(scene,new T.PlaneGeometry(170,170),materials.ground,0,-1.58,0,1,1,1,false);
  ground.rotation.x=-Math.PI/2;
  buildCounterDeck(scene,materials);
  scene.add(new T.HemisphereLight('#fff3dc','#574337',1.47));
  const light=new T.DirectionalLight('#ffe2bb',2.60);
  light.position.set(-4.7,7,4.5);light.castShadow=true;light.shadow.mapSize.setScalar(compact?768:1536);
  Object.assign(light.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:.5,far:24});
  light.shadow.bias=-.00038;light.shadow.normalBias=.021;light.shadow.radius=2;
  scene.add(light);
  const edge=new T.DirectionalLight('#bbd6ce',.88);
  edge.position.set(6,4,-5);scene.add(edge);
  const ceremony=new T.PointLight('#ffb06b',0,9,2);
  ceremony.position.set(.5,3.2,1.6);scene.add(ceremony);
  const roll=new T.Group(),map=new T.Group(),plate=new T.Group();
  const traySlots=buildCounterTray(roll,materials);
  const reveal={value:0};
  const maps=makeMap(map,materials,reveal,compact);
  const {ticket,stamp,stampMaps,printHead,setReceipt}=makePlate(plate,materials);
  scene.add(roll,map,plate);
  const scanLight=new T.PointLight('#ffc67f',0,7,2);
  scene.add(scanLight);
  const scanPlane=new T.Mesh(new T.PlaneGeometry(.26,5.93),new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 p; void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:'varying vec2 p; void main(){float core=exp(-30.0*pow(p.x-.5,2.0));float ends=smoothstep(0.0,.15,p.y)*smoothstep(0.0,.15,1.0-p.y);gl_FragColor=vec4(1.0,.64,.29,core*ends*.78);}'
  }));
  scanPlane.rotation.x=-Math.PI/2;map.add(scanPlane);
  const focus=vec(0,0,0), cartographicFocus=vec(0,0,0), marker=vec(0,0,0), viewPoint=vec(0,0,0);
  const anchor=vec(0,0,0);
  const pointer=new T.Vector2(),ray=new T.Raycaster(),hitBox=new T.Box3(),hit=vec(0,0,0),world=vec(0,0,0);
  const venues=journeyNodes.filter(node=>node.kind==='venue');
  let lastSize='';
  function pick(x,y){
    pointer.set(x*2-1,1-y*2);
    ray.setFromCamera(pointer,camera);
    let chosen=null,nearest=Infinity;
    for(const node of venues){
      const {object,height}=maps.anchors.get(node.id);
      if(!map.visible||!object.visible)continue;
      object.getWorldPosition(world);
      hitBox.min.set(world.x-.56,world.y+.10,world.z-.37);
      hitBox.max.set(world.x+.56,world.y+height-.09,world.z+.57);
      if(!ray.ray.intersectBox(hitBox,hit))continue;
      const distance=ray.ray.origin.distanceToSquared(hit);
      if(distance<nearest){nearest=distance;chosen=node.id;}
    }
    return chosen;
  }
  return {canvas,pick,isLost:()=>context.isContextLost(),render({p,camera:pose,selected,now,width,height,mealCounts={},ticketStatus='',receipt,ink=1,highlight=1}){
    const key=width+'x'+height;
    if(key!==lastSize){
      lastSize=key;renderer.setSize(width,height,false);
      camera.aspect=width/height;camera.updateProjectionMatrix();
    }
    const spread=smooth(.04,.95,p), fold=smooth(1.02,1.88,p);
    const closing=smooth(1.35,2,p), birth=smooth(1.24,1.85,p), opening=smooth(0,.84,p);
    roll.visible=p<1.14;
    roll.position.set(-opening*6.35,-.18-opening*.50,.23);
    roll.rotation.set(0,-opening*.033,opening*.027);
    reveal.value=spread*1.10*(1-fold);
    map.visible=reveal.value>.003;
    map.position.set(0,-(1-spread)*.48-fold*.88,-(1-spread)*.62-fold*1.16);
    scanPlane.visible=reveal.value>.06&&reveal.value<.985;
    scanPlane.position.set(5.15-reveal.value*10.3,.241,0);
    scanLight.position.set(scanPlane.position.x,.72,map.position.z);
    scanLight.intensity=scanPlane.visible?2.3:0;
    for(const {object,reach} of maps.decorations){
      const show=smooth(reach-.08,reach+.045,reveal.value);
      object.visible=show>.012;
      object.scale.setScalar(Math.max(.001,show));
    }
    const near=1-smooth(.60,.82,pose.zoom);
    const closeView=map.visible&&p>.96&&p<1.11&&near>.01;
    const tick=now*.001;
    for(const [id,{lit,ring}] of maps.facades){
      ring.visible=id===selected&&spread>.91&&fold<.1;
      lit.emissiveIntensity=ring.visible?.56+.78*(1-highlight):.24;
    }
    for(const [i,{group,canopy,detail}] of maps.gardens.entries()){
      const detailAmount=closeView?near*(1-pose.focus*smooth(1.50,2.65,Math.abs(group.position.x-pose.x))):0;
      detail.visible=detailAmount>.02;
      detail.scale.setScalar(Math.max(.02,detailAmount));
      canopy.rotation.z=now?Math.sin(tick*1.6+i*1.7)*.061*detailAmount:0;
      detail.rotation.x=now?Math.sin(tick*2.2+i)*.12*detailAmount:0;
    }
    for(const [id,path] of maps.routes){
      path.visible=id===selected&&reveal.value>.36;
      if(path.visible){
        const segments=path.geometry.index.count/6;
        path.geometry.setDrawRange(0,Math.floor(segments*smooth(0,1,highlight))*6);
      }
    }
    const maxCount=Math.max(1,...Object.values(mealCounts));
    for(const [id,meter] of maps.servingRings){
      const active=mealCounts[id]??0;
      meter.visible=active>0;
      if(meter.visible)meter.geometry.setDrawRange(0,Math.ceil(active/maxCount*40)*6*6);
    }
    plate.visible=p>1.19;
    plate.rotation.y=(1-closing)*-.25;
    plate.position.set((1-birth)*3.25,blend(-1.12,-.37,birth),(1-birth)*.86);
    if(plate.visible)setReceipt(receipt);
    ticket.rotation.z=-.015+Math.sin(now*.009)*.020*(1-closing);
    const hasStamp=closing>.83&&!!stampMaps[ticketStatus];
    stamp.visible=hasStamp&&ink>.46;
    printHead.visible=hasStamp&&ink<.75;
    if(printHead.visible)printHead.position.x=blend(-1.67,1.75,smooth(0,.78,ink));
    if(stamp.visible){
      stamp.material.map=stampMaps[ticketStatus];
      stamp.material.opacity=smooth(.48,.71,ink)*.92;
      stamp.scale.setScalar(1+(1-smooth(0,.78,ink))*.28);
      stamp.position.y=.035+(1-smooth(0,.41,ink))*.16;
    }
    ceremony.intensity=closing*7.5;

    const tall=height/width;
    cartographicFocus.set(pose.x,.14+pose.focus*.34,pose.z);
    const plateau=smooth(.04,.95,p), finish=smooth(1.08,1.94,p);
    focus.set(.10,-.14,.12).lerp(cartographicFocus,plateau).lerp(anchor.set(.02,.06,.03),finish);
    const distance=blend(blend(8.54,13.3,plateau),8.08,finish) * pose.zoom * Math.max(1,(tall+.17)*1.04);
    const yaw=blend(blend(.33,.19,plateau),.24,finish)+pose.yaw;
    const angle=blend(blend(.71,.76,plateau),.82,finish)+pose.pitch;
    camera.position.copy(focus).add(viewPoint.set(Math.sin(yaw)*Math.cos(angle)*distance,Math.sin(angle)*distance,Math.cos(yaw)*Math.cos(angle)*distance));
    camera.lookAt(focus);
    renderer.render(scene,camera);
    const project=node=>{
      const {object,height:top}=maps.anchors.get(node.id);
      marker.set(0,top,0);
      object.localToWorld(marker);
      marker.project(camera);
      return [(marker.x*.5+.5)*width,(.5-marker.y*.5)*height,object.visible&&marker.z<1];
    };
    project.slots=traySlots.map(slot=>{marker.copy(slot);roll.localToWorld(marker);marker.project(camera);return [(marker.x*.5+.5)*width,(.5-marker.y*.5)*height];});
    marker.set(2.97,.23,0);roll.localToWorld(marker);marker.project(camera);
    project.handle=[(marker.x*.5+.5)*width,(.5-marker.y*.5)*height];
    return project;
  }};
}
