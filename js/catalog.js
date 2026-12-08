import{DATA}from'./data.js';
import{footprintOf,socketsMatch}from'./rules.js';
import{aabb}from'./geom.js';
export const TABS=['Bunkers','Facilities','Vehicles','World','Items'];
export const CATEGORY_TAB={Defense:'Bunkers',Bunker:'Bunkers',Other:'Bunkers',Facility:'Facilities',Mining:'Facilities',
Liquids:'Facilities',Power:'Facilities',Foundation:'Facilities',Shippables:'Facilities',Vehicle:'Vehicles',Vehicles:'Vehicles',
Item:'Items',Items:'Items',World:'World'};
export const TAB_RULES=[
['Vehicles',/vehicle|tank|truck|ship|boat|train|aircraft|plane/i],
['Items',/^item|items$|crate|ammo|weapon item/i],
['World',/world|marker|annotation|map/i],
['Facilities',/production|facilit|factory|refiner|power|liquid|pipe|harvest|shippable|foundation|mine|oil|assembly|industrial/i],
];
export const GROUP_ORDER=['Bunker bases','Bunker pieces','Bunkers','Trenches','Fills','Defenses','Defense','Entrenchments','Walls & obstacles',
'Field structures','Deployables','Mines','Weaponry','Utilities','Utility','Medical','Facilities','Mining','Harvesters','Power','Pipes & liquids',
'Liquid','Foundations','Rails','Emplacements','Storage & logistics','Large prefab parts','Shippables','Logistics','Armour','Markers','Items','Other'];
export const CATEGORY_COLORS={
Defense:'#7a6a52',Utility:'#5f7a8a',Foundation:'#8a8a80',Production:'#8a6a4a',Power:'#a08a3a',Liquid:'#3f6f8f',
Shippables:'#6a5f8a',Vehicle:'#4f6f4f',Item:'#806060',World:'#a04050',Bunker:'#7f6e55',Facility:'#8a6a4a',Mining:'#7a6040',
Liquids:'#3f6f8f',Other:'#6a6a6a',
};
const RANGE_SKIP=/MaxReachability|SourceRadius|MinRadius|MaxRadius|Capsule|Sample|Footprint|MinUpgradeTargetDistance|MaxTargetDistance|ViewableDistance/i;
const ROCKET_RANGE_CM=650000;
const STRATEGIC={
LRArtillery:[['Storm Cannon range','LongRangeArtillery.MaxDistance'],['Storm Cannon minimum','LongRangeArtillery.MinDistance']],
IntelCenter:[['Intel range','IntelCenter.MaxDistance'],['Intel minimum','IntelCenter.MinDistance']],
WeatherStation:[['Weather range','WeatherStation.MaxDistance']],
RocketSite:[['Rocket range',ROCKET_RANGE_CM]],
};
const STRATEGIC_PART={};
export const LAYER_RANGES=new Set(['AA range','Storm Cannon range','Storm Cannon minimum','Intel range','Intel minimum','Weather range','Rocket range']);
const AA_RANGE={EmplacedAAC:['EmplacedAACGunner.MaxDistance',5],EmplacedAAW:['EmplacedAAWGunner.MaxDistance',5]};
export class Catalog{
constructor(json){
this.json=json||{};
this.placeholder=!!this.json.placeholder;
this.resources=this.json.resources||{};
this.list=(this.json.structures||[]).filter(s=>s&&s.code);
this.byCode=new Map(this.list.map(s=>[s.code,s]));
this.images=new Map();
for(const s of this.list){
s._tab=s.tab||tabOf(s);
s._group=s.group||s.category||'Other';
s._fp=footprintOf(s);
s._bb=aabb(s._fp);
s._lowerTier=Array.isArray(s.upgradesTo)&&s.upgradesTo.length>0;
s._upgrade=!!s.upgradesFrom;
s._sockets=connectSockets(s);
s._allSockets=buildSockets(s);
const sn=(s.sockets||[]).map(so=>String(so.name||'').split('/').pop());
s._fortCell=['FrontFortSocket','BackFortSocket','LeftFortSocket','RightFortSocket'].every(n=>sn.includes(n));
s._ranges=Object.entries(s.ranges||{}).filter(([k,v])=>v>0&&!RANGE_SKIP.test(k)).map(([k,v])=>[k.split('.').pop(),v]);
const aa=AA_RANGE[s.code];
if(aa&&s.ranges&&s.ranges[aa[0]]>0)s._ranges.unshift(['AA range',s.ranges[aa[0]]*aa[1]]);
}
for(const s of this.list){
const src=STRATEGIC[s.code]?s:this.byCode.get(STRATEGIC_PART[s.code]),spec=src&&STRATEGIC[src.code];
if(!spec)continue;
const named=spec.map(([k,v])=>[k,typeof v==='number'?v:(src.ranges||{})[v]]).filter(([,v])=>v>0);
const used=new Set(spec.map(([,v])=>typeof v==='string'?v.split('.').pop():null));
s._ranges=[...named,...s._ranges.filter(([k])=>!used.has(k))];
}
}
get(code){return this.byCode.get(code);}
swapOptions(def){
if(!def||!def._fortCell)return[];
return this.list.filter(s=>s._fortCell&&s.tier===def.tier&&s.code!==def.code).sort((a,b)=>(a.title||a.code).localeCompare(b.title||b.code));
}
grouped(tab,{faction='all',tier3=true,previous=true,upgrades=true,search=''}={}){
const q=search.trim().toLowerCase();
const groups=new Map();
for(const s of this.list){
if(s._tab!==tab)continue;
if(faction!=='all'&&s.faction&&s.faction!=='N'&&s.faction!==faction)continue;
if(s._lowerTier){if(!previous)continue;}
else if(s._upgrade){if((s.tier||1)>=3?!tier3:!upgrades)continue;}
if(q&&!((s.title||'')+' '+s.code+' '+s._group).toLowerCase().includes(q))continue;
if(!groups.has(s._group))groups.set(s._group,[]);
groups.get(s._group).push(s);
}
const order=g=>{const i=GROUP_ORDER.indexOf(g);return i<0?1000:i;};
return[...groups.entries()].sort((a,b)=>order(a[0])-order(b[0])||a[0].localeCompare(b[0]))
.map(([group,items])=>({group,items:items.sort((a,b)=>(a.tier||1)-(b.tier||1)||(a.title||'').localeCompare(b.title||''))}));
}
iconUrl(s){return s&&s.icon?DATA+s.icon:null;}
resourceTitle(code){return(this.resources[code]&&this.resources[code].title)||code.replace(/([a-z])([A-Z])/g,'$1 $2');}
resourceIcon(code){const r=this.resources[code];return r&&r.icon?DATA+r.icon:null;}
topdown(s,onload){
if(!s||!s.topdown)return null;
let e=this.images.get(s.code);
if(!e){
e={img:new Image(),ok:false};
e.img.onload=()=>{e.ok=true;onload&&onload();};
e.img.src=DATA+s.topdown;
this.images.set(s.code,e);
}
return e.ok?e.img:null;
}
color(s){return CATEGORY_COLORS[s&&s.category]||'#6a6a6a';}
costOf(items){
const out={};
for(const it of items){
if(it.type!=='structure')continue;
const s=this.get(it.code);
for(const[k,v]of Object.entries((s&&s.cost)||{}))out[k]=(out[k]||0)+v;
}
return out;
}
}
function tabOf(s){
if(CATEGORY_TAB[s.category])return CATEGORY_TAB[s.category];
const text=(s.category||'')+' '+(s.group||'');
for(const[tab,re]of TAB_RULES)if(re.test(text))return tab;
return'Bunkers';
}
function connectSockets(s){
const out=[],tagged=(s.sockets||[]).some(x=>x&&x.tags);
for(const so of s.sockets||[]){
if(!so||!Array.isArray(so.p))continue;
if(so.type==='TemplateComponent'||/FoundationSocket$/i.test(so.name||''))continue;
const tags=(so.tags||[]).filter(t=>t&&t.SocketTypeMask!=null)
.map(t=>({mask:BigInt(Math.round(t.SocketTypeMask)),cat:BigInt(Math.round(t.SocketTypeCategory||0)),tag:t.Tag&&t.Tag!=='None'?t.Tag:null}));
if(tagged&&!tags.length)continue;
let p=[so.p[0],so.p[1]];
if(Math.hypot(p[0],p[1])<1)p=edgePoint(s._fp,so.yaw||0)||p;
out.push({name:so.name,p,yaw:so.yaw||0,type:so.type||'',tags});
}
return out;
}
function buildSockets(s){
const out=[];
for(const so of s.sockets||[]){
if(!so||!Array.isArray(so.p)||so.type==='TemplateComponent')continue;
let p=[so.p[0],so.p[1],so.p[2]||0];
if(Math.hypot(p[0],p[1])<1&&!/FoundationSocket$/i.test(so.name||'')&&(so.tags||[]).length){
const e=edgePoint(s._fp,so.yaw||0);
if(e)p=[e[0],e[1],p[2]];
}
const tags=(so.tags||[]).filter(t=>t&&t.SocketTypeMask!=null)
.map(t=>({mask:BigInt(Math.round(t.SocketTypeMask)),cat:BigInt(Math.round(t.SocketTypeCategory||0))}));
out.push({name:so.name,p,yaw:so.yaw||0,type:so.type||'',props:so.props||{},tags});
}
return out;
}
function edgePoint(poly,yaw){
const dx=Math.cos(yaw*Math.PI/180),dy=Math.sin(yaw*Math.PI/180);
const pr=poly.map(p=>p[0]*dx+p[1]*dy),max=Math.max(...pr);
if(!(max>0))return null;
let best=max,bestN=0;
for(const v of pr){
if(v<0.85*max)continue;
const n=pr.filter(w=>Math.abs(w-v)<=5).length;
if(n>bestN||(n===bestN&&v<best)){best=v;bestN=n;}
}
return[Math.round(dx*best),Math.round(dy*best)];
}
export{socketsMatch};
