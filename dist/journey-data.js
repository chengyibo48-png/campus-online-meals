import {areas, commercialStreet, restaurantRegistry} from './venue-registry.js';

export const journeyStages = ['roll', 'map', 'plate'];
export const journeyCopy = [
  {name:'选餐托盘', hint:'推荐的菜会落到托盘里。滑动标尺或点击，即可打开校园导览。', action:'打开校园导览'},
  {name:'校园餐饮导览', hint:'横拖旋转，双指缩放。点选地点、餐次或饭本功能。', action:'打开今日饭票'},
  {name:'我的饭票', hint:'确认餐品和记录用餐会留下不同印记。', action:'回到校园导览'}
];

const area = (id, x, z, color, style) => ({
  id, x, z, color, style, group:'校园地点', kind:'venue', area:id,
  label:areas.find(item => item.id === id).name,
  note:restaurantRegistry.filter(item => item.areaId === id).map(item => item.name).join('、'),
  action:'查看餐厅资料'
});

export const journeyNodes = [
  area('songyuan', -3.52, -1.99, '#ffa469', 'tower'),
  area('juyuan', -1.16, -1.99, '#f5cf73', 'hall'),
  area('heyuan', 1.15, -1.99, '#8ce0ba', 'pavilion'),
  area('liuyuan', 3.54, -1.99, '#86caff', 'twin'),
  {id:'street', label:commercialStreet.name, group:'校园地点', kind:'venue', area:'commercial', x:3.52, z:.33, color:'#ff967d', style:'street', note:commercialStreet.location, action:'查看街区资料'},
  {id:'breakfast', label:'早餐', group:'按餐次选', kind:'meal', x:-2.80, z:1.96, color:'#f7c16e', style:'sun', note:'看看适合早餐的主餐灵感。', action:'去选早餐'},
  {id:'lunch', label:'午餐', group:'按餐次选', kind:'meal', x:0, z:1.96, color:'#ff987b', style:'bowl', note:'按口味挑一顿午餐。', action:'去选午餐'},
  {id:'dinner', label:'晚餐', group:'按餐次选', kind:'meal', x:2.78, z:1.96, color:'#bdafff', style:'moon', note:'给今天挑一顿晚餐。', action:'去选晚餐'},
  {id:'menu', label:'逛菜单', group:'饭本工具', kind:'menu', x:-3.55, z:.32, color:'#90c7ff', style:'book', note:'按菜名、口味和种类找灵感。', action:'打开菜单'},
  {id:'vote', label:'对照轮投', group:'饭本工具', kind:'vote', x:-2.00, z:.32, color:'#ffb37c', style:'vote', note:'挑两道不同主餐，对照后可在同一设备上轮流投票。', action:'挑两道对照'},
  {id:'ticket', label:'今日饭票', group:'饭本工具', kind:'plate', x:-.47, z:.32, color:'#ffe093', style:'ticket', note:'查看今天的餐食决定，确认或补记实际用餐。', action:'打开今日饭票'},
  {id:'plan', label:'一周计划', group:'饭本工具', kind:'plan', x:1.15, z:.32, color:'#a8dba6', style:'plan', note:'在饭本里安排一周，保留已经定好的餐。', action:'打开一周计划'}
];

export const journeyNodeById = new Map(journeyNodes.map(node => [node.id, node]));
export const stageIndex = value => Math.max(0, journeyStages.indexOf(value));
export const pullTravel = width => Math.min(190, Math.max(96, width * .25));
export const pullRatio = (dx, dy, width) => Math.min(1, Math.max(0, (dx * .76 + dy * .65) / pullTravel(width)));
export const commitsPull = ratio => ratio >= .4;

export function sampleJourneyMotion(from,to,fraction,slope=0){
 const t=Math.min(1,Math.max(0,fraction)), speed=Math.min(2.6,Math.max(0,slope));
 const t2=t*t,t3=t2*t;
 return {
  position:from+(to-from)*(3*t2-2*t3+speed*(t3-2*t2+t)),
  derivative:(to-from)*(6*t-6*t2+speed*(3*t2-4*t+1)),
 };
}
