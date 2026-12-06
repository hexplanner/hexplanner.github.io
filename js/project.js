import{newId}from'./util.js';
export const LAYER_COUNT=10;
const HISTORY_MAX=200;
export function emptyProject(hex){
const layers=[];
for(let i=1;i<=LAYER_COUNT;i++)layers.push({id:i,name:'Layer '+i,visible:true,locked:false});
return{app:'hex-planner',version:1,name:'Untitled plan',hex:hex||null,created:new Date().toISOString(),
modified:new Date().toISOString(),layers,activeLayer:1,items:[],blueprints:[],view:null};
}
export function normalizeProject(p){
const base=emptyProject(p&&p.hex);
if(!p||typeof p!=='object')return base;
const out=Object.assign(base,p);
const layers=Array.isArray(p.layers)?p.layers:[];
out.layers=base.layers.map((L,i)=>Object.assign(L,layers[i]||{},{id:i+1}));
out.items=(Array.isArray(p.items)?p.items:[]).filter(it=>it&&(it.type==='structure'||it.type==='shape')).map(it=>{
const o=Object.assign({},it);
if(!o.id)o.id=newId();
o.layer=Math.min(LAYER_COUNT,Math.max(1,o.layer|0||1));
if(o.type==='structure'){o.x=+o.x||0;o.y=+o.y||0;o.yaw=+o.yaw||0;}
return o;
});
out.blueprints=Array.isArray(p.blueprints)?p.blueprints:[];
out.activeLayer=Math.min(LAYER_COUNT,Math.max(1,p.activeLayer|0||1));
return out;
}
export class History{
constructor(getState,setState){this.get=getState;this.set=setState;this.undoStack=[];this.redoStack=[];this.listeners=[];}
push(label){
this.undoStack.push({label,state:JSON.stringify(this.get())});
if(this.undoStack.length>HISTORY_MAX)this.undoStack.shift();
this.redoStack.length=0;
this.emit();
}
cancel(){this.undoStack.pop();this.emit();}
undo(){
const e=this.undoStack.pop();
if(!e)return null;
this.redoStack.push({label:e.label,state:JSON.stringify(this.get())});
this.set(JSON.parse(e.state));
this.emit();
return e.label;
}
redo(){
const e=this.redoStack.pop();
if(!e)return null;
this.undoStack.push({label:e.label,state:JSON.stringify(this.get())});
this.set(JSON.parse(e.state));
this.emit();
return e.label;
}
clear(){this.undoStack.length=0;this.redoStack.length=0;this.emit();}
emit(){for(const f of this.listeners)f();}
}
