import*as THREE from'three';
import{modelOf,buildModelGeometry,subdivideX,subdivideLinesX,bendSub,Soup}from'./models.js';
import{GameModels}from'./gamemodels.js';
import{footprintOf,isDrawnSpline,nearBorderEdge,GAME,connectorPath,itemLen,isBent,hiddenComps,prop}from'./rules.js';
import{placePoly,hexPolygon,pointInPoly,rot}from'./geom.js';
import{STATUS_COLORS,MAP_GUNS,rangeColor}from'./view.js';
import{binocText}from'./tools.js';
import{LAYER_RANGES}from'./catalog.js';
import{DEG,clamp,fmtM}from'./util.js';
import{loadBushes}from'./data.js';
const OBJ_CHUNK=25600;
const FOV=45;
const FAR_GAME_M=500;
const SKY=0x9fb2c2;
const OBJ_COLORS={
rock:[[0.4,0.39,0.37],[0.46,0.45,0.42]],building:[[0.72,0.67,0.57],[0.5,0.3,0.23]],wall:[[0.64,0.61,0.55],[0.7,0.67,0.6]],
fence:[[0.48,0.4,0.28],[0.52,0.44,0.3]],bridge:[[0.55,0.5,0.44],[0.6,0.55,0.48]],prop:[[0.55,0.49,0.4],[0.6,0.54,0.45]],
bush:[[0.3,0.42,0.22],[0.34,0.48,0.25]],other:[[0.5,0.48,0.45],[0.56,0.54,0.5]],
};
function curveTable(cp,span){
const N=256,s0=cp.start[0],X=new Float64Array(N+1),Y=new Float64Array(N+1),C=new Float64Array(N+1),S=new Float64Array(N+1),H=new Float64Array(N+1);
for(let i=0;i<=N;i++){const u=i/N,p=cp.point(u),h=cp.heading(u);X[i]=p[0];Y[i]=p[1];H[i]=h;C[i]=Math.cos(h);S[i]=Math.sin(h);}
const exact=cp.mapSpan(span),exactH=cp.headingSpan(span),out=[0,0];
const map=([x,y])=>{
if(x<=s0||x>=s0+span)return exact([x,y]);
const f=(x-s0)/span*N,i=Math.min(N-1,f|0),t=f-i;
const px=X[i]+(X[i+1]-X[i])*t,py=Y[i]+(Y[i+1]-Y[i])*t,c=C[i]+(C[i+1]-C[i])*t,sn=S[i]+(S[i+1]-S[i])*t;
out[0]=px-y*sn;out[1]=py+y*c;return out;
};
const heading=x=>{
if(x<=s0||x>=s0+span)return exactH(x);
const f=(x-s0)/span*N,i=Math.min(N-1,f|0);
return H[i]+(H[i+1]-H[i])*(f-i);
};
return{map,heading};
}
const WATER_LIFT_MEASURED={FacilityVehicleFactory3:80};
export class View3D{
constructor(app,center){
this.app=app;
this.canvas=document.createElement('canvas');this.canvas.id='map3d';
this.overlay=document.createElement('canvas');this.overlay.id='map3dlabels';
const map2d=document.getElementById('map');
center.insertBefore(this.overlay,map2d.nextSibling);
center.insertBefore(this.canvas,this.overlay);
this.og=this.overlay.getContext('2d');
this.renderer=new THREE.WebGLRenderer({canvas:this.canvas,antialias:true,powerPreference:'high-performance'});
this.renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
this.renderer.setClearColor(SKY);
this.scene=new THREE.Scene();
this.scene.fog=new THREE.Fog(SKY,4000,12000);
this.camera=new THREE.PerspectiveCamera(FOV,1,0.5,20000);
this.scene.add(new THREE.HemisphereLight(0xdfe8f0,0x5c5244,1.05));
this.sun=new THREE.DirectionalLight(0xfff1dc,2.3);
this.sun.position.set(-0.75,1.1,-0.75);
this.scene.add(this.sun);
this.groups={};
for(const k of['terrain','water','objects','trees','planned','ghost','overlay','marks','ranges']){this.groups[k]=new THREE.Group();this.scene.add(this.groups[k]);}
this.cam={target:new THREE.Vector3(0,0,0),dist:2600,yaw:0,pitch:55*DEG};
this.active=false;this.hd=null;this.queue=[];this.planned=new Map();this.ghostMeshes=[];
this.modelCache=new Map();this.edgeCache=new Map();
this.gm=null;
this.mats=this.makeMaterials();
this.frameTimes=[];
this.bindInput();
new ResizeObserver(()=>{this.resize();if(this.active)app.requestDraw();}).observe(this.canvas);
}
get S(){return this.app.settings;}
get ex(){return this.S.exaggeration3d||1;}
makeMaterials(){
const M={};
const base=o=>new THREE.MeshLambertMaterial(Object.assign({vertexColors:true},o));
M.objects=base({});
M.struct={valid:base({}),warning:base({emissive:0x6a3a00}),invalid:base({emissive:0x8a0a0a}),none:base({})};
M.ghost={};
for(const k of Object.keys(M.struct))M.ghost[k]=base({emissive:M.struct[k].emissive,transparent:true,opacity:0.6,depthWrite:false});
M.edge={};M.ring={};
for(const[k,c]of Object.entries(STATUS_COLORS)){
M.edge[k]=new THREE.LineBasicMaterial({color:c});
M.ring[k]=new THREE.LineBasicMaterial({color:c,depthTest:false,transparent:true,opacity:0.95});
}
M.edge.none=new THREE.LineBasicMaterial({color:0x333333});
M.ring.none=new THREE.LineBasicMaterial({color:0xaaaaaa,depthTest:false,transparent:true});
M.edge.sel=new THREE.LineBasicMaterial({color:0xffffff});
M.ring.sel=new THREE.LineBasicMaterial({color:0xffffff,depthTest:false,transparent:true});
M.water=new THREE.MeshLambertMaterial({color:0x35698a,transparent:false,opacity:1,depthWrite:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
M.tree=new THREE.MeshLambertMaterial({vertexColors:true});
M.border=new THREE.LineBasicMaterial({color:0xc9b27c});
M.range=new THREE.LineDashedMaterial({color:0xffffff,dashSize:6,gapSize:4,depthTest:false,transparent:true});
return M;
}
setActive(on){
this.active=on;
this.canvas.style.display=this.overlay.style.display=on?'block':'none';
if(on){this.resize();if(this.app.hexData&&this.hd!==this.app.hexData)this.loadHex(this.app.hexData);}
else this.mouse=null;
}
resize(){
const r=this.canvas.getBoundingClientRect();
if(r.width<2||r.height<2)return;
this.w=r.width;this.h=r.height;
this.renderer.setSize(r.width,r.height,false);
const d=Math.min(2,window.devicePixelRatio||1);
this.overlay.width=Math.round(r.width*d);this.overlay.height=Math.round(r.height*d);this.odpr=d;
this.camera.aspect=r.width/r.height;this.camera.updateProjectionMatrix();
}
fromCam2D(c){
const T=this.hd&&this.hd.terrain;
const visH=c.h/Math.max(1e-6,c.scale)/100;
this.cam.target.set(c.cx/100,0,c.cy/100);
this.cam.dist=clamp(visH/(2*Math.tan(FOV*DEG/2))/Math.max(0.5,Math.sin(this.cam.pitch)),15,5000);
this.groundTarget(T);
}
toCam2D(c){
c.cx=this.cam.target.x*100;c.cy=this.cam.target.z*100;
const visH=2*Math.tan(FOV*DEG/2)*this.cam.dist*Math.max(0.5,Math.sin(this.cam.pitch));
c.scale=clamp(c.h/(visH*100),0.0015,4);
}
groundTarget(T=this.hd&&this.hd.terrain){
const z=T?T.height(this.cam.target.x*100,this.cam.target.z*100):NaN;
this.cam.target.y=isFinite(z)?z*this.ex/100:this.cam.target.y;
}
fitHex(){
this.cam.target.set(0,0,0);this.cam.yaw=0;this.cam.pitch=55*DEG;this.cam.dist=2700;this.groundTarget();this.app.requestDraw();
}
topDown(){
if(this.cam.pitch<85*DEG){this._pitchBefore=this.cam.pitch;this._yawBefore=this.cam.yaw;this.cam.pitch=89.9*DEG;this.cam.yaw=0;}
else{this.cam.pitch=this._pitchBefore||55*DEG;this.cam.yaw=this._yawBefore||0;}
this.app.requestDraw();
}
focusSelection(){
const app=this.app,items=app.selectedItems();
if(!items.length)return this.fitHex();
const pts=items.flatMap(i=>i.type==='structure'?this.itemPoly(i):i.pts);
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const p of pts){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1]);}
this.cam.target.set((x0+x1)/200,0,(y0+y1)/200);
this.cam.dist=clamp(Math.max(x1-x0,y1-y0)/100*2.2,20,3000);
if(this.cam.pitch>80*DEG)this.cam.pitch=50*DEG;
this.groundTarget();app.requestDraw();
}
pan(dxM,dzM){this.cam.target.x+=dxM;this.cam.target.z+=dzM;this.groundTarget();this.app.requestDraw();this.app.emit('view');}
panKey(k){
const s=this.cam.dist*0.08,f=[Math.sin(this.cam.yaw),Math.cos(this.cam.yaw)];
const fx=-f[0],fz=-f[1],rx=-fz,rz=fx;
if(k==='w')this.pan(fx*s,fz*s);else if(k==='s')this.pan(-fx*s,-fz*s);
else if(k==='d')this.pan(-rx*s,-rz*s);else if(k==='a')this.pan(rx*s,rz*s);
}
updateCamera(){
const c=this.cam,cp=Math.cos(c.pitch);
this.camera.position.set(c.target.x+c.dist*cp*Math.sin(c.yaw),c.target.y+c.dist*Math.sin(c.pitch),c.target.z+c.dist*cp*Math.cos(c.yaw));
const T=this.hd&&this.hd.terrain;
if(T){const g=T.surface(this.camera.position.x*100,this.camera.position.z*100);if(isFinite(g)&&this.camera.position.y<g*this.ex/100+2)this.camera.position.y=g*this.ex/100+2;}
this.camera.up.set(0,1,0);
if(c.pitch>89*DEG)this.camera.up.set(-Math.sin(c.yaw),0,-Math.cos(c.yaw));
this.camera.lookAt(c.target);
this.camera.near=clamp(c.dist*0.004,0.05,25);
this.camera.far=Math.max(c.dist*6,9000);
this.camera.updateProjectionMatrix();
const dd=this.S.drawDistance3d||2500;
this.scene.fog.near=Math.max(dd*0.7,c.dist*1.3);this.scene.fog.far=this.scene.fog.near*3+3000;
}
clearGroup(g){
for(const o of[...g.children]){g.remove(o);o.traverse(n=>{if(n.geometry&&!n.userData.shared)n.geometry.dispose();});}
}
loadHex(hd){
this.hd=hd;
for(const k of['terrain','water','objects','trees','planned','ghost','overlay','marks','ranges'])this.clearGroup(this.groups[k]);
this.planned.clear();this.ghostMeshes=[];this.marksKey=this.rangesKey=null;this.markLabels=[];this.rangeLabels=[];
this.modelCache.clear();this.edgeCache.clear();
if(!hd)return;
const T=hd.terrain,cellM=T.cell/100;
this.CH=cellM<=1.01?128:64;
this.chunks=[];
this.makeGroundTexture();
this.terrainMat=new THREE.MeshLambertMaterial({map:this.groundTex,side:THREE.DoubleSide});
this.loadedEx=this.ex;
for(let j0=0;j0<T.H-1;j0+=this.CH)for(let i0=0;i0<T.W-1;i0+=this.CH){
const i1=Math.min(i0+this.CH,T.W-1),j1=Math.min(j0+this.CH,T.H-1);
let zmin=Infinity,zmax=-Infinity;
for(let j=j0;j<=j1;j+=4)for(let i=i0;i<=i1;i+=4){const z=T.sz[j*T.W+i];if(z<zmin)zmin=z;if(z>zmax)zmax=z;}
const c={i0,i1,j0,j1,geo:{},mesh:new THREE.Mesh(undefined,this.terrainMat),step:0,
box:new THREE.Box3(new THREE.Vector3((T.ox+i0*T.cell)/100,zmin*this.ex/100-5,(T.oy+j0*T.cell)/100),
new THREE.Vector3((T.ox+i1*T.cell)/100,zmax*this.ex/100+5,(T.oy+j1*T.cell)/100))};
c.mesh.matrixAutoUpdate=false;
const coarse=this.maxStep();
c.geo[coarse]=this.chunkGeometry(c,coarse);
c.mesh.geometry=c.geo[coarse];c.step=coarse;
this.groups.terrain.add(c.mesh);
this.chunks.push(c);
const w=this.waterGeometry(c);
if(w){const m=new THREE.Mesh(w,this.mats.water);m.renderOrder=2;m.matrixAutoUpdate=false;this.groups.water.add(m);}
}
if(T.seaLevel!=null&&T.hasHeight){
const b=T.bounds,sea=new THREE.Mesh(new THREE.PlaneGeometry((b[2]-b[0])/100+4000,(b[3]-b[1])/100+4000).rotateX(-Math.PI/2),this.mats.water);
sea.position.set((b[0]+b[2])/200,T.seaLevel*this.ex/100,(b[1]+b[3])/200);sea.renderOrder=2;
this.groups.water.add(sea);
}
this.addBorder();
this.objChunks=new Map();
const bucket=(x,y)=>this.objBucket(x,y);
for(const b of hd.blockers)if(b.k!=='tree'&&b.collides)bucket(b.cx,b.cy).objs.push(b);
for(const t of hd.trees||[])bucket(t[0],t[1]).trees.push(t);
for(const t of hd.bushes||[])bucket(t[0],t[1]).bushes.push(t);
this.makeTreeGeometries();
this.stats={objects:hd.blockers.filter(b=>b.k!=='tree'&&b.collides).length,trees:(hd.trees||[]).length,bushes:(hd.bushes||[]).length};
}
objBucket(x,y){
const key=Math.floor(x/OBJ_CHUNK)+','+Math.floor(y/OBJ_CHUNK);
let b=this.objChunks.get(key);
if(!b){b={key,cx:(Math.floor(x/OBJ_CHUNK)+0.5)*OBJ_CHUNK,cy:(Math.floor(y/OBJ_CHUNK)+0.5)*OBJ_CHUNK,objs:[],trees:[],bushes:[],mesh:null,bushMesh:null,treeNear:null,treeFar:null,built:false};this.objChunks.set(key,b);}
return b;
}
requestBushes(){
const hd=this.hd;
if(!hd||!hd.bushesUrl||hd.bushesPromise)return;
loadBushes(hd).then(list=>{
if(this.hd!==hd||!list.length)return;
const touched=new Set();
for(const t of list){const b=this.objBucket(t[0],t[1]);b.bushes.push(t);touched.add(b);}
for(const b of touched)if(b.built&&!b.bushMesh)this.buildBushMesh(b);
if(this.stats)this.stats.bushes=list.length;
this.app.requestDraw();
});
}
maxStep(){return this.CH/8;}
makeGroundTexture(){
const hd=this.hd,T=hd.terrain,L=this.app.mapLayers;
const c=document.createElement('canvas');c.width=T.W;c.height=T.H;
const g=c.getContext('2d');
const gx=T.ox-T.cell/2,gy=T.oy-T.cell/2;
const toGrid=()=>g.setTransform(1/T.cell,0,0,1/T.cell,-gx/T.cell,-gy/T.cell);
g.fillStyle='#5b5f4c';g.fillRect(0,0,T.W,T.H);
const base=L.terrain?(hd.images.terrain||(T.hasHeight?T.hypsoCanvas():null)):null;
if(base)g.drawImage(base,0,0,T.W,T.H);
if(!hd.own&&L.map&&hd.images.map){
const mb=hd.hex.mapBounds||[-109200,-94500,109200,94500];
toGrid();g.globalAlpha=base?Math.min(0.5,this.S.mapOpacity*0.5):1;g.drawImage(hd.images.map,mb[0],mb[1],mb[2]-mb[0],mb[3]-mb[1]);g.globalAlpha=1;
g.setTransform(1,0,0,1,0,0);
}
if(L.contours&&T.hasHeight)g.drawImage(T.contourCanvas(this.S.contourInterval*100,5),0,0,T.W,T.H);
const img=g.getImageData(0,0,T.W,T.H),d=img.data;
const road=L.features&&T.road&&T.road.w===T.W&&T.road.h===T.H?T.road.data:null;
if(road)for(let i=0;i<road.length;i++){
const v=road[i];
if(v<100)continue;
const a=v>=200?0.85:0.4,R=v>=200?148:138,G=v>=200?138:130,B=v>=200?118:116;
d[i*4]+=(R-d[i*4])*a;d[i*4+1]+=(G-d[i*4+1])*a;d[i*4+2]+=(B-d[i*4+2])*a;
}
const hp=hexPolygon(),W=T.W;
for(let j=0;j<T.H;j++){
const y=T.oy+j*T.cell;
const half=Math.abs(y)<=94500?109200-Math.abs(y)*54600/94500:-1;
for(let i=0;i<W;i++){
const x=T.ox+i*T.cell;
if(half>=0&&Math.abs(x)<=half)continue;
const k=(j*W+i)*4;d[k]*=0.5;d[k+1]*=0.5;d[k+2]*=0.52;
}
}
void hp;
g.putImageData(img,0,0);
if(this.groundTex)this.groundTex.dispose();
const tex=new THREE.CanvasTexture(c);
tex.colorSpace=THREE.SRGBColorSpace;
tex.anisotropy=this.renderer.capabilities.getMaxAnisotropy();
tex.generateMipmaps=true;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.magFilter=THREE.LinearFilter;
this.groundTex=tex;
if(this.terrainMat){this.terrainMat.map=tex;this.terrainMat.needsUpdate=true;}
}
chunkGeometry(c,step){
const T=this.hd.terrain,ex=this.ex,W=T.W,z=T.sz,cs=T.cell;
const xs=[],ys=[];
for(let i=c.i0;i<c.i1;i+=step)xs.push(i);xs.push(c.i1);
for(let j=c.j0;j<c.j1;j+=step)ys.push(j);ys.push(c.j1);
const nx=xs.length,ny=ys.length,nv=nx*ny+2*(nx+ny);
const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),uv=new Float32Array(nv*2);
const Z=(i,j)=>z[clamp(j,0,T.H-1)*W+clamp(i,0,W-1)];
let v=0;
const put=(i,j,drop)=>{
pos[v*3]=(T.ox+i*cs)/100;pos[v*3+1]=Z(i,j)*ex/100-drop;pos[v*3+2]=(T.oy+j*cs)/100;
const s=Math.max(1,step),dzdx=(Z(i+s,j)-Z(i-s,j))*ex/(2*s*cs),dzdy=(Z(i,j+s)-Z(i,j-s))*ex/(2*s*cs);
const l=Math.hypot(dzdx,1,dzdy);
nor[v*3]=-dzdx/l;nor[v*3+1]=1/l;nor[v*3+2]=-dzdy/l;
uv[v*2]=(i+0.5)/W;uv[v*2+1]=1-(j+0.5)/T.H;
return v++;
};
for(const j of ys)for(const i of xs)put(i,j,0);
const idx=[];
for(let b=0;b<ny-1;b++)for(let a=0;a<nx-1;a++){
const p=b*nx+a,q=p+1,r=p+nx,s=r+1;
idx.push(p,r,q,q,r,s);
}
const drop=Math.max(2,step*cs/100*1.5);
const skirt=(list,flip)=>{
const top=[],bot=[];
for(const[i,j]of list){top.push(ys.indexOf(j)*nx+xs.indexOf(i));bot.push(put(i,j,drop));}
for(let k=0;k+1<list.length;k++){
const a=top[k],b=top[k+1],c2=bot[k],d=bot[k+1];
if(flip)idx.push(a,b,c2,b,d,c2);else idx.push(a,c2,b,b,c2,d);
}
};
skirt(xs.map(i=>[i,ys[0]]),false);skirt(xs.map(i=>[i,ys[ny-1]]),true);
skirt(ys.map(j=>[xs[0],j]),true);skirt(ys.map(j=>[xs[nx-1],j]),false);
const g=new THREE.BufferGeometry();
g.setAttribute('position',new THREE.BufferAttribute(pos.subarray(0,v*3),3));
g.setAttribute('normal',new THREE.BufferAttribute(nor.subarray(0,v*3),3));
g.setAttribute('uv',new THREE.BufferAttribute(uv.subarray(0,v*2),2));
g.setIndex(idx);
g.boundingBox=c.box.clone();g.boundingSphere=c.box.getBoundingSphere(new THREE.Sphere());
return g;
}
waterGeometry(c){
const T=this.hd.terrain;
if(!T.water&&T.seaLevel==null)return null;
const step=Math.max(1,Math.round(200/T.cell)),ex=this.ex,cs=T.cell;
const xs=[],ys=[];
for(let i=c.i0;i<c.i1;i+=step)xs.push(i);xs.push(c.i1);
for(let j=c.j0;j<c.j1;j+=step)ys.push(j);ys.push(c.j1);
const nx=xs.length,surf=new Float32Array(nx*ys.length);
let any=false;
ys.forEach((j,b)=>xs.forEach((i,a)=>{
const x=T.ox+i*cs,y=T.oy+j*cs;
const s=T.waterDepth(x,y)>0?T.waterSurface(x,y):-Infinity;
surf[b*nx+a]=s;if(s>-Infinity)any=true;
}));
if(!any)return null;
const P=[];
for(let b=0;b<ys.length-1;b++)for(let a=0;a<nx-1;a++){
const k=[b*nx+a,b*nx+a+1,(b+1)*nx+a+1,(b+1)*nx+a],s=k.map(q=>surf[q]);
const wet=s.filter(q=>q>-Infinity);
if(!wet.length)continue;
const m=wet.reduce((u,q)=>u+q,0)/wet.length;
const pt=(q,aa,bb)=>{const g=T.z[ys[bb]*T.W+xs[aa]];return[(T.ox+xs[aa]*cs)/100,(s[q]>-Infinity?s[q]:Math.min(m,g-30))*ex/100,(T.oy+ys[bb]*cs)/100];};
const v0=pt(0,a,b),v1=pt(1,a+1,b),v2=pt(2,a+1,b+1),v3=pt(3,a,b+1);
P.push(...v0,...v3,...v1,...v1,...v3,...v2);
}
if(!P.length)return null;
const g=new THREE.BufferGeometry();
g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));
const N=new Float32Array(P.length);for(let i=1;i<N.length;i+=3)N[i]=1;
g.setAttribute('normal',new THREE.BufferAttribute(N,3));
g.computeBoundingSphere();
return g;
}
addBorder(){
const T=this.hd.terrain,pts=[],hp=hexPolygon();
for(let k=0;k<hp.length;k++){
const a=hp[k],b=hp[(k+1)%hp.length],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2000);
for(let s=0;s<n;s++){const x=a[0]+(b[0]-a[0])*s/n,y=a[1]+(b[1]-a[1])*s/n;pts.push(this.v3(x,y,(T.height(x,y)||0)+150));}
}
pts.push(pts[0].clone());
this.groups.overlay.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),this.mats.border));
}
v3(x,y,z){return new THREE.Vector3(x/100,z*this.ex/100,y/100);}
objY(z,ground){return(ground*this.ex+(z-ground))/100;}
buildObjChunk(b){
b.built=true;
const T=this.hd.terrain,s=new Soup();
for(const o of b.objs){
if(o.surface)continue;
const col=OBJ_COLORS[o.k]||OBJ_COLORS.other,g0=T.height(o.cx,o.cy);
const ground=isFinite(g0)?g0:(o.zMin||0);
let z0=o.zMin,z1=o.zMax;
if(!isFinite(z0)||!isFinite(z1)||z1<=z0){z0=ground;z1=ground+200;}
z0=Math.max(z0,ground-300);
if(z1<=z0+5)z1=z0+30;
s.prism(THREE,o.poly.map(p=>[p[0]/100,p[1]/100]),this.objY(z0,ground),this.objY(z1,ground),col[0],col[1],false,o.k==='rock'?0.55:1);
}
if(!s.empty){b.mesh=new THREE.Mesh(s.geometry(THREE),this.mats.objects);b.mesh.matrixAutoUpdate=false;this.groups.objects.add(b.mesh);}
if(b.trees.length){
const mk=geo=>{const m=new THREE.InstancedMesh(geo,this.mats.tree,b.trees.length);m.userData.shared=true;return m;};
b.treeNear=mk(this.treeGeoNear);b.treeFar=mk(this.treeGeoFar);
const M=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),p=new THREE.Vector3(),col=new THREE.Color();
b.trees.forEach((t,k)=>{
const[x,y,z,r,h]=t,g0=T.height(x,y),ground=isFinite(g0)?g0:z;
const hm=clamp((h||1000)/100,3,40),cr=clamp(hm*0.22,1.2,6)*(0.85+0.3*hash(x,y));
p.set(x/100,ground*this.ex/100-0.3,y/100);q.setFromAxisAngle(new THREE.Vector3(0,1,0),hash(y,x)*6.28);sc.set(cr,hm,cr);
M.compose(p,q,sc);
b.treeNear.setMatrixAt(k,M);b.treeFar.setMatrixAt(k,M);
const v=0.8+0.35*hash(x+7,y-3);col.setRGB(v,v*(0.95+0.1*hash(x,y+1)),v*0.9);
b.treeNear.setColorAt(k,col);b.treeFar.setColorAt(k,col);
});
for(const m of[b.treeNear,b.treeFar]){m.computeBoundingSphere();m.matrixAutoUpdate=false;this.groups.trees.add(m);}
}
this.buildBushMesh(b);
}
buildBushMesh(b){
const T=this.hd.terrain;
if(b.bushes.length){
const m=new THREE.InstancedMesh(this.treeGeoFar,this.mats.tree,b.bushes.length);m.userData.shared=true;
const M=new THREE.Matrix4(),q=new THREE.Quaternion(),sc=new THREE.Vector3(),p=new THREE.Vector3(),col=new THREE.Color();
b.bushes.forEach((t,k)=>{
const[x,y,z,r,h]=t,g0=T.height(x,y),ground=isFinite(g0)?g0:z;
p.set(x/100,ground*this.ex/100-0.2,y/100);q.setFromAxisAngle(new THREE.Vector3(0,1,0),hash(x,y)*6.28);
sc.set(clamp((r||100)/100,0.4,4),clamp((h||100)/100,0.3,5),clamp((r||100)/100,0.4,4));
M.compose(p,q,sc);m.setMatrixAt(k,M);
const v=0.95+0.3*hash(x+3,y);col.setRGB(v*1.05,v*1.1,v*0.8);m.setColorAt(k,col);
});
m.computeBoundingSphere();m.matrixAutoUpdate=false;this.groups.trees.add(m);b.bushMesh=m;
}
}
makeTreeGeometries(){
if(this.treeGeoNear)return;
const s=new Soup(),trunk=[0.36,0.27,0.18],crown=[0.2,0.33,0.15],crown2=[0.24,0.38,0.17];
const ring=(n,r,y)=>Array.from({length:n},(_,k)=>[Math.cos(k/n*2*Math.PI)*r,y,Math.sin(k/n*2*Math.PI)*r]);
const add=(lo,hi,col)=>{const n=lo.length;for(let k=0;k<n;k++){const a=lo[k],b=lo[(k+1)%n],c=hi[(k+1)%n],d=hi[k];const out=[(a[0]+b[0]),0.3,(a[2]+b[2])];s.quad(a,b,c,d,col,out);}};
add(ring(5,0.07,0),ring(5,0.06,0.35),trunk);
const cone=(n,r,y0,y1,col)=>{const lo=ring(n,r,y0);for(let k=0;k<n;k++){const a=lo[k],b=lo[(k+1)%n];s.tri(a,b,[0,y1,0],col,[(a[0]+b[0]),0.4,(a[2]+b[2])]);s.tri(a,b,[0,y0,0],col,[0,-1,0]);}};
cone(7,1,0.22,0.75,crown);cone(7,0.75,0.5,1,crown2);
this.treeGeoNear=s.geometry(THREE);
const f=new Soup();
const lo=ring(4,0.9,0.15);
for(let k=0;k<4;k++){const a=lo[k],b=lo[(k+1)%4];f.tri(a,b,[0,1,0],crown,[(a[0]+b[0]),0.4,(a[2]+b[2])]);}
this.treeGeoFar=f.geometry(THREE);
}
updateStreaming(budgetMs=8){
if(!this.hd||!this.chunks)return false;
const t0=performance.now(),cp=this.camera.position,cellM=this.hd.terrain.cell/100;
let pending=false;
const v=new THREE.Vector3();
for(const c of this.chunks){
const d=c.box.distanceToPoint(cp);
const mpv=clamp(d/220,1,32);
let step=1;while(step*2*cellM<=mpv&&step*2<=this.maxStep())step*=2;
if(c.step!==step){
if(!c.geo[step]){
if(performance.now()-t0<budgetMs)c.geo[step]=this.chunkGeometry(c,step);
else{pending=true;continue;}
}
c.mesh.geometry=c.geo[step];c.step=step;
}
if(d>2000)for(const s of Object.keys(c.geo))if(+s<4&&+s!==c.step){c.geo[s].dispose();delete c.geo[s];}
}
const dd=(this.S.drawDistance3d||2500),td=(this.S.treeDistance3d||1500),near=Math.min(450,td*0.4);
const showObj=this.app.mapLayers.blockers,showTrees=this.S.trees3d!==false&&this.app.mapLayers.blockers;
if(showTrees)this.requestBushes();
const todo=[];
for(const b of this.objChunks.values()){
const g=this.hd.terrain.height(b.cx,b.cy);
v.set(b.cx/100,(isFinite(g)?g:0)*this.ex/100,b.cy/100);
const d=Math.max(0,v.distanceTo(cp)-OBJ_CHUNK/100*0.71);
b.dist=d;
const want=(showObj&&d<dd)||(showTrees&&d<td&&(b.trees.length||b.bushes.length));
if(want&&!b.built)todo.push(b);
if(b.mesh)b.mesh.visible=showObj&&d<dd;
if(b.treeNear){b.treeNear.visible=showTrees&&d<near;b.treeFar.visible=showTrees&&d>=near&&d<td;}
if(b.bushMesh)b.bushMesh.visible=showTrees&&d<td*0.5;
}
todo.sort((a,b)=>a.dist-b.dist);
for(const b of todo){
if(performance.now()-t0>budgetMs){pending=true;break;}
this.buildObjChunk(b);
if(b.mesh)b.mesh.visible=showObj&&b.dist<dd;
if(b.treeNear){b.treeNear.visible=showTrees&&b.dist<near;b.treeFar.visible=showTrees&&b.dist>=near&&b.dist<td;}
if(b.bushMesh)b.bushMesh.visible=showTrees&&b.dist<td*0.5;
}
return pending;
}
itemPoly(it){return this.app.renderer.itemPoly(it);}
gameModels(){
const app=this.app,S=this.S;
if(S.assets==='own'||!app.info||app.info.ownOnly||!app.info.meshLibrary||S.gameModels3d===false)return null;
const sharp=!!S.gameModelsSharp;
if(this.gm&&this.gm.sharp!==sharp){this.gm.dispose();this.gm=null;for(const cur of this.planned.values())cur.key=null;}
if(!this.gm)this.gm=new GameModels({sharpTextures:sharp,onReady:()=>this.app.requestDraw()});
return this.gm;
}
gmState(it){
const gm=this.gameModels();
return gm?gm.peek(this.app.catalog.get(it.code),it,this.hiddenParts(it))+(gm.sharp?'s':''):'own';
}
hiddenParts(it){
const j=this.app.renderer.itemJoins(it);
return j&&j.tags.size?hiddenComps(this.app.catalog.get(it.code),j.tags):null;
}
structGeometry(def,it){
const spline=def&&isDrawnSpline(def)&&it.len>0;
const key=(def?def.code:it.code)+(spline?'@'+Math.round(it.len):'');
let e=this.modelCache.get(key);
if(e===undefined){
const geo=buildModelGeometry(THREE,modelOf(def,it,this.app.borrowedModels),def,this.app.catalog);
e=geo?{geo,edges:new THREE.EdgesGeometry(geo,35)}:null;
if(e){e.geo.userData={shared:true};}
this.modelCache.set(key,e);
if(this.modelCache.size>600){const k0=this.modelCache.keys().next().value;const o=this.modelCache.get(k0);if(o){o.geo.dispose();o.edges.dispose();}this.modelCache.delete(k0);}
}
if(!e||!spline||!isBent(it))return e;
const cp=connectorPath(def,it);
if(!cp)return e;
const bkey=key+'/'+(it.bend||0)+'/'+(it.chord??'');
const bc=this.bentCache||(this.bentCache=new Map());
let b=bc.get(bkey);
if(b){bc.delete(bkey);bc.set(bkey,b);return b;}
const L=itemLen(def,it),step=Math.max(50,L/32);
if(!e.sub){e.sub=subdivideX(e.geo,step);e.subEdges={p:subdivideLinesX(e.edges.attributes.position.array,step)};}
const{map,heading}=curveTable(cp,L);
b={geo:bendSub(THREE,e.sub,map,heading),edges:bendSub(THREE,e.subEdges,map,heading)};
b.geo.userData={shared:true};
bc.set(bkey,b);
while(bc.size>40){const k0=bc.keys().next().value,o=bc.get(k0);o.geo.dispose();o.edges.dispose();bc.delete(k0);}
return b;
}
waterBase(def,it){
const T=this.hd&&this.hd.terrain;
if(!def||prop(def,'bBuildOnWater')!==true||!T||!T.waterSurface)return null;
const ws=T.waterSurface(it.x,it.y),h=T.height(it.x,it.y);
if(!isFinite(ws)||!(ws>=(isFinite(h)?h:-Infinity)+GAME.WATER_GHOST_LIFT_CM))return null;
return ws+(+prop(def,'BuildGhostOffsetZ')||0)+(WATER_LIFT_MEASURED[def.code]||0);
}
makeStructure(it,status,selected,ghost){
const app=this.app,def=app.catalog.get(it.code),T=this.hd.terrain;
const grp=new THREE.Group();
const poly=this.itemPoly(it);
let cx=0,cy=0;for(const p of poly){cx+=p[0];cy+=p[1];}cx/=poly.length;cy/=poly.length;
const g=T.height(cx,cy);
let ground=isFinite(g)?g:0;
const wz=this.waterBase(def,it);
if(wz!==null)ground=wz;
const e=this.structGeometry(def,it);
const st=status||'none';
const gm=this.gameModels(),ge=gm&&def?gm.get(def,it,this.hiddenParts(it)):null;
const game=ge&&ge.state==='ready';
const holder=new THREE.Group();
holder.position.set(it.x/100,ground*this.ex/100,it.y/100);holder.rotation.y=-(it.yaw||0)*DEG;
grp.add(holder);
if(e){
const m=new THREE.Mesh(e.geo,(ghost?this.mats.ghost:this.mats.struct)[st]);m.userData={shared:true,itemId:it.id};
holder.add(m);
if(game)m.visible=false;
else{const l=new THREE.LineSegments(e.edges,selected?this.mats.edge.sel:this.mats.edge[st]);l.userData={shared:true};holder.add(l);}
grp.userData.pick=m;
}
if(game){
const inst=gm.instance(ge,st,ghost);
if(e&&!ghost){
const lod=new THREE.LOD(),far=new THREE.Mesh(e.geo,this.mats.struct[st]);far.userData={shared:true};
lod.addLevel(inst,0);lod.addLevel(far,FAR_GAME_M);
holder.add(lod);
}else holder.add(inst);
}
const pts=[];
for(let k=0;k<=poly.length;k++){
const a=poly[k%poly.length],b=poly[(k+1)%poly.length],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/300));
if(k===poly.length){pts.push(pts[0].clone());break;}
for(let s=0;s<n;s++){
const x=a[0]+(b[0]-a[0])*s/n,y=a[1]+(b[1]-a[1])*s/n,h=T.height(x,y);
let z=isFinite(h)?h:ground;
if(wz!==null){const ws=T.waterSurface(x,y);if(ws>z)z=ws;}
pts.push(this.v3(x,y,z+12));
}
}
const ring=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),selected?this.mats.ring.sel:this.mats.ring[st]);
ring.renderOrder=5;
grp.add(ring);
return grp;
}
syncPlanned(){
const app=this.app,seen=new Set(),moving=app.tools.movingIds,validate=app.settings.validate;
for(const it of app.visibleItems()){
let st=null;
if(it.type==='structure')st=validate?(moving&&moving.has(it.id)?it._status&&it._status.status:(app.statuses.get(it.id)||{}).status):null;
const sel=app.selection.has(it.id);
const key=it.type==='structure'?[it.code,it.x,it.y,it.yaw,it.len||'',it.bend||'',it.chord??'',st,sel,this.ex,this.gmState(it),(this.app.renderer.itemJoins(it)||{}).key||''].join('|'):JSON.stringify([it.pts,it.color,it.shape,sel,it.text,this.ex]);
seen.add(it.id);
const cur=this.planned.get(it.id);
if(cur&&cur.key===key)continue;
if(cur)this.disposeObj(this.groups.planned,cur.obj);
const obj=it.type==='structure'?this.makeStructure(it,st,sel,false):this.makeShape(it,sel);
if(!obj)continue;
obj.userData.itemId=it.id;
this.groups.planned.add(obj);
this.planned.set(it.id,{key,obj,item:it});
}
for(const[id,cur]of this.planned)if(!seen.has(id)){this.disposeObj(this.groups.planned,cur.obj);this.planned.delete(id);}
for(const o of this.ghostMeshes)this.disposeObj(this.groups.ghost,o);
this.ghostMeshes=[];
const G=app.tools.ghost;
if(G)for(const it of G.items){
const o=it.type==='structure'?this.makeStructure(it,validate&&it._status?it._status.status:null,false,true):this.makeShape(it,false);
if(o){this.groups.ghost.add(o);this.ghostMeshes.push(o);}
}
if(app.tools.draft){const o=this.makeShape(app.tools.draft,false);if(o){this.groups.ghost.add(o);this.ghostMeshes.push(o);}}
if(app.tools.binoc){
const{a,b}=app.tools.binoc,pa=this.v3(a[0],a[1],this.surfaceZ(a[0],a[1])+180),pb=this.v3(b[0],b[1],this.surfaceZ(b[0],b[1])+25);
const o=new THREE.Line(new THREE.BufferGeometry().setFromPoints([pa,pb]),new THREE.LineBasicMaterial({color:'#ffd54a',depthTest:false,transparent:true}));
o.renderOrder=6;o.userData.ownMat=true;this.groups.ghost.add(o);this.ghostMeshes.push(o);
}
this.syncMarks();
this.syncRanges();
}
surfaceZ(x,y){
const T=this.hd.terrain,z=T.height(x,y),g=isFinite(z)?z:0;
return T.seaLevel!=null&&T.hasHeight?Math.max(g,T.seaLevel):g;
}
drapedLine(path,lift,mat){
const pts=[];
for(let k=0;k<path.length-1;k++){
const a=path[k],b=path[k+1],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1000));
for(let s=0;s<n;s++){const x=a[0]+(b[0]-a[0])*s/n,y=a[1]+(b[1]-a[1])*s/n;pts.push(this.v3(x,y,this.surfaceZ(x,y)+lift));}
}
const e=path[path.length-1];pts.push(this.v3(e[0],e[1],this.surfaceZ(e[0],e[1])+lift));
const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),mat);
if(mat.isLineDashedMaterial)l.computeLineDistances();
l.renderOrder=6;
return l;
}
drapedSheet(fn,cols,rows,mat){
const pos=[],idx=[];
for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){
const[x,y]=fn(c/cols,r/rows),v=this.v3(x,y,this.surfaceZ(x,y)+35);
pos.push(v.x,v.y,v.z);
}
for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
const a=r*(cols+1)+c,b=a+1,d=a+cols+1,e=d+1;
idx.push(a,d,b,b,d,e);
}
const geo=new THREE.BufferGeometry();
geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setIndex(idx);
const m=new THREE.Mesh(geo,mat);m.renderOrder=3;
return m;
}
rangeMats(k){
this.rangeMatCache=this.rangeMatCache||new Map();
if(!this.rangeMatCache.has(k)){
const col=new THREE.Color(rangeColor(k));
this.rangeMatCache.set(k,{
line:new THREE.LineDashedMaterial({color:col,dashSize:6,gapSize:4,depthTest:false,transparent:true,opacity:0.9}),
fill:new THREE.MeshBasicMaterial({color:col,transparent:true,opacity:0.1,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4})});
}
return this.rangeMatCache.get(k);
}
addRing(group,labels,x,y,r,k){
const M=this.rangeMats(k),n=Math.max(48,Math.min(160,Math.round(r/400)));
const circ=Array.from({length:n+1},(_,s)=>[x+r*Math.cos(s/n*2*Math.PI),y+r*Math.sin(s/n*2*Math.PI)]);
group.add(this.drapedLine(circ,45,M.line));
const rows=Math.max(3,Math.round(r/2500));
group.add(this.drapedSheet((u,v)=>{const a=u*2*Math.PI,rr=r*v;return[x+rr*Math.cos(a),y+rr*Math.sin(a)];},n,rows,M.fill));
labels.push({x,y:y-r,text:k+' '+(r/100).toFixed(0)+' m',col:rangeColor(k)});
}
syncMarks(){
const app=this.app,L=app.mapLayers,S=app.settings,hd=this.hd;
const rdz=!!L.rdz&&!(hd.hex&&hd.hex.inHexGrid===false),guns=!!(L.gunRanges||S.showAllRanges);
const key=[hd.name,this.ex,rdz,guns].join('|');
if(key===this.marksKey)return;
this.marksKey=key;this.clearGroup(this.groups.marks);this.markLabels=[];
if(rdz){
const outer=hexPolygon(),inner=nearBorderEdge(GAME.RDZ_CM);
this.rdzMats=this.rdzMats||{
fill:new THREE.MeshBasicMaterial({color:0xd23c28,transparent:true,opacity:0.22,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}),
line:new THREE.LineDashedMaterial({color:0xff6a48,dashSize:10,gapSize:6,depthTest:false,transparent:true,opacity:1})};
for(let k=0;k<6;k++){
const a=outer[k],b=outer[(k+1)%6],c=inner[k],d=inner[(k+1)%6];
const cols=Math.max(4,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/1500));
this.groups.marks.add(this.drapedSheet((u,v)=>{
const ox=a[0]+(b[0]-a[0])*u,oy=a[1]+(b[1]-a[1])*u,ix=c[0]+(d[0]-c[0])*u,iy=c[1]+(d[1]-c[1])*u;
return[ox+(ix-ox)*v,oy+(iy-oy)*v];
},cols,4,this.rdzMats.fill));
this.markLabels.push({x:(a[0]+b[0]+c[0]+d[0])/4,y:(a[1]+b[1]+c[1]+d[1])/4,text:'RDZ - rapid decay within '+(GAME.RDZ_CM/100)+' m of the border',col:'#f06e50'});
}
this.groups.marks.add(this.drapedLine([...inner,inner[0]],45,this.rdzMats.line));
}
if(guns&&hd.features)for(const f of hd.features.facilities||[]){const mg=MAP_GUNS[f.kind];if(mg)this.addRing(this.groups.marks,this.markLabels,f.p[0],f.p[1],mg[0],mg[1]);}
}
syncRanges(){
const app=this.app,S=app.settings,all=S.showAllRanges,guns=app.mapLayers.gunRanges||all,G=app.tools.ghost,rings=[];
const add=(it,onlyAA)=>{const def=app.catalog.get(it.code);for(const[k,r]of(def&&def._ranges)||[])if(!onlyAA||LAYER_RANGES.has(k))rings.push([it.x,it.y,r,k]);};
for(const it of app.visibleItems())if(it.type==='structure'){
if(all||app.selection.has(it.id))add(it,false);
else if(guns)add(it,true);
}
if(G)for(const gi of G.items)if(gi.type==='structure')add(gi,false);
const key=this.ex+'|'+rings.map(r=>r.map(v=>typeof v==='number'?Math.round(v):v).join(',')).join(';');
if(key===this.rangesKey)return;
this.rangesKey=key;
for(const o of[...this.groups.ranges.children])this.disposeObj(this.groups.ranges,o);
this.rangeLabels=[];
for(const[x,y,r,k]of rings)this.addRing(this.groups.ranges,this.rangeLabels,x,y,r,k);
}
disposeObj(g,o){
g.remove(o);
o.traverse(n=>{if(n.geometry&&!(n.userData&&n.userData.shared))n.geometry.dispose();if(n.userData&&n.userData.ownMat)n.material.dispose();});
}
makeShape(it,sel){
const P=it.pts||[],T=this.hd.terrain;
if(it.shape==='text'||P.length<2)return null;
let path=P;
if(it.shape==='rect'){const[a,b]=P;path=[a,[b[0],a[1]],b,[a[0],b[1]],a];}
else if(it.shape==='circle'||it.shape==='ruler'){const r=Math.hypot(P[1][0]-P[0][0],P[1][1]-P[0][1]);path=Array.from({length:97},(_,k)=>[P[0][0]+r*Math.cos(k/96*2*Math.PI),P[0][1]+r*Math.sin(k/96*2*Math.PI)]);}
else if(it.shape==='polygon'&&it!==this.app.tools.draft)path=[...P,P[0]];
const pts=[];
for(let k=0;k<path.length;k++){
const a=path[k],b=path[k+1];
if(!b){const z=T.height(a[0],a[1]);pts.push(this.v3(a[0],a[1],(isFinite(z)?z:0)+25));break;}
const n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/400));
for(let s=0;s<n;s++){const x=a[0]+(b[0]-a[0])*s/n,y=a[1]+(b[1]-a[1])*s/n,z=T.height(x,y);pts.push(this.v3(x,y,(isFinite(z)?z:0)+25));}
}
const l=new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts),new THREE.LineBasicMaterial({color:sel?0xffffff:(it.color||'#ffd54a'),depthTest:false,transparent:true}));
l.renderOrder=6;l.userData.ownMat=true;
return l;
}
render(){
if(!this.active||!this.w)return;
const t0=performance.now();
if(this.app.hexData!==this.hd){
const same=this.hd&&this.app.hexData&&this.hd.name===this.app.hexData.name;
this.loadHex(this.app.hexData);
if(this.hd&&!same){this.fitHex();this.updateCamera();}
}
if(!this.hd){this.renderer.clear();return;}
if(this.loadedEx!==this.ex)this.loadHex(this.hd);
const L=this.app.mapLayers,S=this.S,tkey=[L.terrain,L.map,L.contours,L.features,S.contourInterval,S.mapOpacity].join();
if(this.texKey!==tkey){if(this.texKey!==undefined)this.makeGroundTexture();this.texKey=tkey;}
this.updateCamera();
const pending=this.updateStreaming();
this.syncPlanned();
this.renderer.render(this.scene,this.camera);
this.drawOverlay();
const ms=performance.now()-t0;
this.lastMs=ms;
this.frameTimes.push(performance.now());if(this.frameTimes.length>30)this.frameTimes.shift();
if(pending)this.app.requestDraw();
}
inScreenRect(it,[x0,y0,x1,y1]){
const ax=Math.min(x0,x1),bx=Math.max(x0,x1),ay=Math.min(y0,y1),by=Math.max(y0,y1);
const P=it.type==='structure'?this.itemPoly(it):it.pts||[];
if(!P.length)return false;
for(const[x,y]of P){
const s=this.project(x,y,this.surfaceZ(x,y));
if(!s||s[0]<ax||s[0]>bx||s[1]<ay||s[1]>by)return false;
}
return true;
}
project(x,y,z){
const v=this.v3(x,y,z).project(this.camera);
if(v.z>1||v.z<-1)return null;
return[(v.x+1)/2*this.w,(1-v.y)/2*this.h];
}
drawOverlay(){
const g=this.og,app=this.app,T=this.hd.terrain,F=this.hd.features,L=app.mapLayers,cp=this.camera.position;
g.setTransform(this.odpr,0,0,this.odpr,0,0);
g.clearRect(0,0,this.w,this.h);
g.textAlign='center';g.textBaseline='middle';
const label=(x,y,text,font,col,dot,far=3500)=>{
const z=T.height(x,y),zz=(isFinite(z)?z:0)+800;
const d=this.v3(x,y,zz).distanceTo(cp);
if(d>far)return;
const s=this.project(x,y,zz);
if(!s||s[0]<-100||s[1]<-20||s[0]>this.w+100||s[1]>this.h+20)return;
g.globalAlpha=clamp(1.6-d/far*1.4,0.25,1);
if(dot){g.beginPath();g.arc(s[0],s[1]+14,5,0,7);g.fillStyle=dot;g.fill();g.strokeStyle='#f2e3b3';g.lineWidth=1.5;g.stroke();}
g.font=font;g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.75)';g.strokeText(text,s[0],s[1]);g.fillStyle=col;g.fillText(text,s[0],s[1]);
g.globalAlpha=1;
};
if(L.labels)for(const r of F.regions){
const town=r.kind==='town'||r.kind==='major'||r.kind==='region';
label(r.label[0],r.label[1],r.name||'',(town?'600 14px':'12px')+' system-ui',town?'#f4e6c0':'#d8d2c0',null,town?6000:1300);
}
if(L.features){
for(const b of F.bases)label(b.p[0],b.p[1],b.title||'Base','600 12px system-ui','#fff',b.team===0?'#5d8a4a':b.team===1?'#3f6fb0':'#999',1800);
for(const f of F.fields)label(f.p[0],f.p[1],(f.title||f.class||'Field').replace(/^BP|_C$/g,''),'11px system-ui','#f0c040',null,900);
}
for(const m of this.markLabels||[])label(m.x,m.y,m.text,'600 12px system-ui',m.col,null,m.text.startsWith('RDZ')?2500:2200);
for(const m of this.rangeLabels||[])label(m.x,m.y,m.text,'11px system-ui',m.col,null,1500);
for(const it of app.visibleItems())if(it.type==='shape'&&it.shape==='text'&&it.pts&&it.pts[0]){
const z=T.height(it.pts[0][0],it.pts[0][1]),s=this.project(it.pts[0][0],it.pts[0][1],(isFinite(z)?z:0)+100);
if(s){g.font=(it.size||16)+'px system-ui';g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.7)';g.strokeText(it.text||'',s[0],s[1]);g.fillStyle=it.color||'#ffd54a';g.fillText(it.text||'',s[0],s[1]);}
}
if(app.settings.showNames)for(const{item:it}of this.planned.values()){
if(it.type!=='structure')continue;
const z=T.height(it.x,it.y),zz=(isFinite(z)?z:0)+350,d=this.v3(it.x,it.y,zz).distanceTo(cp);
if(d>90)continue;
const s=this.project(it.x,it.y,zz),def=app.catalog.get(it.code);
if(s){g.font='11px system-ui';g.lineWidth=3;g.strokeStyle='rgba(0,0,0,0.7)';g.strokeText(def?def.title:it.code,s[0],s[1]);g.fillStyle='#fff';g.fillText(def?def.title:it.code,s[0],s[1]);}
}
const tools=app.tools;
if(tools.marquee&&this.mq){
const[x0,y0,x1,y1]=this.mq;
g.fillStyle='rgba(127,211,255,0.12)';g.fillRect(Math.min(x0,x1),Math.min(y0,y1),Math.abs(x1-x0),Math.abs(y1-y0));
g.strokeStyle='#7fd3ff';g.lineWidth=1;g.strokeRect(Math.min(x0,x1)+0.5,Math.min(y0,y1)+0.5,Math.abs(x1-x0),Math.abs(y1-y0));
}
const sh=!tools.ghost&&(!tools.drag||tools.drag.kind==='splineHandle'||tools.drag.kind==='splineTurn')?tools.splineHandles():null;
const an=tools.activeNodeOf(sh);
if(sh)for(const[p,k]of[[sh.start,'start'],[sh.end,'end']]){
const s=this.project(p[0],p[1],this.surfaceZ(p[0],p[1])+30);
if(!s)continue;
const col=k==='end'?'#ffd54a':'#7fd3ff',on=an&&an.which===k;
if(on){
g.save();g.globalAlpha=0.75*(1-an.phase);
g.beginPath();g.arc(s[0],s[1],8+12*an.phase,0,7);g.strokeStyle=col;g.lineWidth=2.5;g.stroke();
g.restore();
}
g.beginPath();g.arc(s[0],s[1],on?9:7,0,7);g.fillStyle=col;g.fill();g.strokeStyle=on?'#fff':'#000';g.lineWidth=on?1.5:1;g.stroke();
}
if(an&&!tools._pulseT)tools._pulseT=setTimeout(()=>{tools._pulseT=0;app.requestDraw();},16);
for(const m of[tools.snapMark,tools.splineEnd])if(m){
const z=T.height(m[0],m[1]),s=this.project(m[0],m[1],(isFinite(z)?z:0)+20);
if(s){g.beginPath();g.arc(s[0],s[1],7,0,7);g.strokeStyle='#7fd3ff';g.lineWidth=2;g.stroke();}
}
const st=tools.ghost?tools.ghost.items.find(i=>i._status&&i._status.status!=='valid'):tools.movingIds?
[...tools.movingIds].map(id=>app.itemById(id)).find(i=>i&&i._status&&i._status.status!=='valid'):null;
const sg=tools.drag&&tools.drag.kind==='spline'&&tools.drag.moved?tools.splineGhost():null;
if(this.mouse&&((st&&app.settings.validate)||sg)){
let t=st&&app.settings.validate?st._status.reason+(st._status.detail?' ('+st._status.detail+')':''):'Valid placement';
if(sg)t=fmtM(sg.it.len,1)+' ['+fmtM(sg.info.min,1)+' - '+fmtM(sg.info.max,1)+']'+(sg.it.bend?'  bend '+Math.round(sg.it.bend)+'°':'')+'  '+t;
if(t.length>110)t=t.slice(0,107)+'...';
g.font='12px system-ui';g.textAlign='left';
const w=g.measureText(t).width+12,x=this.mouse[0]+16,y=this.mouse[1]+14;
g.fillStyle='rgba(10,10,12,0.88)';g.fillRect(x,y,w,22);
g.fillStyle=STATUS_COLORS[st?st._status.status:'valid'];g.fillRect(x,y,3,22);
g.fillStyle='#eee';g.fillText(t,x+8,y+11);
}
const bt=tools.binoc&&binocText(tools.binoc);
if(bt){
const b=tools.binoc.b,z=T.height(b[0],b[1]),s=this.project(b[0],b[1],(isFinite(z)?z:0)+20);
if(s){
g.font='bold 13px system-ui';g.textAlign='left';
const w=g.measureText(bt).width+14,x=s[0]+12,y=s[1]-30;
g.fillStyle='rgba(10,10,12,0.9)';g.fillRect(x,y,w,22);g.fillStyle='#ffd54a';g.fillRect(x,y,3,22);
g.fillStyle='#fff';g.textBaseline='middle';g.fillText(bt,x+8,y+11);g.textBaseline='alphabetic';
}
}
const ft=this.frameTimes,fps=ft.length>5?(ft.length-1)*1000/(ft[ft.length-1]-ft[0]):0,info=this.renderer.info.render;
g.textAlign='left';g.font='11px system-ui';g.fillStyle='rgba(0,0,0,0.45)';g.fillRect(8,8,300,18);
g.fillStyle='#ddd';
g.fillText(`3D · ${(this.lastMs||0).toFixed(1)} ms cpu · ${fps>0&&fps<500?fps.toFixed(0)+' fps (on demand)':''} · ${(info.triangles/1000).toFixed(0)}k tris · ${info.calls} calls`,14,17);
}
ray(sx,sy){
const rc=new THREE.Raycaster();
rc.setFromCamera(new THREE.Vector2(sx/this.w*2-1,-(sy/this.h)*2+1),this.camera);
return rc;
}
terrainHit(rc){
const T=this.hd&&this.hd.terrain;
if(!T)return null;
const o=rc.ray.origin,d=rc.ray.direction,ex=this.ex;
const below=t=>{const x=(o.x+d.x*t)*100,y=(o.z+d.z*t)*100,h=T.surface(x,y);return isFinite(h)?(o.y+d.y*t)-h*ex/100:NaN;};
const maxT=Math.max(20000,this.cam.dist*8);
let t=0,prev=below(0),dt=Math.max(0.5,T.cell/100*0.75);
for(let k=0;k<20000&&t<maxT;k++){
const step=dt*Math.max(1,t/300);
const nt=t+step,cur=below(nt);
if(isFinite(cur)&&isFinite(prev)&&cur<=0&&prev>0){
let a=t,b=nt;
for(let i=0;i<24;i++){const m=(a+b)/2;if(below(m)>0)a=m;else b=m;}
const tt=(a+b)/2;
return{x:(o.x+d.x*tt)*100,y:(o.z+d.z*tt)*100,z:T.height((o.x+d.x*tt)*100,(o.z+d.z*tt)*100)};
}
if(isFinite(cur))prev=cur;
t=nt;
}
return null;
}
planeHit(rc,zcm){
const p=new THREE.Vector3();
return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),-zcm*this.ex/100),p)?{x:p.x*100,y:p.z*100,z:zcm}:null;
}
structureHit(rc){
const objs=[];
for(const{obj}of this.planned.values())if(obj.userData.pick&&!(this.app.tools.movingIds&&this.app.tools.movingIds.has(obj.userData.itemId)))objs.push(obj.userData.pick);
const h=rc.intersectObjects(objs,false)[0];
if(!h)return null;
const it=this.app.itemById(h.object.userData.itemId);
let x=h.point.x*100,y=h.point.z*100;
if(it&&!pointInPoly(x,y,this.itemPoly(it))){const P=this.itemPoly(it);x=P.reduce((s,p)=>s+p[0],0)/P.length;y=P.reduce((s,p)=>s+p[1],0)/P.length;}
return{x,y,z:h.point.y*100/this.ex,item:it};
}
scaleAt(p){
const d=this.camera.position.distanceTo(this.v3(p.x,p.y,p.z));
return this.h/(2*Math.tan(FOV*DEG/2)*Math.max(0.5,d))/100;
}
withScale(p,fn){
const cam=this.app.renderer.cam,s=cam.scale;
cam.scale=this.scaleAt(p);
try{return fn();}finally{cam.scale=s;}
}
bindInput(){
const c=this.canvas,app=this.app;
const local=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];};
const pick=(e,{structures=false}={})=>{
const[sx,sy]=local(e),rc=this.ray(sx,sy);
const d=app.tools.drag;
if(d&&d.kind==='move'&&this.dragZ!=null)return this.planeHit(rc,this.dragZ);
if(structures){const s=this.structureHit(rc);if(s)return s;}
return this.terrainHit(rc)||(this.dragZ!=null?this.planeHit(rc,this.dragZ):null);
};
this.pickAt=pick;
c.addEventListener('contextmenu',e=>e.preventDefault());
c.addEventListener('pointerdown',e=>{
c.setPointerCapture(e.pointerId);
this.mouse=local(e);
const t=app.tools;
if(e.button===2){
if(!t.ghost&&!t.draft&&t.active==='select'){
const sh=t.splineHandles();
if(sh)for(const k of['end','start']){
const[hx,hy]=sh[k],hz=this.surfaceZ(hx,hy),s=this.project(hx,hy,hz+30);
if(s&&Math.hypot(s[0]-this.mouse[0],s[1]-this.mouse[1])<11){
const hp={x:hx,y:hy,z:hz};this.dragZ=hz;this.withScale(hp,()=>t.down(e,hx,hy));
if(t.drag&&t.drag.kind==='splineTurn'){app.requestDraw();return;}
}
}
const p=pick(e,{structures:true});
if(p&&p.item){this.withScale(p,()=>t.down(e,p.x,p.y));if(t.drag&&t.drag.kind==='rrotate'){this.dragZ=p.z;app.requestDraw();return;}}
}
this.camDrag={kind:'orbit',sx:e.clientX,sy:e.clientY,moved:false};return;
}
if(e.button===1||t.spaceDown||(t.active==='pan'&&e.button===0)){this.camDrag={kind:'pan',sx:e.clientX,sy:e.clientY};return;}
if(e.button!==0)return;
this.mq=null;
const sh=t.splineHandles();
if(sh)for(const k of['end','start']){
const[hx,hy]=sh[k],hz=this.surfaceZ(hx,hy),s=this.project(hx,hy,hz+30);
if(s&&Math.hypot(s[0]-this.mouse[0],s[1]-this.mouse[1])<11){const hp={x:hx,y:hy,z:hz};this.dragZ=null;this.withScale(hp,()=>t.down(e,hx,hy));app.requestDraw();return;}
}
const p=pick(e,{structures:!t.ghost&&(t.active==='select'||t.active==='eraser')});
if(!p){
if(!t.ghost&&t.active==='select'&&!t.spaceDown){if(!e.shiftKey)app.setSelection([]);t.marquee=[0,0,0,0];t.drag={kind:'marquee',add:e.shiftKey};this.mq=[...this.mouse,...this.mouse];app.requestDraw();}
return;
}
this.dragZ=p.z;
this.withScale(p,()=>t.down(e,p.x,p.y));
if(t.drag&&t.drag.kind==='marquee')this.mq=[...this.mouse,...this.mouse];
app.requestDraw();
});
c.addEventListener('pointermove',e=>{
this.mouse=local(e);
const cd=this.camDrag;
if(cd){
const dx=e.clientX-cd.sx,dy=e.clientY-cd.sy;cd.sx=e.clientX;cd.sy=e.clientY;
if(Math.abs(dx)+Math.abs(dy)>0)cd.moved=true;
if(cd.kind==='orbit'){this.cam.yaw-=dx*0.006;this.cam.pitch=clamp(this.cam.pitch+dy*0.005,4*DEG,89.9*DEG);}
else{
const mpp=2*Math.tan(FOV*DEG/2)*this.cam.dist/this.h,f=[-Math.sin(this.cam.yaw),-Math.cos(this.cam.yaw)];
const fwd=dy*mpp/Math.max(0.35,Math.sin(this.cam.pitch)),right=-dx*mpp;
this.cam.target.x+=f[0]*fwd-f[1]*right;this.cam.target.z+=f[1]*fwd+f[0]*right;
this.groundTarget();
}
app.requestDraw();app.emit('view');
return;
}
if(this.mq){this.mq[2]=this.mouse[0];this.mq[3]=this.mouse[1];app.requestDraw();return;}
const p=pick(e);
if(!p){app.requestDraw();return;}
this.withScale(p,()=>app.tools.move(e,p.x,p.y));
app.emit('cursor',p.x,p.y);
app.requestDraw();
});
c.addEventListener('pointerup',e=>{
const cd=this.camDrag;
this.camDrag=null;
if(cd){if(cd.kind==='orbit'&&!cd.moved&&(app.tools.ghost||app.tools.draft))app.tools.down({button:2,clientX:e.clientX,clientY:e.clientY},0,0);app.requestDraw();return;}
const p=pick(e)||{x:0,y:0,z:0};
const mq=this.mq;
this.mq=null;
if(mq&&app.tools.drag&&app.tools.drag.kind==='marquee'){
const big=Math.abs(mq[2]-mq[0])>3||Math.abs(mq[3]-mq[1])>3;
app.tools.screenMarquee=big?it=>this.inScreenRect(it,mq):()=>false;
}
try{this.withScale(p,()=>app.tools.up(e,p.x,p.y));}finally{app.tools.screenMarquee=null;}
this.dragZ=null;
app.requestDraw();
});
c.addEventListener('pointerleave',()=>{this.mouse=null;app.requestDraw();});
c.addEventListener('dblclick',()=>app.tools.dblclick());
c.addEventListener('wheel',e=>{
e.preventDefault();
const f=Math.exp(e.deltaY*(e.deltaMode?0.05:0.0012));
const nd=clamp(this.cam.dist*f,8,6000);
const[sx,sy]=local(e),hit=this.terrainHit(this.ray(sx,sy));
if(hit){
const k=1-nd/this.cam.dist,tx=hit.x/100,tz=hit.y/100;
this.cam.target.x+=(tx-this.cam.target.x)*k;this.cam.target.z+=(tz-this.cam.target.z)*k;
this.groundTarget();
}
this.cam.dist=nd;
app.requestDraw();app.emit('view');
},{passive:false});
c.addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('text/x-hexplanner'))e.preventDefault();});
c.addEventListener('dragover',e=>{
if(![...e.dataTransfer.types].includes('text/x-hexplanner'))return;
e.preventDefault();
this.mouse=local(e);
const p=pick(e);
if(!p)return;
if(!app.tools.ghost&&app.tools._dragCode)app.tools.startGhost([{type:'structure',code:app.tools._dragCode,x:0,y:0,yaw:0}],{label:'Place'});
this.withScale(p,()=>app.tools.move(e,p.x,p.y));
app.requestDraw();
});
c.addEventListener('dragleave',()=>{if(app.tools.ghost&&app.tools._dragCode)app.tools.cancelGhost();});
c.addEventListener('drop',e=>{
e.preventDefault();
const code=e.dataTransfer.getData('text/x-hexplanner'),p=pick(e);
if(!p)return;
if(!app.tools.ghost&&code)app.tools.startGhost([{type:'structure',code,x:0,y:0,yaw:0}]);
if(!app.tools.ghost)return;
this.withScale(p,()=>{app.tools.updateGhost(p.x,p.y);app.tools._dropped=true;app.tools.placeGhost();});
});
}
}
function hash(x,y){const s=Math.sin(x*12.9898+y*78.233)*43758.5453;return s-Math.floor(s);}
void rot;void placePoly;void footprintOf;
