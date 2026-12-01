import {
  ACESFilmicToneMapping, AmbientLight, BoxGeometry, CanvasTexture, Color, CylinderGeometry, DirectionalLight,
  ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PointLight,
  PCFShadowMap, PlaneGeometry, RepeatWrapping, Scene, Shape, SRGBColorSpace, TextureLoader,
  WebGLRenderer,
} from './assets/canteen/three.module.min.js';
import {counterWoodTexture,lightWithCounterReflections} from './studio-light.js';

const palettes = {
  breakfast: {steel:0x8e4533, slat:0xbca18b, lamp:0xffd996, glow:0xffad5f},
  lunch: {steel:0x426b5a, slat:0x9d9682, lamp:0xffe0a0, glow:0xffbc67},
  dinner: {steel:0x365150, slat:0x777d6b, lamp:0xffcb89, glow:0xff9e54},
};

function material(color, settings={}) {
  return new MeshStandardMaterial({color, roughness:.76, ...settings});
}
function plateGeometry(width, height, depth, bevel) {
  const outline = new Shape();
  outline.moveTo(-width/2,-height/2);
  outline.lineTo(width/2,-height/2);
  outline.lineTo(width/2,height/2);
  outline.lineTo(-width/2,height/2);
  outline.closePath();
  return new ExtrudeGeometry(outline,{depth,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:4});
}
function mesh(parent, geometry, surface, x, y, z) {
  const object = new Mesh(geometry,surface);
  object.position.set(x,y,z);
  parent.add(object);
  return object;
}

function ticketPrint() {
  const canvas = document.createElement('canvas');
  canvas.width=256; canvas.height=512;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff0cc'; ctx.fillRect(0,0,256,512);
  ctx.fillStyle='#e34536'; ctx.fillRect(0,0,256,94);
  ctx.strokeStyle='#2454c6'; ctx.lineWidth=4; ctx.strokeRect(21,119,214,356);
  ctx.textAlign='center';
  ctx.fillStyle='#fff3d8'; ctx.font='850 36px Microsoft YaHei, sans-serif'; ctx.fillText('郑大吃什么',128,59);
  ctx.fillStyle='#26316c'; ctx.font='900 67px Microsoft YaHei, sans-serif'; ctx.fillText('饭票',128,227);
  ctx.font='700 29px Microsoft YaHei, sans-serif'; ctx.fillText('今日取餐',128,291);
  ctx.setLineDash([8,7]);ctx.beginPath();ctx.moveTo(39,346);ctx.lineTo(217,346);ctx.stroke();
  ctx.font='800 29px monospace';ctx.fillText('MEAL TICKET',128,410);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace=SRGBColorSpace;
  return texture;
}
function contactShadow() {
  const tile=document.createElement('canvas');tile.width=128;tile.height=64;
  const ctx=tile.getContext('2d');
  ctx.scale(1,.5);
  const ink=ctx.createRadialGradient(64,64,7,64,64,64);
  ink.addColorStop(0,'rgba(15,18,50,.77)');
  ink.addColorStop(.5,'rgba(15,18,50,.31)');
  ink.addColorStop(1,'rgba(15,18,50,0)');
  ctx.fillStyle=ink;ctx.fillRect(0,0,128,128);
  return new CanvasTexture(tile);
}

export function createWindowModel(host) {
  const canvas=document.createElement('canvas');
  let renderer;
  try {
    const context=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if (!context) return null;
    renderer=new WebGLRenderer({canvas,context,alpha:true,antialias:true});
  } catch { return null; }
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=PCFShadowMap;
  renderer.toneMapping=ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.04;
  renderer.setClearColor(0x000000,0);
  const scene=new Scene(), stall=new Group();
  lightWithCounterReflections(renderer,scene);
  scene.add(stall);
  scene.add(new AmbientLight(0xffead5,.98));
  const key=new DirectionalLight(0xffe2b5,2.12);
  key.position.set(-3.5,6,8);key.castShadow=true;key.shadow.mapSize.setScalar(host.clientWidth<540?768:1024);
  key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=4;key.shadow.camera.bottom=-4;
  key.shadow.normalBias=.020;key.shadow.bias=-.0003;key.shadow.radius=2;scene.add(key);
  const fill=new DirectionalLight(0xc6d7ca,.61);fill.position.set(5,1,3);scene.add(fill);
  const warm=new PointLight(0xffb36b,0,5,2);warm.position.set(-.32,1.05,1.08);scene.add(warm);

  const camera=new OrthographicCamera(-4,4,3,-3,.1,40);
  camera.position.set(1.48,1.03,12); camera.lookAt(0,.09,0);
  const ink=material(0x3b2a24), navy=material(0x302a24), creme=material(0xe2bb8e),
    edge=material(0xf7d9ad), pillar=material(0x526b59,{metalness:.26,roughness:.38}), slat=material(0xa99a85,{metalness:.48,roughness:.34}),
    copper=material(0xbb906b,{metalness:.58,roughness:.31}), red=material(0xa14a3a),
    bolt=material(0xe5c89b,{metalness:.63,roughness:.33});
  const glaze=new MeshBasicMaterial({color:0xffd489,transparent:true,opacity:0,depthWrite:false});
  const shadow=new MeshBasicMaterial({map:contactShadow(),transparent:true,depthWrite:false,opacity:.88});
  mesh(stall,new PlaneGeometry(7.3,3),shadow,-.04,-1.69,-.52);

  const slab=(w,h,depth,b,x,y,z,surface)=>{
    const item=mesh(stall,plateGeometry(w,h,depth,b),surface,x,y,z);
    item.castShadow=true;item.receiveShadow=true;
    return item;
  };
  slab(5.95,3.44,.34,.14,0,.04,-.48,ink);
  slab(5.6,3.13,.08,.09,0,.03,-.16,navy);
  slab(4.8,2.59,.035,.055,0,-.04,-.02,material(0x644534));
  const tiles=new InstancedMesh(plateGeometry(.451,.385,.014,.009),material(0xb79875,{roughness:.42}),60),transform=new Matrix4();
  const tileColor=new Color();
  for(let i=0;i<tiles.count;i++){
    tiles.setMatrixAt(i,transform.makeTranslation((i%10-4.5)*.471,(Math.floor(i/10)-2.5)*.405,.034));
    tiles.setColorAt(i,tileColor.setScalar(.84+((i*17+7)%13)/100));
  }
  tiles.receiveShadow=true;stall.add(tiles);
  // The service opening has an inner reveal, a guide rail and a raised exterior frame.
  for(const side of [-1,1]){
    slab(.19,2.63,.2,.03,side*2.4,-.06,.03,creme);
    slab(.52,3.1,.30,.077,side*2.69,.015,.15,pillar);
    slab(.085,2.58,.16,.021,side*2.36,-.02,.29,copper);
    slab(.088,2.83,.06,.02,side*2.83,.08,.45,edge);
  }
  slab(5.88,.47,.42,.075,0,1.51,.08,pillar);
  slab(5.48,.14,.18,.027,0,1.335,.46,edge);
  slab(6.13,.37,.55,.095,0,-1.52,.03,red);
  slab(5.86,.103,.12,.03,0,-1.39,.59,creme);
  slab(5.55,.22,.18,.04,0,-1.475,.55,pillar);
  const timber=material(0xc29b76,{map:counterWoodTexture(),roughness:.71});
  slab(6.26,.102,.83,.04,0,-1.35,.33,timber);
  for(const x of [-2.31,2.31]){
    const frame=slab(.045,2.42,.13,.013,x,-.03,.20,ink);
    frame.castShadow=false;
  }
  slab(4.72,.085,.17,.027,0,1.17,.25,copper);
  slab(5.66,.045,.18,.018,0,-1.32,.87,copper);
  const brassEdge=slab(5.38,.023,.038,.008,0,-1.278,.927,bolt);
  brassEdge.castShadow=false;
  for(const x of [-2.08,2.08]){
    slab(.28,.07,.42,.019,x,-.94,.403,copper);
    slab(.34,.04,.47,.02,x,-.89,.475,edge);
  }
  slab(3.38,.65,.10,.07,-.65,1.83,.49,red);
  const marquee=slab(3.22,.48,.06,.033,-.65,1.84,.62,creme);
  marquee.rotation.z=-.035;
  const studs=new CylinderGeometry(.047,.047,.07,12);
  const slots=new BoxGeometry(.052,.012,.009);
  for(const x of [-2.72,2.72]) for(const y of [-1.21,-.66,.65,1.22]){
    const rivet=mesh(stall,studs,bolt,x,y,.55);rivet.rotation.x=Math.PI/2;
    const groove=mesh(stall,slots,ink,x,y,.59);groove.rotation.z=(x+y)*.4;
  }
  for(let i=0;i<10;i++){
    const batten=slab(.18,.31,.10,.026,-2.07+i*.46,1.58,.47,i%2?creme:red);
    batten.rotation.z=-.09;
  }
  const lampMaterial=material(0xffd489,{roughness:.42,emissive:0xffbc69,emissiveIntensity:.075});
  slab(3.62,.12,.09,.035,0,1.211,.42,lampMaterial);
  mesh(stall,new PlaneGeometry(4.68,2.43),glaze,0,-.015,.02);
  const curtain=new Group();stall.add(curtain);
  const blades = [];
  const bladeShape=plateGeometry(4.63,.154,.09,.022);
  const foldShape=new BoxGeometry(4.6,.018,.021);
  for(let i=0;i<14;i++){
    const blade = new Group();
    curtain.add(blade);blades.push(blade);
    mesh(blade,bladeShape,slat,0,0,.17).castShadow=true;
    mesh(blade,foldShape,ink,0,-.075,.261);
  }
  const handle=mesh(curtain,plateGeometry(4.64,.12,.13,.03),copper,0,-1.195,.17);
  const print=ticketPrint();
  const ticketSurface=new MeshStandardMaterial({map:print,roughness:.92,side:2});
  const paperGeo=new PlaneGeometry(1.03,1,14,26);
  const paper=mesh(stall,paperGeo,ticketSurface,.99,-.84,.72);
  paper.castShadow=true;paper.receiveShadow=true;
  const ticketPositions=paperGeo.attributes.position;

  new TextureLoader().load(new URL('./assets/canteen/paper.webp',import.meta.url).href,texture=>{
    texture.wrapS=texture.wrapT=RepeatWrapping;
    texture.anisotropy=renderer.capabilities.getMaxAnisotropy();
    ticketSurface.roughnessMap=texture;
    ticketSurface.bumpMap=texture;ticketSurface.bumpScale=.021;ticketSurface.needsUpdate=true;
    for(const surface of [creme,pillar,slat,red]){
      surface.bumpMap=texture;surface.bumpScale=.014;surface.needsUpdate=true;
    }
    paint();
  },undefined,()=>{});
  let active=true, visible=true, frame=0, currentMeal;
  function drawFrame() {
    frame=0;
    if (!active || !visible || !host.clientWidth) return;
    renderer.render(scene,camera);
    if (!host.dataset.modelReady) {
      host.dataset.modelReady='true';
      host.parentElement.dataset.renderer='webgl';
    }
  }
  function paint() {
    if (active && visible && !frame) frame=requestAnimationFrame(drawFrame);
  }
  function resize() {
    const w=host.clientWidth,h=host.clientHeight;
    if(!w||!h || !active)return;
    const aspect=w/h;
    const halfW=Math.max(3.46,aspect*2.34),halfH=halfW/aspect;
    camera.left=-halfW;camera.right=halfW;camera.top=halfH;camera.bottom=-halfH;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio,innerWidth<=600?1.4:1.7));
    renderer.setSize(w,h,false);
    paint();
  }
  function setPose(door, pull, meal) {
    if(currentMeal!==meal){
      const palette=palettes[meal]??palettes.lunch;
      pillar.color.setHex(palette.steel);slat.color.setHex(palette.slat);
      lampMaterial.color.setHex(palette.lamp);lampMaterial.emissive.setHex(palette.glow);
      glaze.color=new Color(palette.glow);currentMeal=meal;
    }
    const shift=door*2.67;
    blades.forEach((blade,index)=>{
      const y=-1.12+index*.169+shift;
      blade.position.y=y;
      blade.visible=y<1.257;blade.rotation.x=Math.max(0,y-1.05)*.9;
    });
    handle.position.y=-1.215+shift;handle.visible=handle.position.y<1.26;
    lampMaterial.emissiveIntensity=.10+Math.pow(door,1.28)*.88;
    glaze.opacity=door*.072;
    warm.intensity=Math.pow(door,1.55)*5.6;
    const length=1.02+pull*.46;
    for(let i=0;i<ticketPositions.count;i++){
      const t=1-paperGeo.attributes.uv.getY(i);
      const x=(paperGeo.attributes.uv.getX(i)-.5)*1.03;
      ticketPositions.setXYZ(i,x-t*.18,-t*length,Math.sin(t*Math.PI)*(.17+pull*.07)+t*t*.30);
    }
    ticketPositions.needsUpdate=true;paperGeo.computeVertexNormals();
    paper.position.y=-.48+door*.14;
    paper.rotation.z=-.13+pull*.09;
    paper.visible=door<.66;
    paint();
  }
  host.append(canvas);
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();active=false;
    cancelAnimationFrame(frame);
    host.hidden=true;host.parentElement.dataset.renderer='flat';
  },{once:true});
  new ResizeObserver(resize).observe(host);
  resize();setPose(0,0,'lunch');
  return {setPose,setVisible(show){visible=show;if(show)paint();else{cancelAnimationFrame(frame);frame=0;}}};
}
