import{loadInfo,loadIndex,loadStructures,loadHex,setAssetMode,ASSET_MODE}from'./data.js';
import{Catalog}from'./catalog.js';
import{Renderer}from'./view.js';
import{Tools}from'./tools.js';
import{emptyProject,normalizeProject,History}from'./project.js';
import{evaluate,makeContext,footprintOf}from'./rules.js';
import{GridIndex}from'./spatial.js';
import{placePoly,aabb,isConvex,inHex}from'./geom.js';
import{storage,toast,debounce,newId,STATIC}from'./util.js';
import{buildUI}from'./ui.js';
const AUTOSAVE_KEY='hexplanner.autosave';
const SETTINGS_KEY='hexplanner.settings';
export const DEFAULT_SETTINGS={
gridSize:2,showGrid:false,snapGrid:false,snapSockets:true,rotateStep:15,rotateSpeed:90,validate:true,showAllRanges:false,
showTopdown:true,showNames:true,contourInterval:2,hillshadeOpacity:0.55,mapOpacity:0.85,drawColor:'#ffd54a',drawWidth:2,
faction:'all',tier3:true,previous:true,upgrades:true,
assets:'game',view:STATIC?'3d':'2d',drawDistance3d:2500,treeDistance3d:1500,exaggeration3d:1,trees3d:true,gameModels3d:true,gameModelsSharp:false,
};
export const DEFAULT_MAP_LAYERS={map:true,terrain:true,hillshade:true,contours:false,blockers:true,features:true,rdz:true,gunRanges:true,labels:true};
class App{
constructor(){
this.listeners={};
this.settings=Object.assign({},DEFAULT_SETTINGS,storage(SETTINGS_KEY)||{});
this.mapLayers=Object.assign({},DEFAULT_MAP_LAYERS,storage(SETTINGS_KEY+'.layers')||{});
this.project=emptyProject(null);
this.selection=new Set();
this.statuses=new Map();
this.plannedIndex=new GridIndex(2000);
this.hexData=null;
this.catalog=new Catalog({});
this.clipboard=null;
this.history=new History(()=>({items:this.project.items,layers:this.project.layers}),
s=>{this.project.items=s.items;this.project.layers=s.layers;this.selection=new Set([...this.selection].filter(id=>this.itemById(id)));this.changed(false);});
this.autosave=debounce(()=>storage(AUTOSAVE_KEY,this.serialize()),800);
}
on(ev,fn){(this.listeners[ev]=this.listeners[ev]||[]).push(fn);}
emit(ev,...a){for(const f of this.listeners[ev]||[])f(...a);}
saveSettings(){storage(SETTINGS_KEY,this.settings);storage(SETTINGS_KEY+'.layers',this.mapLayers);}
requestDraw(){
if(this._raf)return;
this._raf=requestAnimationFrame(()=>{this._raf=0;if(this.is3D)this.view3d.render();else this.renderer.draw();});
}
get is3D(){return this.viewMode==='3d'&&!!this.view3d;}
async setViewMode(mode){
mode=mode==='3d'?'3d':'2d';
if(mode==='3d'&&!this.view3d){
try{
const{View3D}=await import('./view3d.js');
this.view3d=new View3D(this,document.getElementById('center'));
}catch(e){console.error(e);toast('The 3D view could not start: '+e.message,'error',8000);return;}
}
const was=this.viewMode;
this.viewMode=mode;
this.settings.view=mode;this.saveSettings();
if(this.view3d){
if(mode==='3d'){this.view3d.setActive(true);if(was!=='3d')this.view3d.fromCam2D(this.renderer.cam);}
else{if(was==='3d')this.view3d.toCam2D(this.renderer.cam);this.view3d.setActive(false);}
}
document.body.classList.toggle('view3d',mode==='3d');
this.emit('viewmode');this.emit('view');this.requestDraw();
}
async setAssets(mode){
mode=mode==='own'?'own':'game';
if(this.info&&this.info.ownOnly&&mode==='game'){toast('This server runs --own-only: only the own-assets data is available.','warn');return;}
if(mode==='own'&&this.info&&this.info.hasPublic===false)toast('The own-assets dataset (<data>/public/) does not exist yet - nothing to show in Own mode.','warn',7000);
this.settings.assets=mode;this.saveSettings();
setAssetMode(mode);
await this.reloadData();
this.emit('assets');
toast(mode==='own'?'Own assets: our ground colours, icons and models - no game files':'Game assets: map image, terrain colours, renders and icons from the game');
}
async loadBorrowedModels(){
this.borrowedModels=null;
if(ASSET_MODE==='own'||!this.info||!this.info.hasPublic)return;
try{
const r=await fetch('/data/public/structures.json',{cache:'no-store'});
if(!r.ok)return;
const j=await r.json(),m=new Map();
for(const s of j.structures||[])if(Array.isArray(s.model)&&s.model.length)m.set(s.code,s.model);
this.borrowedModels=m;
}catch(e){}
}
itemById(id){return this.project.items.find(i=>i.id===id);}
layerOf(n){return this.project.layers[n-1]||{visible:true,locked:false};}
layerLocked(n){return this.layerOf(n).locked;}
visibleItems(){return this.project.items.filter(i=>this.layerOf(i.layer).visible).sort((a,b)=>a.layer-b.layer);}
setSelection(ids){this.selection=new Set(ids);this.emit('selection');this.requestDraw();}
toggleSelect(id){if(this.selection.has(id))this.selection.delete(id);else this.selection.add(id);this.emit('selection');this.requestDraw();}
changed(autosave=true){
this.project.modified=new Date().toISOString();
this.rebuildIndex();
this.evaluateAll();
if(autosave)this.autosave();
this.emit('items');this.emit('selection');this.requestDraw();
}
rebuildIndex(){
const idx=new GridIndex(2000);
for(const it of this.project.items){
if(it.type!=='structure')continue;
const def=this.catalog.get(it.code),poly=placePoly(footprintOf(def,it),it);
idx.add({id:it.id,poly,bb:aabb(poly),convex:isConvex(poly),def,t:it});
}
this.plannedIndex=idx;
}
makeCtx(extra={}){
const hd=this.hexData;
return Object.assign(makeContext({terrain:hd&&hd.terrain,blockerIndex:hd&&hd.blockerIndex,plannedIndex:this.plannedIndex,
features:hd&&hd.features,hex:hd&&hd.hex,inHex}),extra);
}
evaluateAll(){
this.statuses.clear();
if(!this.settings.validate)return;
const t0=performance.now();
for(const it of this.project.items)if(it.type==='structure')
this.statuses.set(it.id,evaluate(this.catalog.get(it.code),it,this.makeCtx({selfId:it.id})));
this.lastEvalMs=performance.now()-t0;
}
addItems(items,label){
this.history.push(label||'Add');
const ids=[];
for(const it of items){const o=Object.assign({layer:this.project.activeLayer},it,{id:newId()});this.project.items.push(o);ids.push(o.id);}
this.changed();
this.setSelection(ids);
}
deleteSelection(){
const ids=[...this.selection].filter(id=>{const i=this.itemById(id);return i&&!this.layerLocked(i.layer);});
if(!ids.length)return;
this.history.push('Delete');
const del=new Set(ids);
this.project.items=this.project.items.filter(i=>!del.has(i.id));
this.selection.clear();
this.changed();
}
selectedItems(){return[...this.selection].map(id=>this.itemById(id)).filter(Boolean);}
relativeItems(items){
const pts=items.flatMap(i=>i.type==='structure'?[[i.x,i.y]]:i.pts);
if(!pts.length)return[];
const bb=aabb(pts),cx=(bb[0]+bb[2])/2,cy=(bb[1]+bb[3])/2;
return items.map(i=>{
const o=JSON.parse(JSON.stringify(i));
delete o.id;delete o._poly;delete o._polyKey;delete o._status;delete o.layer;
if(o.type==='structure'){o.x-=cx;o.y-=cy;}else o.pts=o.pts.map(p=>[p[0]-cx,p[1]-cy]);
return o;
});
}
copy(cut=false){
const items=this.selectedItems();
if(!items.length)return;
this.clipboard=this.relativeItems(items);
storage('hexplanner.clipboard',this.clipboard);
if(cut)this.deleteSelection();
toast((cut?'Cut ':'Copied ')+items.length+' item(s)');
}
paste(){
const c=this.clipboard||storage('hexplanner.clipboard');
if(c&&c.length)this.tools.startGhost(c,{label:'Paste'});
}
duplicate(){
const items=this.selectedItems();
if(!items.length)return;
const off=2*this.settings.gridSize*100;
this.history.push('Duplicate');
const ids=items.map(i=>{
const o=JSON.parse(JSON.stringify(i));o.id=newId();delete o._poly;delete o._polyKey;
if(o.type==='structure'){o.x+=off;o.y+=off;}else o.pts=o.pts.map(p=>[p[0]+off,p[1]+off]);
this.project.items.push(o);return o.id;
});
this.changed();this.setSelection(ids);
}
serialize(){
if(this.is3D)this.view3d.toCam2D(this.renderer.cam);
const p=Object.assign({},this.project);
p.items=p.items.map(i=>{const o=Object.assign({},i);delete o._poly;delete o._polyKey;delete o._status;delete o._q;return o;});
p.view={cx:this.renderer.cam.cx,cy:this.renderer.cam.cy,scale:this.renderer.cam.scale};
return p;
}
async openProject(p,{fromAutosave=false}={}){
p=normalizeProject(p);
if(p.hex&&(!this.hexData||this.hexData.name!==p.hex))await this.openHex(p.hex,{keepProject:true});
this.project=p;
if(!p.hex&&this.hexData)p.hex=this.hexData.name;
this.selection.clear();this.history.clear();
if(p.view)Object.assign(this.renderer.cam,p.view);
this.changed(!fromAutosave);
this.emit('project');
}
newProject(){
this.project=emptyProject(this.hexData&&this.hexData.name);
this.selection.clear();this.history.clear();this.changed();this.emit('project');
}
async openHex(name,{keepProject=false}={}){
this.emit('loading','Loading '+name+'...');
try{
const hd=await loadHex(name,step=>this.emit('loading','Loading '+name+': '+step+'...'));
this.hexData=hd;
this.renderer.invalidateHex();
this.renderer.cam.fitHex();
this.emit('view');
if(!keepProject){if(this.project.items.length&&this.project.hex&&this.project.hex!==name)this.newProject();this.project.hex=name;}
storage('hexplanner.lastHex',name);
for(const w of hd.warnings)console.warn('[hex]',w);
this.changed(!keepProject);
this.emit('hex');
const n=hd.blockers.length;
toast(`${hd.hex.title||name}: ${hd.files.size} files (${hd.source||'none'}), ${n.toLocaleString()} map objects`);
}catch(e){
console.error(e);toast('Could not load '+name+': '+e.message,'error',8000);
}
this.emit('loading',null);
}
async reloadData(){
this.info=await loadInfo();
this.index=await loadIndex();
this.catalog=new Catalog(await loadStructures());
await this.loadBorrowedModels();
this.emit('catalog');this.emit('index');
const want=this.hexData?this.hexData.name:this.project.hex;
if(want&&this.index.hexes.some(h=>h.name===want&&h.ready!==false))await this.openHex(want,{keepProject:true});
else if(want){this.hexData=null;this.emit('hex');toast(want+' is not in the '+(ASSET_MODE==='own'?'own-assets':'game')+' data','warn',6000);}
this.changed(false);
}
}
async function boot(){
const app=new App();
window.hexPlanner=app;
const canvas=document.getElementById('map');
app.renderer=new Renderer(canvas,app);
app.tools=new Tools(app);
buildUI(app);
app.renderer.resize();
app.renderer.cam.fitHex();
new ResizeObserver(()=>{app.renderer.resize();app.requestDraw();}).observe(canvas);
app.emit('loading','Loading data...');
app.info=await loadInfo();
if(app.info.ownOnly)app.settings.assets='own';
setAssetMode(app.settings.assets);
app.emit('assets');
app.index=await loadIndex();
app.catalog=new Catalog(await loadStructures());
await app.loadBorrowedModels();
app.emit('catalog');app.emit('index');
const auto=storage(AUTOSAVE_KEY);
const ready=app.index.hexes.filter(h=>h.ready!==false);
const last=storage('hexplanner.lastHex');
const hexName=(auto&&auto.hex)||(ready.find(h=>h.name===last)||ready.find(h=>h.name==='DeadLandsHex')||ready[0]||{}).name;
if(auto&&auto.items)await app.openProject(auto,{fromAutosave:true});
else if(hexName)await app.openHex(hexName);
else{app.emit('loading',null);app.emit('pickHex');}
if(app.catalog.placeholder)toast('structures.json not found - using the PLACEHOLDER structure list','warn',6000);
if(app.settings.assets==='own'&&!app.index.hexes.length)toast('Own assets: no data in <data>/public/ yet.','warn',7000);
if(app.settings.view==='3d')await app.setViewMode('3d');
app.requestDraw();
}
boot().catch(e=>{console.error(e);document.body.append(Object.assign(document.createElement('pre'),{className:'fatal',textContent:'Hex Planner failed to start:\n'+(e.stack||e)}));});
