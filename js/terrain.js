import{clamp}from'./util.js';
export class Terrain{
constructor(hex,height){
this.hex=hex;
this.W=height?height.width:(hex.size||[2269,1891])[0];
this.H=height?height.height:(hex.size||[2269,1891])[1];
this.cell=hex.cell||100;
this.ox=(hex.origin||[-113400,-94500])[0];
this.oy=(hex.origin||[-113400,-94500])[1];
this.seaLevel=hex.seaLevel??null;
this.z=new Float32Array(this.W*this.H);
this.hasHeight=!!height;
let zmin=Infinity,zmax=-Infinity;
if(height){
const k=hex.heightScale??100/128,off=hex.heightOffset??-32768*100/128,ch=height.channels,d=height.data;
for(let i=0;i<this.z.length;i++){const v=d[i*ch]*k+off;this.z[i]=v;if(v<zmin)zmin=v;if(v>zmax)zmax=v;}
}else{zmin=0;zmax=0;}
this.zmin=zmin;this.zmax=zmax;
this.sz=this.z;
this.water=null;this.road=null;
}
gx(x){return(x-this.ox)/this.cell;}
gy(y){return(y-this.oy)/this.cell;}
get bounds(){return[this.ox,this.oy,this.ox+(this.W-1)*this.cell,this.oy+(this.H-1)*this.cell];}
setRocks(png){
if(!png||png.width!==this.W||png.height!==this.H)return;
const k=this.hex.heightScale??100/128,off=this.hex.heightOffset??-32768*100/128,ch=png.channels,d=png.data;
const sz=new Float32Array(this.z);
for(let i=0;i<sz.length;i++){const v=d[i*ch];if(v){const r=v*k+off;if(r>sz[i])sz[i]=r;}}
this.sz=sz;
this.hasRocks=true;
}
rockTop(x,y){
if(!this.hasRocks)return-Infinity;
const ix=Math.round(this.gx(x)),iy=Math.round(this.gy(y));
if(ix<0||iy<0||ix>=this.W||iy>=this.H)return-Infinity;
const i=iy*this.W+ix;
return this.sz[i]>this.z[i]?this.sz[i]:-Infinity;
}
surface(x,y){
const fx=this.gx(x),fy=this.gy(y);
if(fx<0||fy<0||fx>this.W-1||fy>this.H-1)return NaN;
const ix=Math.min(this.W-2,Math.floor(fx)),iy=Math.min(this.H-2,Math.floor(fy)),tx=fx-ix,ty=fy-iy;
const i=iy*this.W+ix,z=this.sz;
return(z[i]*(1-tx)+z[i+1]*tx)*(1-ty)+(z[i+this.W]*(1-tx)+z[i+this.W+1]*tx)*ty;
}
height(x,y){
const fx=this.gx(x),fy=this.gy(y);
if(fx<0||fy<0||fx>this.W-1||fy>this.H-1)return NaN;
const ix=Math.min(this.W-2,Math.floor(fx)),iy=Math.min(this.H-2,Math.floor(fy)),tx=fx-ix,ty=fy-iy;
const i=iy*this.W+ix,z=this.z;
return(z[i]*(1-tx)+z[i+1]*tx)*(1-ty)+(z[i+this.W]*(1-tx)+z[i+this.W+1]*tx)*ty;
}
slope(x,y){
const c=this.cell;
const dx=(this.height(x+c,y)-this.height(x-c,y))/(2*c);
const dy=(this.height(x,y+c)-this.height(x,y-c))/(2*c);
if(!isFinite(dx)||!isFinite(dy))return NaN;
return Math.atan(Math.hypot(dx,dy))*180/Math.PI;
}
maskAt(mask,x,y){
if(!mask)return 0;
const fx=Math.round((x-this.ox)/this.cell*(mask.w/this.W)),fy=Math.round((y-this.oy)/this.cell*(mask.h/this.H));
if(fx<0||fy<0||fx>=mask.w||fy>=mask.h)return 0;
return mask.data[fy*mask.w+fx];
}
waterDepth(x,y){const v=this.maskAt(this.water,x,y);return this.water&&this.water.drawn?(v>127?100:0):v*5;}
waterSurfaceGrid(){
if(this._wsurf)return this._wsurf;
const W=this.W,H=this.H,m=this.water.data,out=new Float32Array(W*H).fill(NaN),q=new Int32Array(W*H);
let head=0,tail=0;
for(let k=0;k<W*H;k++){
const v=m[k];
if(v>0&&v<255&&isFinite(this.z[k])){out[k]=this.z[k]+v*5;q[tail++]=k;}
}
while(head<tail){
const k=q[head++],i=k%W,j=(k-i)/W,z=out[k];
if(i>0&&m[k-1]===255&&isNaN(out[k-1])){out[k-1]=z;q[tail++]=k-1;}
if(i<W-1&&m[k+1]===255&&isNaN(out[k+1])){out[k+1]=z;q[tail++]=k+1;}
if(j>0&&m[k-W]===255&&isNaN(out[k-W])){out[k-W]=z;q[tail++]=k-W;}
if(j<H-1&&m[k+W]===255&&isNaN(out[k+W])){out[k+W]=z;q[tail++]=k+W;}
}
return(this._wsurf=out);
}
waterSurface(x,y){
let z=-Infinity;
const h=this.height(x,y);
if(!isFinite(h))return z;
const d=this.waterDepth(x,y);
if(d>0){
const i=Math.round(this.gx(x)),j=Math.round(this.gy(y));
const own=this.water&&!this.water.drawn&&this.water.w===this.W&&i>=0&&j>=0&&i<this.W&&j<this.H;
if(own){const f=this.waterSurfaceGrid()[j*this.W+i];z=isFinite(f)?f:this.z[j*this.W+i]+d;}
else z=h+d;
}
if(this.seaLevel!=null&&this.hasHeight&&h<this.seaLevel)z=Math.max(z,this.seaLevel);
return z;
}
isWater(x,y){
if(this.maskAt(this.water,x,y)>=(this.water&&this.water.drawn?128:1))return true;
if(this.seaLevel!=null&&this.hasHeight){const z=this.height(x,y);return z<this.seaLevel;}
return false;
}
isRoad(x,y){return this.maskAt(this.road,x,y)>=200;}
isPaving(x,y){const v=this.maskAt(this.road,x,y);return v>=100&&v<200;}
static maskFromDraw(t,draw){
const c=new OffscreenCanvas(t.W,t.H),g=c.getContext('2d');
g.setTransform(1/t.cell,0,0,1/t.cell,-t.ox/t.cell,-t.oy/t.cell);
draw(g);
const d=g.getImageData(0,0,t.W,t.H).data,out=new Uint8Array(t.W*t.H);
let any=0;
for(let i=0;i<out.length;i++){out[i]=d[i*4+3];any|=out[i];}
return any?{w:t.W,h:t.H,data:out,drawn:true}:null;
}
static maskFromDecoded(png){
const out=new Uint8Array(png.width*png.height),ch=png.channels,sh=png.depth===16?8:0;
for(let i=0;i<out.length;i++)out[i]=png.data[i*ch]>>sh;
return{w:png.width,h:png.height,data:out};
}
hypsoCanvas(){
if(this._hypso)return this._hypso;
const c=document.createElement('canvas');c.width=this.W;c.height=this.H;
const g=c.getContext('2d'),img=g.createImageData(this.W,this.H),d=img.data;
const lo=this.zmin,hi=Math.max(this.zmax,lo+1);
const stops=[[0,[58,84,60]],[0.35,[96,112,70]],[0.65,[140,128,92]],[0.85,[150,136,120]],[1,[220,220,215]]];
for(let i=0;i<this.z.length;i++){
const t=clamp((this.z[i]-lo)/(hi-lo),0,1);
let k=1;while(k<stops.length-1&&stops[k][0]<t)k++;
const[t0,c0]=stops[k-1],[t1,c1]=stops[k],u=(t-t0)/Math.max(1e-6,t1-t0);
d[i*4]=c0[0]+(c1[0]-c0[0])*u;d[i*4+1]=c0[1]+(c1[1]-c0[1])*u;d[i*4+2]=c0[2]+(c1[2]-c0[2])*u;d[i*4+3]=255;
if(this.water&&this.water.w===this.W&&this.water.data[i]>=(this.water.drawn?128:1)){d[i*4]=52;d[i*4+1]=82;d[i*4+2]=104;}
}
g.putImageData(img,0,0);
return(this._hypso=c);
}
hillshadeCanvas(){
if(this._shade)return this._shade;
const W=this.W,H=this.H,z=this.z,cs=this.cell;
const c=document.createElement('canvas');c.width=W;c.height=H;
const g=c.getContext('2d'),img=g.createImageData(W,H),d=img.data;
const alt=45*Math.PI/180,ex=2.0;
const lx=Math.cos(alt)*Math.SQRT1_2,ly=lx,lz=Math.sin(alt);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
const i=y*W+x;
const dzdx=(z[y*W+Math.min(W-1,x+1)]-z[y*W+Math.max(0,x-1)])/(2*cs)*ex;
const dzdy=(z[Math.min(H-1,y+1)*W+x]-z[Math.max(0,y-1)*W+x])/(2*cs)*ex;
const n=Math.hypot(dzdx,dzdy,1);
const v=clamp((dzdx*lx+dzdy*ly+lz)/n,0,1);
const s=Math.round(clamp(v*1.25,0,1)*255);
d[i*4]=d[i*4+1]=d[i*4+2]=s;d[i*4+3]=255;
}
g.putImageData(img,0,0);
return(this._shade=c);
}
contourCanvas(interval,major=5){
const key=interval+':'+major;
if(this._cont&&this._contKey===key)return this._cont;
const c=document.createElement('canvas');c.width=this.W;c.height=this.H;
const g=c.getContext('2d'),img=g.createImageData(this.W,this.H),d=img.data,W=this.W,H=this.H,z=this.z;
for(let y=0;y<H-1;y++)for(let x=0;x<W-1;x++){
const i=y*W+x,a=Math.floor(z[i]/interval),b=Math.floor(z[i+1]/interval),e=Math.floor(z[i+W]/interval);
if(a!==b||a!==e){
const lvl=Math.max(a,b,e),isMajor=lvl%major===0;
d[i*4]=isMajor?40:30;d[i*4+1]=isMajor?30:26;d[i*4+2]=20;d[i*4+3]=isMajor?200:110;
}
}
g.putImageData(img,0,0);
this._contKey=key;
return(this._cont=c);
}
contourSegments(bb,interval,major=5,maxCells=300000){
const i0=clamp(Math.floor(this.gx(bb[0])),0,this.W-2),i1=clamp(Math.ceil(this.gx(bb[2])),0,this.W-2);
const j0=clamp(Math.floor(this.gy(bb[1])),0,this.H-2),j1=clamp(Math.ceil(this.gy(bb[3])),0,this.H-2);
if((i1-i0+1)*(j1-j0+1)>maxCells)return null;
const out=[],W=this.W,z=this.z,cs=this.cell,ox=this.ox,oy=this.oy;
for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
const k=j*W+i,a=z[k],b=z[k+1],c=z[k+W+1],d=z[k+W];
const lo=Math.min(a,b,c,d),hi=Math.max(a,b,c,d);
for(let L=Math.ceil(lo/interval)*interval;L<=hi;L+=interval){
if(L===lo&&L===hi)continue;
const pts=[];
const edge=(za,zb,xa,ya,xb,yb)=>{
if((za<L)!==(zb<L)){const t=(L-za)/(zb-za);pts.push([ox+(xa+(xb-xa)*t)*cs,oy+(ya+(yb-ya)*t)*cs]);}
};
edge(a,b,i,j,i+1,j);edge(b,c,i+1,j,i+1,j+1);edge(c,d,i+1,j+1,i,j+1);edge(d,a,i,j+1,i,j);
const mj=Math.round(L/interval)%major===0;
for(let p=0;p+1<pts.length;p+=2)out.push([pts[p][0],pts[p][1],pts[p+1][0],pts[p+1][1],mj]);
}
}
return out;
}
}
