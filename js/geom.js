import{DEG}from'./util.js';
export function rot(x,y,yawDeg){
const c=Math.cos(yawDeg*DEG),s=Math.sin(yawDeg*DEG);
return[x*c-y*s,x*s+y*c];
}
export function placePoly(poly,t){
const c=Math.cos(t.yaw*DEG),s=Math.sin(t.yaw*DEG);
return poly.map(([x,y])=>[t.x+x*c-y*s,t.y+x*s+y*c]);
}
export function aabb(poly){
let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
for(const[x,y]of poly){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
return[x0,y0,x1,y1];
}
export const aabbHit=(a,b)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1];
export function centroid(poly){
let x=0,y=0;
for(const p of poly){x+=p[0];y+=p[1];}
return[x/poly.length,y/poly.length];
}
export function area(poly){
let a=0;
for(let i=0,n=poly.length;i<n;i++){const p=poly[i],q=poly[(i+1)%n];a+=p[0]*q[1]-q[0]*p[1];}
return a/2;
}
export function isConvex(poly){
const n=poly.length;
if(n<4)return true;
let sign=0;
for(let i=0;i<n;i++){
const a=poly[i],b=poly[(i+1)%n],c=poly[(i+2)%n];
const z=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
if(Math.abs(z)<1e-6)continue;
if(!sign)sign=Math.sign(z);else if(Math.sign(z)!==sign)return false;
}
return true;
}
export function pointInPoly(x,y,poly){
let inside=false;
for(let i=0,j=poly.length-1;i<poly.length;j=i++){
const[xi,yi]=poly[i],[xj,yj]=poly[j];
if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
}
return inside;
}
function project(poly,ax,ay){
let mn=Infinity,mx=-Infinity;
for(const p of poly){const d=p[0]*ax+p[1]*ay;if(d<mn)mn=d;if(d>mx)mx=d;}
return[mn,mx];
}
export function satDepth(a,b){
let best=Infinity;
for(const poly of[a,b]){
for(let i=0,n=poly.length;i<n;i++){
const p=poly[i],q=poly[(i+1)%n];
let ax=q[1]-p[1],ay=p[0]-q[0];
const len=Math.hypot(ax,ay);
if(len<1e-9)continue;
ax/=len;ay/=len;
const[a0,a1]=project(a,ax,ay),[b0,b1]=project(b,ax,ay);
const o=Math.min(a1,b1)-Math.max(a0,b0);
if(o<best)best=o;
if(best<=0)return best;
}
}
return best;
}
function segX(p1,p2,p3,p4){
const d=(p2[0]-p1[0])*(p4[1]-p3[1])-(p2[1]-p1[1])*(p4[0]-p3[0]);
if(Math.abs(d)<1e-12)return false;
const t=((p3[0]-p1[0])*(p4[1]-p3[1])-(p3[1]-p1[1])*(p4[0]-p3[0]))/d;
const u=((p3[0]-p1[0])*(p2[1]-p1[1])-(p3[1]-p1[1])*(p2[0]-p1[0]))/d;
return t>0&&t<1&&u>0&&u<1;
}
export function inset(poly,by){
if(!by)return poly;
const[cx,cy]=centroid(poly);
return poly.map(([x,y])=>{const dx=x-cx,dy=y-cy,l=Math.hypot(dx,dy)||1,k=Math.max(0,l-by)/l;return[cx+dx*k,cy+dy*k];});
}
export function polysOverlap(a,b,tol=0,aConvex,bConvex){
if(aConvex===undefined)aConvex=isConvex(a);
if(bConvex===undefined)bConvex=isConvex(b);
if(aConvex&&bConvex){const d=satDepth(a,b);return{hit:d>tol,depth:d};}
const A=inset(a,tol/2),B=inset(b,tol/2);
for(let i=0;i<A.length;i++)for(let j=0;j<B.length;j++)
if(segX(A[i],A[(i+1)%A.length],B[j],B[(j+1)%B.length]))return{hit:true,depth:null};
if(pointInPoly(A[0][0],A[0][1],B)||pointInPoly(B[0][0],B[0][1],A))return{hit:true,depth:null};
return{hit:false,depth:null};
}
export function samplePoly(poly,step=100,max=600){
const[x0,y0,x1,y1]=aabb(poly);
const w=x1-x0,h=y1-y0;
let s=step;
while((w/s+1)*(h/s+1)>max)s*=1.4;
const out=poly.map(p=>[p[0],p[1]]);
out.push(centroid(poly));
for(let y=y0+s/2;y<y1;y+=s)for(let x=x0+s/2;x<x1;x+=s)if(pointInPoly(x,y,poly))out.push([x,y]);
return out;
}
export const HEX_HALF_W=109200,HEX_HALF_H=94500;
export function hexPolygon(){
const r=HEX_HALF_W,h=HEX_HALF_H;
return[[r,0],[r/2,h],[-r/2,h],[-r,0],[-r/2,-h],[r/2,-h]];
}
export function inHex(x,y){
const ax=Math.abs(x),ay=Math.abs(y);
if(ay>HEX_HALF_H)return false;
return ax<=HEX_HALF_W-ay*(HEX_HALF_W/2)/HEX_HALF_H;
}
export function distPointSeg(px,py,a,b){
const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;
let t=l2?((px-a[0])*dx+(py-a[1])*dy)/l2:0;
t=Math.max(0,Math.min(1,t));
return Math.hypot(px-(a[0]+t*dx),py-(a[1]+t*dy));
}
export function circlePoly(r,n=16){
const out=[];
for(let i=0;i<n;i++)out.push([r*Math.cos(2*Math.PI*i/n),r*Math.sin(2*Math.PI*i/n)]);
return out;
}
