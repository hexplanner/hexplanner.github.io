import{placePoly,hexPolygon,HEX_HALF_W,HEX_HALF_H}from'./geom.js';
import{DEG,clamp}from'./util.js';
import{LAYER_RANGES}from'./catalog.js';
import{footprintOf,isDrawnSpline,splineInfo,nearBorderEdge,GAME,joinedTags,joinedOutline}from'./rules.js';
export const STATUS_COLORS={valid:'#43c46b',warning:'#ffb020',invalid:'#ff4d4d'};
const BLOCKER_VECTOR_MIN_PX_PER_M=1.6;
export class Camera{
constructor(){this.cx=0;this.cy=0;this.scale=0;this.w=1;this.h=1;}
toScreen(x,y){return[(x-this.cx)*this.scale+this.w/2,(y-this.cy)*this.scale+this.h/2];}
toWorld(sx,sy){return[(sx-this.w/2)/this.scale+this.cx,(sy-this.h/2)/this.scale+this.cy];}
get bb(){const[x0,y0]=this.toWorld(0,0),[x1,y1]=this.toWorld(this.w,this.h);return[x0,y0,x1,y1];}
zoomAt(sx,sy,f){
const[wx,wy]=this.toWorld(sx,sy);
this.scale=clamp(this.scale*f,0.0015,4);
this.cx=wx-(sx-this.w/2)/this.scale;this.cy=wy-(sy-this.h/2)/this.scale;
}
fitHex(){this.cx=0;this.cy=0;if(this.w<2||this.h<2)return;this.scale=Math.min(this.w/(2*HEX_HALF_W*1.05),this.h/(2*HEX_HALF_H*1.08));}
}
export class Renderer{
constructor(canvas,app){
this.canvas=canvas;this.g=canvas.getContext('2d');this.app=app;this.cam=new Camera();
this._blockerRaster=null;this._contourCache=null;
}
resize(){
const r=this.canvas.getBoundingClientRect(),dpr=window.devicePixelRatio||1;
this.dpr=dpr;this.cam.w=r.width;this.cam.h=r.height;
this.canvas.width=Math.round(r.width*dpr);this.canvas.height=Math.round(r.height*dpr);
if(!(this.cam.scale>0.001))this.cam.fitHex();
}
invalidateHex(){this._blockerRaster=null;this._contourCache=null;}
worldTx(){const c=this.cam,d=this.dpr;this.g.setTransform(d*c.scale,0,0,d*c.scale,d*(c.w/2-c.cx*c.scale),d*(c.h/2-c.cy*c.scale));}
screenTx(){this.g.setTransform(this.dpr,0,0,this.dpr,0,0);}
draw(){
const g=this.g,app=this.app,cam=this.cam,L=app.mapLayers,hd=app.hexData,s=cam.scale;
const t0=performance.now();
this.screenTx();
g.fillStyle='#0d0f12';g.fillRect(0,0,cam.w,cam.h);
if(!hd)return;
const T=hd.terrain,px=1/s;
this.worldTx();
g.imageSmoothingEnabled=s*T.cell<2.5;
const gx=T.ox-T.cell/2,gy=T.oy-T.cell/2,gw=T.W*T.cell,gh=T.H*T.cell;
if(L.terrain){
const img=hd.images.terrain||(T.hasHeight?T.hypsoCanvas():null);
if(img)g.drawImage(img,gx,gy,gw,gh);
}else{g.fillStyle='#2a2d30';g.fillRect(gx,gy,gw,gh);}
if(L.hillshade&&T.hasHeight){
g.save();g.globalCompositeOperation='multiply';g.globalAlpha=app.settings.hillshadeOpacity;
g.drawImage(hd.images.hillshade||T.hillshadeCanvas(),gx,gy,gw,gh);g.restore();
}
if(L.map&&hd.images.map){
const mb=hd.hex.mapBounds||[-HEX_HALF_W,-HEX_HALF_H,HEX_HALF_W,HEX_HALF_H];
g.save();g.globalAlpha=app.settings.mapOpacity*clamp(1.6-s*100/4,0.25,1);g.imageSmoothingEnabled=true;
g.drawImage(hd.images.map,mb[0],mb[1],mb[2]-mb[0],mb[3]-mb[1]);g.restore();
}
if(L.contours&&T.hasHeight)this.drawContours(T,px);
const F=hd.features;
if(L.features){
g.fillStyle='rgba(50,110,160,0.55)';
for(const w of F.water){g.beginPath();w.polygon.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();}
g.lineCap='round';g.lineJoin='round';
g.strokeStyle='rgba(205,190,150,0.55)';
for(const r of F.roads){g.lineWidth=Math.max(r.width||600,2*px);this.polyline(r.points);g.stroke();}
g.strokeStyle='rgba(40,40,40,0.9)';g.setLineDash([6*px,4*px]);
for(const r of F.rails){g.lineWidth=Math.max(250,2*px);this.polyline(r.points);g.stroke();}
g.setLineDash([]);
for(const nb of F.noBuild){
const poly=nb.polygon||nb.poly;
g.fillStyle='rgba(255,60,60,0.15)';g.strokeStyle='rgba(255,60,60,0.7)';g.lineWidth=2*px;
g.beginPath();
if(poly)poly.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));
else if(nb.p&&nb.radius)g.arc(nb.p[0],nb.p[1],nb.radius,0,2*Math.PI);
g.closePath();g.fill();g.stroke();
}
}
if(L.blockers&&hd.blockers.length)this.drawBlockers(hd,px);
if(app.settings.showGrid)this.drawGrid(px);
g.save();
g.beginPath();g.rect(-400000,-400000,800000,800000);
const hp=hexPolygon();hp.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
g.fillStyle='rgba(8,9,11,0.72)';g.fill('evenodd');
g.beginPath();hp.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
g.strokeStyle='#c9b27c';g.lineWidth=2*px;g.stroke();
g.restore();
if(L.rdz&&!(hd.hex&&hd.hex.inHexGrid===false))this.drawRdz(hp,px);
if(L.features)this.drawFeatureMarkers(F,px);
this.drawRanges(px);
this.drawItems(px);
app.tools.drawOverlay(g,px,this);
this.screenTx();
if(L.labels)this.drawLabels(F);
this.lastMs=performance.now()-t0;
}
polyline(pts){const g=this.g;g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));}
polyPath(poly){const g=this.g;g.beginPath();poly.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();}
drawContours(T,px){
const g=this.g,st=this.app.settings,iv=st.contourInterval*100,cam=this.cam;
const bb=cam.bb,key=bb.map(v=>Math.round(v/500)).join(',')+':'+iv;
let segs=null;
if(this._contourCache&&this._contourCache.key===key)segs=this._contourCache.segs;
else{segs=T.contourSegments(bb,iv,5,250000);this._contourCache={key,segs};}
if(!segs){
g.save();g.imageSmoothingEnabled=true;
g.drawImage(T.contourCanvas(iv,5),T.ox-T.cell/2,T.oy-T.cell/2,T.W*T.cell,T.H*T.cell);g.restore();
return;
}
for(const major of[false,true]){
g.beginPath();
for(const s of segs)if(s[4]===major){g.moveTo(s[0],s[1]);g.lineTo(s[2],s[3]);}
g.strokeStyle=major?'rgba(30,22,12,0.75)':'rgba(30,22,12,0.38)';g.lineWidth=(major?1.4:0.8)*px;g.stroke();
}
}
blockerRaster(hd){
if(this._blockerRaster)return this._blockerRaster;
const T=hd.terrain,c=document.createElement('canvas');c.width=T.W;c.height=T.H;
const g=c.getContext('2d');
g.setTransform(1/T.cell,0,0,1/T.cell,-(T.ox-T.cell/2)/T.cell,-(T.oy-T.cell/2)/T.cell);
for(const b of hd.blockers){
g.fillStyle=blockerFill(b,1);
g.beginPath();b.poly.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();g.fill();
}
return(this._blockerRaster=c);
}
drawBlockers(hd,px){
const g=this.g,T=hd.terrain,s=this.cam.scale;
if(s*100<BLOCKER_VECTOR_MIN_PX_PER_M){
g.save();g.globalAlpha=0.5;g.imageSmoothingEnabled=true;
g.drawImage(this.blockerRaster(hd),T.ox-T.cell/2,T.oy-T.cell/2,T.W*T.cell,T.H*T.cell);g.restore();
return;
}
const vis=hd.blockerIndex.query(this.cam.bb);
const hover=this.app.hoverBlocker;
g.lineWidth=px;
for(const b of vis){
this.polyPath(b.poly);
g.fillStyle=blockerFill(b,0.8);g.fill();
g.strokeStyle=b.collides?'rgba(20,20,20,0.6)':'rgba(200,200,200,0.25)';g.stroke();
}
if(hover){this.polyPath(hover.poly);g.strokeStyle='#fff';g.lineWidth=2*px;g.stroke();}
}
drawGrid(px){
const g=this.g,step=this.app.settings.gridSize*100;
if(step/px<6)return;
const[x0,y0,x1,y1]=this.cam.bb;
g.beginPath();
for(let x=Math.floor(x0/step)*step;x<=x1;x+=step){g.moveTo(x,y0);g.lineTo(x,y1);}
for(let y=Math.floor(y0/step)*step;y<=y1;y+=step){g.moveTo(x0,y);g.lineTo(x1,y);}
g.strokeStyle='rgba(255,255,255,0.10)';g.lineWidth=px;g.stroke();
}
drawFeatureMarkers(F,px){
const g=this.g,teamCol=t=>t===0?'#5d8a4a':t===1?'#3f6fb0':'#999';
for(const b of F.bases){
const r=(b.radii&&(b.radii.build||b.radii.area))||0;
if(r){g.beginPath();g.arc(b.p[0],b.p[1],r,0,2*Math.PI);g.strokeStyle='rgba(255,255,255,0.35)';g.setLineDash([8*px,6*px]);g.lineWidth=1.5*px;g.stroke();g.setLineDash([]);}
g.beginPath();g.arc(b.p[0],b.p[1],Math.max(600,7*px),0,2*Math.PI);
g.fillStyle=teamCol(b.team);g.fill();g.strokeStyle='#f2e3b3';g.lineWidth=2*px;g.stroke();
}
for(const f of F.facilities){const r=Math.max(250,3*px);g.fillStyle='rgba(230,210,170,0.8)';g.fillRect(f.p[0]-r,f.p[1]-r,2*r,2*r);}
for(const f of F.fields){
g.beginPath();g.arc(f.p[0],f.p[1],Math.max(400,5*px),0,2*Math.PI);
g.fillStyle='rgba(240,190,60,0.85)';g.fill();g.strokeStyle='#000';g.lineWidth=px;g.stroke();
}
}
drawLabels(F){
const g=this.g,cam=this.cam;
g.textAlign='center';g.textBaseline='middle';
for(const r of F.regions){
const[sx,sy]=cam.toScreen(r.label[0],r.label[1]);
if(sx<-100||sy<-20||sx>cam.w+100||sy>cam.h+20)continue;
const town=r.kind==='town'||r.kind==='major';
g.font=(town?'600 14px':'12px')+' system-ui, sans-serif';
g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.75)';g.strokeText(r.name||'',sx,sy);
g.fillStyle=town?'#f4e6c0':'#d8d2c0';g.fillText(r.name||'',sx,sy);
}
}
drawRdz(hp,px){
const g=this.g,inner=nearBorderEdge(GAME.RDZ_CM),path=()=>{
g.beginPath();hp.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
inner.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
};
g.save();
path();g.fillStyle='rgba(210,60,40,0.16)';g.fill('evenodd');
path();g.clip('evenodd');
const step=Math.max(14*px,400),R=120000;
g.beginPath();for(let d=-2*R;d<=2*R;d+=step){g.moveTo(d-R,-R);g.lineTo(d+R,R);}
g.strokeStyle='rgba(230,80,60,0.28)';g.lineWidth=px;g.stroke();
g.restore();
g.beginPath();inner.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
g.strokeStyle='rgba(235,90,60,0.85)';g.lineWidth=1.5*px;g.setLineDash([10*px,6*px]);g.stroke();g.setLineDash([]);
if(this.cam.scale*100>0.6){
g.save();g.translate(0,inner[1][1]+20*px);g.scale(px,px);
g.font='600 12px system-ui';g.fillStyle='rgba(240,110,80,0.95)';g.textAlign='center';
g.fillText('RDZ - rapid decay within '+(GAME.RDZ_CM/100)+' m of the border',0,0);g.restore();
}
}
rangeCircle(x,y,r,k,px){
const g=this.g,col=rangeColor(k);
g.beginPath();g.arc(x,y,r,0,2*Math.PI);
g.fillStyle=col+'14';g.fill();
g.strokeStyle=col+'cc';g.lineWidth=1.5*px;g.setLineDash([10*px,6*px]);g.stroke();g.setLineDash([]);
if(r/px>60){
g.save();g.translate(x,y-r);g.scale(px,px);
g.font='11px system-ui';g.fillStyle=col;g.textAlign='center';g.fillText(k+' '+(r/100).toFixed(0)+' m',0,-4);g.restore();
}
}
drawRanges(px){
const app=this.app,g=this.g,all=app.settings.showAllRanges,guns=app.mapLayers.gunRanges,hd=app.hexData;
if(guns||all){
if(hd&&hd.features)for(const f of hd.features.facilities||[]){const mg=MAP_GUNS[f.kind];if(mg)this.rangeCircle(f.p[0],f.p[1],mg[0],mg[1],px);}
for(const it of app.visibleItems())if(it.type==='structure'&&!all&&!app.selection.has(it.id)){
const def=app.catalog.get(it.code);
for(const[k,r]of(def&&def._ranges)||[])if(LAYER_RANGES.has(k))this.rangeCircle(it.x,it.y,r,k,px);
}
}
if(!all&&!app.selection.size&&!app.tools.ghost)return;
const list=[];
for(const it of app.visibleItems())if(it.type==='structure'&&(all||app.selection.has(it.id)))list.push(it);
if(app.tools.ghost)for(const gi of app.tools.ghost.items)if(gi.type==='structure')list.push(gi);
g.lineWidth=1.5*px;
for(const it of list){
const def=app.catalog.get(it.code);
for(const[k,r]of(def&&def._ranges)||[])this.rangeCircle(it.x,it.y,r,k,px);
}
}
itemJoins(it){
const app=this.app,def=app.catalog.get(it.code);
if(!def||!def._fortCell||!app.plannedIndex)return null;
if(!this._joins)this._joins=new WeakMap();
const pose=it.x+','+it.y+','+it.yaw,c=this._joins.get(it),moving=app.tools&&app.tools.movingIds;
if(c&&!moving&&c.idx===app.plannedIndex&&c.pose===pose)return c.j;
const j=joinedTags(def,it,moving?this.dragIndex(moving):app.plannedIndex,it.id);
j.key=[...j.sockets].sort().join('+');
this._joins.set(it,{idx:app.plannedIndex,pose,j});
return j;
}
dragIndex(moving){
const app=this.app,idx=app.plannedIndex;
if(this._dragIdx&&this._dragIdx.idx===idx&&this._dragIdx.moving===moving&&this._dragIdx.frame===this.frameNo)return this._dragIdx.view;
const live=[...moving].map(id=>app.itemById(id)).filter(t=>t&&t.type==='structure').map(t=>({id:t.id,def:app.catalog.get(t.code),t}));
const view={
query(bb,cb){
let stop=false;
idx.query(bb,q=>{if(stop||moving.has(q.id))return;if(cb(q)){stop=true;return true;}});
for(const q of live){
if(stop)break;
if(q.def&&q.def._bb&&q.t.x+2000>bb[0]&&q.t.x-2000<bb[2]&&q.t.y+2000>bb[1]&&q.t.y-2000<bb[3]&&cb(q))stop=true;
}
}
};
this._dragIdx={idx,moving,frame:this.frameNo,view};
return view;
}
itemPoly(it){
const def=this.app.catalog.get(it.code),j=this.itemJoins(it);
const key=it.x+','+it.y+','+it.yaw+','+(it.len||'')+','+(it.bend||'')+','+(it.chord??'')+','+(def?def.code:'')+','+(j?j.key:'');
if(it._polyKey!==key){it._poly=placePoly(joinedOutline(def,footprintOf(def,it),j&&j.sockets),it);it._polyKey=key;}
return it._poly;
}
drawStructure(it,px,{status,ghost=false,selected=false}={}){
const g=this.g,app=this.app,def=app.catalog.get(it.code),poly=this.itemPoly(it);
const col=status?STATUS_COLORS[status]:'#aaa';
this.polyPath(poly);
g.fillStyle=(def?app.catalog.color(def):'#666')+(ghost?'99':'cc');g.fill();
const img=def&&app.settings.showTopdown?app.catalog.topdown(def,()=>app.requestDraw()):null;
if(img&&def.topdownBounds&&!(+it.bend||+it.chord)){
const[a,b,c,d]=def.topdownBounds,si=isDrawnSpline(def)?splineInfo(def):null,stretch=si?(it.len>0?it.len:si.defLen)-si.refLen:0;
g.save();
if(def._fortCell){this.polyPath(poly);g.clip();}
g.translate(it.x,it.y);g.rotate(it.yaw*DEG);g.globalAlpha=ghost?0.7:1;
g.drawImage(img,a,b,Math.max(1,c-a+stretch),d-b);
g.restore();
}
this.polyPath(poly);
g.lineWidth=(selected?3:2)*px;g.strokeStyle=col;g.stroke();
if(selected){g.setLineDash([4*px,3*px]);g.strokeStyle='#fff';g.lineWidth=px;g.stroke();g.setLineDash([]);}
const span=Math.max(def?def._bb[2]-def._bb[0]:200,def?def._bb[3]-def._bb[1]:200);
if(span/px>26){
const c=Math.cos(it.yaw*DEG),s=Math.sin(it.yaw*DEG),r=(def?def._bb[2]:100)*0.85;
g.beginPath();g.moveTo(it.x+c*r*0.6,it.y+s*r*0.6);g.lineTo(it.x+c*r,it.y+s*r);
g.strokeStyle='rgba(255,255,255,0.6)';g.lineWidth=2*px;g.stroke();
}
if(span/px>70&&app.settings.showNames){
g.save();g.translate(it.x,it.y);g.scale(px,px);
g.font='11px system-ui';g.textAlign='center';g.textBaseline='middle';
g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.7)';const t=def?def.title:it.code;
g.strokeText(t,0,0);g.fillStyle='#fff';g.fillText(t,0,0);g.restore();
}
if(status&&status!=='valid'&&span/px>10){
const p=poly[0];
g.save();g.translate(p[0],p[1]);g.scale(px,px);
g.beginPath();g.arc(0,0,7,0,2*Math.PI);g.fillStyle=col;g.fill();
g.fillStyle='#000';g.font='bold 11px system-ui';g.textAlign='center';g.textBaseline='middle';
g.fillText(status==='invalid'?'!':'?',0,0.5);g.restore();
}
}
drawItems(px){
const app=this.app,bb=this.cam.bb,margin=3000;
const moving=app.tools.movingIds;
for(const it of app.visibleItems()){
if(moving&&moving.has(it.id))continue;
if(it.type==='structure'){
const poly=this.itemPoly(it);
if(!poly.some(p=>p[0]>bb[0]-margin&&p[0]<bb[2]+margin&&p[1]>bb[1]-margin&&p[1]<bb[3]+margin))continue;
const st=app.statuses.get(it.id);
this.drawStructure(it,px,{status:app.settings.validate?st&&st.status:null,selected:app.selection.has(it.id)});
}else this.drawShape(it,px,app.selection.has(it.id));
}
}
drawShape(it,px,selected=false,preview=false){
const g=this.g,P=it.pts||[];
if(!P.length)return;
g.save();
g.strokeStyle=it.color||'#ffd54a';g.fillStyle=(it.color||'#ffd54a')+'33';
g.lineWidth=Math.max(px,(it.width||2)*px);g.lineCap='round';g.lineJoin='round';
if(selected){g.shadowColor='#fff';g.shadowBlur=6;}
const sh=it.shape;
if(sh==='text'){
g.translate(P[0][0],P[0][1]);g.scale(px,px);
g.font=(it.size||16)+'px system-ui';g.textBaseline='top';
g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.7)';g.strokeText(it.text||'',0,0);
g.fillStyle=it.color||'#ffd54a';g.fillText(it.text||'',0,0);
}else if(sh==='rect'&&P.length>1){
g.beginPath();g.rect(Math.min(P[0][0],P[1][0]),Math.min(P[0][1],P[1][1]),Math.abs(P[1][0]-P[0][0]),Math.abs(P[1][1]-P[0][1]));
if(it.fill!==false)g.fill();g.stroke();
}else if((sh==='circle'||sh==='ruler')&&P.length>1){
const r=Math.hypot(P[1][0]-P[0][0],P[1][1]-P[0][1]);
g.beginPath();g.arc(P[0][0],P[0][1],r,0,2*Math.PI);
if(sh==='circle'&&it.fill!==false)g.fill();
if(sh==='ruler'){g.setLineDash([8*px,6*px]);g.fillStyle=(it.color||'#7fd3ff')+'18';g.fill();}
g.stroke();g.setLineDash([]);
if(sh==='ruler'){
g.beginPath();g.moveTo(P[0][0],P[0][1]);g.lineTo(P[1][0],P[1][1]);g.stroke();
this.lengthLabel(P[0],P[1],px,it.color||'#7fd3ff');
}
}else if(sh==='polygon'&&P.length>1){
g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));
if(!preview)g.closePath();
if(it.fill!==false&&!preview)g.fill();g.stroke();
}else if(P.length>1){
g.beginPath();P.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke();
if(sh==='line')this.lengthLabel(P[0],P[P.length-1],px,it.color||'#ffd54a');
}
g.restore();
}
lengthLabel(a,b,px,color){
const g=this.g,d=Math.hypot(b[0]-a[0],b[1]-a[1]);
if(d/px<30)return;
g.save();g.translate((a[0]+b[0])/2,(a[1]+b[1])/2);g.scale(px,px);g.shadowBlur=0;
const t=(d/100).toFixed(1)+' m';
g.font='12px system-ui';g.textAlign='center';g.textBaseline='bottom';
g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.8)';g.strokeText(t,0,-4);g.fillStyle=color;g.fillText(t,0,-4);
g.restore();
}
}
function blockerFill(b,a){
if(!b.collides)return`rgba(150,150,140,${0.25*a})`;
if(b.kind==='foliage')return`rgba(28,62,30,${0.75*a})`;
if(b.kind==='structure')return`rgba(120,70,50,${0.8*a})`;
return`rgba(40,38,36,${0.8*a})`;
}
export const COASTAL_GUN_RANGE=20000;
export const MAP_GUNS={coastal_gun:[COASTAL_GUN_RANGE,'Coastal gun'],anti_air_gun:[22500,'AI AA gun']};
export function rangeColor(k){
return{'AA range':'#ff9a3d','Storm Cannon range':'#ff5a3d','Storm Cannon minimum':'#ffa98f','Intel range':'#5fd0ff','Intel minimum':'#a8e6ff',
'Weather range':'#8fe3c0','Rocket range':'#ff3df0','AI AA gun':'#ffc24d','Coastal gun':'#ff4d6d',weapon:'#ff6b6b',MaximumRange:'#ff6b6b',minimum:'#ff9b6b',vision:'#7fd3ff',DetectionRadius:'#7fd3ff',build:'#c9b27c',
maintenance:'#9be37a',power:'#ffd54a',trigger:'#ff6bd5',ExplosionRadius:'#ff9b6b'}[k]||'#b0b0ff';
}
