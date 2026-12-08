import{el,toast,download,pickFile,storage,fmtM,newId,STATIC}from'./util.js';
import{TABS}from'./catalog.js';
import{TOOLS}from'./tools.js';
import{LAYER_COUNT}from'./project.js';
import{STATUS_COLORS}from'./view.js';
import{isDrawnSpline,splineInfo,itemLen,itemBend,itemChord,bendRange,connectorRules}from'./rules.js';
import{RULES_VERSION,PLACEMENT_STATUS}from'./rules.js';
import{aabb}from'./geom.js';
import{DEFAULT_SETTINGS}from'./main.js';
const BP_KEY='hexplanner.blueprints';
const SAVES_KEY='hexplanner.saves';
export function buildUI(app){
const $=id=>document.getElementById(id);
const A=actions(app);
app.actions=A;
const MENUS={
File:['new','pickHex','-','open','save','saveLocal','-','exportPng','exportPlanPng','share','-','reload'],
Edit:['undo','redo','-','cut','copy','paste','duplicate','delete','-','rotL','rotR','rot90'],
Selection:['selectAll','selectLayer','selectNone','selectInvalid','-','moveToLayer','zoomSel'],
Blueprint:['bpSave','bpPanel','-','bpImport','bpExport'],
View:['tgLeftPanel','tgRightPanel','tgPanels','-','tgView3d','topDown','assetsGame','assetsOwn','-','fit','zoomIn','zoomOut','-','tgMap','tgTerrain','tgHillshade','tgContours','tgBlockers','tgFeatures','tgLabels','-',
'tgGrid','tgRanges','tgValidate','tgTopdown'],
Help:['controls','bugReport','about'],
};
if(STATIC){
const drop=new Set(['assetsGame','assetsOwn','tgMap','tgTopdown']);
for(const k of Object.keys(MENUS))MENUS[k]=MENUS[k].filter(id=>!drop.has(id)).filter((id,i,a)=>id!=='-'||(i>0&&a[i-1]!=='-'&&i<a.length-1));
}
const menubar=$('menubar');
const menus=el('div.menus');
let openMenu=null;
const closeMenus=()=>{if(openMenu)openMenu.classList.remove('open');openMenu=null;};
for(const[name,ids]of Object.entries(MENUS)){
const drop=el('div.drop');
for(const id of ids){
if(id==='-'){drop.append(el('div.sep'));continue;}
const a=A[id];
const row=el('div.mi',{onclick:()=>{closeMenus();a.run();}},el('span.lbl',a.label),el('span.check'),el('span.key',a.key||''));
row.dataset.id=id;
drop.append(row);
}
const m=el('div.menu',el('span.mt',{onclick:e=>{e.stopPropagation();const was=openMenu===m;closeMenus();if(!was){m.classList.add('open');openMenu=m;refreshChecks(drop);}},
onmouseenter:()=>{if(openMenu&&openMenu!==m){closeMenus();m.classList.add('open');openMenu=m;refreshChecks(drop);}}},name),drop);
menus.append(m);
}
document.addEventListener('click',closeMenus);
function refreshChecks(drop){
for(const row of drop.querySelectorAll('.mi')){
const a=A[row.dataset.id];
row.querySelector('.check').textContent=a.checked?(a.checked()?'✓':''):'';
row.classList.toggle('disabled',!!(a.enabled&&!a.enabled()));
}
}
const hexBtn=el('button.hexbtn',{title:'Pick a hex',onclick:()=>A.pickHex.run()},'No hex');
const HUBS=['Home','Project','Library','Blueprints','Resources','Controls','Settings'];
const hubBtns=el('div.hubbtns',HUBS.map(h=>el('button.hubbtn',{'data-hub':h,onclick:()=>toggleHub(h)},h)));
const assetBadge=el('span.assetbadge',{title:'Assets: Game (map image, renders, game icons) / Own (our own ground colours, icons and models - no game files). Click to switch.',
onclick:()=>A[app.settings.assets==='own'?'assetsGame':'assetsOwn'].run()});
const syncAssetBadge=()=>{const own=app.settings.assets==='own';assetBadge.textContent=own?'Own assets':'Game assets';assetBadge.classList.toggle('own',own);};
syncAssetBadge();app.on('assets',syncAssetBadge);
menubar.append(el('div.brand',el('span.logo','⬢'),'Hex Planner'),...[menus,hexBtn,STATIC?null:assetBadge,el('div.spacer'),hubBtns].filter(Boolean));
const side=$('sidebar');
let tab=storage('hexplanner.tab')||'Bunkers',search='';
const tabs=el('div.tabs',TABS.map(t=>el('button.tab',{'data-tab':t,onclick:()=>{tab=t;storage('hexplanner.tab',t);renderLib();}},t)));
const searchIn=el('input.search',{type:'search',placeholder:'Search structures...',oninput:e=>{search=e.target.value;renderLib();}});
const faction=el('select.faction',{onchange:e=>{app.settings.faction=e.target.value;app.saveSettings();renderLib();}},
el('option',{value:'all'},'All factions'),el('option',{value:'C'},'Colonial'),el('option',{value:'W'},'Warden'));
const chk=(key,label)=>el('label.chk',el('input',{type:'checkbox',checked:app.settings[key],onchange:e=>{app.settings[key]=e.target.checked;app.saveSettings();renderLib();}}),label);
const filters=el('div.filters',faction,el('div.tiers',chk('tier3','Tier 3'),chk('previous','Previous tiers'),chk('upgrades','Upgrades')));
const lib=el('div.lib');
const libNote=el('div.libnote');
side.append(tabs,searchIn,filters,libNote,lib);
function renderLib(){
faction.value=app.settings.faction;
for(const b of tabs.children)b.classList.toggle('active',b.dataset.tab===tab);
lib.textContent='';
libNote.textContent=app.catalog.placeholder?'Placeholder list - real structures appear when structures.json exists (File > Reload data).':'';
libNote.hidden=!app.catalog.placeholder;
const groups=app.catalog.grouped(tab,{faction:app.settings.faction,tier3:app.settings.tier3,previous:app.settings.previous,upgrades:app.settings.upgrades,search});
if(!groups.length)lib.append(el('div.empty',!app.catalog.list.length?'No structure data yet.':app.catalog.list.some(s=>s._tab===tab)?
'Nothing here with these filters.':'Nothing in this tab yet - structures.json has no '+tab.toLowerCase()+'.'));
for(const{group,items}of groups){
const collapsed=storage('hexplanner.g.'+group)===1;
const body=el('div.tiles',items.map(tile));
body.hidden=collapsed;
const head=el('div.ghead',{onclick:()=>{body.hidden=!body.hidden;storage('hexplanner.g.'+group,body.hidden?1:null);head.classList.toggle('closed',body.hidden);}},
el('span.caret'),group,el('span.count',items.length));
head.classList.toggle('closed',collapsed);
lib.append(head,body);
}
}
function tile(s){
const icon=app.catalog.iconUrl(s);
const pic=icon?el('img',{src:icon,alt:'',draggable:false,onerror:e=>e.target.replaceWith(footprintThumb(app,s))}):footprintThumb(app,s);
const cost=Object.entries(s.cost||{}).map(([k,v])=>v+' '+app.catalog.resourceTitle(k)).join(', ');
const t=el('div.tile',{draggable:true,'data-code':s.code,title:`${s.title}${s.tier?' (tier '+s.tier+')':''}\n${cost}${s.description?'\n'+s.description:''}\nClick to place (Shift: keep placing), or drag onto the map.`,
onclick:e=>{app.tools.startGhost([{type:'structure',code:s.code,x:0,y:0,yaw:0}],{keep:e.shiftKey,label:'Place '+s.title});},
ondragstart:e=>{e.dataTransfer.setData('text/x-hexplanner',s.code);e.dataTransfer.effectAllowed='copy';}},
pic,el('div.tname',s.title||s.code),s.faction&&s.faction!=='N'?el('span.fac.'+s.faction,s.faction):null,
s.tier&&(s._lowerTier||s._upgrade)?el('span.tier','T'+s.tier):null);
return t;
}
app.on('catalog',renderLib);
const canvas=$('map');
const setPanels=app.setPanels=(hideLeft,hideRight)=>{
const B=document.body.classList;
if(hideLeft!=null)B.toggle('hide-left',hideLeft);
if(hideRight!=null)B.toggle('hide-right',hideRight);
app.settings.hideLeft=B.contains('hide-left');app.settings.hideRight=B.contains('hide-right');app.saveSettings();
edgeL.textContent=B.contains('hide-left')?'▶':'◀';edgeR.textContent=B.contains('hide-right')?'◀':'▶';
app.requestDraw();
}
const edgeL=el('button.edge.left',{title:'Hide / show the structures panel ( [ )',onclick:()=>A.tgLeftPanel.run()},'◀');
const edgeR=el('button.edge.right',{title:'Hide / show the properties panel ( ] )',onclick:()=>A.tgRightPanel.run()},'▶');
canvas.parentNode.append(edgeL,edgeR);
setPanels(!!app.settings.hideLeft,!!app.settings.hideRight);
const world=e=>{const r=canvas.getBoundingClientRect();return app.renderer.cam.toWorld(e.clientX-r.left,e.clientY-r.top);};
canvas.addEventListener('dragover',e=>{
if(![...e.dataTransfer.types].includes('text/x-hexplanner'))return;
e.preventDefault();
const[x,y]=world(e);
if(!app.tools.ghost&&app.tools._dragCode)app.tools.startGhost([{type:'structure',code:app.tools._dragCode,x:0,y:0,yaw:0}],{label:'Place'});
app.tools.move(e,x,y);
});
canvas.addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('text/x-hexplanner'))e.preventDefault();});
canvas.addEventListener('dragleave',()=>{if(app.tools.ghost&&app.tools._dragCode)app.tools.cancelGhost();});
side.addEventListener('dragstart',e=>{const t=e.target.closest('.tile');if(!t)return;t.classList.add('dragging');app.tools._dragCode=t.dataset.code;});
side.addEventListener('dragend',e=>{const t=e.target.closest('.tile');if(t)t.classList.remove('dragging');app.tools._dragCode=null;
if(app.tools.ghost&&!app.tools._dropped)app.tools.cancelGhost();app.tools._dropped=false;});
canvas.addEventListener('drop',e=>{
e.preventDefault();
const code=e.dataTransfer.getData('text/x-hexplanner');
const[x,y]=world(e);
if(!app.tools.ghost&&code)app.tools.startGhost([{type:'structure',code,x:0,y:0,yaw:0}]);
if(!app.tools.ghost)return;
app.tools.updateGhost(x,y);app.tools._dropped=true;app.tools.placeGhost();
});
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);const[x,y]=world(e);app.tools.down(e,x,y);updateCursor();});
canvas.addEventListener('pointermove',e=>{const[x,y]=world(e);app.tools.move(e,x,y);status(x,y);});
app.on('cursor',(x,y)=>status(x,y));
canvas.addEventListener('pointerup',e=>{const[x,y]=world(e);app.tools.up(e,x,y);updateCursor();});
canvas.addEventListener('dblclick',()=>app.tools.dblclick());
canvas.addEventListener('contextmenu',e=>e.preventDefault());
canvas.addEventListener('wheel',e=>{
e.preventDefault();
const r=canvas.getBoundingClientRect();
app.renderer.cam.zoomAt(e.clientX-r.left,e.clientY-r.top,Math.exp(-e.deltaY*(e.deltaMode?0.05:0.0015)));
app.requestDraw();app.emit('view');
const[x,y]=world(e);if(app.tools.ghost)app.tools.updateGhost(x,y);
},{passive:false});
function updateCursor(){
const t=app.tools;
canvas.style.cursor=t.spaceDown||t.active==='pan'?(t.drag?'grabbing':'grab'):t.ghost?'copy':t.active==='select'?'default':t.active==='eraser'?'not-allowed':'crosshair';
}
app.on('tool',updateCursor);app.on('ghost',updateCursor);
const st={xy:el('span'),z:el('span'),slope:el('span'),what:el('span.what'),perf:el('span.perf')};
st.bug=el('a.aboutlink',{href:'#',hidden:true,title:'Report a wrong placement check or another problem (opens a GitHub issue)',onclick:e=>{e.preventDefault();A.bugReport.run();}},'Report a bug');
app.on('catalog',()=>{st.bug.hidden=!contactUrl(app);});
$('statusbar').append(...[st.xy,st.z,st.slope,st.what,el('div.spacer'),st.perf,
STATIC?st.bug:null,
STATIC?el('a.aboutlink',{href:'#',title:'About this planner',onclick:e=>{e.preventDefault();A.about.run();}},'Fan-made - not affiliated with Siege Camp - About'):null].filter(Boolean));
function status(x,y){
st.xy.textContent=`x ${(x/100).toFixed(1)} m  y ${(y/100).toFixed(1)} m`;
const T=app.hexData&&app.hexData.terrain;
const z=T?T.height(x,y):NaN,s=T?T.slope(x,y):NaN;
st.z.textContent=isFinite(z)?'ground '+(z/100).toFixed(2)+' m':'ground -';
st.slope.textContent=isFinite(s)?'slope '+s.toFixed(1)+'°':'slope -';
const hb=app.hoverBlocker;
const flags=T?[T.isWater(x,y)?'water':'',T.isRoad(x,y)?'road':''].filter(Boolean).join(', '):'';
st.what.textContent=(hb?`${hb.kind}: ${hb.asset}${hb.collides?'':' (no collision)'}`:'')+(flags?(hb?' | ':'')+flags:'');
}
app.on('items',()=>{st.perf.textContent=app.settings.validate?`validated ${app.statuses.size} in ${(app.lastEvalMs||0).toFixed(0)} ms`:'validation off';});
const tb=$('toolbar');
const toolBtns=TOOLS.map(t=>el('button.tool',{'data-tool':t.id,title:t.title,onclick:()=>app.tools.setTool(t.id)},t.icon));
const gridIn=el('input.num',{type:'number',min:0.5,step:0.5,value:app.settings.gridSize,title:'Grid size (m)',
onchange:e=>{app.settings.gridSize=Math.max(0.25,+e.target.value||1);app.saveSettings();app.requestDraw();}});
const tgl=(key,label,title)=>el('button.tg',{title,onclick:e=>{app.settings[key]=!app.settings[key];app.saveSettings();e.target.classList.toggle('on',app.settings[key]);app.requestDraw();}},label);
const gridBtn=tgl('showGrid','Grid','Show the grid'),snapBtn=tgl('snapGrid','Snap','Snap to the grid'),sockBtn=tgl('snapSockets','Sockets','Snap trench / bunker / wall pieces together');
const zoomLbl=el('span.zoom');
tb.append(el('div.tools',toolBtns),el('div.sep'),el('label.gl','Grid',gridIn,'m'),gridBtn,snapBtn,sockBtn,el('div.sep'),
el('button.tg',{title:'Zoom out',onclick:()=>A.zoomOut.run()},'−'),zoomLbl,el('button.tg',{title:'Zoom in',onclick:()=>A.zoomIn.run()},'+'),
el('button.tg',{title:'Fit the hex (F)',onclick:()=>A.fit.run()},'Fit'),el('div.sep'),
el('button.tg.view3d',{title:'2D / 3D view (M)',onclick:()=>A.tgView3d.run()},'3D'),
el('button.tg.only3d',{title:'Top-down view (O)',onclick:()=>A.topDown.run()},'Top'));
const v3btn=tb.querySelector('.view3d');
app.on('viewmode',()=>{v3btn.textContent=app.viewMode==='3d'?'2D':'3D';v3btn.classList.toggle('on',app.viewMode==='3d');});
function syncToolbar(){
for(const b of toolBtns)b.classList.toggle('on',b.dataset.tool===app.tools.active);
gridBtn.classList.toggle('on',app.settings.showGrid);snapBtn.classList.toggle('on',app.settings.snapGrid);sockBtn.classList.toggle('on',app.settings.snapSockets);
gridIn.value=app.settings.gridSize;
}
app.on('tool',syncToolbar);app.on('settings',syncToolbar);syncToolbar();
app.on('view',()=>{
if(app.is3D){zoomLbl.textContent='cam '+Math.round(app.view3d.cam.dist)+' m';return;}
const m=app.renderer.cam.scale*100;zoomLbl.textContent=m>=1?m.toFixed(1)+' px/m':(1/m).toFixed(1)+' m/px';
});
const right=$('right');
const layersBox=el('div.layers'),statsBox=el('div.stats'),mapBox=el('div.maplayers'),insp=el('div.inspector');
let statsMode='layer';
right.append(section('Layers',layersBox),section('Layer stats',el('div',el('div.seg',
['selection','layer','all'].map(m=>el('button',{'data-m':m,onclick:()=>{statsMode=m;renderStats();}},m==='layer'?'Active layer':m==='all'?'All':'Selection'))),statsBox)),
section('Map layers',mapBox),section('Inspector',insp));
function renderLayers(){
layersBox.textContent='';
app.project.layers.forEach((L,i)=>{
const n=i+1,count=app.project.items.filter(it=>it.layer===n).length;
const name=el('span.lname',{title:'Double-click to rename',ondblclick:()=>{const v=prompt('Layer name',L.name);if(v){L.name=v;app.autosave();renderLayers();}}},L.name);
layersBox.append(el('div.lrow'+(app.project.activeLayer===n?'.active':''),{onclick:e=>{if(e.target.closest('button'))return;app.project.activeLayer=n;renderLayers();renderStats();}},
el('span.lkey',String(n%10)),name,el('span.lcount',count||''),
el('button.ic'+(L.visible?'.on':''),{title:'Show / hide',onclick:()=>{L.visible=!L.visible;app.selection=new Set([...app.selection].filter(id=>app.layerOf(app.itemById(id).layer).visible));app.autosave();renderLayers();app.requestDraw();}},L.visible?'◉':'○'),
el('button.ic'+(L.locked?'.on':''),{title:'Lock',onclick:()=>{L.locked=!L.locked;app.autosave();renderLayers();}},L.locked?'🔒':'🔓')));
});
}
function costTable(items){
const cost=app.catalog.costOf(items),n=items.filter(i=>i.type==='structure').length;
const rows=Object.entries(cost).sort((a,b)=>b[1]-a[1]);
const box=el('div',el('div.muted',n+' structure'+(n===1?'':'s')));
if(!rows.length)box.append(el('div.muted','No build cost.'));
for(const[k,v]of rows){
const ic=app.catalog.resourceIcon(k);
box.append(el('div.costrow',ic?el('img.ricon',{src:ic,alt:''}):el('span.ricon'),el('span',app.catalog.resourceTitle(k)),el('b',v.toLocaleString())));
}
return box;
}
function renderStats(){
for(const b of right.querySelectorAll('.seg button'))b.classList.toggle('on',b.dataset.m===statsMode);
const items=statsMode==='selection'?app.selectedItems():statsMode==='layer'?app.project.items.filter(i=>i.layer===app.project.activeLayer):app.project.items;
statsBox.textContent='';statsBox.append(costTable(items));
}
const ML=[...(STATIC?[]:[['map',"Game map image"]]),['terrain','Terrain colour'],['hillshade','Hillshade'],['contours','Contour lines'],['blockers','Map objects (blockers)'],
['features','Bases, roads, fields, water'],['rdz','Rapid decay zone (150 m from the border)'],['gunRanges',"Gun and strategic ranges (planned AA guns, Storm Cannons, Intel Centers, Weather Stations, Rocket Sites + the map's AI guns)"],['labels','Place names']];
function renderMapLayers(){
mapBox.textContent='';
const files=app.hexData?app.hexData.files:new Set();
for(const[k,label]of ML){
const missing=(k==='map'&&(!files.has('map.png')||(app.hexData&&app.hexData.own)))||(k==='blockers'&&!files.has('blockers.json')&&!files.has('objects.json')&&!files.has('objects.bin'))||(k==='features'&&!files.has('features.json'))||
((k==='hillshade'||k==='contours')&&!files.has('height.png'));
mapBox.append(el('label.chk'+(missing?'.missing':''),{title:missing?'not in this hex\'s data yet':''},
el('input',{type:'checkbox',checked:app.mapLayers[k],onchange:e=>{app.mapLayers[k]=e.target.checked;app.saveSettings();app.requestDraw();}}),
label+(k==='terrain'&&!files.has('terrain.png')&&!files.has('ground.png')&&files.has('height.png')?' (by height)':'')+(missing?' - n/a':'')));
}
mapBox.append(el('label.rng','Contours every',el('select',{onchange:e=>{app.settings.contourInterval=+e.target.value;app.saveSettings();app.requestDraw();}},
[1,2,5,10].map(v=>el('option',{value:v,selected:app.settings.contourInterval===v},v+' m')))));
}
function endTurnSlider(it,def){
const chord=itemChord(def,it),b0=itemBend(def,it),[lo,hi]=bendRange(def,it);
const val=el('span.muted',b0.toFixed(1)+'°');
let pushed=false,lastEval=0;
const apply=v=>{
if(!pushed){app.history.push('Turn end');pushed=true;}
it.bend=Math.round(v*10)/10;it.chord=chord;
if(!it.bend&&!it.chord){delete it.bend;delete it.chord;}
delete it._poly;delete it._polyKey;
val.textContent=(+it.bend||0).toFixed(1)+'°';
const now=performance.now();
if(now-lastEval>100){lastEval=now;app.tools.evalGhosts([it],new Set([it.id]));}
app.requestDraw();
};
const range=el('input',{type:'range',min:Math.floor(lo*10)/10,max:Math.ceil(hi*10)/10,step:0.1,value:b0,
oninput:e=>apply(Math.max(lo,Math.min(hi,+e.target.value))),onchange:()=>{pushed=false;app.changed();}});
range.style.width='100%';
return el('div.endturn',el('label.rng','End turn ',val),range,
el('div.muted','allowed '+lo.toFixed(1)+'° to '+hi.toFixed(1)+'° (keeps both ends in place; right drag a node to turn it by hand)'));
}
function swapMenu(items){
const first=app.catalog.get(items[0].code),opts=app.catalog.swapOptions(first);
if(!opts.length)return null;
const label=items.length>1?'Change all '+items.length+' bunker pieces to':'Change to';
return el('label.rng.swap',label,el('select',{onchange:e=>{
const code=e.target.value;
if(!code)return;
app.history.push('Change piece');
for(const it of items){const d=app.catalog.get(it.code);if(d&&d._fortCell){it.code=code;delete it._poly;delete it._polyKey;delete it.len;}}
app.changed();app.emit('selection');
}},el('option',{value:''},'- pick a piece (tier '+(first.tier||'?')+') -'),opts.map(d=>el('option',{value:d.code},d.title||d.code))));
}
function renderInspector(){
insp.textContent='';
const sel=app.selectedItems();
if(!sel.length){
insp.append(el('div.muted','Nothing selected. Click a structure on the map, or drag one from the library.'));
const counts={valid:0,warning:0,invalid:0};
for(const s of app.statuses.values())counts[s.status]++;
if(app.statuses.size)insp.append(el('div.counts',['valid','warning','invalid'].map(k=>el('span.badge.'+k,counts[k]+' '+k))));
return;
}
if(sel.length>1){
insp.append(el('div',el('b',sel.length+' items selected')));
const bad=sel.filter(i=>(app.statuses.get(i.id)||{}).status==='invalid');
if(bad.length)insp.append(el('div.reason.invalid',bad.length+' invalid'));
const cells=sel.filter(i=>i.type==='structure'&&(app.catalog.get(i.code)||{})._fortCell);
if(cells.length)insp.append(swapMenu(cells));
return;
}
const it=sel[0];
if(it.type==='shape'){
insp.append(el('div',el('b',it.shape)),el('div',it.text!=null?'Text: '+it.text:''),
el('label.rng','Colour',el('input',{type:'color',value:it.color||'#ffd54a',onchange:e=>{app.history.push('Colour');it.color=e.target.value;app.changed();}})),
el('div.muted','Layer '+it.layer));
if(it.shape==='ruler'||it.shape==='line')insp.append(el('div','Length '+fmtM(Math.hypot(it.pts[1][0]-it.pts[0][0],it.pts[1][1]-it.pts[0][1]))));
return;
}
const def=app.catalog.get(it.code),r=app.statuses.get(it.id);
const T=app.hexData&&app.hexData.terrain;
insp.append(el('div.ititle',def&&app.catalog.iconUrl(def)?el('img',{src:app.catalog.iconUrl(def),alt:''}):null,el('div',el('b',def?def.title:it.code),el('div.muted',it.code+(def&&def.tier?' · tier '+def.tier:'')+' · layer '+it.layer))));
if(r){
insp.append(el('div.reason.'+r.status,el('b',r.status.toUpperCase()),' ',r.reason,
r.num?el('span.muted',' ['+(r.num<100?r.num+' ':'')+r.code+']'):null,r.detail?el('div.muted',r.detail):null));
const more=r.details.checks.filter(c=>c.reason!==r.reason||c.detail!==r.detail);
if(more.length)insp.append(el('ul.checks',more.map(c=>el('li.'+c.status,c.check+': '+c.reason+(c.detail?' - '+c.detail:'')))));
const m=r.details.metrics;
if(m&&m.samplesOk)insp.append(el('div.metrics',`ground ${(m.zMin/100).toFixed(1)}–${(m.zMax/100).toFixed(1)} m (Δ ${fmtM(m.zMax-m.zMin)}), max slope ${m.slopeMax.toFixed(1)}°`+
(m.waterFrac?`, water ${Math.round(m.waterFrac*100)}%`:'')+(m.roadFrac?`, road ${Math.round(m.roadFrac*100)}%`:'')+(r.details.onFoundation?', on a foundation':'')));
}
const num=(label,val,set,step=1)=>el('label.rng',label,el('input.num',{type:'number',step,value:val,onchange:e=>{app.history.push(label);set(+e.target.value);app.changed();}}));
insp.append(el('div.row3',num('x m',(it.x/100).toFixed(2),v=>it.x=v*100,0.1),num('y m',(it.y/100).toFixed(2),v=>it.y=v*100,0.1),
num('yaw°',it.yaw.toFixed(1),v=>it.yaw=v,1)));
const si=def&&isDrawnSpline(def)?splineInfo(def):null;
if(si)insp.append(el('div.row3',num('length m',(itemLen(def,it)/100).toFixed(2),v=>it.len=Math.max(0.1,v)*100,0.1),
el('div.muted','game: '+fmtM(si.min,1)+' - '+fmtM(si.max,1))));
if(si&&si.curved&&!connectorRules(def))insp.append(el('div.row3',num('bend°',(+it.bend||0).toFixed(1),v=>{it.bend=Math.max(-179,Math.min(179,v));delete it.chord;},5),
el('div.muted','drag the end from a trench socket to bend it; the inner side must stay >= '+fmtM(si.min,1))));
if(si&&si.curved)insp.append(endTurnSlider(it,def));
if(T){const z=T.height(it.x,it.y);if(isFinite(z))insp.append(el('div.muted','ground at centre '+(z/100).toFixed(2)+' m'));}
if(def&&def._fortCell){const m=swapMenu([it]);if(m)insp.append(m);}
if(def){
if(def.cost&&Object.keys(def.cost).length)insp.append(costTable([it]));
const ranges=def._ranges||[];
if(ranges.length)insp.append(el('div.muted','Ranges: '+ranges.map(([k,v])=>k+' '+fmtM(v,0)).join(', ')));
if(def.maxHealth)insp.append(el('div.muted','Health '+def.maxHealth.toLocaleString()+(def.buildTime?' · build '+def.buildTime+' s':'')));
if(def.upgradesTo&&def.upgradesTo.length)insp.append(el('div.upg','Upgrade to: ',def.upgradesTo.map(c=>{
const d=app.catalog.get(c);
return d?el('button.small',{onclick:()=>{app.history.push('Upgrade');it.code=c;app.changed();}},d.title):null;
})));
}
insp.append(el('label.rng','Note',el('input',{value:it.note||'',onchange:e=>{app.history.push('Note');it.note=e.target.value;app.changed();}})));
}
app.on('project',()=>{renderLayers();renderStats();syncHexBtn();});
app.on('items',()=>{renderLayers();renderStats();});
app.on('selection',()=>{renderInspector();if(statsMode==='selection')renderStats();});
app.on('hex',()=>{renderMapLayers();syncHexBtn();});
function syncHexBtn(){hexBtn.textContent=app.hexData?'⬢ '+(app.hexData.hex.title||app.hexData.name)+(app.hexData.source==='fallback'?' (fallback data)':''):'Pick a hex';}
renderLayers();renderStats();renderMapLayers();renderInspector();
const hub=$('hub');
let hubOpen=null;
function toggleHub(h){
hubOpen=hubOpen===h?null:h;
for(const b of hubBtns.children)b.classList.toggle('on',b.dataset.hub===hubOpen);
renderHub();
}
app.openHub=h=>{hubOpen=null;toggleHub(h);};
function renderHub(){
hub.hidden=!hubOpen;hub.textContent='';
if(!hubOpen)return;
hub.append(el('div.hubhead',el('h2',hubOpen),el('button.ic',{onclick:()=>toggleHub(hubOpen)},'✕')));
const body=el('div.hubbody');hub.append(body);
({Home:hubHome,Project:hubProject,Library:hubLibrary,Blueprints:hubBlueprints,Resources:hubResources,Controls:hubControls,Settings:hubSettings})[hubOpen](body);
}
for(const ev of['items','project','hex','catalog','blueprints'])app.on(ev,()=>{if(hubOpen&&hubOpen!=='Settings')renderHub();});
function hubHome(b){
const hd=app.hexData,info=app.info||{};
b.append(el('p','Plan bases on the game\'s real terrain. Drag structures from the library on the left; every placed structure is checked against the ground, map objects and your other structures: ',
el('span.badge.valid','valid'),' ',el('span.badge.warning','warning'),' ',el('span.badge.invalid','invalid'),'.'));
b.append(el('h3','Hex'),hd?el('div',el('b',hd.hex.title||hd.name),` - ${hd.source==='fallback'?'fallback data':'planner data'}; files: ${[...hd.files].join(', ')||'none'}`):el('div','No hex loaded.'),
el('button',{onclick:()=>A.pickHex.run()},'Pick another hex'));
if(STATIC)b.append(el('h3','Data'),el('div.muted','Terrain heights, map objects and structure sizes are measured from the game; the ground colours, icons and 3D models are our own drawings. '+
app.catalog.list.length+' structures.'),el('button',{onclick:()=>A.about.run()},'About'));
else b.append(el('h3','Data'),el('div.muted','Data folder: '+(info.data||'?')+(info.dataExists?'':' (not there yet - fallbacks in use)')),
el('div.muted','Structures: '+(app.catalog.placeholder?'placeholder list':app.catalog.list.length+' from structures.json')),
el('button',{onclick:()=>A.reload.run()},'Reload data'));
b.append(el('h3','Checks'),el('div.muted',`rules.js v${RULES_VERSION}: the game's own build-ghost checks in the game's order (border, spline slope / length / surface samples, obstruction, footprint boxes vs terrain, landscape sockets and pivot, road / town-stone surfaces, water, foundations, resource fields, same-structure spacing, pipes, power lines), with the game's texts. Orange = depends on the live war (base ownership, tech, server values) or the data is unsure. `,STATIC?null:el('a',{href:'selftest.html',target:'_blank'},'Self-test')));
}
function hubProject(b){
const p=app.project;
b.append(el('label.rng','Name',el('input',{value:p.name,onchange:e=>{p.name=e.target.value;app.autosave();}})),
el('div.muted',`Hex: ${p.hex||'-'} · ${p.items.length} items · modified ${new Date(p.modified).toLocaleString()}`),
el('div.btns',['new','open','save','saveLocal','exportPng','share'].map(id=>el('button',{onclick:()=>A[id].run()},A[id].label))));
b.append(el('h3','Saved in this browser'));
const saves=storage(SAVES_KEY)||{};
const names=Object.keys(saves).sort((x,y)=>(saves[y].modified||'').localeCompare(saves[x].modified||''));
if(!names.length)b.append(el('div.muted','None yet - File > Save in browser.'));
for(const n of names)b.append(el('div.listrow',el('span',n),el('span.muted',saves[n].hex||''),
el('button.small',{onclick:()=>app.openProject(saves[n]).then(()=>toast('Opened '+n))},'Open'),
el('button.small',{onclick:()=>{if(confirm('Delete the browser save "'+n+'"? This cannot be undone.')){delete saves[n];storage(SAVES_KEY,saves);renderHub();}}},'Delete')));
}
function hubLibrary(b){
const cat=app.catalog;
b.append(el('div.muted',`${cat.list.length} structures${cat.placeholder?' (placeholder list)':''}, build ${cat.json.build||'?'} (${cat.json.generated||'?'})`));
const sel=app.selectedItems().find(i=>i.type==='structure');
const def=sel?cat.get(sel.code):null;
if(def){
b.append(el('h3',def.title),el('pre.json',JSON.stringify(Object.fromEntries(Object.entries(def).filter(([k])=>!k.startsWith('_'))),null,1)));
}else b.append(el('div.muted','Select a structure to see all of its data here.'));
const byTab={};
for(const s of cat.list)byTab[s._tab]=(byTab[s._tab]||0)+1;
b.append(el('h3','By tab'),el('div',Object.entries(byTab).map(([k,v])=>el('div.costrow',el('span'),el('span',k),el('b',v)))));
}
function blueprints(){return storage(BP_KEY)||[];}
function hubBlueprints(b){
b.append(el('div.btns',el('button',{onclick:()=>A.bpSave.run()},'Save selection as blueprint'),el('button',{onclick:()=>A.bpImport.run()},'Import...'),el('button',{onclick:()=>A.bpExport.run()},'Export all...')));
const list=blueprints();
if(!list.length)b.append(el('div.muted','No blueprints yet. Select structures and choose Blueprint > Save selection as blueprint. Blueprints are reusable groups you can place in any plan.'));
for(const bp of list){
const cost=app.catalog.costOf(bp.items);
b.append(el('div.bp',el('div',el('b',bp.name),el('div.muted',bp.items.length+' items · '+Object.entries(cost).map(([k,v])=>v+' '+app.catalog.resourceTitle(k)).join(', '))),
el('button.small',{onclick:()=>app.tools.startGhost(bp.items,{label:'Place blueprint '+bp.name})},'Place'),
el('button.small',{onclick:()=>{const n=prompt('Rename blueprint',bp.name);if(n){bp.name=n;storage(BP_KEY,list);renderHub();}}},'Rename'),
el('button.small',{onclick:()=>{if(confirm('Delete the blueprint "'+bp.name+'"? This cannot be undone.')){storage(BP_KEY,list.filter(x=>x!==bp));renderHub();}}},'Delete')));
}
}
function hubResources(b){
b.append(el('h3','Whole plan'),costTable(app.project.items));
for(const L of app.project.layers){
const items=app.project.items.filter(i=>i.layer===L.id&&i.type==='structure');
if(items.length)b.append(el('h3',L.name),costTable(items));
}
}
function hubControls(b){
const rows=[['Drag from library / click a tile','place a structure (Shift+click: keep placing)'],['Left click','select (Shift / Ctrl: add)'],['Drag','move (Alt+drag: duplicate)'],
['Yellow handle','rotate freely (Shift: in steps)'],['Q / E (hold)','rotate smoothly (Shift: slower; Alt: one step)'],['Arrow keys','nudge 10 cm (Shift: 1 m)'],['Right click / Esc','cancel placing'],['Right drag on a piece','turn it, or the whole selection when it is selected (Shift: in steps)'],['Road / rail / pipe / wall ends','select it, then drag the yellow end (length, direction; rails, roads, pipes and trench connectors bend - Ctrl keeps it straight) or the blue start; right drag on either turns that end - rails and roads stop at the curve limits of the game'],['Inspector "Change to"','swap selected bunker pieces for another piece of the same tier'],['[  ]  \\','hide / show the left, right or both side panels'],
['Mouse wheel','zoom'],['Space+drag / middle drag','pan'],['1 ... 0','active layer'],['Ctrl+Z / Ctrl+Y','undo / redo'],['Ctrl+C / X / V / D','copy / cut / paste / duplicate'],
['Delete','delete'],['Ctrl+A','select all'],['Ctrl+S','save project file'],['Ctrl+B','save selection as blueprint'],['F','fit the hex'],
...TOOLS.map(t=>[t.key.toUpperCase(),t.title.replace(/ \(.*/,'')])];
b.append(el('table.keys',rows.map(([k,v])=>el('tr',el('td',el('kbd',k)),el('td',v)))));
const rows3d=[['M','2D / 3D view'],['Right drag','orbit (turn / tilt) - on a piece: turn it / the selection; a right click without dragging cancels placing'],['Middle drag / Space+drag','pan'],
['W A S D','pan'],['Mouse wheel','zoom toward the cursor'],['F','focus the selection (nothing selected: the whole hex)'],['O','top-down view on / off'],
['Left click / drag','the active tool, as in 2D (place, select, move, draw); box select follows the screen'],['Q / E, Del, Ctrl+Z','rotate, delete, undo - as in 2D']];
b.append(el('h3','3D view'),el('table.keys',rows3d.map(([k,v])=>el('tr',el('td',el('kbd',k)),el('td',v)))));
}
function hubSettings(b){
const S=app.settings;
const num=(key,label,step)=>el('label.rng',label,el('input.num',{type:'number',step,value:S[key],onchange:e=>{S[key]=+e.target.value;app.saveSettings();app.emit('settings');app.requestDraw();}}));
const bool=(key,label,after)=>el('label.chk',el('input',{type:'checkbox',checked:S[key],onchange:e=>{S[key]=e.target.checked;app.saveSettings();app.emit('settings');if(after)after();app.requestDraw();}}),label);
b.append(...[num('gridSize','Grid size (m)',0.5),num('rotateStep','Rotation step (°)',1),num('rotateSpeed','Rotation speed, Q / E held (°/s)',5),num('hillshadeOpacity','Hillshade strength',0.05),STATIC?null:num('mapOpacity','Map image opacity',0.05),
bool('validate','Placement validation',()=>app.changed(false)),bool('snapSockets','Snap pieces by sockets'),bool('snapGrid','Snap to the grid'),bool('showGrid','Show grid'),
bool('showAllRanges','Show every range circle'),STATIC?null:bool('showTopdown','Top-down renders'),bool('showNames','Names on structures'),
el('label.rng','Drawing colour',el('input',{type:'color',value:S.drawColor,onchange:e=>{S.drawColor=e.target.value;app.saveSettings();}})),
num('drawWidth','Drawing width (px)',1),
STATIC?null:el('h3','Assets'),
STATIC?null:el('label.rng','Assets',el('select',{disabled:!!(app.info&&app.info.ownOnly),onchange:e=>app.setAssets(e.target.value)},
el('option',{value:'game',selected:S.assets!=='own'},'Game assets (map image, renders, game icons)'),
el('option',{value:'own',selected:S.assets==='own'},'Own assets (no game files)'))),
app.info&&app.info.ownOnly&&!STATIC?el('div.muted','This server runs --own-only (shareable mode): only the own-assets data.'):null,
el('h3','3D view'),
num('drawDistance3d','Map objects up to (m)',100),num('treeDistance3d','Trees up to (m)',100),num('exaggeration3d','Height exaggeration (x)',0.25),
bool('trees3d','Trees'),
app.info&&app.info.ownOnly?null:bool('gameModels3d',"Game models (Game assets mode: the game's own meshes)"),
app.info&&app.info.ownOnly?null:bool('gameModelsSharp','Sharp game textures (1024 px; more memory)'),
el('button',{onclick:()=>{Object.assign(S,DEFAULT_SETTINGS);app.saveSettings();app.emit('settings');renderHub();app.changed(false);}},'Reset settings')].filter(Boolean));
}
const modal=$('modal');
function openPicked(name){
if(app.hexData&&app.hexData.name===name){modal.hidden=true;return;}
if(app.project.items.length&&!confirm('Open '+name+'? The current plan ('+app.project.items.length+' items) will be closed - save it first (File > Save) to keep it.'))return;
modal.hidden=true;app.openHex(name);
}
function hexPicker(){
const hexes=(app.index&&app.index.hexes)||[];
modal.textContent='';modal.hidden=false;
const cvs=el('canvas.worldmap',{width:760,height:560});
const list=el('div.hexlist');
const box=el('div.dialog',el('div.hubhead',el('h2','Pick a hex'),el('button.ic',{onclick:()=>{modal.hidden=true;}},'✕')),
el('div.muted',hexes.length?'Hexes with data are bright; click one to open it.'+(app.index.source==='fallback'?' (index from the fallback hex cache - planner data not extracted yet)':''):'No hex data found.'),
el('div.pickrow',cvs,list));
modal.append(box);
const grid=hexes.filter(h=>h.inGrid!==false&&h.q!=null);
const R=40,W=cvs.width,H=cvs.height,g=cvs.getContext('2d');
const pos=h=>[W/2+1.5*R*h.q,H/2+Math.sqrt(3)*R*(h.r+h.q/2)];
const shapes=[];
g.fillStyle='#0d0f12';g.fillRect(0,0,W,H);
for(const h of grid){
const[cx,cy]=pos(h),pts=[];
for(let k=0;k<6;k++)pts.push([cx+R*0.96*Math.cos(k*Math.PI/3),cy+R*0.96*Math.sin(k*Math.PI/3)]);
shapes.push({h,pts,cx,cy});
g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();
const cur=app.hexData&&app.hexData.name===h.name;
g.fillStyle=cur?'#8a6d2e':h.ready?'#3b4a3a':'#1c1f22';g.fill();g.strokeStyle=h.ready?'#c9b27c':'#333';g.lineWidth=1.5;g.stroke();
g.fillStyle=h.ready?'#eee':'#666';g.font='9px system-ui';g.textAlign='center';g.textBaseline='middle';
const words=(h.title||h.name).replace(/Hex$/,'').split(' ');
words.forEach((w,i)=>g.fillText(w,cx,cy+(i-(words.length-1)/2)*10));
}
cvs.onclick=e=>{
const r=cvs.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;
const hit=shapes.find(s=>Math.hypot(s.cx-x,s.cy-y)<R*0.85);
if(hit&&hit.h.ready!==false)openPicked(hit.h.name);
};
for(const h of hexes.filter(h=>h.ready!==false))list.append(el('button.hexitem',{onclick:()=>openPicked(h.name)},h.title||h.name,el('span.muted',h.inGrid===false?' (off-grid)':'')));
}
app.on('pickHex',hexPicker);
const load=$('loading');
app.on('loading',msg=>{load.hidden=!msg;load.textContent=msg||'';});
window.addEventListener('keydown',e=>{
if(e.target.closest&&e.target.closest('input, textarea, select'))return;
const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey;
if(e.code==='Space'&&!ctrl){app.tools.spaceDown=true;updateCursor();e.preventDefault();return;}
if(ctrl){
const map={z:e.shiftKey?'redo':'undo',y:'redo',c:'copy',x:'cut',v:'paste',d:'duplicate',a:'selectAll',s:'save',o:'open',b:'bpSave'};
if(map[k]){e.preventDefault();A[map[k]].run();}
return;
}
if(/^[0-9]$/.test(e.key)&&!e.altKey){app.project.activeLayer=(+e.key||10);renderLayers();renderStats();return;}
if(k==='escape'){if(app.tools.ghost)app.tools.cancelGhost();else if(app.tools.draft){app.tools.draft=null;app.requestDraw();}else if(app.tools.binoc){app.tools.binoc=null;app.requestDraw();}else app.setSelection([]);modal.hidden=true;return;}
if(k==='enter'&&app.tools.draft){app.tools.dblclick();return;}
if(k==='delete'||k==='backspace'){e.preventDefault();A.delete.run();return;}
if(k==='m'&&!e.altKey){A.tgView3d.run();return;}
if(e.key==='['&&!e.ctrlKey){A.tgLeftPanel.run();return;}
if(e.key===']'&&!e.ctrlKey){A.tgRightPanel.run();return;}
if(e.key==='\\'&&!e.ctrlKey){A.tgPanels.run();return;}
if(app.is3D){
if(k==='o'){A.topDown.run();return;}
if(k==='w'||k==='a'||k==='s'||k==='d'){app.view3d.panKey(k);return;}
}
if(k==='q'||k==='e'){e.preventDefault();if(e.altKey)app.tools.rotateBy(k==='q'?-app.settings.rotateStep:app.settings.rotateStep);else app.tools.holdRotate(k==='q'?-1:1,e.shiftKey);return;}
if(k==='f'){if(app.is3D)app.view3d.focusSelection();else A.fit.run();return;}
if(e.key.startsWith('Arrow')){
e.preventDefault();
const d=e.shiftKey?100:10;
app.tools.nudge(e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0,e.key==='ArrowUp'?-d:e.key==='ArrowDown'?d:0);
return;
}
const t=TOOLS.find(t=>t.key===k);
if(t)app.tools.setTool(t.id);
});
window.addEventListener('keyup',e=>{
if(e.code==='Space'){app.tools.spaceDown=false;updateCursor();}
const k=e.key.toLowerCase();
if(k==='q'||k==='e')app.tools.endHoldRotate();
});
window.addEventListener('blur',()=>app.tools.endHoldRotate());
window.addEventListener('beforeunload',()=>storage('hexplanner.autosave',app.serialize()));
app.on('view',()=>app.autosave());
}
function section(title,body){
const head=el('div.shead',{onclick:()=>{body.hidden=!body.hidden;head.classList.toggle('closed',body.hidden);}},el('span.caret'),title);
return el('div.section',head,body);
}
function footprintThumb(app,s){
const c=el('canvas.thumb',{width:56,height:56}),g=c.getContext('2d'),fp=s._fp,[x0,y0,x1,y1]=s._bb;
const k=46/Math.max(x1-x0,y1-y0,1);
g.translate(28-(x0+x1)/2*k,28-(y0+y1)/2*k);
g.beginPath();fp.forEach((p,i)=>i?g.lineTo(p[0]*k,p[1]*k):g.moveTo(p[0]*k,p[1]*k));g.closePath();
g.fillStyle=app.catalog.color(s);g.fill();g.strokeStyle='#ddd';g.lineWidth=1;g.stroke();
for(const so of s._sockets||[]){g.beginPath();g.arc(so.p[0]*k,so.p[1]*k,2,0,7);g.fillStyle='#7fd3ff';g.fill();}
return c;
}
function actions(app){
const cam=()=>app.renderer.cam,has=()=>app.selection.size>0;
const tgLayer=(k,label)=>({label,checked:()=>app.mapLayers[k],run:()=>{app.mapLayers[k]=!app.mapLayers[k];app.saveSettings();app.emit('hex');app.requestDraw();}});
const tgSet=(k,label,after)=>({label,checked:()=>app.settings[k],run:()=>{app.settings[k]=!app.settings[k];app.saveSettings();app.emit('settings');if(after)after();app.requestDraw();}});
const exportPng=async fitPlan=>{
if(app.is3D&&!fitPlan){
app.view3d.render();
const blob=await new Promise(res=>app.view3d.canvas.toBlob(res,'image/png'));
return download((app.project.name||'plan').replace(/[^\w-]+/g,'_')+'-3d.png',blob);
}
const R=app.renderer,saved={...R.cam};
if(fitPlan){
const pts=app.project.items.flatMap(i=>i.type==='structure'?R.itemPoly(i):i.pts);
if(!pts.length)return toast('The plan is empty.','warn');
const bb=aabb(pts),m=0.1*Math.max(bb[2]-bb[0],bb[3]-bb[1],2000);
R.cam.cx=(bb[0]+bb[2])/2;R.cam.cy=(bb[1]+bb[3])/2;
R.cam.scale=Math.min(R.cam.w/(bb[2]-bb[0]+2*m),R.cam.h/(bb[3]-bb[1]+2*m));
}
const sel=app.selection;app.selection=new Set();
R.draw();
const blob=await new Promise(res=>R.canvas.toBlob(res,'image/png'));
app.selection=sel;Object.assign(R.cam,saved);app.requestDraw();
download((app.project.name||'plan').replace(/[^\w-]+/g,'_')+'.png',blob);
};
const saveFile=()=>{
const p=app.serialize();
p.blueprints=storage(BP_KEY)||[];
download((p.name||'plan').replace(/[^\w-]+/g,'_')+'.hexplan.json',JSON.stringify(p,null,1));
};
return{
new:{label:'New plan',run:()=>{if(!app.project.items.length||confirm('Start a new plan? The current one stays in the autosave until you change the new one.'))app.newProject();}},
pickHex:{label:'Pick hex...',run:()=>app.emit('pickHex')},
open:{label:'Open project file...',key:'Ctrl+O',run:async()=>{
const f=await pickFile('.json,application/json');
if(!f)return;
try{
const p=JSON.parse(await f.text());
if(Array.isArray(p.blueprints)&&p.blueprints.length){const bps=storage(BP_KEY)||[];for(const b of p.blueprints)if(!bps.some(x=>x.id===b.id))bps.push(b);storage(BP_KEY,bps);}
await app.openProject(p);toast('Opened '+f.name);
}catch(e){toast('Not a plan file: '+e.message,'error');}
}},
save:{label:'Save project file',key:'Ctrl+S',run:saveFile},
saveLocal:{label:'Save in browser',run:()=>{
const n=prompt('Save in this browser as',app.project.name||'plan');
if(!n)return;
app.project.name=n;
const saves=storage(SAVES_KEY)||{};saves[n]=app.serialize();storage(SAVES_KEY,saves);toast('Saved "'+n+'" in this browser');
}},
exportPng:{label:'Export view as PNG',run:()=>exportPng(false)},
exportPlanPng:{label:'Export whole plan as PNG',run:()=>exportPng(true)},
share:{label:'Share as file',run:()=>{saveFile();toast('Send the .hexplan.json file; File > Open project file opens it (blueprints included).');}},
reload:{label:'Reload data',run:()=>app.reloadData().then(()=>toast('Data reloaded'))},
undo:{label:'Undo',key:'Ctrl+Z',enabled:()=>app.history.undoStack.length>0,run:()=>{const l=app.history.undo();if(l)toast('Undo: '+l);}},
redo:{label:'Redo',key:'Ctrl+Y',enabled:()=>app.history.redoStack.length>0,run:()=>{const l=app.history.redo();if(l)toast('Redo: '+l);}},
cut:{label:'Cut',key:'Ctrl+X',enabled:has,run:()=>app.copy(true)},
copy:{label:'Copy',key:'Ctrl+C',enabled:has,run:()=>app.copy(false)},
paste:{label:'Paste',key:'Ctrl+V',run:()=>app.paste()},
duplicate:{label:'Duplicate',key:'Ctrl+D',enabled:has,run:()=>app.duplicate()},
delete:{label:'Delete',key:'Del',enabled:has,run:()=>app.deleteSelection()},
rotL:{label:'Rotate left',key:'Q',run:()=>app.tools.rotateBy(-app.settings.rotateStep)},
rotR:{label:'Rotate right',key:'E',run:()=>app.tools.rotateBy(app.settings.rotateStep)},
rot90:{label:'Rotate 90°',run:()=>app.tools.rotateBy(90)},
selectAll:{label:'Select all',key:'Ctrl+A',run:()=>app.setSelection(app.visibleItems().filter(i=>!app.layerLocked(i.layer)).map(i=>i.id))},
selectLayer:{label:'Select active layer',run:()=>app.setSelection(app.project.items.filter(i=>i.layer===app.project.activeLayer).map(i=>i.id))},
selectNone:{label:'Select none',key:'Esc',run:()=>app.setSelection([])},
selectInvalid:{label:'Select invalid',run:()=>app.setSelection([...app.statuses].filter(([,r])=>r.status==='invalid').map(([id])=>id))},
moveToLayer:{label:'Move selection to active layer',enabled:has,run:()=>{app.history.push('Move to layer');for(const i of app.selectedItems())i.layer=app.project.activeLayer;app.changed();}},
zoomSel:{label:'Zoom to selection',enabled:has,run:()=>{
const R=app.renderer,pts=app.selectedItems().flatMap(i=>i.type==='structure'?R.itemPoly(i):i.pts),bb=aabb(pts);
R.cam.cx=(bb[0]+bb[2])/2;R.cam.cy=(bb[1]+bb[3])/2;R.cam.scale=Math.min(2,Math.min(R.cam.w/(bb[2]-bb[0]+4000),R.cam.h/(bb[3]-bb[1]+4000)));
app.requestDraw();app.emit('view');
}},
bpSave:{label:'Save selection as blueprint',key:'Ctrl+B',enabled:has,run:()=>{
const items=app.selectedItems();
if(!items.length)return toast('Select something first.','warn');
const name=prompt('Blueprint name','Blueprint '+((storage(BP_KEY)||[]).length+1));
if(!name)return;
const list=storage(BP_KEY)||[];
list.push({id:newId('bp'),name,items:app.relativeItems(items),created:new Date().toISOString()});
storage(BP_KEY,list);app.emit('blueprints');toast('Blueprint "'+name+'" saved');app.openHub('Blueprints');
}},
bpPanel:{label:'Blueprints panel',run:()=>app.openHub('Blueprints')},
bpImport:{label:'Import blueprints...',run:async()=>{
const f=await pickFile('.json');if(!f)return;
try{
const j=JSON.parse(await f.text()),incoming=Array.isArray(j)?j:j.blueprints||[];
const list=storage(BP_KEY)||[];
for(const b of incoming)if(b&&b.items)list.push(Object.assign({},b,{id:newId('bp')}));
storage(BP_KEY,list);app.emit('blueprints');toast(incoming.length+' blueprint(s) imported');
}catch(e){toast('Not a blueprint file: '+e.message,'error');}
}},
bpExport:{label:'Export blueprints...',run:()=>download('blueprints.hexplan.json',JSON.stringify({app:'hex-planner',blueprints:storage(BP_KEY)||[]},null,1))},
fit:{label:'Fit the hex',key:'F',run:()=>{if(app.is3D)app.view3d.fitHex();else cam().fitHex();app.requestDraw();app.emit('view');}},
zoomIn:{label:'Zoom in',run:()=>{if(app.is3D)app.view3d.cam.dist=Math.max(8,app.view3d.cam.dist/1.5);else cam().zoomAt(cam().w/2,cam().h/2,1.5);app.requestDraw();app.emit('view');}},
zoomOut:{label:'Zoom out',run:()=>{if(app.is3D)app.view3d.cam.dist=Math.min(6000,app.view3d.cam.dist*1.5);else cam().zoomAt(cam().w/2,cam().h/2,1/1.5);app.requestDraw();app.emit('view');}},
tgLeftPanel:{label:'Structures panel (left)',key:'[',checked:()=>!document.body.classList.contains('hide-left'),run:()=>app.setPanels(!document.body.classList.contains('hide-left'),null)},
tgRightPanel:{label:'Properties panel (right)',key:']',checked:()=>!document.body.classList.contains('hide-right'),run:()=>app.setPanels(null,!document.body.classList.contains('hide-right'))},
tgPanels:{label:'Hide / show both panels',key:'\\',run:()=>{const any=!document.body.classList.contains('hide-left')||!document.body.classList.contains('hide-right');app.setPanels(any,any);}},
tgView3d:{label:'3D view',key:'M',checked:()=>app.viewMode==='3d',run:()=>app.setViewMode(app.viewMode==='3d'?'2d':'3d')},
topDown:{label:'Top-down (3D)',key:'O',enabled:()=>app.is3D,run:()=>{if(app.is3D)app.view3d.topDown();}},
assetsGame:{label:'Assets: Game',checked:()=>app.settings.assets!=='own',enabled:()=>!(app.info&&app.info.ownOnly),run:()=>{if(app.settings.assets==='own')app.setAssets('game');}},
assetsOwn:{label:'Assets: Own (no game files)',checked:()=>app.settings.assets==='own',run:()=>{if(app.settings.assets!=='own')app.setAssets('own');}},
tgMap:tgLayer('map','Game map image'),tgTerrain:tgLayer('terrain','Terrain colour'),tgHillshade:tgLayer('hillshade','Hillshade'),
tgContours:tgLayer('contours','Contour lines'),tgBlockers:tgLayer('blockers','Map objects'),tgFeatures:tgLayer('features','Bases, roads, fields'),
tgLabels:tgLayer('labels','Place names'),
tgGrid:tgSet('showGrid','Grid'),tgRanges:tgSet('showAllRanges','All range circles'),tgValidate:tgSet('validate','Placement validation',()=>app.changed(false)),
tgTopdown:tgSet('showTopdown','Top-down renders'),
controls:{label:'Controls',run:()=>app.openHub('Controls')},
bugReport:{label:'Report a bug...',enabled:()=>!!contactUrl(app),run:()=>{const u=bugReportUrl(app);if(u)window.open(u,'_blank','noopener,noreferrer');}},
about:{label:'About Hex Planner',run:()=>STATIC?aboutDialog(app):alert('Hex Planner - a private base planner on Foxhole\'s real terrain, with placement checks.')},
};
}
function contactUrl(app){
const c=app.info&&app.info.contact;
return typeof c==='string'&&/^(https:\/\/|mailto:)/.test(c)?c:null;
}
function bugReportUrl(app){
const c=contactUrl(app);
if(!c||!/^https:\/\/github\.com\/[^/]+\/[^/]+\/issues\/?$/.test(c))return c;
const hd=app.hexData,m=v=>(v/100).toFixed(1);
let x=0,y=0;
if(app.is3D&&app.view3d){x=app.view3d.cam.target.x*100;y=app.view3d.cam.target.z*100;}
else if(app.renderer){x=app.renderer.cam.cx;y=app.renderer.cam.cy;}
const sel=[...app.selection].map(id=>app.itemById(id)).filter(i=>i&&i.code).slice(0,6);
const pieces=sel.map(it=>{
const def=app.catalog.get(it.code),r=app.statuses.get(it.id);
return'- '+(def?def.title:it.code)+' ('+it.code+') at x '+m(it.x)+' m, y '+m(it.y)+' m, yaw '+Math.round(it.yaw)+'° - planner: '+
(r?r.status+(r.reason?', '+r.reason:'')+(r.code?' ['+r.code+']':''):'not checked');
}).join('\n');
const q=new URLSearchParams({template:'bug_report.yml',title:'[Bug] '+(hd?(hd.hex.title||hd.name):'')+': ',
hex:hd?(hd.hex.title||hd.name)+' ('+hd.name+')':'',location:'x '+m(x)+' m, y '+m(y)+' m (view centre, '+(app.is3D?'3D':'2D')+')',
pieces:pieces||'(nothing selected)'});
return c.replace(/\/?$/,'/new?')+q.toString();
}
function aboutDialog(app){
const modal=document.getElementById('modal'),info=app.info||{};
modal.textContent='';modal.hidden=false;
const close=()=>{modal.hidden=true;modal.onclick=null;};
const contact=contactUrl(app);
modal.append(el('div.dialog.about',el('div.hubhead',el('h2','About Hex Planner'),el('button.ic',{onclick:close},'✕')),
el('p','A fan-made base planner for Foxhole: plan bunkers, trenches and facilities on the real terrain of every hex, with the game\'s placement checks.'),
el('p','Not affiliated with or endorsed by Siege Camp. Foxhole is a trademark of Siege Camp.'),
el('p','Terrain heights, map objects, structure sizes and placement rules are measured from the game. The ground colours, icons and 3D models are our own drawings - no game files are included.'),
el('p.muted','Plans are saved in your browser only (and in files you save yourself); nothing is sent anywhere.'),
el('p.muted','3D view: three.js (MIT licence, see vendor/three/LICENSE).'),
contact?el('p','Found a wrong check or a problem? ',el('a',{href:bugReportUrl(app)||contact,target:'_blank',rel:'noopener noreferrer'},'Report a bug'),
' (select the pieces first - their details are filled in for you).'):null));
modal.onclick=e=>{if(e.target===modal)close();};
}
export{PLACEMENT_STATUS,STATUS_COLORS,LAYER_COUNT};
