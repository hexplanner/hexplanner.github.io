import{footprintOf,isDrawnSpline,splineInfo,itemLen}from'./rules.js';
export const PALETTE={
concrete:[0.62,0.62,0.59],wood:[0.55,0.42,0.27],sandbag:[0.72,0.64,0.47],metal:[0.43,0.47,0.5],earth:[0.44,0.36,0.25],
wire:[0.33,0.33,0.33],glass:[0.62,0.77,0.85],roof:[0.48,0.26,0.2],
dark:[0.17,0.15,0.13],log:[0.37,0.28,0.20],plank:[0.49,0.39,0.28],tarp:[0.42,0.37,0.27],canvas:[0.64,0.61,0.50],stone:[0.45,0.43,0.39],ferro:[0.39,0.38,0.36],steel:[0.29,0.31,0.32],tin:[0.36,0.37,0.39],brick:[0.53,0.31,0.24],rust:[0.50,0.34,0.22],sack:[0.46,0.40,0.29],
};
const CATEGORY_MAT={Bunker:'concrete',Defense:'sandbag',Foundation:'concrete',Facility:'metal',Mining:'metal',Power:'metal',
Liquids:'metal',Shippables:'wood',Other:'wood'};
export class Soup{
constructor(){this.p=[];this.n=[];this.c=[];}
tri(a,b,c,col,want){
const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
const l=Math.hypot(nx,ny,nz);
if(l<1e-9)return;
nx/=l;ny/=l;nz/=l;
if(want&&nx*want[0]+ny*want[1]+nz*want[2]<0){[b,c]=[c,b];nx=-nx;ny=-ny;nz=-nz;}
this.p.push(...a,...b,...c);
for(let k=0;k<3;k++){this.n.push(nx,ny,nz);this.c.push(col[0],col[1],col[2]);}
}
quad(a,b,c,d,col,want){this.tri(a,b,c,col,want);this.tri(a,c,d,col,want);}
prism(THREE,pts,y0,y1,wall,top=wall,bottom=false,taper=1){
if(pts.length<3||!(y1>y0))return;
let cx=0,cz=0;
for(const p of pts){cx+=p[0];cz+=p[1];}
cx/=pts.length;cz/=pts.length;
const up=taper===1?pts:pts.map(p=>[cx+(p[0]-cx)*taper,cz+(p[1]-cz)*taper]);
for(let i=0;i<pts.length;i++){
const a=pts[i],b=pts[(i+1)%pts.length];
const mx=(a[0]+b[0])/2-cx,mz=(a[1]+b[1])/2-cz;
let ox=b[1]-a[1],oz=-(b[0]-a[0]);
if(ox*mx+oz*mz<0){ox=-ox;oz=-oz;}
const au=up[i],bu=up[(i+1)%pts.length];
this.quad([a[0],y0,a[1]],[b[0],y0,b[1]],[bu[0],y1,bu[1]],[au[0],y1,au[1]],wall,[ox,0,oz]);
}
const v2=pts.map(p=>new THREE.Vector2(p[0],p[1]));
let tris;
try{tris=THREE.ShapeUtils.triangulateShape(v2,[]);}catch(e){tris=[];}
for(const[i,j,k]of tris){
this.tri([up[i][0],y1,up[i][1]],[up[j][0],y1,up[j][1]],[up[k][0],y1,up[k][1]],top,[0,1,0]);
if(bottom)this.tri([pts[i][0],y0,pts[i][1]],[pts[j][0],y0,pts[j][1]],[pts[k][0],y0,pts[k][1]],top,[0,-1,0]);
}
}
geometry(THREE){
const g=new THREE.BufferGeometry();
g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));
g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));
g.computeBoundingSphere();g.computeBoundingBox();
return g;
}
get empty(){return!this.p.length;}
}
const shade=(c,k)=>[Math.min(1,c[0]*k),Math.min(1,c[1]*k),Math.min(1,c[2]*k)];
const hexRgb=h=>[parseInt(h.slice(1,3),16)/255,parseInt(h.slice(3,5),16)/255,parseInt(h.slice(5,7),16)/255];
function matColor(m,def,catalog){
const own=catalog&&catalog.json&&catalog.json.materials;
if(m&&own&&typeof own[m]==='string'&&/^#[0-9a-f]{6}$/i.test(own[m]))return hexRgb(own[m]);
if(m&&PALETTE[m])return PALETTE[m];
const cm=CATEGORY_MAT[def&&def.category];
if(cm)return PALETTE[cm];
return hexRgb(catalog&&def?catalog.color(def):'#8a8a8a');
}
export function modelOf(def,item,borrowed){
if(def&&isDrawnSpline(def)&&item&&item.len>0){
const ms=def.modelSpline,si=splineInfo(def);
if(ms&&ms.length>0&&si)return splineModel(ms,ms.length+itemLen(def,item)-si.refLen);
return derivedModel(def,item);
}
if(def&&Array.isArray(def.model)&&def.model.length)return def.model;
const b=def&&borrowed&&borrowed.get(def.code);
if(b&&b.length)return b;
return derivedModel(def,item);
}
export function splineModel(ms,L){
L=Math.max(1,L);
const f=L/ms.length,D=Math.PI/180;
const copy=p=>JSON.parse(JSON.stringify(p));
const shift=(p,dx)=>{
const q=copy(p);
if(q.t==='prism')q.pts=q.pts.map(([x,y])=>[x+dx,y]);else q.c[0]+=dx;
return q;
};
const stretch=p=>{
const q=copy(p);
if(q.t==='prism')q.pts=q.pts.map(([x,y])=>[x*f,y]);
else{
q.c[0]*=f;
if(q.t==='box'){const yaw=((q.r||[0,0,0])[1]||0)*D;q.e[0]*=Math.abs(Math.cos(yaw))*f+Math.abs(Math.sin(yaw));}
}
return q;
};
const out=[...(ms.fixed||[]),...(ms.stretch||[]).map(stretch),...(ms.end||[]).map(p=>shift(p,L-ms.length))];
for(const r of ms.repeat||[]){
let x=r.from||0;
for(let k=0;x<=L-(r.margin||0)+0.5&&k<200;k++,x+=r.every)for(const p of r.prims)out.push(shift(p,x));
}
return out;
}
function derivedModel(def,item){
const fp=footprintOf(def,item&&(+item.bend||+item.chord)?Object.assign({},item,{bend:0,chord:null}):item);
const zr=(def&&def.zRange)||[0,def&&def.height?def.height:200];
const z0=Math.min(0,Math.max(zr[0],-120)),z1=Math.max(40,Math.min(zr[1],1500));
return[{t:'prism',pts:fp,z0,z1,m:CATEGORY_MAT[def&&def.category]||null}];
}
export function buildModelGeometry(THREE,prims,def,catalog){
const s=new Soup();
for(const p of prims||[]){
const col=matColor(p.m,def,catalog),top=p.m==='roof'?col:shade(col,1.12);
if(p.t==='prism'&&Array.isArray(p.pts)){
s.prism(THREE,p.pts.map(q=>[q[0]/100,q[1]/100]),(p.z0||0)/100,(p.z1??100)/100,col,top,false,p.taper>0?p.taper:1);
}else if(p.t==='box'&&p.c&&p.e){
const g=new THREE.BoxGeometry(2*p.e[0]/100,2*p.e[2]/100,2*p.e[1]/100).toNonIndexed();
const r=p.r||[0,0,0],D=Math.PI/180;
g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(r[2]*D,-r[1]*D,r[0]*D,'YZX')));
g.translate(p.c[0]/100,p.c[2]/100,p.c[1]/100);
addGeom(s,g,col,top);
}else if(p.t==='cyl'&&p.c){
const g=new THREE.CylinderGeometry(p.r/100,p.r/100,(p.h||100)/100,10).toNonIndexed();
g.translate(p.c[0]/100,p.c[2]/100,p.c[1]/100);
addGeom(s,g,col,top);
}
}
return s.empty?null:s.geometry(THREE);
}
function addGeom(s,g,col,top){
const P=g.attributes.position.array;
for(let i=0;i<P.length;i+=9){
const a=[P[i],P[i+1],P[i+2]],b=[P[i+3],P[i+4],P[i+5]],c=[P[i+6],P[i+7],P[i+8]];
const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
s.tri(a,b,c,ny>0.7*Math.hypot(nx,ny,nz)?top:col,null);
}
g.dispose();
}
export function subdivideX(geo,step){
if(geo.index)geo=geo.toNonIndexed();
const P=geo.attributes.position.array,N=geo.attributes.normal?geo.attributes.normal.array:null,C=geo.attributes.color?geo.attributes.color.array:null;
const lim=Math.max(1,step)/100,op=[],on=[],oc=[];
const V=i=>[P[i*3],P[i*3+1],P[i*3+2],N?N[i*3]:0,N?N[i*3+1]:1,N?N[i*3+2]:0,C?C[i*3]:1,C?C[i*3+1]:1,C?C[i*3+2]:1];
const mid=(a,b)=>{const m=new Array(9);for(let k=0;k<9;k++)m[k]=(a[k]+b[k])/2;return m;};
const out=v=>{op.push(v[0],v[1],v[2]);on.push(v[3],v[4],v[5]);oc.push(v[6],v[7],v[8]);};
const tri=(a,b,c,depth)=>{
const dab=Math.abs(a[0]-b[0]),dbc=Math.abs(b[0]-c[0]),dca=Math.abs(c[0]-a[0]),m=Math.max(dab,dbc,dca);
if(m<=lim||depth>12){out(a);out(b);out(c);return;}
if(m===dab){const d=mid(a,b);tri(a,d,c,depth+1);tri(d,b,c,depth+1);}
else if(m===dbc){const d=mid(b,c);tri(a,b,d,depth+1);tri(a,d,c,depth+1);}
else{const d=mid(c,a);tri(a,b,d,depth+1);tri(d,b,c,depth+1);}
};
for(let i=0;i+2<P.length/3;i+=3)tri(V(i),V(i+1),V(i+2),0);
return{p:new Float32Array(op),n:new Float32Array(on),c:new Float32Array(oc)};
}
export function subdivideLinesX(pos,step){
const lim=Math.max(1,step)/100,out=[];
for(let i=0;i+5<pos.length;i+=6){
const n=Math.max(1,Math.ceil(Math.abs(pos[i+3]-pos[i])/lim));
for(let j=0;j<n;j++)for(const f of[j/n,(j+1)/n])out.push(pos[i]+(pos[i+3]-pos[i])*f,pos[i+1]+(pos[i+4]-pos[i+1])*f,pos[i+2]+(pos[i+5]-pos[i+2])*f);
}
return new Float32Array(out);
}
export function bendSub(THREE,sub,map,heading){
const P=sub.p,N=sub.n,n=P.length,op=new Float32Array(n),on=N?new Float32Array(n):null;
const xy=[0,0];
for(let i=0;i<n;i+=3){
const x=P[i]*100;xy[0]=x;xy[1]=P[i+2]*100;
const q=map(xy);
op[i]=q[0]/100;op[i+1]=P[i+1];op[i+2]=q[1]/100;
if(on){const h=heading(x),cs=Math.cos(h),sn=Math.sin(h);on[i]=N[i]*cs-N[i+2]*sn;on[i+1]=N[i+1];on[i+2]=N[i]*sn+N[i+2]*cs;}
}
const g=new THREE.BufferGeometry();
g.setAttribute('position',new THREE.BufferAttribute(op,3));
if(on)g.setAttribute('normal',new THREE.BufferAttribute(on,3));
if(sub.c)g.setAttribute('color',new THREE.BufferAttribute(sub.c,3));
g.computeBoundingSphere();g.computeBoundingBox();
return g;
}
