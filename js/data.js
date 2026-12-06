import{fetchJSON,STATIC,SITE_MANIFEST,CACHE}from'./util.js';
import{decodePNG}from'./png16.js';
import{Terrain}from'./terrain.js';
import{aabb,isConvex,area}from'./geom.js';
import{GridIndex}from'./spatial.js';
export let DATA=STATIC?'data/':'/data/';
export let ASSET_MODE=STATIC?'own':'game';
export function setAssetMode(mode){
ASSET_MODE=STATIC||mode==='own'?'own':'game';
DATA=STATIC?siteData():ASSET_MODE==='own'?'/data/public/':'/data/';
}
let site=null;
const siteData=()=>site&&typeof site.data==='string'&&/^d\/[0-9a-f]{6,64}\/$/.test(site.data)?site.data:'data/';
export async function loadInfo(){
if(STATIC){
try{site=site||await fetchJSON(SITE_MANIFEST);}catch(e){site={hexes:{}};}
DATA=siteData();
return Object.assign({},site,{static:true,ownOnly:true,hasPublic:true,meshLibrary:false,hexes:undefined});
}
try{return await fetchJSON('/api/info');}catch(e){return{};}
}
export async function loadIndex(){
try{
const j=await fetchJSON(DATA+'index.json');
return{source:j.source||'data',hexes:(j.hexes||[]).filter(h=>h&&h.name)};
}catch(e){return{source:null,hexes:[],error:e.message};}
}
export async function loadStructures(){
try{return await fetchJSON(DATA+'structures.json');}catch(e){return{structures:[],error:e.message};}
}
function loadImage(url){
return new Promise(res=>{
const im=new Image();
im.onload=()=>res(im);
im.onerror=()=>res(null);
im.src=url;
});
}
async function fetchBuf(url){
const r=await fetch(url,{cache:CACHE});
if(!r.ok)throw new Error(url+': HTTP '+r.status);
return r.arrayBuffer();
}
export async function loadHex(name,progress=()=>{}){
const base=DATA+'hexes/'+encodeURIComponent(name)+'/';
const warnings=[];
let list={source:null,files:[]};
const own=ASSET_MODE==='own';
if(STATIC)list={source:'public',files:((site&&site.hexes)||{})[name]||[]};
else try{list=await fetchJSON('/api/hex/'+encodeURIComponent(name)+(own?'?set=public':''));}catch(e){warnings.push('file list: '+e.message);}
const files=new Set(list.files||[]);
const has=f=>files.has(f);
progress('hex.json');
let hex={name,title:name};
if(has('hex.json'))try{hex=Object.assign(hex,await fetchJSON(base+'hex.json'));}catch(e){warnings.push(e.message);}
progress('heights');
let heightPng=null;
if(has('height.png'))try{heightPng=await decodePNG(await fetchBuf(base+'height.png'));}catch(e){warnings.push('height.png: '+e.message);}
if(heightPng&&!hex.size)hex.size=[heightPng.width,heightPng.height];
const terrain=new Terrain(hex,heightPng);
const rocksFile=has('rocks.png')?'rocks.png':!own&&has('rocktop.png')?'rocktop.png':null;
if(rocksFile)try{terrain.setRocks(await decodePNG(await fetchBuf(base+rocksFile)));}catch(e){warnings.push(rocksFile+': '+e.message);}
progress('masks');
for(const[f,key]of[['water.png','water'],['road.png','road']]){
if(!has(f))continue;
try{terrain[key]=Terrain.maskFromDecoded(await decodePNG(await fetchBuf(base+f)));}catch(e){warnings.push(f+': '+e.message);}
}
progress('features');
let features={};
if(has('features.json'))try{features=await fetchJSON(base+'features.json');}catch(e){warnings.push(e.message);}
features=normalizeFeatures(features);
if(!terrain.road&&features.roads.length)terrain.road=Terrain.maskFromDraw(terrain,g=>{
g.strokeStyle='#000';g.lineCap='round';g.lineJoin='round';
for(const r of features.roads){g.lineWidth=r.width||600;g.beginPath();r.points.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();}
});
if(!terrain.water&&features.water.length)terrain.water=Terrain.maskFromDraw(terrain,g=>{
g.fillStyle='#000';
for(const w of features.water){g.beginPath();w.polygon.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();}
});
progress('images');
const images={};
if(own){if(has('ground.png'))images.terrain=await loadImage(base+'ground.png');}
else await Promise.all(['map','terrain','hillshade'].map(async k=>{if(has(k+'.png'))images[k]=await loadImage(base+k+'.png');}));
progress('blockers');
let blockers=[],trees=[],bushes=[];
if(own&&has('objects.bin'))try{({blockers,trees}=objectsToBlockers(decodeObjects(await fetchBuf(base+'objects.bin'))));}catch(e){warnings.push('objects.bin: '+e.message);}
else if(own&&has('objects.json'))try{({blockers,trees,bushes}=objectsToBlockers(await fetchJSON(base+'objects.json')));}catch(e){warnings.push('objects.json: '+e.message);}
if(!own)for(const f of['blockers.json','blockers_extra.json']){
if(!has(f))continue;
try{const j=await fetchJSON(base+f);if(Array.isArray(j))blockers=blockers.concat(j);}catch(e){warnings.push(f+': '+e.message);}
}
const blockerIndex=new GridIndex(2000);
const prepared=[];
for(const b of Array.isArray(blockers)?blockers:[]){
if(!b||!Array.isArray(b.poly)||b.poly.length<3)continue;
const bb=aabb(b.poly);
const it={id:b.id,kind:b.kind||'mesh',asset:b.asset||'',k:b.k||objectClass(b),poly:b.poly,bb,convex:isConvex(b.poly),cx:(bb[0]+bb[2])/2,
cy:(bb[1]+bb[3])/2,area:Math.abs(area(b.poly)),zMin:b.zMin,zMax:b.zMax,collides:b.collides!==false,profile:b.profile||'',
surface:!!b.surface};
if(!own&&terrain.hasRocks&&it.kind==='mesh'&&it.k==='rock'&&it.collides&&it.area>200e4)it.surface=true;
if(it.kind==='decal')continue;
prepared.push(it);
blockerIndex.add(it);
}
if(!own)for(const b of prepared)if(b.k==='tree')trees.push([b.cx,b.cy,b.zMin,Math.max(b.bb[2]-b.bb[0],b.bb[3]-b.bb[1])/2,(b.zMax-b.zMin)||1000]);
const bushesUrl=own&&has('bushes.bin')?base+'bushes.bin':null;
return{name,source:list.source,own,files,hex,terrain,images,blockers:prepared,blockerIndex,trees,bushes,bushesUrl,features,warnings};
}
export function decodeObjects(buf){
const v=new DataView(buf);
if(v.getUint32(0,true)!==0x314f5048)throw new Error('not an objects.bin');
let o=4;
const u8=()=>v.getUint8(o++),u16=()=>{const x=v.getUint16(o,true);o+=2;return x;};
const u32=()=>{const x=v.getUint32(o,true);o+=4;return x;},i32=()=>{const x=v.getInt32(o,true);o+=4;return x;};
const i16=()=>{const x=v.getInt16(o,true);o+=2;return x;};
const kinds=[];
for(let n=u32(),k=0;k<n;k++){const len=u8();let s='';for(let c=0;c<len;c++)s+=String.fromCharCode(u8());kinds.push(s);}
const out=[];
for(let n=u32(),r=0;r<n;r++){
const tag=u8();
if(tag===254){
const pts=[];
for(let m=u32(),t=0;t<m;t++)pts.push([i32(),i32(),i32(),i32(),i32()]);
out.push({k:'trees',pts});
continue;
}
const flags=u8(),np=u16(),z0=i32(),z1=i32();
let x=i32(),y=i32();
const poly=[[x,y]],d=flags&4?i32:i16;
for(let p=1;p<np;p++){x+=d();y+=d();poly.push([x,y]);}
const ob={k:kinds[tag],poly,c:flags&1?1:0};
if(!(flags&8)){ob.z0=z0;ob.z1=z1;}
if(flags&2)ob.hull=1;
if(flags&16)ob.s=1;
out.push(ob);
}
return out;
}
export function decodeBushes(buf){
const v=new DataView(buf);
if(v.getUint32(0,true)!==0x31425048)throw new Error('not a bushes.bin');
const n=v.getUint32(4,true),u=v.getFloat32(8,true),a=new Int16Array(buf,12,n*5),out=new Array(n);
for(let i=0,j=0;i<n;i++,j+=5)out[i]=[a[j]*u,a[j+1]*u,a[j+2]*u,a[j+3],a[j+4]];
return out;
}
export function loadBushes(hd){
if(!hd||!hd.bushesUrl)return Promise.resolve(hd?hd.bushes:[]);
if(!hd.bushesPromise)hd.bushesPromise=fetchBuf(hd.bushesUrl).then(decodeBushes).then(list=>{hd.bushes=list;return list;})
.catch(e=>{console.warn('[hex] bushes: '+e.message);return[];});
return hd.bushesPromise;
}
const TREE_RE=/tree|birch|fir\d|fir$|firdead|poplar|pine|oak|aspen|willow|spruce|elm|maple/i;
export function objectClass(b){
const a=b.asset||'';
if(b.kind==='foliage')return TREE_RE.test(a)&&!/trunk|log|stump/i.test(a)?'tree':/rock|stone|cliff/i.test(a)?'rock':'bush';
if(/rock|cliff|boulder/i.test(a)||(/stone/i.test(a)&&!/wall|pillar/i.test(a)))return'rock';
if(/wall|pillar/i.test(a))return'wall';
if(/fence/i.test(a))return'fence';
if(/bridge/i.test(a))return'bridge';
if(b.kind==='structure'||/house|build|church|barn|hall|tower|factory|warehouse|shed/i.test(a))return'building';
return'prop';
}
const OWN_KIND={rock:'mesh',tree:'foliage',bush:'foliage',building:'structure',wall:'mesh',fence:'mesh',prop:'mesh',bridge:'mesh',other:'mesh'};
export function objectsToBlockers(list){
const blockers=[],trees=[],bushes=[];
let n=0;
for(const o of Array.isArray(list)?list:[]){
if(!o)continue;
if(o.k==='bushes'&&Array.isArray(o.pts)){for(const t of o.pts)bushes.push(t);continue;}
if(o.k==='trees'&&Array.isArray(o.pts)){
for(const t of o.pts){
trees.push(t);
const[x,y,z,r,h]=t,rr=Math.max(20,r||50),poly=[];
for(let k=0;k<8;k++)poly.push([x+rr*Math.cos(k*Math.PI/4),y+rr*Math.sin(k*Math.PI/4)]);
blockers.push({id:'o'+n++,kind:'foliage',k:'tree',asset:'tree',poly,zMin:z,zMax:z+(h||1000),collides:true,profile:'FoliageBlocking'});
}
continue;
}
if(!Array.isArray(o.poly))continue;
blockers.push({id:'o'+n++,kind:OWN_KIND[o.k]||'mesh',k:o.k||'other',asset:o.k||'object',poly:o.poly,zMin:o.z0,zMax:o.z1,collides:o.c!==0,profile:o.c!==0?'simple':'none',surface:!!o.s});
}
return{blockers,trees,bushes};
}
const pt=p=>Array.isArray(p)?[p[0],p[1],p[2]]:p&&(p.p||p.position)?pt(p.p||p.position):
p&&typeof p.x==='number'?[p.x,p.y,p.z]:null;
const pts=a=>(a||[]).map(pt).filter(Boolean);
export function normalizeFeatures(f){
f=f||{};
const out={bases:[],facilities:[],fields:[],regions:[],roads:[],rails:[],water:[],noBuild:[],mortarHouses:[],mapStructures:[],volumes:[]};
const P=o=>pt(o.p||o.position||o.location||o.pos)||pt(o);
for(const k of['bases','facilities','fields','mortarHouses','mapStructures','volumes'])
for(const o of f[k]||[]){const p=P(o);if(p)out[k].push(Object.assign({},o,{p}));}
for(const b of out.bases)if(!b.title)b.title=(b.class||'Base').replace(/^BP|_C$/g,'').replace(/([a-z])([A-Z0-9])/g,'$1 $2');
for(const o of[...(f.regions||[]),...(f.towns||[]),...(f.places||[])]){
const p=pt(o.label||o.p||o.position)||pt(o);
if(p)out.regions.push(Object.assign({},o,{label:p}));
}
for(const k of['roads','rails'])for(const o of f[k]||[]){
const ps=pts(o.points||o.pts||o.polyline||o.path);
if(ps.length>1)out[k].push(Object.assign({},o,{points:ps}));
}
for(const o of f.water||[]){
const ps=pts(Array.isArray(o)?o:o.polygon||o.poly||o.pts);
if(ps.length>2)out.water.push(Object.assign({},Array.isArray(o)?{}:o,{polygon:ps}));
}
for(const o of f.noBuild||f.nobuild||[])out.noBuild.push(Array.isArray(o)?{polygon:o}:o);
return out;
}
