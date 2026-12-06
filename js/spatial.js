export class GridIndex{
constructor(cell=2000){this.cell=cell;this.map=new Map();this.items=[];this._stamp=0;}
key(cx,cy){return cx*73856093^cy*19349663;}
add(item){
item._q=0;
this.items.push(item);
const c=this.cell,[x0,y0,x1,y1]=item.bb;
for(let cy=Math.floor(y0/c);cy<=Math.floor(y1/c);cy++)
for(let cx=Math.floor(x0/c);cx<=Math.floor(x1/c);cx++){
const k=this.key(cx,cy);
let a=this.map.get(k);
if(!a)this.map.set(k,a=[]);
a.push(item);
}
}
query(bb,fn){
const stamp=++this._stamp,c=this.cell,out=fn?null:[];
for(let cy=Math.floor(bb[1]/c);cy<=Math.floor(bb[3]/c);cy++)
for(let cx=Math.floor(bb[0]/c);cx<=Math.floor(bb[2]/c);cx++){
const a=this.map.get(this.key(cx,cy));
if(!a)continue;
for(const it of a){
if(it._q===stamp)continue;
it._q=stamp;
if(it.bb[0]>bb[2]||it.bb[2]<bb[0]||it.bb[1]>bb[3]||it.bb[3]<bb[1])continue;
if(fn){if(fn(it))return null;}else out.push(it);
}
}
return out;
}
get size(){return this.items.length;}
}
