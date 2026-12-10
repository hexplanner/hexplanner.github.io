import{rot,pointInPoly,distPointSeg,aabb,placePoly}from'./geom.js';
import{newId,normDeg,DEG}from'./util.js';
import{evaluate,itemSockets,isDrawnSpline,splineInfo,connectorPath,itemLen,itemBend,itemChord,bendProblem}from'./rules.js';
import{fmtM}from'./util.js';
import{STATUS_COLORS}from'./view.js';
import{socketsMatch}from'./catalog.js';
export const TOOLS=[
{id:'select',title:'Select / move (V)',key:'v',icon:'↖'},
{id:'pan',title:'Pan (H, or hold Space / middle mouse)',key:'h',icon:'✋'},
{id:'text',title:'Text (T)',key:'t',icon:'T'},
{id:'brush',title:'Brush (P)',key:'p',icon:'✎'},
{id:'rect',title:'Rectangle (R)',key:'r',icon:'▭'},
{id:'circle',title:'Circle (C)',key:'c',icon:'○'},
{id:'polygon',title:'Polygon (G) - click points, double-click / Enter to close',key:'g',icon:'⬠'},
{id:'line',title:'Line (L)',key:'l',icon:'╱'},
{id:'ruler',title:'Ruler / range circle (U)',key:'u',icon:'⌀'},
{id:'binoculars',title:'Binoculars (B) - click and drag: distance and azimuth (0° = north, clockwise)',key:'b',icon:'🔭'},
{id:'eraser',title:'Eraser (X)',key:'x',icon:'⌫'},
];
const SNAP_PX=18,SNAP_MIN_CM=150,SNAP_MAX_TURN=95;
export class Tools{
constructor(app){
this.app=app;this.active='select';this.ghost=null;this.drag=null;this.draft=null;this.movingIds=null;
this.snapMark=null;this.marquee=null;this.spaceDown=false;this.cursor=[0,0];
}
setTool(id){
this.cancelGhost();this.draft=null;this.binoc=null;this.active=id;
this.app.emit('tool');this.app.requestDraw();
}
startGhost(items,{keep=false,label='Place'}={}){
this.draft=null;
const rel=items.map(i=>{const c=JSON.parse(JSON.stringify(i));delete c.id;delete c._poly;delete c._polyKey;delete c._status;return c;});
this.ghost={rel,items:[],yaw:0,keep,label,x:this.cursor[0],y:this.cursor[1]};
this.updateGhost(this.cursor[0],this.cursor[1]);
this.app.emit('ghost');this.app.requestDraw();
}
cancelGhost(){if(this.ghost){this.ghost=null;this.snapMark=null;this.app.emit('ghost');this.app.requestDraw();}}
updateGhost(x,y){
const G=this.ghost;
if(!G)return;
const app=this.app,single=G.rel.length===1&&G.rel[0].type==='structure';
let ax=x,ay=y,yaw=G.yaw;
if(app.settings.snapGrid&&!single)[ax,ay]=this.gridSnap(ax,ay);
G.items=G.rel.map(r=>this.transformRel(r,ax,ay,yaw));
this.snapMark=null;
G.replace=null;
if(single){
const it=G.items[0],rp=app.settings.snapSockets?this.replaceSnap(it):null;
const s=!rp&&app.settings.snapSockets?this.socketSnap(it,null):null;
if(rp){Object.assign(it,{x:rp.x,y:rp.y,yaw:rp.yaw});this.snapMark=[rp.x,rp.y];G.replace=rp.id;}
else if(s){Object.assign(it,{x:s.x,y:s.y,yaw:s.yaw});this.snapMark=s.mark;}
else{
const l=app.settings.snapSockets?this.fortLatticeSnap(it,null):null;
if(l)Object.assign(it,l);
else if(app.settings.snapGrid)[it.x,it.y]=this.gridSnap(it.x,it.y);
}
}else if(G.items.some(i=>i.type==='structure'))this.snapMark=this.groupSnap(G.items,null);
this.evalGhosts(G.items,G.replace?new Set([G.replace]):null);
G.x=x;G.y=y;
}
transformRel(r,ax,ay,yaw){
const o=JSON.parse(JSON.stringify(r));
if(o.type==='structure'){const[dx,dy]=rot(r.x,r.y,yaw);o.x=ax+dx;o.y=ay+dy;o.yaw=normDeg((r.yaw||0)+yaw);}
else o.pts=(r.pts||[]).map(([px,py])=>{const[dx,dy]=rot(px,py,yaw);return[ax+dx,ay+dy];});
return o;
}
evalGhosts(items,ignoreIds){
const app=this.app;
for(const it of items)if(it.type==='structure'){
const def=app.catalog.get(it.code);
it._status=app.settings.validate?evaluate(def,it,app.makeCtx({selfId:it.id,ignoreIds})):null;
}
}
placeGhost(){
const G=this.ghost,app=this.app;
if(!G||!G.items.length)return;
app.history.push(G.replace?'Replace piece':G.label);
if(G.replace){app.project.items=app.project.items.filter(i=>i.id!==G.replace);app.selection.delete(G.replace);}
const ids=[];
for(const it of G.items){
const o=Object.assign({},it,{id:newId(),layer:app.project.activeLayer});
delete o._status;delete o._poly;delete o._polyKey;
app.project.items.push(o);ids.push(o.id);
}
app.changed();
app.setSelection(ids);
if(!G.keep)this.cancelGhost();else this.updateGhost(G.x,G.y);
}
replaceSnap(it){
const app=this.app,def=app.catalog.get(it.code);
if(!def||!def._fortCell)return null;
const R=Math.min(200,Math.max(120,30/app.renderer.cam.scale));
let best=null;
app.plannedIndex.query([it.x-R,it.y-R,it.x+R,it.y+R],o=>{
if(!o.def||!o.def._fortCell||app.layerLocked((app.itemById(o.id)||{}).layer))return;
const d=Math.hypot(o.t.x-it.x,o.t.y-it.y);
if(d<=R&&(!best||d<best.d))best={d,id:o.id,x:o.t.x,y:o.t.y,yaw:o.t.yaw};
});
return best;
}
splineGhost(){
const G=this.ghost;
if(!G||G.items.length!==1||G.items[0].type!=='structure')return null;
const it=G.items[0],def=this.app.catalog.get(it.code);
return def&&isDrawnSpline(def)?{it,def,info:splineInfo(def)}:null;
}
dragSpline(d,x,y,e){
const app=this.app,sg=this.splineGhost();
if(!sg)return;
const{it,def}=sg;
if(!d.moved&&Math.hypot(x-d.x0,y-d.y0)*app.renderer.cam.scale<4)return;
d.moved=true;
let ex=x,ey=y;
this.splineEnd=null;this.splineEndYaw=null;
const best=this.splineEndSnap(def,x,y,null);
if(best){ex=best.x;ey=best.y;this.splineEnd=[ex,ey];this.splineEndYaw=best.yaw;}
if(!this.splineEnd&&app.settings.snapGrid)[ex,ey]=this.gridSnap(ex,ey);
const si=sg.info;
if(si.curved&&d.snapped){
const yaw0=d.yaw0,c=Math.cos(yaw0*DEG),s=Math.sin(yaw0*DEG);
const sx=d.x0+si.s0*c,sy=d.y0+si.s0*s,vx=(ex-sx)*c+(ey-sy)*s,vy=-(ex-sx)*s+(ey-sy)*c;
let chord=Math.atan2(vy,vx)/DEG;
if(!this.splineEnd)chord=Math.max(-89,Math.min(89,chord));
if(e&&e.shiftKey&&!this.splineEnd)chord=Math.round(chord/(app.settings.rotateStep/2))*(app.settings.rotateStep/2);
let bend=2*chord;
if(this.splineEnd&&this.splineEndYaw!=null)bend=normDeg(this.splineEndYaw-yaw0);
const len=Math.hypot(vx,vy);
Object.assign(it,{x:d.x0,y:d.y0,yaw:yaw0,len:Math.max(10,Math.round(len)),bend:Math.round(bend*10)/10,chord:Math.round(chord*10)/10});
}else{
let yaw=Math.atan2(ey-d.y0,ex-d.x0)/DEG;
if(e&&e.shiftKey&&!this.splineEnd)yaw=Math.round(yaw/app.settings.rotateStep)*app.settings.rotateStep;
const len=this.splineEnd?Math.hypot(ex-d.x0,ey-d.y0):Math.hypot(ex-d.x0,ey-d.y0)*Math.cos((yaw-Math.atan2(ey-d.y0,ex-d.x0)/DEG)*DEG);
const o0=si.s0||0,x0=d.x0-o0*Math.cos(yaw*DEG),y0=d.y0-o0*Math.sin(yaw*DEG);
Object.assign(it,{x:x0,y:y0,yaw:normDeg(yaw),len:Math.max(10,Math.round(len))});
if(si.curved){delete it.bend;delete it.chord;}
}
if(d.last&&bendProblem(def,it)){for(const k of Object.keys(it))if(!(k in d.last))delete it[k];Object.assign(it,d.last);}
else if(!bendProblem(def,it))d.last=JSON.parse(JSON.stringify(it));
this.ghost.yaw=0;
this.evalGhosts([it],null);
}
splineEndSnap(def,x,y,ignoreId){
const app=this.app;
if(!app.settings.snapSockets)return null;
const R=Math.max(SNAP_MIN_CM,SNAP_PX/app.renderer.cam.scale),front=(def._sockets||[]).filter(s=>s.p[0]>1);
let best=null;
app.plannedIndex.query([x-R,y-R,x+R,y+R],o=>{
if(o.id===ignoreId||!o.def)return;
for(const so of itemSockets(o.def,o.t)){
const[wx,wy]=rot(so.p[0],so.p[1],o.t.yaw),sx=o.t.x+wx,sy=o.t.y+wy,dd=Math.hypot(sx-x,sy-y);
const f=front.find(f=>socketsMatch(f,so));
if(dd<=R&&(!best||dd<best.d)&&f)best={d:dd,x:sx,y:sy,yaw:normDeg(o.t.yaw+(so.yaw||0)+180-(f.yaw||0))};
}
});
return best;
}
splineHandles(){
const app=this.app;
if(this.ghost||this.active!=='select'||app.selection.size!==1)return null;
const it=app.itemById([...app.selection][0]);
if(!it||it.type!=='structure'||app.layerLocked(it.layer))return null;
const def=app.catalog.get(it.code),si=def&&isDrawnSpline(def)?splineInfo(def):null;
if(!si||si.fixed)return null;
const s0=si.s0||0,cp=connectorPath(def,it),L=itemLen(def,it);
const end=cp?cp.end:[s0+L,0];
const W=([lx,ly])=>{const[dx,dy]=rot(lx,ly,it.yaw);return[it.x+dx,it.y+dy];};
return{it,def,si,start:W([s0,0]),end:W(end),r:7/app.renderer.cam.scale};
}
activeNodeOf(sh){
const a=this.activeNode;
if(!a||!sh||sh.it.id!==a.id)return null;
return{which:a.which,phase:((performance.now()-a.t0)%1100)/1100};
}
handleAt(sh,x,y){
return sh?['end','start'].map(k=>[k,Math.hypot(x-sh[k][0],y-sh[k][1])]).filter(([,dd])=>dd<sh.r*1.8).sort((p,q)=>p[1]-q[1]).map(([k])=>k)[0]||null:null;
}
startHandleTurn(x,y){
const sh=this.splineHandles(),which=this.handleAt(sh,x,y);
if(!which||!sh.si.curved)return false;
const node=sh[which];
this.activeNode={id:sh.it.id,which,t0:performance.now()};
this.drag={kind:'splineTurn',which,it:sh.it,def:sh.def,si:sh.si,o:JSON.parse(JSON.stringify(sh.it)),node,start:sh.start,
a0:null,bend0:itemBend(sh.def,sh.it),chord0:itemChord(sh.def,sh.it),moved:false,last:null};
return true;
}
splineTurnMove(d,x,y,e){
const app=this.app,it=d.it,def=d.def;
if(Math.hypot(x-d.node[0],y-d.node[1])*app.renderer.cam.scale<12)return;
const a=Math.atan2(y-d.node[1],x-d.node[0])/DEG;
if(d.a0==null){d.a0=a;d.lastDelta=0;return;}
if(!d.moved){d.moved=true;app.history.push('Turn '+(def.title||def.code)+' '+d.which);this.movingIds=new Set([it.id]);}
let delta=normDeg(a-d.a0);
if(e&&e.shiftKey)delta=Math.round(delta/app.settings.rotateStep)*app.settings.rotateStep;
const o=d.o,s0=d.si.s0||0;
const shape=dl=>{
let bend,chord,pose;
if(d.which==='end'){bend=d.bend0+dl;chord=d.chord0;pose={x:o.x,y:o.y,yaw:o.yaw,len:o.len};}
else{
const yaw=normDeg(o.yaw+dl);
bend=d.bend0-dl;chord=d.chord0-dl;
pose={x:d.start[0]-s0*Math.cos(yaw*DEG),y:d.start[1]-s0*Math.sin(yaw*DEG),yaw,len:o.len};
}
bend=normDeg(bend);chord=normDeg(chord);
if(Math.abs(bend)>179||Math.abs(chord)>89)return null;
return Object.assign(pose,{bend:Math.round(bend*10)/10,chord:Math.round(chord*10)/10});
};
const ok=sh=>sh&&!bendProblem(def,Object.assign({},it,sh));
let sh=shape(delta);
if(!ok(sh)){
let lo=d.lastDelta,hi=delta;
if(Math.abs(normDeg(hi-lo))>90)hi=lo;
for(let k=0;k<14;k++){const m=(lo+hi)/2;if(ok(shape(m)))lo=m;else hi=m;}
delta=lo;sh=shape(delta);
if(!ok(sh))return;
}
d.lastDelta=delta;
Object.assign(it,sh);
if(!it.bend&&!it.chord){delete it.bend;delete it.chord;}
delete it._poly;delete it._polyKey;
const now=performance.now();
if(now-(d.lastEval||0)>100){d.lastEval=now;this.evalGhosts([it],this.movingIds);}
app.requestDraw();app.emit('selection');
}
splineHandleMove(d,x,y,e){
const app=this.app,it=d.it,si=d.si,def=d.def;
if(!d.moved){if(Math.hypot(x-d.x0,y-d.y0)*app.renderer.cam.scale<3)return;d.moved=true;app.history.push('Edit '+(def.title||def.code));this.movingIds=new Set([it.id]);d.last=JSON.parse(JSON.stringify(it));}
let px=x,py=y,snapYaw=null;
this.snapMark=null;
const sn=this.splineEndSnap(def,x,y,it.id);
if(sn){px=sn.x;py=sn.y;snapYaw=sn.yaw;this.snapMark=[px,py];}
else if(app.settings.snapGrid)[px,py]=this.gridSnap(px,py);
const s0=si.s0||0,clampLen=L=>Math.max(10,Math.round(L));
if(d.which==='end'){
const[sx,sy]=d.start,yaw0=d.o.yaw;
if(si.curved&&!(e&&e.ctrlKey)){
const c=Math.cos(yaw0*DEG),s=Math.sin(yaw0*DEG),vx=(px-sx)*c+(py-sy)*s,vy=-(px-sx)*s+(py-sy)*c;
let chord=Math.atan2(vy,vx)/DEG;
if(!sn)chord=Math.max(-89,Math.min(89,chord));
if(e&&e.shiftKey&&!sn)chord=Math.round(chord/(app.settings.rotateStep/2))*(app.settings.rotateStep/2);
const bend=sn?normDeg(snapYaw-yaw0):2*chord;
Object.assign(it,{x:sx-s0*c,y:sy-s0*s,yaw:yaw0,len:clampLen(Math.hypot(vx,vy)),bend:Math.round(bend*10)/10,chord:Math.round(chord*10)/10});
if(!it.bend&&!it.chord){delete it.bend;delete it.chord;}
}else{
let yaw=Math.atan2(py-sy,px-sx)/DEG;
if(e&&e.shiftKey&&!sn)yaw=Math.round(yaw/app.settings.rotateStep)*app.settings.rotateStep;
Object.assign(it,{x:sx-s0*Math.cos(yaw*DEG),y:sy-s0*Math.sin(yaw*DEG),yaw:normDeg(yaw),len:clampLen(Math.hypot(px-sx,py-sy))});
delete it.bend;delete it.chord;
}
}else{
const[ex,ey]=d.end,ch=si.curved&&(+d.o.bend||+d.o.chord)?(d.o.chord!=null?+d.o.chord:d.o.bend/2):0;
const yaw=normDeg(Math.atan2(ey-py,ex-px)/DEG-ch);
Object.assign(it,{x:px-s0*Math.cos(yaw*DEG),y:py-s0*Math.sin(yaw*DEG),yaw,len:clampLen(Math.hypot(ex-px,ey-py))});
}
if(bendProblem(def,it)){for(const k of Object.keys(it))if(!(k in d.last))delete it[k];Object.assign(it,d.last);}
else d.last=JSON.parse(JSON.stringify(it));
delete it._poly;delete it._polyKey;
const now=performance.now();
if(now-(d.lastEval||0)>100){d.lastEval=now;this.evalGhosts([it],this.movingIds);}
app.requestDraw();app.emit('selection');
}
gridSnap(x,y){const s=this.app.settings.gridSize*100;return[Math.round(x/s)*s,Math.round(y/s)*s];}
fortLatticeSnap(it,ignore,keepYaw=false){
const app=this.app,def=app.catalog.get(it.code);
if(!def||!def._fortCell)return null;
const front=(def._sockets||[]).find(s=>/FrontFortSocket/.test(s.name||'')),cell=front?2*Math.abs(front.p[0]):500;
if(!(cell>50))return null;
const REACH=1500;
let best=null;
app.plannedIndex.query([it.x-REACH,it.y-REACH,it.x+REACH,it.y+REACH],o=>{
if((ignore&&ignore.has(o.id))||!o.def||!o.def._fortCell)return;
const d=Math.hypot(o.t.x-it.x,o.t.y-it.y);
if(d<=REACH&&(!best||d<best.d))best={d,o};
});
if(!best)return null;
const o=best.o.t,k=Math.round(normDeg(it.yaw-o.yaw)/90),yaw=normDeg(o.yaw+k*90);
if(keepYaw&&Math.abs(normDeg(yaw-it.yaw))>0.5)return null;
const[lx,ly]=rot(it.x-o.x,it.y-o.y,-o.yaw),[wx,wy]=rot(Math.round(lx/cell)*cell,Math.round(ly/cell)*cell,o.yaw);
return{x:o.x+wx,y:o.y+wy,yaw};
}
groupSnap(items,ignore){
const app=this.app;
if(!app.settings.snapSockets)return null;
const S=items.filter(i=>i.type==='structure').slice(0,60);
let best=null;
for(const it of S){
const sn=this.socketSnap(it,ignore);
if(sn&&Math.abs(normDeg(sn.yaw-it.yaw))<0.5&&(!best||sn.score<best.sn.score))best={it,sn};
}
let dx=0,dy=0,mark=null;
if(best){dx=best.sn.x-best.it.x;dy=best.sn.y-best.it.y;mark=best.sn.mark;}
else{
const f=S.find(i=>{const d=app.catalog.get(i.code);return d&&d._fortCell;});
const l=f&&this.fortLatticeSnap(f,ignore,true);
if(!l)return null;
dx=l.x-f.x;dy=l.y-f.y;mark=[l.x,l.y];
}
for(const it of items){
if(it.type==='structure'){it.x+=dx;it.y+=dy;}
else if(it.pts)it.pts=it.pts.map(p=>[p[0]+dx,p[1]+dy]);
}
return mark;
}
socketSnap(it,ignore){
const app=this.app,def=app.catalog.get(it.code);
if(!def||!def._sockets||!def._sockets.length)return null;
const s0=isDrawnSpline(def)?splineInfo(def).s0||0:0;
const own=isDrawnSpline(def)&&!(it.len>0)?itemSockets(def,it).filter(s=>Math.abs(s.p[0]-s0)<1):itemSockets(def,it);
if(!own.length)return null;
const R=Math.max(SNAP_MIN_CM,SNAP_PX/app.renderer.cam.scale);
const reach=Math.max(def._bb[2]-def._bb[0],def._bb[3]-def._bb[1])+R;
let best=null;
app.plannedIndex.query([it.x-reach,it.y-reach,it.x+reach,it.y+reach],o=>{
if(ignore&&ignore.has(o.id))return;
if(!o.def||!o.def._sockets)return;
for(const so of itemSockets(o.def,o.t)){
const[wx,wy]=rot(so.p[0],so.p[1],o.t.yaw),wsx=o.t.x+wx,wsy=o.t.y+wy;
for(const s of own){
if(!socketsMatch(s,so))continue;
const yaw=normDeg(o.t.yaw+(so.yaw||0)+180-(s.yaw||0));
const turn=Math.abs(normDeg(yaw-it.yaw));
if(turn>SNAP_MAX_TURN)continue;
const[nx,ny]=rot(s.p[0],s.p[1],yaw),cx=wsx-nx,cy=wsy-ny;
const d=Math.hypot(it.x-cx,it.y-cy);
if(d>R)continue;
const score=d+turn*2;
if(!best||score<best.score)best={score,x:cx,y:cy,yaw,mark:[wsx,wsy]};
}
}
});
return best;
}
hitItem(x,y){
const app=this.app,px=1/app.renderer.cam.scale,items=app.visibleItems().filter(i=>!app.layerLocked(i.layer));
for(let i=items.length-1;i>=0;i--){
const it=items[i];
if(it.type==='structure'){if(pointInPoly(x,y,app.renderer.itemPoly(it)))return it;}
else if(hitShape(it,x,y,6*px))return it;
}
return null;
}
startRightRotate(x,y){
const app=this.app,hit=this.hitItem(x,y);
if(!hit)return false;
if(!app.selection.has(hit.id))app.setSelection([hit.id]);
const items=[...app.selection].map(id=>app.itemById(id)).filter(i=>i&&!app.layerLocked(i.layer));
if(!items.length)return false;
const pts=items.flatMap(i=>i.type==='structure'?[[i.x,i.y]]:i.pts),bb=aabb(pts),cx=(bb[0]+bb[2])/2,cy=(bb[1]+bb[3])/2;
this.drag={kind:'rrotate',items,orig:items.map(i=>JSON.parse(JSON.stringify(i))),cx,cy,x0:x,y0:y,a0:Math.hypot(x-cx,y-cy)*app.renderer.cam.scale>=6?Math.atan2(y-cy,x-cx)/DEG:null,moved:false,lastEval:0};
return true;
}
rightRotateMove(d,x,y,e){
const app=this.app;
if(!d.moved){
if(Math.hypot(x-d.x0,y-d.y0)*app.renderer.cam.scale<4)return;
d.moved=true;app.history.push('Rotate');this.movingIds=new Set(d.items.map(i=>i.id));
}
if(Math.hypot(x-d.cx,y-d.cy)*app.renderer.cam.scale<6)return;
const a=Math.atan2(y-d.cy,x-d.cx)/DEG;
if(d.a0==null){d.a0=a;return;}
let deg=normDeg(a-d.a0);
if(e&&e.shiftKey)deg=Math.round(deg/app.settings.rotateStep)*app.settings.rotateStep;
d.items.forEach((it,k)=>{const o=d.orig[k];if(it.type==='structure'){it.x=o.x;it.y=o.y;it.yaw=o.yaw;}else it.pts=o.pts.map(p=>p.slice());delete it._polyKey;});
this.rotateItems(d.items,deg);
const now=performance.now();
if(now-d.lastEval>120){d.lastEval=now;this.evalGhosts(d.items.filter(i=>i.type==='structure'),this.movingIds);}
app.requestDraw();app.emit('selection');
}
rotateHandle(){
const app=this.app;
if(app.selection.size!==1)return null;
const it=app.itemById([...app.selection][0]);
if(!it||it.type!=='structure')return null;
if(this.splineHandles())return null;
const def=app.catalog.get(it.code),px=1/app.renderer.cam.scale;
const r=(def?Math.max(def._bb[2],def._bb[3],-def._bb[0],-def._bb[1]):100)+28*px;
const[dx,dy]=rot(r,0,it.yaw);
return{it,x:it.x+dx,y:it.y+dy,r:7*px};
}
startDragMove(d){
if(d.moved)return;
d.moved=true;this.app.history.push(d.alt?'Duplicate':'Move');if(d.alt)this.duplicateForDrag(d);this.movingIds=new Set(d.ids);
}
dragMove(d,x,y,check=true){
const app=this.app;
this.startDragMove(d);
d.cx=x;d.cy=y;
let dx=x-d.x0,dy=y-d.y0;
const single=d.orig.length===1&&d.orig[0].type==='structure';
if(app.settings.snapGrid&&!single){
const o=d.orig.find(i=>i.type==='structure')||d.orig[0],ax=o.type==='structure'?o.x:o.pts[0][0],ay=o.type==='structure'?o.y:o.pts[0][1];
const[sx,sy]=this.gridSnap(ax+dx,ay+dy);dx=sx-ax;dy=sy-ay;
}
this.snapMark=null;
d.ids.forEach((id,k)=>{
const it=app.itemById(id),o=d.orig[k];
if(it.type==='structure'){it.x=o.x+dx;it.y=o.y+dy;it.yaw=o.yaw;}
else it.pts=o.pts.map(p=>[p[0]+dx,p[1]+dy]);
});
if(single){
const it=app.itemById(d.ids[0]);
const s=app.settings.snapSockets?this.socketSnap(it,this.movingIds):null;
if(s){it.x=s.x;it.y=s.y;it.yaw=s.yaw;this.snapMark=s.mark;}
else{
it.yaw=d.orig[0].yaw;
const l=app.settings.snapSockets?this.fortLatticeSnap(it,this.movingIds):null;
if(l)Object.assign(it,l);
else if(app.settings.snapGrid)[it.x,it.y]=this.gridSnap(it.x,it.y);
}
}else this.snapMark=this.groupSnap(d.ids.map(id=>app.itemById(id)),this.movingIds);
if(check)this.evalGhosts(d.ids.map(id=>app.itemById(id)),this.movingIds);
app.requestDraw();app.emit('selection');
}
turnDrag(d,deg,check=true){
if(d.orig.length===1&&d.orig[0].type==='structure')d.orig[0].yaw=normDeg(d.orig[0].yaw+deg);
else this.rotateItems(d.orig,deg,true);
this.dragMove(d,d.cx??d.x0,d.cy??d.y0,check);
}
down(e,x,y){
const app=this.app;
if(e.button===1||this.spaceDown||(this.active==='pan'&&e.button===0)){this.drag={kind:'pan',sx:e.clientX,sy:e.clientY};return;}
if(e.button===2){
if(this.ghost)this.cancelGhost();else if(this.draft)this.finishDraft();
else if(this.active==='select'&&!this.startHandleTurn(x,y))this.startRightRotate(x,y);
return;
}
if(e.button!==0)return;
if(this.ghost){
let sg=this.splineGhost();
if(sg){this.cursor=[x,y];this.updateGhost(x,y);sg=this.splineGhost();}
if(sg){this.drag={kind:'spline',x0:sg.it.x,y0:sg.it.y,yaw0:sg.it.yaw,snapped:!!this.snapMark,moved:false};return;}
this.cursor=[x,y];this.updateGhost(x,y);
this.placeGhost();return;
}
const tool=this.active;
if(tool==='select'){
const sh=this.splineHandles();
const which=this.handleAt(sh,x,y);
this.activeNode=which?{id:sh.it.id,which,t0:performance.now()}:null;
if(which){
this.drag={kind:'splineHandle',which,it:sh.it,def:sh.def,si:sh.si,o:JSON.parse(JSON.stringify(sh.it)),start:sh.start,end:sh.end,x0:x,y0:y,moved:false};
return;
}
const h=this.rotateHandle();
if(h&&Math.hypot(x-h.x,y-h.y)<h.r*1.6){this.drag={kind:'rotate',it:h.it,yaw0:h.it.yaw,pushed:false};return;}
const hit=this.hitItem(x,y);
if(hit){
if(e.shiftKey||e.ctrlKey){app.toggleSelect(hit.id);if(!app.selection.has(hit.id))return;}
else if(!app.selection.has(hit.id))app.setSelection([hit.id]);
const ids=[...app.selection].filter(id=>{const i=app.itemById(id);return i&&!app.layerLocked(i.layer);});
this.drag={kind:'move',x0:x,y0:y,ids,orig:ids.map(id=>JSON.parse(JSON.stringify(app.itemById(id)))),moved:false,alt:e.altKey};
return;
}
if(!e.shiftKey)app.setSelection([]);
this.marquee=[x,y,x,y];this.drag={kind:'marquee',add:e.shiftKey};
return;
}
if(tool==='eraser'){this.drag={kind:'erase',pushed:false};this.eraseAt(x,y);return;}
if(tool==='binoculars'){const z=groundZ(app,x,y);this.binoc={a:[x,y],b:[x,y],za:z,zb:z};this.drag={kind:'binoc'};app.requestDraw();return;}
if(tool==='text'){
const text=prompt('Text:');
if(text)app.addItems([{type:'shape',shape:'text',pts:[[x,y]],text,color:app.settings.drawColor,size:16}],'Add text');
return;
}
const pt=app.settings.snapGrid&&tool!=='brush'?this.gridSnap(x,y):[x,y];
if(tool==='polygon'){
if(!this.draft)this.draft={type:'shape',shape:'polygon',pts:[pt,pt.slice()],color:app.settings.drawColor,width:app.settings.drawWidth};
else this.draft.pts.push(pt.slice());
app.requestDraw();return;
}
this.draft={type:'shape',shape:tool,pts:[pt,pt.slice()],color:tool==='ruler'?'#7fd3ff':app.settings.drawColor,width:app.settings.drawWidth};
this.drag={kind:'draw'};
}
move(e,x,y){
const app=this.app;
this.cursor=[x,y];
const d=this.drag;
if(d&&d.kind==='pan'){
const cam=app.renderer.cam;
cam.cx-=(e.clientX-d.sx)/cam.scale;cam.cy-=(e.clientY-d.sy)/cam.scale;d.sx=e.clientX;d.sy=e.clientY;
app.requestDraw();app.emit('view');return;
}
if(d&&d.kind==='spline'&&this.ghost){this.dragSpline(d,x,y,e);app.requestDraw();return;}
if(this.ghost){this.updateGhost(x,y);app.requestDraw();return;}
if(d&&d.kind==='move'){
if(!d.moved&&Math.hypot(x-d.x0,y-d.y0)*app.renderer.cam.scale<3)return;
this.dragMove(d,x,y);return;
}
if(d&&d.kind==='rotate'){
if(!d.pushed){app.history.push('Rotate');d.pushed=true;this.movingIds=new Set([d.it.id]);}
let yaw=Math.atan2(y-d.it.y,x-d.it.x)/DEG;
if(e.shiftKey)yaw=Math.round(yaw/app.settings.rotateStep)*app.settings.rotateStep;
d.it.yaw=normDeg(yaw);
this.evalGhosts([d.it],this.movingIds);
app.requestDraw();app.emit('selection');return;
}
if(d&&d.kind==='rrotate'){this.rightRotateMove(d,x,y,e);return;}
if(d&&d.kind==='splineHandle'){this.splineHandleMove(d,x,y,e);return;}
if(d&&d.kind==='splineTurn'){this.splineTurnMove(d,x,y,e);return;}
if(d&&d.kind==='marquee'){this.marquee[2]=x;this.marquee[3]=y;app.requestDraw();return;}
if(d&&d.kind==='erase'){this.eraseAt(x,y);return;}
if(d&&d.kind==='binoc'&&this.binoc){this.binoc.b=[x,y];this.binoc.zb=groundZ(app,x,y);app.requestDraw();return;}
if(this.draft){
const pt=app.settings.snapGrid&&this.draft.shape!=='brush'?this.gridSnap(x,y):[x,y];
if(this.draft.shape==='brush'){if(d)this.draft.pts.push([x,y]);}
else this.draft.pts[this.draft.pts.length-1]=pt;
app.requestDraw();return;
}
if(app.mapLayers.blockers&&app.hexData&&app.renderer.cam.scale*100>1.6){
let hb=null;
app.hexData.blockerIndex.query([x,y,x,y],b=>{if(pointInPoly(x,y,b.poly)){hb=b;return true;}});
if(hb!==app.hoverBlocker){app.hoverBlocker=hb;app.requestDraw();}
}else app.hoverBlocker=null;
}
up(e,x,y){
const app=this.app,d=this.drag;
this.drag=null;
if(!d)return;
if(d.kind==='spline'){this.splineEnd=null;if(this.ghost)this.placeGhost();return;}
if(d.kind==='move'&&d.moved){this.movingIds=null;this.snapMark=null;app.changed();}
if(d.kind==='rotate'&&d.pushed){this.movingIds=null;app.changed();}
if(d.kind==='rrotate'&&d.moved){this.movingIds=null;app.changed();}
if(d.kind==='splineHandle'&&d.moved){this.movingIds=null;this.snapMark=null;app.changed();}
if(d.kind==='splineTurn'&&d.moved){this.movingIds=null;app.changed();}
if(d.kind==='marquee'){
const[x0,y0,x1,y1]=this.marquee,bb=[Math.min(x0,x1),Math.min(y0,y1),Math.max(x0,x1),Math.max(y0,y1)];
this.marquee=null;
if(this.screenMarquee||bb[2]-bb[0]>1||bb[3]-bb[1]>1){
const inside=this.screenMarquee||(it=>{
const b=it.type==='structure'?aabb(app.renderer.itemPoly(it)):aabb(it.pts);
return b[0]>=bb[0]&&b[2]<=bb[2]&&b[1]>=bb[1]&&b[3]<=bb[3];
});
const ids=app.visibleItems().filter(it=>!app.layerLocked(it.layer)).filter(inside).map(i=>i.id);
app.setSelection(d.add?[...app.selection,...ids]:ids);
}
app.requestDraw();
}
if(d.kind==='draw'&&this.draft&&this.draft.shape!=='polygon')this.finishDraft();
}
dblclick(){if(this.draft&&this.draft.shape==='polygon'){this.draft.pts.pop();this.finishDraft();}}
finishDraft(){
const app=this.app,dr=this.draft;
this.draft=null;
if(!dr)return;
if(dr.shape==='polygon'){if(dr.pts.length>2&&same(dr.pts[dr.pts.length-1],dr.pts[dr.pts.length-2]))dr.pts.pop();if(dr.pts.length<3)return app.requestDraw();}
else if(dr.pts.length<2||Math.hypot(dr.pts[1][0]-dr.pts[0][0],dr.pts[1][1]-dr.pts[0][1])*app.renderer.cam.scale<3&&dr.shape!=='brush')return app.requestDraw();
if(dr.shape==='brush')dr.pts=simplify(dr.pts,2/app.renderer.cam.scale);
app.addItems([dr],'Draw '+dr.shape);
}
duplicateForDrag(d){
const app=this.app,newIds=[];
d.orig.forEach(o=>{const c=Object.assign(JSON.parse(JSON.stringify(o)),{id:newId()});app.project.items.push(c);newIds.push(c.id);});
d.ids=newIds;app.setSelection(newIds);
}
eraseAt(x,y){
const app=this.app,hit=this.hitItem(x,y);
if(!hit)return;
if(!this.drag||!this.drag.pushed){app.history.push('Erase');if(this.drag)this.drag.pushed=true;}
app.project.items=app.project.items.filter(i=>i!==hit);
app.selection.delete(hit.id);
app.changed();
}
holdRotate(dir,slow){
const app=this.app,H=this.hold;
if(H){H.dir=dir;H.slow=slow;return;}
const drag=this.drag&&this.drag.kind==='move'?this.drag:null;
if(drag){
this.startDragMove(drag);
const h=this.hold={dir,slow,t:performance.now(),lastEval:0,drag};
const step=now=>{
if(this.hold!==h)return;
if(this.drag!==drag){this.hold=null;return;}
const dt=Math.max(0,Math.min(0.1,(now-h.t)/1000));h.t=Math.max(h.t,now);
const deg=h.dir*(app.settings.rotateSpeed||90)*(h.slow?0.25:1)*dt;
const check=now-h.lastEval>120;
if(check)h.lastEval=now;
if(deg)this.turnDrag(drag,deg,check);
requestAnimationFrame(step);
};
requestAnimationFrame(step);
return;
}
const ghost=!!this.ghost,items=ghost?[]:[...app.selection].map(id=>app.itemById(id)).filter(i=>i&&!app.layerLocked(i.layer));
if(!ghost&&!items.length)return;
if(!ghost){app.history.push('Rotate');this.movingIds=new Set(items.map(i=>i.id));}
const h=this.hold={dir,slow,t:performance.now(),lastEval:0,items,ghost};
const step=now=>{
if(this.hold!==h)return;
const dt=Math.max(0,Math.min(0.1,(now-h.t)/1000));h.t=Math.max(h.t,now);
const deg=h.dir*(app.settings.rotateSpeed||90)*(h.slow?0.25:1)*dt;
const check=now-h.lastEval>120;
if(check)h.lastEval=now;
if(deg)this.turn(deg,h.ghost?null:h.items,check);
requestAnimationFrame(step);
};
requestAnimationFrame(step);
}
endHoldRotate(){
const h=this.hold;
if(!h)return;
this.hold=null;
if(h.drag){if(this.drag===h.drag)this.dragMove(h.drag,h.drag.cx??h.drag.x0,h.drag.cy??h.drag.y0);return;}
if(h.ghost){if(this.ghost){this.updateGhost(this.ghost.x,this.ghost.y);this.app.requestDraw();}}
else{this.movingIds=null;this.app.changed();}
}
turn(deg,items,check=true){
const app=this.app;
if(!items){
const G=this.ghost;
if(!G)return;
G.yaw=normDeg(G.yaw+deg);
if(check)this.updateGhost(G.x,G.y);
else for(const[k,r]of G.rel.entries()){
const it=G.items[k],o=this.transformRel(r,G.x,G.y,G.yaw);
if(it&&G.rel.length===1&&it.type==='structure'){it.yaw=o.yaw;delete it._polyKey;}
else if(it){Object.assign(it,{x:o.x,y:o.y,yaw:o.yaw,pts:o.pts});delete it._polyKey;}
}
app.requestDraw();return;
}
this.rotateItems(items,deg);
if(check)this.evalGhosts(items.filter(i=>i.type==='structure'),this.movingIds);
app.requestDraw();app.emit('selection');
}
rotateItems(items,deg){
if(items.length===1&&items[0].type==='structure'){items[0].yaw=normDeg(items[0].yaw+deg);return;}
const pts=items.flatMap(i=>i.type==='structure'?[[i.x,i.y]]:i.pts),bb=aabb(pts),cx=(bb[0]+bb[2])/2,cy=(bb[1]+bb[3])/2;
for(const i of items){
if(i.type==='structure'){const[dx,dy]=rot(i.x-cx,i.y-cy,deg);i.x=cx+dx;i.y=cy+dy;i.yaw=normDeg(i.yaw+deg);}
else i.pts=i.pts.map(([px,py])=>{const[dx,dy]=rot(px-cx,py-cy,deg);return[cx+dx,cy+dy];});
}
}
rotateBy(deg){
const app=this.app;
if(this.ghost){this.ghost.yaw=normDeg(this.ghost.yaw+deg);this.updateGhost(this.ghost.x,this.ghost.y);app.requestDraw();return;}
if(this.drag&&this.drag.kind==='move'){this.startDragMove(this.drag);this.turnDrag(this.drag,deg);return;}
const items=[...app.selection].map(id=>app.itemById(id)).filter(i=>i&&!app.layerLocked(i.layer));
if(!items.length)return;
app.history.push('Rotate');
this.rotateItems(items,deg);
app.changed();
}
nudge(dx,dy){
const app=this.app,items=[...app.selection].map(id=>app.itemById(id)).filter(i=>i&&!app.layerLocked(i.layer));
if(!items.length)return;
app.history.push('Nudge');
for(const i of items){if(i.type==='structure'){i.x+=dx;i.y+=dy;}else i.pts=i.pts.map(p=>[p[0]+dx,p[1]+dy]);}
app.changed();
}
drawOverlay(g,px,R){
const app=this.app;
if(this.movingIds)for(const id of this.movingIds){
const it=app.itemById(id);
if(!it)continue;
if(it.type==='structure')R.drawStructure(it,px,{status:it._status&&it._status.status,ghost:true,selected:true});
else R.drawShape(it,px,true);
}
if(this.ghost)for(const it of this.ghost.items){
if(it.type==='structure')R.drawStructure(it,px,{status:it._status&&it._status.status,ghost:true});
else R.drawShape(it,px,false);
}
if(this.splineEnd){
g.beginPath();g.arc(this.splineEnd[0],this.splineEnd[1],6*px,0,2*Math.PI);
g.strokeStyle='#7fd3ff';g.lineWidth=2*px;g.stroke();
}
if(this.snapMark){
g.beginPath();g.arc(this.snapMark[0],this.snapMark[1],6*px,0,2*Math.PI);
g.strokeStyle='#7fd3ff';g.lineWidth=2*px;g.stroke();
}
if(this.draft)R.drawShape(this.draft,px,false,this.draft.shape==='polygon');
if(this.binoc){
const{a,b}=this.binoc,m=binocText(this.binoc);
g.save();
g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);
g.strokeStyle='rgba(0,0,0,0.6)';g.lineWidth=4*px;g.stroke();
g.strokeStyle='#ffd54a';g.lineWidth=2*px;g.stroke();
for(const[p,r]of[[a,5],[b,4]]){g.beginPath();g.arc(p[0],p[1],r*px,0,2*Math.PI);g.fillStyle='#ffd54a';g.fill();g.strokeStyle='#000';g.lineWidth=px;g.stroke();}
g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(a[0],a[1]-28*px);g.setLineDash([3*px,3*px]);g.strokeStyle='rgba(255,213,74,0.7)';g.lineWidth=px;g.stroke();g.setLineDash([]);
if(m){
g.translate(b[0],b[1]);g.scale(px,px);g.font='bold 13px system-ui';
const w=g.measureText(m).width+14;
g.fillStyle='rgba(10,10,12,0.9)';g.fillRect(12,-30,w,22);g.fillStyle='#ffd54a';g.fillRect(12,-30,3,22);
g.fillStyle='#fff';g.textBaseline='middle';g.fillText(m,20,-19);
}
g.restore();
}
if(this.marquee){
const[x0,y0,x1,y1]=this.marquee;
g.fillStyle='rgba(127,211,255,0.1)';g.fillRect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0));
g.strokeStyle='#7fd3ff';g.lineWidth=px;g.strokeRect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0));
}
const sh=!this.ghost&&(!this.drag||this.drag.kind==='splineHandle'||this.drag.kind==='splineTurn')?this.splineHandles():null;
const an=this.activeNodeOf(sh);
if(sh)for(const[p,k]of[[sh.start,'start'],[sh.end,'end']]){
const col=k==='end'?'#ffd54a':'#7fd3ff',on=an&&an.which===k;
if(on){
g.save();g.globalAlpha=0.75*(1-an.phase);
g.beginPath();g.arc(p[0],p[1],(7+11*an.phase)*px,0,2*Math.PI);g.strokeStyle=col;g.lineWidth=2.5*px;g.stroke();
g.restore();
}
g.beginPath();g.arc(p[0],p[1],(on?7.5:6)*px,0,2*Math.PI);g.fillStyle=col;g.fill();g.strokeStyle=on?'#fff':'#000';g.lineWidth=(on?1.5:1)*px;g.stroke();
}
if(an&&!this._pulseT)this._pulseT=setTimeout(()=>{this._pulseT=0;this.app.requestDraw();},16);
const h=!this.ghost&&!this.drag&&this.active==='select'?this.rotateHandle():null;
if(h){
g.beginPath();g.moveTo(h.it.x,h.it.y);g.lineTo(h.x,h.y);g.strokeStyle='rgba(255,255,255,0.5)';g.lineWidth=px;g.stroke();
g.beginPath();g.arc(h.x,h.y,h.r,0,2*Math.PI);g.fillStyle='#ffd54a';g.fill();g.strokeStyle='#000';g.stroke();
}
const st=this.ghost?this.ghost.items.find(i=>i._status&&i._status.status!=='valid'):this.movingIds?
[...this.movingIds].map(id=>app.itemById(id)).find(i=>i&&i._status&&i._status.status!=='valid'):null;
const sg=this.drag&&this.drag.kind==='spline'&&this.drag.moved?this.splineGhost():null;
if((st&&app.settings.validate)||sg){
g.save();g.translate(this.cursor[0],this.cursor[1]);g.scale(px,px);
let t=st&&app.settings.validate?st._status.reason+(st._status.detail?' ('+st._status.detail+')':''):'Valid placement';
if(sg)t=fmtM(sg.it.len,1)+' ['+fmtM(sg.info.min,1)+' - '+fmtM(sg.info.max,1)+']'+(sg.it.bend?'  bend '+Math.round(sg.it.bend)+'°':'')+'  '+t;
if(t.length>110)t=t.slice(0,107)+'...';
g.font='12px system-ui';
const w=g.measureText(t).width+12;
g.fillStyle='rgba(10,10,12,0.88)';g.fillRect(16,14,w,22);
g.fillStyle=STATUS_COLORS[st?st._status.status:'valid'];g.fillRect(16,14,3,22);
g.fillStyle='#eee';g.textBaseline='middle';g.fillText(t,24,25);g.restore();
}
}
}
function groundZ(app,x,y){
const T=app.hexData&&app.hexData.terrain,z=T&&T.hasHeight!==false&&T.height?T.height(x,y):NaN;
return isFinite(z)?z:null;
}
export function binocReading(B){
const dx=B.b[0]-B.a[0],dy=B.b[1]-B.a[1],d=Math.hypot(dx,dy);
const dz=B.za!=null&&B.zb!=null?B.zb-B.za:null;
return{d,dz,az:d?(Math.atan2(dx,-dy)/DEG+360)%360:0};
}
export function binocText(B){
const{d,az,dz}=binocReading(B);
if(d<1)return null;
const h=dz!=null&&Math.abs(dz)>=100?' · '+(dz>0?'▲':'▼')+fmtM(Math.abs(dz),0):'';
return fmtM(d,1)+' · '+(Math.round(az)%360)+'°'+h;
}
function same(a,b){return a&&b&&a[0]===b[0]&&a[1]===b[1];}
function simplify(pts,tol){
const out=[pts[0]];
for(const p of pts){const l=out[out.length-1];if(Math.hypot(p[0]-l[0],p[1]-l[1])>=tol)out.push(p);}
if(out.length===1&&pts.length>1)out.push(pts[pts.length-1]);
return out;
}
export function hitShape(it,x,y,tol){
const P=it.pts||[];
if(!P.length)return false;
if(it.shape==='text'){const s=(it.size||16)*tol/6;return x>=P[0][0]&&y>=P[0][1]&&x<=P[0][0]+(it.text||'').length*s*0.6&&y<=P[0][1]+s;}
if(P.length<2)return false;
if(it.shape==='rect'){const b=aabb(P);return x>=b[0]-tol&&x<=b[2]+tol&&y>=b[1]-tol&&y<=b[3]+tol;}
if(it.shape==='circle'||it.shape==='ruler'){const r=Math.hypot(P[1][0]-P[0][0],P[1][1]-P[0][1]),d=Math.hypot(x-P[0][0],y-P[0][1]);return it.shape==='circle'?d<=r+tol:Math.abs(d-r)<tol||distPointSeg(x,y,P[0],P[1])<tol;}
if(it.shape==='polygon'&&pointInPoly(x,y,P))return true;
for(let i=0;i+1<P.length;i++)if(distPointSeg(x,y,P[i],P[i+1])<tol)return true;
return it.shape==='polygon'&&distPointSeg(x,y,P[P.length-1],P[0])<tol;
}
export{placePoly};
