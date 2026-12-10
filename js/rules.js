import{placePoly,aabb,polysOverlap,samplePoly,isConvex,pointInPoly,centroid,distPointSeg,inset,circlePoly}from'./geom.js';
import{fmtM,DEG}from'./util.js';
export const RULES_VERSION=7;
export const STATUS={VALID:'valid',WARNING:'warning',INVALID:'invalid'};
export const GAME={
OK_STATUSES:[0,2,9,13,61],
HEX_SIZE:110000,
HEX_STRETCH_X:0.99272728,
HEX_STRETCH_Y:0.99199271,
NEAR_FACTOR:1.1547005,
BORDER_NEAR_CM:6000,
BORDER_HARD_CM:1750,
RDZ_CM:15000,
BORDER_OUT_SCALE:0.998425,
BORDER_RULE2_SIZE:109827,
SPLINE_BORDER_SIZE:110550,
WATER_GHOST_LIFT_CM:80,
MAX_BUILD_OVERLAP_DEPTH:50,
WATER_TOO_CLOSE_CM:30,
BOX_SLAB_HALF_HEIGHT:64,
ENEMY_TOWN_HALL_CM:3200,
FRIENDLY_TOWN_HALL_CM:2500,
OVERHEAD_TRACE_CM:25,
DRAGONS_TEETH_MIN_DIST_TO_BORDER:0,
BRIDGE_TOO_CLOSE_CM:1500,
ROAD_CLEARANCE_CM:450,
HOLE_SWEEP_UP_CM:500,
LANDSCAPE_SWEEP_TOLERANCE:3,
MIN_LENGTH_EPS_CM:0.3,
LINEAR_ATTACHMENT_TOLERANCE:10,
PIVOT_TOLERANCE_CM:5,
SIGNPOST_CM:800,
RESOURCE_FIELD_CM:2000,
MAX_FACILITY_MINES_PER_FIELD:3,
SNAPPED_FOOTPRINT_SCALE:0.75,
FOUNDATION_MAX_HIT_HEIGHT:150,
FOUNDATION_HITS_THRESHOLD:0.25,
PIPE_TRACE_UP_CM:200,PIPE_TRACE_DOWN_CM:1000,
PIPE_MAX_GROUND_GAP_CM:100,
PIPE_STEP_CM:50,
PIPE_MAX_WATER_SAMPLES:4,
PIPE_WATER_LIFT_CM:80,
POWERLINE_TARGET_CLEAR_CM:100,
SPLINE_SLOPE_MARGIN_RAD:0.009,
SPLINE_WATER_ABOVE_CM:140,
STRUCT_DEFAULTS:{bIsBuiltOnLandscape:true,bIgnoreBuiltRoads:false,bCanOverlapSpawnPoint:true,bCanBeBuiltIndoors:false,
ConnectorMinLength:0,ConnectorMaxLength:800,ConnectorMinWidth:130,LinearAttachmentTolerance:10,
MaxBuildOverlapDepth:0,MinDistanceToSameStructure:0,MapBoundaryBuildRule:0},
NATIVE_DEFAULTS:{FortConnector:{bIsConnector:true,bIsManualConnector:true,ConnectorMinLength:200,ConnectorMinWidth:180,
bConnectorCanSnapUnderRoads:true}},
SOCKET_DEFAULTS:{bDoLandscapeChecks:true,MaxHeightAboveLandscape:100,MaxDepthBelowLandscape:20},
SOCKET_LANDSCAPE_NUDGE:50,
CONNECTOR_DEFAULTS:{SurfaceSampleResolution:100,SurfaceSampleExtension:0,BuildFootprintShapeType:'Capsule',
MinRadius:100,MaxRadius:100},
FOOTPRINT_INFO_DEFAULTS:{bCheckForLandscape:false,bCheckForObstructions:true},
};
export const DEFAULTS={
OVERLAP_TOLERANCE_CM:5,
ROCK_SURFACE_TOLERANCE_CM:10,
SOCKET_JOIN_CM:30,
LARGE_BLOCKER_M2:2000,
ROAD_LIFT_CM:10,
SAMPLE_STEP_CM:100,
DEFAULT_FOOTPRINT_CM:200,
SPLINE_PIECE_CM:200,
FALLBACK_SHAPE_MIN_Z_CM:-50,
WATER_DATA_TOLERANCE_CM:5,
POWER_LINK_CM:300,
team:null,
};
export const PLACEMENT_STATUS=[
['Valid',''],['Invalid','Invalid placement'],['ValidFarFromOutpost',''],['IsObstructed','Area obstructed'],
['BadFoundation','Bad foundation'],['TooFarFromBuilder','Too far'],['TooCloseToEnemyTownHall','Too close to enemy base'],
['TooFarFromFriendlyTownHall','Must be built near a friendly Base'],['LimitReached','Outpost limit reached'],
['NotEnoughResources','Not enough resources'],['TooCloseToBorder','Too close to border: Building prohibited'],
['TooFarFromBorder','Must be built near a border'],['OutsideOfBorder','Placement is out of bounds'],
['ValidNotTunnelConnected',''],['SurfaceNotSuitable','Surface not suitable'],['TooCloseToResourceField','Too close to resource field'],
['TooFarToDeploy','Too far to deploy'],['RequiresAttachment','Must be attached'],['TooSteep','Slope is too steep to build'],
['TooFarFromLandscape','Terrain unsuitable for structure'],['JoiningEnemyStructure',"Can't build on to an enemy structure"],
['TooCloseToBridge','Too close to bridge'],['ConnectorNotConnected','Must be placed between two Trench/Bunkers'],
['SignPostTooClose','Too close to nearby Signpost'],['SignPostRestricted','You are restricted from creating Signposts'],
['ConnectorConfigurationInvalid','Invalid structure shape'],['ConnectorTooLong','Structure is too long'],
['ConnectorTooShort','Structure is too short'],['IsFloating','Too high above ground'],
['RequiresLinearAttachment','Requires linear attachment'],['InUse',"Someone's currently using that"],
['TooCloseToFieldBridge','Too close to another Field Bridge'],['ExtensionIsObstructed','Structure end point is invalid'],
['ObstructsRoad','Obstructing Road'],['SplineTooSteep','Slope is too steep to build'],
['TooManySameStructure','Too many similar structures nearby'],['TooFarFromResourceField','Too far from required Resource Field'],
['TooManyNearResourceField',"Can't build any more at this Resource Field"],['PathSocketTooClose','Too close to another connection point'],
['PathSocketTooCloseToEnd','Too close to the end of the track'],['PathSocketTooSteep','Connection point must be on a flat section'],
['TooFarFromWater','Must be built on water'],['TooFarFromFoundation','Must be built on foundation'],
['ConnectorRadiusInvalid','Corner radius is invalid'],['JoiningBurningStructure','Must not be connected to burning structure'],
['StructureUnderLandscape','Structure is obstructed by terrain'],['MustBeBuiltOnRailwayTrack','Must be built on a railway track'],
['PathSocketTooCloseToBorder',"Branches can't be built near to the border"],['TrackStartEndObstructsRoad','Tracks cannot start / end on a road'],
['TrackCrossingRoadNotLevel','Tracks crossing roads must be level with the ground'],['TooCloseToWater','Too close to water'],
['FoundationTooCloseToWater','Foundation near or on water must be attached to fully stable Foundation.'],
['SurfaceSamplesTooHigh','Too high above ground'],['TooCloseToSameStructure','Too close to structure of the same type'],
['SurfaceSamplesAboveWater',"Structure can't be built above water"],['SplineExtendsTooFarThroughBorder','Too far across the border'],
['TooCloseToEnemyTrack','Too close to enemy track'],['MustConnectToPowerStructure','Must connect to Power Structure'],
['MustConnectToPowerPole','Must connect to Power Pole'],['NoConnectionAvailable','No connection points available'],
['AlreadyConnected','Already connected'],['ValidNotConnected',''],['PathSocketTooElevated','Connection point is too high above the ground'],
['TrackCrossingTrackNotLevel','Tracks crossing other tracks must be level with the ground'],['TooCloseToEnemyVehicle','Too close to enemy vehicle'],
['MustEquipBuildTool','Must equip build tool'],['ItemSlotsMustBeEmpty','Ammo slot must be empty'],
['CantPlaceFromHere',"Can't place that from here"],['CantPlaceWhenBusy',"Can't place that when busy"],
['CantConnectEnemyStructure',"Can't connect to enemy structure"],['IsObstructedByPuddle','Build site is blocked by a puddle'],
['SnappedSplineIntersects','Area obstructed'],['IsObstructedBySpawnPoint','Too close to spawn point'],
['TooCloseToSurface','Too close to the surface'],['TooFarBelowSurface','Too far below the surface'],
['IsObstructedByHiddenVehicle','Area obstructed'],['InternalError','Internal error'],
['MustBePlacedWithinTown','Must be placed on town stone and not entirely on roads'],
['ExtendedTooFarFromTown','Track extends too far from town stone'],['Unknown','Unknown'],
];
export const PLANNER_STATUS={
100:['NoTerrainData','No terrain data here - ground checks skipped'],
101:['FootprintUnknown','Footprint unknown - checked as a small square'],
102:['OnLargeMesh','On / against a large rock or cliff mesh - its real surface is not in the data'],
103:['TechRequired','Technology not unlocked yet'],
104:['RuleError','Planner check failed'],
105:['RapidDecayZone','Near border: will rapidly decay (not preventable)'],
};
export const LIVE_NOTE='depends on the live war';
export const statusName=n=>(PLACEMENT_STATUS[n]||PLANNER_STATUS[n]||['Unknown'])[0];
export const statusText=n=>(PLACEMENT_STATUS[n]||PLANNER_STATUS[n]||['',''])[1];
const enumName=v=>typeof v==='string'?v.split('::').pop():v;
const num=(v,d)=>(typeof v==='number'&&isFinite(v)?v:d);
export function prop(def,name){
const p=(def&&def.placement)||{};
if(p[name]!==undefined&&p[name]!==null)return p[name];
const sp=def&&def.spline&&def.spline.props;
if(sp&&sp[name]!==undefined&&sp[name]!==null)return sp[name];
const nat=def&&GAME.NATIVE_DEFAULTS[def.native];
if(nat&&nat[name]!==undefined)return nat[name];
return GAME.STRUCT_DEFAULTS[name];
}
const flag=(def,name)=>!!prop(def,name);
const FOUNDATION_NATIVES=new Set(['FacilityRefinery','AssemblyStation','PowerPlant','PipelineSilo','ResourceTransferStation','LiquidTransferStation','PowerPole']);
const onFoundationOK=def=>flag(def,'bIsBuiltOnFoundation')||(!!def&&FOUNDATION_NATIVES.has(def.native)&&((def.placement||{}).bIsBuiltOnFoundation!==false));
const MAP_RULE={NotBuildableNearBorder:0,OnlyBuildableNearBorder:1,OptionallyBuildableNearBorder:2};
const FIELD_KIND={SalvageField:'salvage',ComponentsField:'components',SulfurField:'sulfur',CoalField:'coal',OilField:'oil'};
const RAIL_LOCATIONS=new Set(['RailTrackLarge','RailTrackSmall','RailTrackCrane']);
export function isFoundation(def){return!!def&&(def.native==='Foundation'||/^Foundation\d/.test(def.code||''));}
export function isFort(def){return!!def&&(/^Fort/.test(def.native||'')||/^(Fort|Trench)/.test(def.profile||''));}
const isDeployed=def=>/^Deployed/.test((def&&def.native)||'');
const isPowerStructure=def=>!!def&&def.native!=='PowerLine'&&(/^Power(Pole|Plant)$/.test(def.native)||
(def.sockets||[]).some(s=>/PowerSocket/.test(s.name||'')));
const isBridgeBlocker=b=>b.kind==='structure'&&/Bridge|Drawbridge/i.test((b.actor||'')+' '+(b.asset||''));
const BENDABLE_NATIVES=new Set(['RailwayTrack','CraneRailwayTrack','BuiltRoad','Pipeline']);
export function splineInfo(def){
if(!def)return null;
if(def._splineInfo!==undefined)return def._splineInfo;
let info=null;
const sp=def.spline;
if(sp&&((sp.connectors||[]).length||(sp.props||{}).ConnectorMaxLength!=null)){
const seg=(def.collision||[]).find(c=>c.role==='splineFootprint'&&c.a&&c.b);
const min=num(prop(def,'ConnectorMinLength'),0),max=num(prop(def,'ConnectorMaxLength'),800);
const connectors=(sp.connectors||[]).map(c=>({name:c.name,props:Object.assign({},GAME.CONNECTOR_DEFAULTS,c.props||{})}));
const trench=def.native==='FortConnector',curved=trench||BENDABLE_NATIVES.has(def.native);
const auto=!curved&&flag(def,'bIsConnector')&&!flag(def,'bIsManualConnector');
let s0=0,L=seg?Math.hypot(seg.b[0]-seg.a[0],seg.b[1]-seg.a[1]):0,side=0;
if(auto||trench){
const xs=(def.sockets||[]).filter(s=>s.p&&(s.tags||[]).length).map(s=>s.p[0]);
if(xs.length>=2){s0=Math.min(...xs);L=Math.max(...xs)-s0;}
else if(trench&&seg){s0=Math.min(seg.a[0],seg.b[0]);L=Math.abs(seg.b[0]-seg.a[0]);}
}
if(trench)side=Math.max(0,...(def.collision||[]).filter(c=>c.role==='splineFootprint'&&c.a&&c.b&&Math.abs(c.a[1]-c.b[1])<1).map(c=>Math.abs(c.a[1])));
if(!(L>1))L=Math.max(0,...(def.sockets||[]).map(s=>(s.p?s.p[0]:0)));
if(!(L>1))L=Math.max(min,300);
const defLen=auto?L:Math.min(Math.max(L,min),max);
info={refLen:L,defLen,s0,min,max,connectors,auto,fixed:auto,manual:!auto,curved,side,radius:seg?seg.radius||0:0};
}
def._splineInfo=info;
return info;
}
export const itemLen=(def,t)=>{const si=splineInfo(def);return si?(!si.fixed&&t&&t.len>0?t.len:si.defLen):0;};
export const isDrawnSpline=def=>{const si=splineInfo(def);return!!si&&!si.fixed;};
export const isBent=t=>!!t&&(!!+t.bend||!!+t.chord);
export const itemBend=(def,t)=>{const si=splineInfo(def);return si&&si.curved&&t&&t.bend?+t.bend:0;};
export const itemChord=(def,t)=>{const b=itemBend(def,t);return t&&t.chord!=null&&isFinite(t.chord)?+t.chord:b/2;};
export function connectorRules(def){
const si=splineInfo(def);
if(!si||!si.curved||def.native==='FortConnector')return null;
const c=(si.connectors[0]||{}).props||{},mode=String(c.PathMode||'');
if(!/Biarc|::Arc$/.test(mode))return null;
return{mode:/Biarc/.test(mode)?'biarc':'arc',minRadius:num(c.MinRadius,0),maxArc:num(c.MaxArcAngle,0),buffer:Math.max(0,num(c.MinBuffer,0))};
}
const BIARC_MEMO=new Map();
export function biarcPath(s0,E,b,buffer,maxArc=0){
const mk=s0+'|'+E[0]+'|'+E[1]+'|'+b+'|'+buffer+'|'+maxArc;
const hit=BIARC_MEMO.get(mk);
if(hit!==undefined)return hit;
const t1=[Math.cos(b),Math.sin(b)];
const A=[s0+buffer,0],B=[E[0]-buffer*t1[0],E[1]-buffer*t1[1]];
const v=[B[0]-A[0],B[1]-A[1]],vv=v[0]*v[0]+v[1]*v[1],c=t1[0];
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};
const arc=(P,h0,Q)=>{
const cx=Q[0]-P[0],cy=Q[1]-P[1],ch=Math.hypot(cx,cy),phi=wrap(Math.atan2(cy,cx)-h0);
const len=Math.abs(phi)<1e-7?ch:ch*phi/Math.sin(phi);
return{kind:'arc',P,h0,len,k:len>1e-9?2*phi/len:0,sweep:2*phi,r:Math.abs(phi)<1e-7?Infinity:ch/(2*Math.abs(Math.sin(phi)))};
};
const member=k=>{
const u=[1+k*t1[0],k*t1[1]],vu=v[0]*u[0]+v[1]*u[1],qa=2*k*(c-1);
let d1;
if(Math.abs(qa)<1e-9){if(vu<=1e-9)return null;d1=vv/(2*vu);}
else{const disc=vu*vu-qa*vv;if(disc<0)return null;d1=(vu-Math.sqrt(disc))/qa;if(!(d1>0))d1=(vu+Math.sqrt(disc))/qa;}
if(!(d1>0)||!isFinite(d1))return null;
const d2=k*d1,S=[A[0]+d1,A[1]],T=[B[0]-d2*t1[0],B[1]-d2*t1[1]];
const J=[(d2*S[0]+d1*T[0])/(d1+d2),(d2*S[1]+d1*T[1])/(d1+d2)];
const a1=arc(A,0,J),a2=arc(J,a1.sweep,B);
if(Math.abs(wrap(a1.sweep+a2.sweep-b))>1e-3)return null;
const minR=Math.min(Math.abs(a1.sweep)<1e-4?Infinity:a1.r,Math.abs(a2.sweep)<1e-4?Infinity:a2.r);
const over=maxArc>0?Math.max(0,Math.abs(a1.sweep)/DEG-maxArc,Math.abs(a2.sweep)/DEG-maxArc):0;
return{a1,a2,score:over>0?-over:Math.min(minR,1e9)};
};
let best=null,bestL=0;
for(let i=-16;i<=16;i++){const L=i/16*Math.log(16),m=member(Math.exp(L));if(m&&(!best||m.score>best.score+1e-6)){best=m;bestL=L;}}
if(best){
let lo=bestL-Math.log(16)/16,hi=bestL+Math.log(16)/16;
const f=L=>{const m=member(Math.exp(L));return m?m.score:-Infinity;};
for(let i=0;i<24;i++){const m1=lo+(hi-lo)*0.382,m2=lo+(hi-lo)*0.618;if(f(m1)<f(m2))lo=m1;else hi=m2;}
const m=member(Math.exp((lo+hi)/2));
if(m&&m.score>=best.score-1e-6)best=m;
}
let res=null;
if(best){
const{a1,a2}=best;
const segs=[{kind:'arc',P:[s0,0],h0:0,len:buffer,k:0,sweep:0,r:Infinity},a1,a2,{kind:'arc',P:B,h0:b,len:buffer,k:0,sweep:0,r:Infinity}];
res={segs,total:segs.reduce((q,g)=>q+g.len,0),arcs:[a1,a2].map(a=>({r:a.r,sweep:a.sweep/DEG})),ok:true};
}
if(BIARC_MEMO.size>4000)BIARC_MEMO.clear();
BIARC_MEMO.set(mk,res);
return res;
}
function segAt(segs,s){
for(let i=0;i<segs.length;i++){
const g=segs[i];
if(s<=g.len||i===segs.length-1){
const q=Math.max(0,Math.min(g.len,s)),h=g.h0+g.k*q;
if(Math.abs(g.k)<1e-9)return[g.P[0]+q*Math.cos(g.h0),g.P[1]+q*Math.sin(g.h0),g.h0];
return[g.P[0]+(Math.sin(h)-Math.sin(g.h0))/g.k,g.P[1]-(Math.cos(h)-Math.cos(g.h0))/g.k,h];
}
s-=g.len;
}
return[0,0,0];
}
export function bendProblem(def,t){
const R=connectorRules(def);
if(!R||!isBent(t))return null;
const L=itemLen(def,t),b=itemBend(def,t)*DEG,ch=itemChord(def,t)*DEG,s0=splineInfo(def).s0;
const E=[s0+L*Math.cos(ch),L*Math.sin(ch)];
const ba=biarcPath(s0,E,b,R.buffer,R.maxArc);
if(!ba||!ba.ok)return{status:'ConnectorConfigurationInvalid',text:'no curve fits these ends'};
for(const a of ba.arcs){
if(Math.abs(a.sweep)<0.05)continue;
if(R.minRadius>0&&a.r<R.minRadius-0.5)return{status:'ConnectorRadiusInvalid',text:'curve radius '+fmtM(a.r,1)+' (min '+fmtM(R.minRadius,1)+')'};
if(R.maxArc>0&&Math.abs(a.sweep)>R.maxArc+0.05)return{status:'ConnectorRadiusInvalid',text:'a curve turns '+Math.round(Math.abs(a.sweep))+'\u00b0 (max '+R.maxArc+'\u00b0)'};
}
return null;
}
export function bendRange(def,t){
const chord=itemChord(def,t),b0=itemBend(def,t);
const ok=b=>Math.abs(b)<=179&&!bendProblem(def,Object.assign({},t,{bend:b,chord}));
const edge=dir=>{
let good=b0,bad=null;
for(let b=b0+dir*3;Math.abs(b)<=179;b+=dir*3){if(ok(b))good=b;else{bad=b;break;}}
if(bad==null)return dir>0?Math.max(good,Math.min(179,179)):Math.min(good,-179);
for(let k=0;k<10;k++){const m=(good+bad)/2;if(ok(m))good=m;else bad=m;}
return good;
};
return[edge(-1),edge(1)];
}
export function connectorPath(def,t){
const si=splineInfo(def);
if(!si||!si.curved)return null;
const L=itemLen(def,t),b=itemBend(def,t)*DEG,ch=itemChord(def,t)*DEG,s0=si.s0;
const E=[s0+L*Math.cos(ch),L*Math.sin(ch)],k=L;
const R=connectorRules(def),ba=R&&isBent(t)?biarcPath(s0,E,b,R.buffer,R.maxArc):null;
if(ba&&ba.ok)return pathFrom(si,L,b,ch,s0,E,u=>segAt(ba.segs,u*ba.total).slice(0,2),u=>segAt(ba.segs,u*ba.total)[2],ba);
const P=u=>{
const u2=u*u,u3=u2*u,h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
return[h00*s0+h10*k+h01*E[0]+h11*k*Math.cos(b),h10*0+h01*E[1]+h11*k*Math.sin(b)];
};
const H=u=>{
const u2=u*u,d00=6*u2-6*u,d10=3*u2-4*u+1,d01=-6*u2+6*u,d11=3*u2-2*u;
const dx=d00*s0+d10*k+d01*E[0]+d11*k*Math.cos(b),dy=d01*E[1]+d11*k*Math.sin(b);
return Math.atan2(dy,dx);
};
return pathFrom(si,L,b,ch,s0,E,P,H,null);
}
function pathFrom(si,L,b,ch,s0,E,P,H,biarc){
const mapSpan=span=>([x,y])=>{
if(x<=s0)return[x,y];
if(x>=s0+span){const dx=x-s0-span;return[E[0]+dx*Math.cos(b)-y*Math.sin(b),E[1]+dx*Math.sin(b)+y*Math.cos(b)];}
const u=(x-s0)/span,[px,py]=P(u),h=H(u);
return[px-y*Math.sin(h),py+y*Math.cos(h)];
};
const headingSpan=span=>x=>x<=s0?0:x>=s0+span?b:H((x-s0)/span);
const map=mapSpan(si.refLen);
return{L,bend:b/DEG,chord:ch/DEG,start:[s0,0],end:E,point:P,heading:H,map,mapSpan,headingSpan,biarc,
pose:(p,yaw)=>{const q=map(p);const h=p[0]<=s0?0:p[0]>=s0+si.refLen?b:H((p[0]-s0)/si.refLen);return{p:q,yaw:(yaw||0)+h/DEG};}};
}
export function footprintOf(def,t){
let fp;
if(def&&Array.isArray(def.footprint)&&def.footprint.length>=3)fp=def.footprint;
else if(def&&def.topdownBounds){const[a,b,c,d]=def.topdownBounds;fp=[[a,b],[c,b],[c,d],[a,d]];}
else{const h=DEFAULTS.DEFAULT_FOOTPRINT_CM/2;fp=[[-h,-h],[h,-h],[h,h],[-h,h]];}
const si=splineInfo(def);
const cp=connectorPath(def,t);
if(cp){
const out=[],step=si.refLen/12;
for(let i=0;i<fp.length;i++){
const a=fp[i],b=fp[(i+1)%fp.length],n=Math.max(1,Math.ceil(Math.abs(b[0]-a[0])/step));
for(let j=0;j<n;j++)out.push(cp.map([a[0]+(b[0]-a[0])*j/n,a[1]+(b[1]-a[1])*j/n]));
}
return out;
}
const L=si&&!si.fixed?itemLen(def,t):0;
if(si&&!si.fixed&&Math.abs(L-si.refLen)>0.5){
const d=L-si.refLen,mid=si.refLen/2;
fp=fp.map(([x,y])=>[x>mid?x+d:x,y]);
}
return fp;
}
export function itemSockets(def,t){
const S=(def&&def._sockets)||[];
const si=splineInfo(def);
if(!si||si.fixed)return S;
const cp=connectorPath(def,t);
if(cp)return S.map(s=>{const q=cp.pose(s.p,s.yaw);return Object.assign({},s,{p:[q.p[0],q.p[1],s.p[2]||0],yaw:q.yaw});});
const L=itemLen(def,t);
if(Math.abs(L-si.refLen)<0.5)return S;
const k=L/si.refLen;
return S.map(s=>s.p[0]>1?Object.assign({},s,{p:[s.p[0]*k,s.p[1]]}):s);
}
function landSockets(def,t,all=false){
const S=(def&&def._allSockets)||[];
const si=splineInfo(def),k=si&&!si.fixed?itemLen(def,t)/si.refLen:1,cp=connectorPath(def,t);
const out=[];
for(const s of S){
const pr=Object.assign({},GAME.SOCKET_DEFAULTS,s.props||{});
if(!all&&(!pr.bDoLandscapeChecks||pr.bDisabledInBuildGhost))continue;
if(/PowerSocket|PipeInput|PipeOutput/i.test(s.name||''))continue;
if(cp){const q=cp.pose(s.p,s.yaw);out.push({name:s.name,p:[q.p[0],q.p[1],s.p[2]||0],yaw:q.yaw,props:pr});continue;}
out.push({name:s.name,p:[s.p[0]>1?s.p[0]*k:s.p[0],s.p[1],s.p[2]||0],yaw:s.yaw||0,props:pr});
}
return out;
}
export function insideHex(x,y,size){
const u=Math.abs(x/GAME.HEX_STRETCH_X),v=Math.abs(y/GAME.HEX_STRETCH_Y);
return v<=size*Math.sqrt(3)/2&&u+v/Math.sqrt(3)<=size;
}
export const nearBorder=(x,y,m,inGrid=true)=>inGrid&&!insideHex(x,y,GAME.HEX_SIZE-GAME.NEAR_FACTOR*m);
export function nearBorderEdge(m){
const S=GAME.HEX_SIZE-GAME.NEAR_FACTOR*m,sx=GAME.HEX_STRETCH_X,sy=GAME.HEX_STRETCH_Y,h=S*Math.sqrt(3)/2;
return[[S*sx,0],[S/2*sx,h*sy],[-S/2*sx,h*sy],[-S*sx,0],[-S/2*sx,-h*sy],[S/2*sx,-h*sy]];
}
function res(num,status,detail,extra){
return Object.assign({num,code:statusName(num),status,reason:statusText(num),detail:detail||''},extra||{});
}
const fail=(n,detail,extra)=>res(n,'invalid',detail,extra);
const warn=(n,detail,extra)=>res(n,'warning',detail,extra);
const live=(n,detail,extra)=>res(n,'warning',(detail?detail+' - ':'')+LIVE_NOTE,Object.assign({live:true},extra||{}));
const note=(n,detail)=>res(n,'valid',detail,{note:true});
function surfaceAt(x,y,g,ctx,zTop=Infinity,{water=true,foundations=true}={}){
const h=ctx.height(x,y);
if(!isFinite(h))return{z:NaN,kind:'none',h};
const o=ctx.options;
let best={z:h,kind:'landscape',h};
if(ctx.roadValue&&ctx.roadValue(x,y)>=200&&h+o.ROAD_LIFT_CM<=zTop)best={z:h+o.ROAD_LIFT_CM,kind:'road',h};
if(ctx.blockers)ctx.blockers.query([x,y,x,y],b=>{
if(!b.collides||b.area>o.LARGE_BLOCKER_M2*1e4||!(b.zMax>best.z))return;
if(!(b.surface&&ctx.rockTop)&&b.zMax>zTop)return;
if(!pointInPoly(x,y,b.poly))return;
const top=b.surface&&ctx.rockTop?ctx.rockTop(x,y):b.zMax;
if(!(top>best.z)||top>zTop)return;
best={z:top,kind:isBridgeBlocker(b)?'bridge':'blocker',h,blocker:b};
});
if(foundations&&g&&onFoundationOK(g.def)&&ctx.planned)ctx.planned.query([x,y,x,y],p=>{
if(p.id===ctx.selfId||(ctx.ignoreIds&&ctx.ignoreIds.has(p.id))||!isFoundation(p.def)||!pointInPoly(x,y,p.poly))return;
const top=plannedZ(p,ctx)[1];
if(top>best.z-1&&top<=zTop)best={z:top,kind:'foundation',h,planned:p};
});
if(water&&g&&flag(g.def,'bBuildOnWater')){
const ws=ctx.waterSurface(x,y);
if(ws>=h+o.WATER_GHOST_LIFT_CM&&ws>best.z&&ws<=zTop)best={z:ws,kind:'water',h};
}
return best;
}
export function joinedTags(def,t,planned,selfId,ignore){
const tags=new Set(),sockets=new Set(),mine=def?itemSockets(def,t):[];
if(!mine.length||!planned||!def._bb)return{tags,sockets};
const R=DEFAULTS.SOCKET_JOIN_CM,reach=Math.max(Math.abs(def._bb[0]),Math.abs(def._bb[1]),Math.abs(def._bb[2]),Math.abs(def._bb[3]))+R;
const W=(so,tt)=>{const[x,y]=rotXY(so.p[0],so.p[1],tt.yaw);return[tt.x+x,tt.y+y];};
const own=mine.map(a=>({a,w:W(a,t)}));
planned.query([t.x-reach,t.y-reach,t.x+reach,t.y+reach],q=>{
if(q.id===selfId||(ignore&&ignore.has(q.id))||!q.def||q.t===t)return;
const theirs=itemSockets(q.def,q.t);
for(const{a,w:[ax,ay]}of own){
for(const b of theirs){
const[bx,by]=W(b,q.t);
if(Math.hypot(ax-bx,ay-by)>R)continue;
for(const x of a.tags||[])for(const y of b.tags||[])if(x.tag&&((x.mask&y.cat)!==0n||(y.mask&x.cat)!==0n)){tags.add(x.tag);sockets.add(a.name);}
}
}
});
return{tags,sockets};
}
export function hiddenComps(def,tags){
const out=new Set();
if(!def||!tags||!tags.size)return out;
for(const c of def.collision||[])if(c.src&&(c.tags||[]).some(x=>tags.has(x)))out.add(c.src);
for(const q of def.parts||[])if(q.comp&&(q.tags||[]).some(x=>tags.has(x)))out.add(q.comp);
return out;
}
export function joinedOutline(def,local,sockets){
if(!def||!def._fortCell||!sockets||!sockets.size||!local||local.length!==4)return local;
let x0=Math.min(...local.map(p=>p[0])),x1=Math.max(...local.map(p=>p[0])),y0=Math.min(...local.map(p=>p[1])),y1=Math.max(...local.map(p=>p[1]));
for(const so of def._sockets||[]){
if(!sockets.has(so.name))continue;
const[sx,sy]=so.p,yaw=normYaw(so.yaw||0);
if(yaw===0)x1=Math.min(x1,sx);else if(yaw===180)x0=Math.max(x0,sx);
else if(yaw===90)y1=Math.min(y1,sy);else if(yaw===-90)y0=Math.max(y0,sy);
}
return[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
}
const normYaw=y=>{let v=Math.round(y)%360;if(v>180)v-=360;if(v<=-180)v+=360;return v;};
export function plannedCollision(p,ctx){
if(p._col!==undefined)return p._col;
const parts=(p.def.collision||[]).filter(c=>c.role==='mesh'&&c.enabled!==false&&!/NoCollision|Overlap/i.test(c.profile||'')&&
!(c.tags||[]).includes('RoofVisibility')&&
((c.type==='convex'&&Array.isArray(c.pts)&&c.pts.length>=3)||(c.type==='box'&&c.e)));
if(!parts.length)return(p._col=null);
const hidden=ctx.planned?joinedTags(p.def,p.t,ctx.planned,p.id).tags:new Set();
const h=ctx.height(p.t.x,p.t.y),base=isFinite(h)?h:0,out=[];
for(const c of parts){
if((c.tags||[]).some(t=>hidden.has(t)))continue;
let pts,z0,z1;
if(c.type==='convex'){pts=c.pts.map(q=>[q[0],q[1]]);z0=Math.min(...c.pts.map(q=>q[2]||0));z1=Math.max(...c.pts.map(q=>q[2]||0));}
else{
const[cx,cy,cz]=c.c||[0,0,0],[ex,ey,ez]=c.e,yaw=(c.r&&c.r[2])||0;
pts=[[-ex,-ey],[ex,-ey],[ex,ey],[-ex,ey]].map(([x,y])=>{const[rx,ry]=rotXY(x,y,yaw);return[cx+rx,cy+ry];});
z0=cz-ez;z1=cz+ez;
}
const poly=hull2(pts.map(([x,y])=>{const[rx,ry]=rotXY(x,y,p.t.yaw);return[p.t.x+rx,p.t.y+ry];}));
if(poly.length<3)continue;
out.push({poly,bb:aabb(poly),z0:base+z0,z1:base+z1});
}
return(p._col=out);
}
const hull2=pts=>{
const P=[...pts].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
const lo=[],up=[];
for(const q of P){while(lo.length>=2&&cr(lo[lo.length-2],lo[lo.length-1],q)<=0)lo.pop();lo.push(q);}
for(const q of P.reverse()){while(up.length>=2&&cr(up[up.length-2],up[up.length-1],q)<=0)up.pop();up.push(q);}
return lo.slice(0,-1).concat(up.slice(0,-1));
};
function plannedZ(p,ctx){
const h=ctx.height(p.t.x,p.t.y),zr=(p.def&&p.def.zRange)||[0,(p.def&&p.def.height)||300];
return isFinite(h)?[h+zr[0],h+zr[1]]:[-Infinity,Infinity];
}
function qualifies(kind,def){
if(kind==='bridge')return flag(def,'bBuildOnBridges');
if(kind==='foundation')return onFoundationOK(def);
if(kind==='water')return flag(def,'bBuildOnWater');
if(kind==='blocker'||kind==='road')return flag(def,'bIsBuiltOnCamera');
return false;
}
function failCodeOf(def){
const fo=flag(def,'bIsBuiltOnFoundation')&&!flag(def,'bIsBuiltOnLandscape')&&!flag(def,'bBuildOnBridges')&&
!flag(def,'bBuildOnWater')&&!flag(def,'bIsBuiltOnIce');
return fo?42:19;
}
const boxPoly=(cx,cy,hx,hy,yaw)=>placePoly([[-hx,-hy],[hx,-hy],[hx,hy],[-hx,hy]],{x:cx,y:cy,yaw});
const ninePoints=(box,scale=1)=>{
const out=[];
for(const[a,b]of[[0,0],[0.5,0],[-0.5,0],[0,0.5],[0,-0.5],[1,1],[1,-1],[-1,1],[-1,-1]])
out.push([a*box.hx*scale,b*box.hy*scale]);
return placePoly(out,{x:box.cx,y:box.cy,yaw:box.yaw});
};
function buildShapes(g,ctx){
const{def,t}=g,shapes=[],o=ctx.options;
const toWorld=(lx,ly)=>{const c=Math.cos(t.yaw*DEG),s=Math.sin(t.yaw*DEG);return[t.x+lx*c-ly*s,t.y+lx*s+ly*c];};
const add=(lcx,lcy,hx,hy,lyaw,z0,z1,extra)=>{
const[cx,cy]=toWorld(lcx,lcy),yaw=t.yaw+lyaw,poly=boxPoly(cx,cy,hx,hy,yaw);
shapes.push(Object.assign({poly,bb:aabb(poly),convex:true,z0,z1,box:{cx,cy,hx,hy,yaw}},extra||{}));
};
const si=g.spline;
if(si){
const L=g.len;
for(const c of si.connectors){
const p=c.props,type=enumName(p.BuildFootprintShapeType);
if(type==='None')continue;
const capsule=/Capsule/.test(type);
const half=capsule?num(p.BuildFootprintCapsuleRadius,0):num(p.BuildFootprintWidth,0)/2;
if(!(half>0))continue;
const hh=capsule?num(p.BuildFootprintCapsuleHalfHeight,100):num(p.BuildFootprintHeight,200)/2;
const vo=num(p.BuildFootprintVerticalOffset,0),ext=capsule?half:0;
const s0=num(p.BuildFootprintStartOffset,0)-ext,s1=L-num(p.BuildFootprintEndOffset,0)+ext;
if(!(s1>s0))continue;
const n=Math.max(1,Math.ceil((s1-s0)/o.SPLINE_PIECE_CM));
for(let i=0;i<n;i++){
const a=s0+(s1-s0)*i/n,b=s0+(s1-s0)*(i+1)/n,m=(a+b)/2;
const z=g.splineZ(Math.max(0,Math.min(L,m)))+vo;
if(g.cp){const[lx,ly]=g.alongLocal(m);add(lx,ly,(b-a)/2,half,g.headingAt(m)-t.yaw,z-hh,z+hh,{spline:true,connector:c.name});}
else add(si.s0+m,0,(b-a)/2,half,0,z-hh,z+hh,{spline:true,connector:c.name});
}
}
if(!shapes.length&&si.radius>0){
const n=Math.max(1,Math.ceil((L+2*si.radius)/o.SPLINE_PIECE_CM));
for(let i=0;i<n;i++){
const a=-si.radius+(L+2*si.radius)*i/n,b=-si.radius+(L+2*si.radius)*(i+1)/n,z=g.splineZ(Math.max(0,Math.min(L,(a+b)/2)));
if(g.cp){const m=(a+b)/2,[lx,ly]=g.alongLocal(m);add(lx,ly,(b-a)/2,si.radius,g.headingAt(m)-t.yaw,z-100,z+100,{spline:true});}
else add(si.s0+(a+b)/2,0,(b-a)/2,si.radius,0,z-100,z+100,{spline:true});
}
}
return shapes;
}
for(const c of def.collision||[]){
if(c.role!=='footprint'||c.type!=='box'||!c.c||!c.e)continue;
const info=Object.assign({},GAME.FOOTPRINT_INFO_DEFAULTS,c.info||{});
add(c.c[0],c.c[1],c.e[0],c.e[1],(c.r&&c.r[1])||0,g.Pz+c.c[2]-c.e[2],g.Pz+c.c[2]+c.e[2],{info,footprintBox:true,src:c.src});
}
const gf=def.ghostFootprint;
if(Array.isArray(gf)&&gf.length){
g.footprintBoxes=shapes.splice(0);
for(const f of gf){
const box=f.t==='box',hz=box?f.e[2]:f.t==='capsule'?f.hh:f.r;
const[cx,cy]=toWorld(f.c[0],f.c[1]),yaw=t.yaw+(f.yaw||0),z0=g.Pz+f.c[2]-hz,z1=g.Pz+f.c[2]+hz;
if(box){add(f.c[0],f.c[1],f.e[0],f.e[1],f.yaw||0,z0,z1,{ghost:true});continue;}
const poly=placePoly(circlePoly(f.r,12),{x:cx,y:cy,yaw});
shapes.push({poly,bb:aabb(poly),convex:true,z0,z1,box:{cx,cy,hx:f.r,hy:f.r,yaw},ghost:true});
}
return shapes;
}
if(shapes.length)return shapes;
const fp=footprintOf(def,t),poly=placePoly(fp,t),[x0,y0,x1,y1]=aabb(fp),zr=def.zRange||[0,def.height||300];
const[cx,cy]=toWorld((x0+x1)/2,(y0+y1)/2);
shapes.push({poly,bb:aabb(poly),convex:isConvex(poly),z0:g.Pz+Math.max(zr[0],o.FALLBACK_SHAPE_MIN_Z_CM),z1:g.Pz+Math.max(zr[1],50),
box:{cx,cy,hx:(x1-x0)/2,hy:(y1-y0)/2,yaw:t.yaw},hull:true});
return shapes;
}
export function socketsMatch(a,b){
if(a.tags.length&&b.tags.length){
for(const x of a.tags)for(const y of b.tags)if((x.mask&y.cat)!==0n||(y.mask&x.cat)!==0n)return true;
return false;
}
return!a.tags.length&&!b.tags.length&&a.type===b.type;
}
const rotXY=(x,y,yaw)=>{const c=Math.cos(yaw*DEG),s=Math.sin(yaw*DEG);return[x*c-y*s,x*s+y*c];};
export function connected(defA,tA,defB,tB,dist=DEFAULTS.SOCKET_JOIN_CM){
const A=itemSockets(defA,tA),B=itemSockets(defB,tB);
if(!A.length||!B.length)return false;
for(const a of A){
const[ax,ay]=rotXY(a.p[0],a.p[1],tA.yaw);
for(const b of B){
const[bx,by]=rotXY(b.p[0],b.p[1],tB.yaw);
if(Math.hypot(tA.x+ax-tB.x-bx,tA.y+ay-tB.y-by)<=dist&&socketsMatch(a,b))return true;
}
}
return false;
}
function socketLinks(g,ctx){
const out=[],dist=ctx.options.SOCKET_JOIN_CM;
for(const s of itemSockets(g.def,g.t)){
const[dx,dy]=rotXY(s.p[0],s.p[1],g.t.yaw),wx=g.t.x+dx,wy=g.t.y+dy,links=[];
if(ctx.planned)ctx.planned.query([wx-dist,wy-dist,wx+dist,wy+dist],p=>{
if(p.id===ctx.selfId||(ctx.ignoreIds&&ctx.ignoreIds.has(p.id)))return;
for(const b of itemSockets(p.def,p.t)){
const[bx,by]=rotXY(b.p[0],b.p[1],p.t.yaw);
if(Math.hypot(wx-p.t.x-bx,wy-p.t.y-by)<=dist&&socketsMatch(s,b)){links.push(p);break;}
}
});
out.push({socket:s,world:[wx,wy],links});
}
return out;
}
const linkedIds=g=>new Set(g.links.flatMap(l=>l.links.map(p=>p.id)));
export const CHECKS=[
{id:'data',fn(g){
if(!g.metrics.samplesOk||!isFinite(g.Pz))return warn(100);
}},
{id:'C5',fn(g,ctx){
const{x,y}=g.t,inGrid=ctx.inHexGrid!==false,o=ctx.options;
const rule=MAP_RULE[enumName(prop(g.def,'MapBoundaryBuildRule'))]??(+prop(g.def,'MapBoundaryBuildRule')||0);
const near=m=>nearBorder(x,y,m,inGrid);
if(near(o.BORDER_NEAR_CM)&&!insideHex(x,y,o.HEX_SIZE*o.BORDER_OUT_SCALE))return fail(12);
if(rule===0){
if(near(o.BORDER_HARD_CM))return fail(10,'within '+fmtM(o.BORDER_HARD_CM,1)+' of the hex border');
if(near(o.BORDER_NEAR_CM)){
const bb=borderBaseNear(g,ctx);
if(bb)return live(10,'within '+fmtM(o.BORDER_NEAR_CM,0)+' of the border; allowed only near a FRIENDLY border base ('+bb+')');
return fail(10,'within '+fmtM(o.BORDER_NEAR_CM,0)+' of the hex border');
}
}else if(rule===1){
if(!near(o.BORDER_NEAR_CM))return fail(11,'more than '+fmtM(o.BORDER_NEAR_CM,0)+' from the border');
if(near(o.BORDER_HARD_CM))return fail(10,'within '+fmtM(o.BORDER_HARD_CM,1)+' of the hex border');
}else if(rule===2){
if(near(o.BORDER_NEAR_CM)&&!insideHex(x,y,o.BORDER_RULE2_SIZE))return fail(10);
}
}},
{id:'C4',fn(g,ctx){
if(!RAIL_LOCATIONS.has(enumName(prop(g.def,'BuildLocationType'))))return;
if(!g.links.some(l=>l.links.some(p=>/RailwayTrack$/.test(p.def&&p.def.native))))return fail(46,'not snapped to a planned track');
}},
{id:'C9',fn:checkSpline},
{id:'C11',fn:checkObstruction},
{id:'C12',fn(g,ctx){
for(const s of g.footprintBoxes||g.shapes){
if(!s.footprintBox||!s.info.bCheckForLandscape)continue;
let top=-Infinity,at=null;
for(const[x,y]of samplePoly(s.poly,ctx.options.SAMPLE_STEP_CM/2,400)){const h=ctx.height(x,y);if(h>top){top=h;at=[x,y];}}
if(top>s.z0)return fail(3,'the terrain rises '+fmtM(top-s.z0,2)+' into the footprint box '+short(s.src),{at});
}
}},
{id:'C10',fn(g,ctx){
if(flag(g.def,'bAllowNearEnemy'))return;
for(const b of townHalls(ctx)){
const d=Math.hypot(g.t.x-b.p[0],g.t.y-b.p[1],isFinite(b.p[2])?g.Pz-b.p[2]:0);
if(d<ctx.options.ENEMY_TOWN_HALL_CM)
return live(6,fmtM(d,0)+' from '+b.title+' (< '+fmtM(ctx.options.ENEMY_TOWN_HALL_CM,0)+'); fails while it is not your faction\'s');
}
}},
{id:'C14',fn(g,ctx){
if(!flag(g.def,'bIsVehicleProxy')||!/Construction|Crane/i.test(g.def.code))return;
const r=ctx.options.FRIENDLY_TOWN_HALL_CM;
const b=townHalls(ctx).find(b=>Math.hypot(g.t.x-b.p[0],g.t.y-b.p[1])<r)||borderBases(ctx).find(b=>Math.hypot(g.t.x-b.p[0],g.t.y-b.p[1])<r);
if(!b)return fail(7,'no base within '+fmtM(r,0));
return live(7,b.title+' is within '+fmtM(r,0)+'; must be friendly and built');
}},
{id:'C15',fn:checkPhysMaterial},
{id:'C16',fn(g,ctx){
if(isDeployed(g.def)||!ctx.blockers)return;
for(const s of g.shapes){
const[cx,cy]=[s.box.cx,s.box.cy],top=s.z1;
let hitB=null;
ctx.blockers.query([cx,cy,cx,cy],b=>{
if(b.collides&&b.zMin>top&&b.zMin<=top+ctx.options.OVERHEAD_TRACE_CM&&pointInPoly(cx,cy,b.poly)){hitB=b;return true;}
});
if(hitB)return fail(3,'overhead: '+blockerName(hitB));
}
}},
{id:'C17',fn(g,ctx){
const D=ctx.options.DRAGONS_TEETH_MIN_DIST_TO_BORDER;
if(g.def.code!=='TankStopSplineT3'||!(D>0))return;
if(nearBorder(g.t.x,g.t.y,D,ctx.inHexGrid!==false))return fail(10,'Dragon\'s Teeth within '+fmtM(D,0)+' of the border (server value)');
}},
{id:'C18',fn(g,ctx){
if(!/^(TrenchT1|FortT1|FortCornerT1)$/.test(g.def.code)||!ctx.blockers)return;
const r=ctx.options.BRIDGE_TOO_CLOSE_CM,{x,y}=g.t;
let hitB=null;
ctx.blockers.query([x-r,y-r,x+r,y+r],b=>{
if(!/ConcreteBridge|Drawbridge/i.test((b.actor||'')+' '+(b.asset||'')))return;
if(polyDist(x,y,b.poly)<r){hitB=b;return true;}
});
if(hitB)return fail(21,blockerName(hitB)+' within '+fmtM(r,0));
}},
{id:'C19',fn(g,ctx){
const r=num(prop(g.def,'MinDistanceToSameStructure'),0);
if(!(r>0)||!ctx.planned)return;
const{x,y}=g.t;
let hitP=null;
ctx.planned.query([x-r,y-r,x+r,y+r],p=>{
if(p.id===ctx.selfId||(ctx.ignoreIds&&ctx.ignoreIds.has(p.id))||!p.def||p.def.code!==g.def.code)return;
const dz=ctx.height(p.t.x,p.t.y)-ctx.height(x,y);
if(Math.hypot(p.t.x-x,p.t.y-y,isFinite(dz)?dz:0)<=r){hitP=p;return true;}
});
if(hitP)return fail(53,fmtM(Math.hypot(hitP.t.x-x,hitP.t.y-y))+' from another '+(g.def.title||g.def.code)+' (min '+fmtM(r,0)+')');
}},
{id:'C22',fn(g,ctx){
if(g.def.native!=='FieldBridge')return;
if(ctx.planned){
let other=null;
const linked=linkedIds(g);
ctx.planned.query(g.bb,p=>{if(p.id!==ctx.selfId&&!linked.has(p.id)&&p.def&&p.def.native==='FieldBridge'&&polysOverlap(g.poly,p.poly,0).hit){other=p;return true;}});
if(other)return fail(31);
}
for(const s of g.shapes)for(const[x,y]of samplePoly(s.poly,100,60)){
if(ctx.roadValue&&ctx.roadValue(x,y)>=200&&s.z0-ctx.height(x,y)<ctx.options.ROAD_CLEARANCE_CM)
return fail(33,'less than '+fmtM(ctx.options.ROAD_CLEARANCE_CM)+' above a road (server value)');
}
if(!g.links.some(l=>l.links.length)&&(g.surf.kind==='landscape'||g.surf.kind==='water'))
return fail(19,'a Field Bridge must start on a snapped piece, not on bare ground / water');
}},
{id:'C24',fn:checkLandscapeHole},
{id:'C21',fn(g,ctx){
if(isDeployed(g.def)||!ctx.planned)return;
const{x,y}=g.t;
let hitP=null;
ctx.planned.query([x,y,x,y],p=>{
if(p.id===ctx.selfId||(ctx.ignoreIds&&ctx.ignoreIds.has(p.id))||!isFort(p.def)||!pointInPoly(x,y,p.poly))return;
hitP=p;return true;
});
if(hitP)return fail(3,'the centre is on '+(hitP.def.title||hitP.def.code));
}},
{id:'C27',fn(g,ctx){
const si=g.spline;
if(!si)return;
if(si.auto){
const x0=si.s0,x1=si.s0+g.len,tagged=g.links.filter(l=>l.socket.tags.length);
const back=tagged.some(l=>l.socket.p[0]<=x0+1&&l.links.length),front=tagged.some(l=>l.socket.p[0]>=x1-1&&l.links.length);
if(!(back&&front))return fail(22,(back?'the end':front?'the start':'neither end')+' is snapped');
return;
}
const L3=Math.hypot(g.len,g.zEnd-g.zStart);
if(L3<si.min)return fail(27,fmtM(L3,2)+' < '+fmtM(si.min,2));
if(L3>si.max)return fail(26,fmtM(L3,2)+' > '+fmtM(si.max,2));
const bp=bendProblem(g.def,g.t);
if(bp)return fail(PLACEMENT_STATUS.findIndex(p=>p[0]===bp.status),bp.text);
if(g.cp&&si.side>0){
const cp=g.cp,b=cp.bend*DEG,dz=g.zEnd-g.zStart;
for(const sd of[-1,1]){
const ax=cp.start[0],ay=sd*si.side,bx=cp.end[0]-sd*si.side*Math.sin(b),by=cp.end[1]+sd*si.side*Math.cos(b);
const w=Math.hypot(bx-ax,by-ay,dz);
if(w<si.min+ctx.options.MIN_LENGTH_EPS_CM)
return fail(27,'the '+(sd*cp.bend>0?'inner':'outer')+' side of the bend is '+fmtM(w,2)+' (min '+fmtM(si.min,2)+')');
}
}
}},
{id:'C27a',fn(g,ctx){
if(!g.spline||!flag(g.def,'bLinearAttachment'))return;
const tol=num(prop(g.def,'LinearAttachmentTolerance'),ctx.options.LINEAR_ATTACHMENT_TOLERANCE);
for(const l of g.links)for(const p of l.links){
if(!p.def||p.def.code!==g.def.code)continue;
const a=Math.abs(((g.t.yaw-p.t.yaw)%180+540)%180-0);
const dev=Math.min(a,180-a);
if(dev>tol)return fail(29,'bends '+dev.toFixed(1)+'° at the joint (max '+tol+'°)');
}
}},
{id:'C28',fn:checkSurfaceLandscape},
{id:'C29',fn(g,ctx){
if(g.def.native!=='SignPost'||!ctx.planned)return;
const r=ctx.options.SIGNPOST_CM,{x,y}=g.t;
let hitP=null;
ctx.planned.query([x-r,y-r,x+r,y+r],p=>{
if(p.id!==ctx.selfId&&p.def&&p.def.native==='SignPost'&&Math.hypot(p.t.x-x,p.t.y-y)<r){hitP=p;return true;}
});
if(hitP)return fail(23,fmtM(Math.hypot(hitP.t.x-x,hitP.t.y-y))+' from another sign (min '+fmtM(r,0)+')');
}},
{id:'C30a',fn(g,ctx){
const code=prop(g.def,'RequiredResourceFieldCodeName');
if(!code||code==='None')return;
const kind=FIELD_KIND[code]||String(code).replace(/Field$/,'').toLowerCase(),r=ctx.options.RESOURCE_FIELD_CM;
let best=null,bd=Infinity;
for(const f of(ctx.features&&ctx.features.fields)||[]){
if((f.kind||'').toLowerCase()!==kind||!f.p)continue;
const fz=isFinite(f.p[2])?f.p[2]:ctx.height(f.p[0],f.p[1]);
const d=Math.hypot(g.t.x-f.p[0],g.t.y-f.p[1],isFinite(fz)?g.Pz-fz:0);
if(d<bd){bd=d;best=f;}
}
if(!best||bd>=r)return fail(36,best?'the nearest '+kind+' field is '+fmtM(bd,0)+' away (max '+fmtM(r,0)+')':'no '+kind+' field on this hex');
const max=ctx.options.MAX_FACILITY_MINES_PER_FIELD;
if(max>=0&&ctx.planned){
let n=0;
ctx.planned.query([best.p[0]-r,best.p[1]-r,best.p[0]+r,best.p[1]+r],p=>{
if(p.id===ctx.selfId||!p.def||prop(p.def,'RequiredResourceFieldCodeName')!==code)return;
if(Math.hypot(p.t.x-best.p[0],p.t.y-best.p[1])<r)n++;
});
if(n>=max)return fail(37,n+' already at this field (max '+max+', server value)');
}
}},
{id:'C30b',fn(g,ctx){
const onWater=flag(g.def,'bBuildOnWater'),onF=flag(g.def,'bIsBuiltOnFoundation');
if(!(onWater||onF)||flag(g.def,'bIsBuiltOnLandscape'))return;
const snapped=g.links.some(l=>l.links.length),tol=ctx.options.PIVOT_TOLERANCE_CM;
const pts=g.spline?[[g.t.x,g.t.y]]:g.shapes.flatMap(s=>ninePoints(s.box,snapped?ctx.options.SNAPPED_FOOTPRINT_SCALE:1));
let bad=0,first=null;
for(const[x,y]of pts){
const w=onWater&&Math.abs(ctx.waterSurface(x,y)-g.Pz)<=tol+ctx.options.WATER_DATA_TOLERANCE_CM;
const f=onF&&foundationAt(x,y,g,ctx);
if(!(w||f)){bad++;if(!first)first=[x,y];}
}
if(bad)return fail(onF?42:41,bad+' of '+pts.length+' footprint points not on '+(onF&&onWater?'a foundation / water':onF?'a foundation':'water')+
(onWater&&!onF?' (needs water at the ghost\'s level: >= '+fmtM(ctx.options.WATER_GHOST_LIFT_CM,1)+' deep)':''),{at:first});
}},
{id:'C31',fn:checkFoundation},
{id:'C32',fn:checkPipe},
{id:'C32a',fn:checkPowerLine},
{id:'footprint',fn(g){
if(!(Array.isArray(g.def.footprint)&&g.def.footprint.length>=3)&&!g.def.topdownBounds)return warn(101);
}},
{id:'RDZ',fn(g,ctx){
if(prop(g.def,'bIgnoresRapidDecay')===true)return;
if(nearBorder(g.t.x,g.t.y,GAME.RDZ_CM,ctx.inHexGrid!==false))return warn(105,'within '+fmtM(GAME.RDZ_CM,0)+' of the hex border');
}},
];
const short=n=>(n||'').split('/').pop();
const blockerName=b=>b.kind==='foliage'?'a tree / foliage ('+(b.asset||'?')+')':(b.asset||b.actor||b.kind||'a map object');
function polyDist(x,y,poly){
if(pointInPoly(x,y,poly))return 0;
let d=Infinity;
for(let i=0;i<poly.length;i++)d=Math.min(d,distPointSeg(x,y,poly[i],poly[(i+1)%poly.length]));
return d;
}
function townHalls(ctx){
return((ctx.features&&ctx.features.bases)||[]).filter(b=>b.p&&!b.destroyed&&!/Destroyed/.test(b.class||'')&&
(b.townHall||/TownBase|RelicBase|StaticBase|HomeRegionBase|TownHall/.test(b.class||''))&&!/ForwardBase|BorderBase|Keep/.test(b.class||''));
}
const borderBases=ctx=>((ctx.features&&ctx.features.bases)||[]).filter(b=>b.p&&/BorderBase/.test(b.class||''));
function borderBaseNear(g,ctx){
for(const b of borderBases(ctx)){
const r=num(b.baseTunnelConnectionRange||(b.radii&&b.radii.tunnel),8000);
if(Math.hypot(g.t.x-b.p[0],g.t.y-b.p[1])<r)return b.title||b.class;
}
return null;
}
function foundationAt(x,y,g,ctx){
let hit=false;
if(ctx.planned)ctx.planned.query([x,y,x,y],p=>{
if(p.id!==ctx.selfId&&!(ctx.ignoreIds&&ctx.ignoreIds.has(p.id))&&isFoundation(p.def)&&pointInPoly(x,y,p.poly)){hit=true;return true;}
});
return hit;
}
function checkSpline(g,ctx){
const si=g.spline;
if(!si)return;
const o=ctx.options,L=g.len,def=g.def;
const rule=MAP_RULE[enumName(prop(def,'MapBoundaryBuildRule'))]??0;
const[ex,ey]=g.along(L);
if(rule===2&&!insideHex(ex,ey,o.SPLINE_BORDER_SIZE))return fail(55);
for(const c of si.connectors){
const p=c.props,max=num(p.MaxSlopeAngle,0);
if(max>0&&L>0){
const a=Math.atan2(Math.abs(g.zEnd-g.zStart),L);
if(a>max*DEG+o.SPLINE_SLOPE_MARGIN_RAD)return fail(34,(a/DEG).toFixed(1)+'° > '+max+'° ('+short(c.name)+')');
}
}
const noBuild=(prop(def,'NoBuildPhysicalMaterials')||[]);
for(const c of si.connectors){
const p=c.props;
const wreq=enumName(p.WaterPlacementRequirement)||'None';
const take=num(p.MinDeploymentDepth,0)<0||num(p.MaxDeploymentDepth,0)<0||num(p.MaxFootprintDepthBelowSurface,0)>0||
num(p.MaxFootprintHeightAboveSurface,0)>0||num(p.MaxHeightAboveSurfaceAtEnds,0)>0||noBuild.length||wreq!=='None';
if(!take)continue;
const S=splineSamples(g,ctx,p);
if(!S.length)continue;
if(wreq==='NoPlacementAboveWater'&&S.some(s=>s.edges.some(e=>e.water>e.h)))return fail(54,short(c.name));
if(wreq==='RequireWaterAtEnd'||wreq==='AlwaysRequireWater'){
const list=wreq==='RequireWaterAtEnd'?[S[S.length-1]]:S;
const bad=list.find(s=>!s.edges.every(e=>e.water>=e.h+o.SPLINE_WATER_ABOVE_CM));
if(bad)return fail(41,'water must be >= '+fmtM(o.SPLINE_WATER_ABOVE_CM,1)+' deep '+(wreq==='RequireWaterAtEnd'?'at the end':'along the whole length'));
}
if(p.bCanDeployBelowSurface){
const dmin=num(p.MinDeploymentDepth,0),dmax=num(p.MaxDeploymentDepth,0);
for(const s of S)for(const e of s.edges){
const d=e.z-Math.max(e.h,e.water);
if(dmin<0&&d>dmin)return fail(73,'only '+fmtM(-d,1)+' below the surface (min '+fmtM(-dmin,1)+')');
if(dmax<0&&d<dmax)return fail(74,fmtM(-d,1)+' below the surface (max '+fmtM(-dmax,1)+')');
}
}
const nEnd=num(p.NumHeightEndSamples,0),maxEnd=num(p.MaxHeightAboveSurfaceAtEnds,0);
if(maxEnd>0&&nEnd>0){
for(const s of[...S.slice(0,nEnd),...S.slice(-nEnd)])for(const e of s.edges)
if(e.z-e.h>maxEnd)return fail(52,'an end is '+fmtM(e.z-e.h,2)+' above the ground (max '+fmtM(maxEnd,2)+')',{at:[e.x,e.y]});
}
const maxD=num(p.MaxFootprintDepthBelowSurface,0),maxH=num(p.MaxFootprintHeightAboveSurface,0);
if(maxD>0)for(const s of S)for(const e of s.edges)
if(e.h-e.z>maxD)return fail(45,'the ground is '+fmtM(e.h-e.z,2)+' above it (max '+fmtM(maxD,2)+')',{at:[e.x,e.y]});
if(maxH>0)for(const s of S)for(const e of s.edges)
if(e.z-e.h>maxH)return fail(28,fmtM(e.z-e.h,2)+' above the ground (max '+fmtM(maxH,2)+')',{at:[e.x,e.y]});
const sm=matSet(noBuild);
if(def.native==='CraneRailwayTrack'){
const r=craneTrackTest(g,ctx,S,sm);
if(r)return r;
}else if(flag(def,'bApplyNoBuildPhysicalMaterialsToSurfaceSamples')&&sm.any){
for(const s of S)for(const e of s.edges){const m=surfaceMaterial(e.x,e.y,g,ctx);if(m&&sm.has(m))return fail(14,'a sample is on '+matTitle(m),{at:[e.x,e.y]});}
}
}
}
function splineSamples(g,ctx,p){
const L=g.len,step=Math.max(10,num(p.SurfaceSampleResolution,100)),ext=num(p.SurfaceSampleExtension,0);
const half=num(p.SurfaceSampleRadiusOverride,0)||num(p.BuildFootprintWidth,0)/2||num(p.BuildFootprintCapsuleRadius,0)||
num(prop(g.def,'ConnectorMinWidth'),130)/2;
const out=[];
const n=Math.max(1,Math.ceil((L+2*ext)/step));
for(let i=0;i<=n;i++){
const d=-ext+(L+2*ext)*i/n,z=g.splineZ(Math.max(0,Math.min(L,d)));
const[cx,cy]=g.along(d),edges=[],hd=g.headingAt(d)*DEG,c=Math.cos(hd),s=Math.sin(hd);
for(const side of[-1,1]){
const x=cx-s*half*side,y=cy+c*half*side,h=ctx.height(x,y);
if(!isFinite(h))continue;
edges.push({x,y,z,h,water:ctx.waterSurface(x,y)});
}
if(edges.length)out.push({d,z,edges});
}
return out;
}
function craneTrackTest(g,ctx,S,sm){
const def=g.def,edges=S.flatMap(s=>s.edges);
for(const e of edges){const m=surfaceMaterial(e.x,e.y,g,ctx);if(m&&sm.has(m))return fail(14,'a sample is on '+matTitle(m),{at:[e.x,e.y]});}
if(flag(def,'bIsTownOnly')){
let town=0,hw=0;
for(const e of edges){const v=ctx.roadValue?ctx.roadValue(e.x,e.y):0;if(v>=200)hw++;else if(v>=100)town++;}
if(!town)return fail(hw?77:14,'no sample on town paving');
if(town+hw<edges.length/2)return fail(78,(town+hw)+' of '+edges.length+' samples on town paving / road');
}
const maxR=num(prop(def,'MaxHeightAboveRoad'),0);
if(maxR>0&&ctx.roadValue){
const onRoad=s=>s.edges.some(e=>ctx.roadValue(e.x,e.y)>=200);
if(onRoad(S[0])||onRoad(S[S.length-1]))return fail(48);
for(const e of edges)if(ctx.roadValue(e.x,e.y)>=200&&e.z-e.h>maxR)return fail(49,fmtM(e.z-e.h,2)+' above the road (max '+fmtM(maxR,2)+')');
}
}
function matSet(list){
const s=new Set();
for(const m of list||[]){
const n=String(m).split('.').pop();
if(/T[123]RoadPhys|Road/i.test(n))s.add('Road');
else if(/TownStone/i.test(n))s.add('TownStone');
else s.add(n);
}
return{set:s,any:s.size>0,has:m=>s.has(m),list:[...s]};
}
const matTitle=m=>m==='Road'?'a road':m==='TownStone'?'town paving (TownStone)':m;
function surfaceMaterial(x,y,g,ctx){
const s=surfaceAt(x,y,g,ctx,Infinity,{water:false,foundations:false});
if(s.kind==='road')return'Road';
if(s.kind==='landscape'&&ctx.roadValue){const v=ctx.roadValue(x,y);if(v>=100&&v<200)return'TownStone';}
return null;
}
function checkPhysMaterial(g,ctx){
const nb=matSet(prop(g.def,'NoBuildPhysicalMaterials')),rq=matSet(prop(g.def,'RequiredPhysicalMaterials'));
if(!nb.any&&!rq.any)return;
let pts;
if(g.spline)pts=[[g.t.x,g.t.y]];
else if(flag(g.def,'bUseSplineFootprintsForSurfaceChecks'))pts=g.shapes.map(s=>[s.box.cx,s.box.cy]);
else pts=g.shapes.flatMap(s=>ninePoints(s.box));
let unknownReq=false;
for(const[x,y]of pts){
if(!isFinite(ctx.height(x,y)))continue;
const m=surfaceMaterial(x,y,g,ctx);
if(rq.any){
if(m==null){unknownReq=true;continue;}
if(!rq.has(m)||nb.has(m))return fail(14,'on '+matTitle(m)+' (needs '+rq.list.join(' / ')+')',{at:[x,y]});
}else if(m&&nb.has(m))return fail(14,'on '+matTitle(m),{at:[x,y]});
}
if(unknownReq)return warn(14,'needs '+rq.list.join(' / ')+' - the ground material is not in the data');
}
function checkObstruction(g,ctx){
const def=g.def,o=ctx.options,tol=o.OVERLAP_TOLERANCE_CM;
const maxDepth=num(prop(def,'MaxBuildOverlapDepth'),0)>0?prop(def,'MaxBuildOverlapDepth'):o.MAX_BUILD_OVERLAP_DEPTH;
const ignoreNB=flag(def,'bIgnoreNoBuildAreas'),onWater=flag(def,'bBuildOnWater');
const linked=linkedIds(g),selfFoundation=isFoundation(def);
let large=null;
for(const s of g.shapes){
const code=s.ext?32:3,zs1=s.z1+(s.z1-s.z0)/2;
if(!ignoreNB)for(const nb of(ctx.features&&ctx.features.noBuild)||[]){
const poly=nb.polygon||nb.poly;
const pts=samplePoly(s.poly,200,40);
const hit=poly?pts.some(([x,y])=>pointInPoly(x,y,poly)):nb.p&&nb.radius?pts.some(([x,y])=>Math.hypot(x-nb.p[0],y-nb.p[1])<nb.radius):false;
if(hit)return fail(nb.status!=null?nb.status:3,'no-build area'+(nb.name?': '+nb.name:''));
}
if(!onWater)for(const[x,y]of samplePoly(s.poly,o.SAMPLE_STEP_CM,120)){
const ws=ctx.waterSurface(x,y);
if(ws>ctx.height(x,y)&&ws>=g.Pz+o.WATER_TOO_CLOSE_CM)
return fail(50,'water '+fmtM(ws-g.Pz,2)+' above the structure\'s base',{at:[x,y]});
}
let hitB=null,hitDepth=0;
if(ctx.blockers)ctx.blockers.query(s.bb,b=>{
if(!b.collides)return;
if(b.zMax!==undefined&&!(b.zMax>s.z0+tol))return;
if(b.zMin!==undefined&&!(b.zMin<zs1))return;
if(b.surface&&ctx.rockTop){
let top=-Infinity;
for(const[x,y]of samplePoly(inset(s.poly,tol),ctx.rockStep,400))if(pointInPoly(x,y,b.poly))top=Math.max(top,ctx.rockTop(x,y));
if(!(top>s.z0+o.ROCK_SURFACE_TOLERANCE_CM))return;
if(b.area>o.LARGE_BLOCKER_M2*1e4){large=large||b;return;}
hitB=b;hitDepth=Math.min(top,zs1)-s.z0;return true;
}
const ov=polysOverlap(s.poly,b.poly,tol,s.convex,b.convex);
if(!ov.hit)return;
const zov=Math.min(b.zMax??Infinity,zs1)-Math.max(b.zMin??-Infinity,s.z0);
const pen=Math.min(ov.depth==null?Infinity:ov.depth,zov);
if(flag(def,'bBuildOnBridges')&&isBridgeBlocker(b)&&pen<=maxDepth)return;
if(b.area>o.LARGE_BLOCKER_M2*1e4&&b.kind!=='structure'){large=large||b;return;}
hitB=b;hitDepth=pen;return true;
});
if(hitB)return fail(code,blockerName(hitB)+(isFinite(hitDepth)?' (overlap '+fmtM(hitDepth,2)+')':''),{hits:[hitB.id]});
let hitP=null;
if(ctx.planned)ctx.planned.query(s.bb,p=>{
if(p.id===ctx.selfId||(ctx.ignoreIds&&ctx.ignoreIds.has(p.id))||!p.def)return;
if(!selfFoundation&&linked.has(p.id))return;
if(onFoundationOK(def)&&isFoundation(p.def))return;
if(selfFoundation&&onFoundationOK(p.def))return;
const col=plannedCollision(p,ctx);
if(col){
for(const c of col){
if(!(c.z1>s.z0+tol&&c.z0<zs1))continue;
if(polysOverlap(s.poly,c.poly,tol,s.convex,true).hit){hitP=p;return true;}
}
return;
}
const[pz0,pz1]=plannedZ(p,ctx);
if(!(pz1>s.z0+tol&&pz0<zs1))return;
if(!polysOverlap(s.poly,p.poly,tol,s.convex,p.convex).hit)return;
hitP=p;return true;
});
if(hitP)return fail(code,'overlaps the planned '+(hitP.def.title||hitP.def.code),{hits:[hitP.id]});
}
if(large)return warn(102,(large.asset||'a large mesh')+' ('+Math.round(large.area/1e4)+' m² outline) - check the spot in game',{hits:[large.id]});
}
function checkLandscapeHole(g,ctx){
const holes=(g.def.collision||[]).filter(c=>c.role==='landscape'&&c.type==='box'&&c.c&&c.e);
if(!holes.length)return;
const o=ctx.options,socks=g.landSocketsW;
for(const c of holes){
const[cx,cy]=g.toWorld(c.c[0],c.c[1]),yaw=g.t.yaw+((c.r&&c.r[1])||0),poly=boxPoly(cx,cy,c.e[0],c.e[1],yaw);
const zc=g.Pz+c.c[2];
let top=-Infinity,at=null,road=false;
for(const[x,y]of samplePoly(poly,o.SAMPLE_STEP_CM/2,300)){
const h=ctx.height(x,y),w=ctx.waterSurface(x,y),z=Math.max(h,w);
if(z>top){top=z;at=[x,y];}
if(ctx.roadValue&&ctx.roadValue(x,y)>=200)road=true;
}
if(top>=zc&&socks.length){
const impact=Math.min(top,zc+o.HOLE_SWEEP_UP_CM);
let s=socks[0],sd=Infinity;
for(const q of socks){const d=Math.hypot(q.x-at[0],q.y-at[1]);if(d<sd){sd=d;s=q;}}
const lim=s.props.MaxDepthBelowLandscape*o.LANDSCAPE_SWEEP_TOLERANCE;
if(impact-s.z>lim)return fail(19,'the ground in the dug area is '+fmtM(impact-s.z,2)+' above '+short(s.name)+' (max '+fmtM(lim,2)+')',{at});
}
if(road&&!(flag(g.def,'bIsConnector')&&flag(g.def,'bConnectorCanSnapUnderRoads')))return fail(14,'the dug area is under a road');
const nb=matSet(prop(g.def,'NoBuildPhysicalMaterials'));
if(nb.has('TownStone')&&ctx.roadValue&&samplePoly(poly,100,100).some(([x,y])=>{const v=ctx.roadValue(x,y);return v>=100&&v<200;}))
return fail(14,'the dug area is on town paving (TownStone)');
}
}
function checkSurfaceLandscape(g,ctx){
const def=g.def,o=ctx.options;
if(def.native==='PowerLine')return;
const fc=failCodeOf(def),landOk=flag(def,'bIsBuiltOnLandscape'),onWater=flag(def,'bBuildOnWater');
const socks=g.landSocketsW;
if(flag(def,'bUseSplineFootprintsForSurfaceChecks')&&socks.length){
const up=Math.max(...socks.map(s=>s.props.MaxDepthBelowLandscape)),down=Math.max(...socks.map(s=>s.props.MaxHeightAboveLandscape));
for(const s of g.shapes){
const z=(s.z0+s.z1)/2,hit=surfaceAt(s.box.cx,s.box.cy,g,ctx,z+up);
if(!(hit.z>=z-down)||!qualifies(hit.kind,def))return fail(fc,'a footprint point is on '+(hit.kind==='none'?'nothing':hit.kind)+' (needs a foundation / bridge)',{at:[s.box.cx,s.box.cy]});
}
return;
}
if(socks.length){
for(const s of socks){
const pr=s.props,maxH=pr.MaxHeightAboveLandscape,maxD=pr.MaxDepthBelowLandscape;
const sx=s.nx,sy=s.ny,sz=s.nz;
const hit=surfaceAt(sx,sy,g,ctx,sz+maxD,{water:false});
if(hit.kind==='none')continue;
const ws=ctx.waterSurface(sx,sy),water=ws>hit.h;
const d=sz-hit.h,inWindow=d>=0?d<maxH:-d<maxD;
const onLand=hit.kind==='landscape'&&inWindow;
const onQual=hit.z>=sz-maxH&&qualifies(hit.kind,def);
if(pr.bMustBeBuiltOnWater&&!water)return fail(41,short(s.name)+' is not over water',{at:[sx,sy]});
if(pr.bDisallowBuildingOnWater&&water&&!(onLand||onQual))return fail(50,short(s.name)+' is over water',{at:[sx,sy]});
if(onLand||(water&&onWater)||onQual)continue;
const why=hit.kind==='landscape'?(d>=0?fmtM(d,2)+' above the ground (max '+fmtM(maxH,2)+')':fmtM(-d,2)+' below the ground (max '+fmtM(maxD,2)+')')
:'on '+surfaceTitle(hit);
return fail(fc,short(s.name)+' '+why,{at:[sx,sy]});
}
return;
}
const P=g.surf;
if(P.kind==='none')return;
const onLandscape=landOk&&P.kind==='landscape'&&Math.abs(g.Pz-P.h)<o.PIVOT_TOLERANCE_CM;
const qual=qualifies(P.kind,def);
const water=ctx.waterSurface(g.t.x,g.t.y)>P.h;
if(water&&!onWater){if(!(onLandscape||qual))return fail(50,'the centre is over water');return;}
if(P.kind==='landscape'||(P.kind==='water'&&onWater)||qual)return;
return fail(fc,'the centre rests on '+surfaceTitle(P)+' ('+fmtM(g.Pz-P.h,2)+' above the landscape)');
}
const surfaceTitle=s=>s.kind==='road'?'a road':s.kind==='blocker'||s.kind==='bridge'?blockerName(s.blocker):
s.kind==='foundation'?'a foundation':s.kind==='water'?'water':s.kind;
function checkFoundation(g,ctx){
if(g.def.native!=='Foundation')return;
const o=ctx.options;
let good=0,bad=0,waterHit=false,worst=null;
for(const s of g.allSocketsW){
const pr=s.props,h=ctx.height(s.x,s.y);
if(!isFinite(h))continue;
const ws=ctx.waterSurface(s.x,s.y),top=Math.max(h,ws);
if(top>s.z+pr.MaxDepthBelowLandscape||top<s.z-pr.MaxHeightAboveLandscape){bad++;worst=worst||s;continue;}
if(ws>h&&ws===top)waterHit=true;
if(top>=s.z-o.FOUNDATION_MAX_HIT_HEIGHT)good++;else{bad++;worst=worst||s;}
}
if(!good||bad/(bad+good)>=o.FOUNDATION_HITS_THRESHOLD)
return fail(52,bad+' of '+(bad+good)+' corners more than '+fmtM(o.FOUNDATION_MAX_HIT_HEIGHT,1)+' above the ground (max '+
Math.round(o.FOUNDATION_HITS_THRESHOLD*100)+'%, server values)',worst?{at:[worst.x,worst.y]}:undefined);
if(waterHit&&!g.links.some(l=>l.links.some(p=>isFoundation(p.def))))return fail(51);
}
function checkPipe(g,ctx){
if(g.def.native!=='Pipeline'||!g.spline)return;
const o=ctx.options,L=g.len,G=num(prop(g.def,'GroundedPipeLength'),0),ds=[];
if(G>0){
const n=(Math.round(G/25-0.5)>>1)+1;
for(let i=0;i<n;i++){const d=n>1?G*i/(n-1):0;ds.push(d,L-d);}
}else for(let d=0;d<=L+0.01;d+=o.PIPE_STEP_CM)ds.push(Math.min(d,L));
let water=0,bad=null,ground=0;
for(const d of ds){
const[x,y]=g.along(d),z=g.splineZ(d);
const hit=surfaceAt(x,y,g,ctx,z+o.PIPE_TRACE_UP_CM,{water:false,foundations:false});
const camOk=hit.kind!=='none'&&hit.z>=z-o.PIPE_TRACE_DOWN_CM;
const ws=ctx.waterSurface(x,y);
if(ws>(isFinite(hit.h)?hit.h:-Infinity)&&ws<=z+o.PIPE_TRACE_UP_CM&&ws>=z-o.PIPE_TRACE_DOWN_CM&&(!camOk||ws>=hit.z+o.PIPE_WATER_LIFT_CM)){water++;continue;}
if(!camOk){bad=bad||{x,y,why:'no ground'};continue;}
ground++;
if(z-hit.z>o.PIPE_MAX_GROUND_GAP_CM)bad=bad||{x,y,why:fmtM(z-hit.z,2)+' above the ground (max '+fmtM(o.PIPE_MAX_GROUND_GAP_CM,1)+')'};
}
if(water>o.PIPE_MAX_WATER_SAMPLES)return fail(54,water+' samples over water (max '+o.PIPE_MAX_WATER_SAMPLES+')');
if(bad||!ground)return fail(19,bad?'the pipe is '+bad.why:'no sample on the ground',bad?{at:[bad.x,bad.y]}:undefined);
}
function powerTargetAt(x,y,g,ctx){
let best=null,bd=Infinity;
const r=ctx.options.POWER_LINK_CM;
if(ctx.planned)ctx.planned.query([x-r,y-r,x+r,y+r],p=>{
if(p.id===ctx.selfId||!isPowerStructure(p.def))return;
let d=pointInPoly(x,y,p.poly)?0:Infinity;
for(const so of p.def.sockets||[])if(/PowerSocket/.test(so.name||'')){
const[dx,dy]=rotXY(so.p[0],so.p[1],p.t.yaw);
d=Math.min(d,Math.hypot(p.t.x+dx-x,p.t.y+dy-y));
}
if(d<=r&&d<bd){bd=d;best=p;}
});
return best;
}
function checkPowerLine(g,ctx){
if(g.def.native!=='PowerLine')return;
const L=g.len,[sx,sy]=g.along(0),[ex,ey]=g.along(L);
const A=powerTargetAt(sx,sy,g,ctx);
if(!A)return fail(57,'the start is not at a planned power pole / power structure');
const B=powerTargetAt(ex,ey,g,ctx);
if(B&&B.id===A.id)return fail(57,'both ends on the same structure');
if(B&&ctx.planned){
let dup=null;
ctx.planned.query(aabb([[sx,sy],[ex,ey]]),p=>{
if(p.id===ctx.selfId||!p.def||p.def.native!=='PowerLine')return;
const L2=itemLen(p.def,p.t),qx=p.t.x+Math.cos(p.t.yaw*DEG)*L2,qy=p.t.y+Math.sin(p.t.yaw*DEG)*L2;
const a=powerTargetAt(p.t.x,p.t.y,g,ctx),b=powerTargetAt(qx,qy,g,ctx);
if(a&&b&&((a.id===A.id&&b.id===B.id)||(a.id===B.id&&b.id===A.id))){dup=p;return true;}
});
if(dup)return fail(60);
}
const sockZ=p=>{const so=(p.def.sockets||[]).find(s=>/PowerSocket/.test(s.name||''));return ctx.height(p.t.x,p.t.y)+(so?so.p[2]||0:0);};
const za=sockZ(A),zb=B?sockZ(B):ctx.height(ex,ey);
if(isFinite(za)&&isFinite(zb)&&ctx.blockers){
const clear=ctx.options.POWERLINE_TARGET_CLEAR_CM,n=Math.max(2,Math.ceil(L/100));
for(let i=1;i<n;i++){
const f=i/n,d=f*L;
if(d<clear||L-d<clear)continue;
const x=sx+(ex-sx)*f,y=sy+(ey-sy)*f,z=za+(zb-za)*f;
if(ctx.height(x,y)>z)return fail(3,'the wire runs into the terrain',{at:[x,y]});
let hitB=null;
ctx.blockers.query([x,y,x,y],b=>{if(b.collides&&b.zMin<z&&b.zMax>z&&pointInPoly(x,y,b.poly)){hitB=b;return true;}});
if(hitB)return fail(3,'the wire is blocked by '+blockerName(hitB),{at:[x,y]});
}
}
if(!B)return note(61,'the end is not connected yet');
}
export function groundMetrics(poly,ctx){
const pts=samplePoly(poly,ctx.options.SAMPLE_STEP_CM,600);
let zMin=Infinity,zMax=-Infinity,sMax=0,wet=0,road=0,n=0,sum=0;
for(const[x,y]of pts){
const z=ctx.height(x,y);
if(!isFinite(z))continue;
n++;sum+=z;
if(z<zMin)zMin=z;if(z>zMax)zMax=z;
const s=ctx.slope(x,y);if(s>sMax)sMax=s;
if(ctx.waterSurface(x,y)>z)wet++;
if(ctx.roadValue&&ctx.roadValue(x,y)>=200)road++;
}
return{pts,metrics:{samples:pts.length,samplesOk:n>0,zMin:n?zMin:NaN,zMax:n?zMax:NaN,zMean:n?sum/n:NaN,
slopeMax:sMax,waterFrac:n?wet/n:0,roadFrac:n?road/n:0}};
}
const OK_SET=new Set(GAME.OK_STATUSES);
export function evaluate(structure,transform,ctx){
const def=structure||{};
ctx=Object.assign({height:()=>NaN,slope:()=>NaN,waterSurface:()=>-Infinity,roadValue:null,inHex:()=>true},ctx);
if(!ctx.waterSurface)ctx.waterSurface=()=>-Infinity;
ctx.options=Object.assign({},GAME,DEFAULTS,ctx.options||{});
const t={x:transform.x,y:transform.y,yaw:transform.yaw||0,len:transform.len,bend:transform.bend,chord:transform.chord};
const spline=splineInfo(def),len=itemLen(def,t);
if(spline)t.len=len;
const poly=placePoly(footprintOf(def,t),t),bb=aabb(poly);
const{metrics}=groundMetrics(poly,ctx);
const c=Math.cos(t.yaw*DEG),s=Math.sin(t.yaw*DEG);
const g={def,t,poly,bb,convex:isConvex(poly),center:centroid(poly),metrics,spline,len,
toWorld:(lx,ly)=>[t.x+lx*c-ly*s,t.y+lx*s+ly*c]};
g.surf=surfaceAt(t.x,t.y,g,ctx);
g.Pz=g.surf.z+num(prop(def,'BuildGhostOffsetZ'),0);
let gx=0,gy=0;
if(flag(def,'bRotateBuildGhost')&&!spline){
const d=100,hx0=ctx.height(t.x-d,t.y),hx1=ctx.height(t.x+d,t.y),hy0=ctx.height(t.x,t.y-d),hy1=ctx.height(t.x,t.y+d);
if([hx0,hx1,hy0,hy1].every(isFinite)){gx=(hx1-hx0)/(2*d);gy=(hy1-hy0)/(2*d);}
}
g.tilt=[gx,gy];
g.cp=connectorPath(def,t);
if(g.cp){
const cp=g.cp,ends=d=>d<0?[cp.start,0,d]:d>len?[cp.end,cp.bend*DEG,d-len]:null;
g.alongLocal=d=>{const e=ends(d);if(e)return[e[0][0]+e[2]*Math.cos(e[1]),e[0][1]+e[2]*Math.sin(e[1])];return cp.point(len>0?d/len:0);};
g.headingAt=d=>t.yaw+(d<0?0:d>len?cp.bend:cp.heading(len>0?d/len:0)/DEG);
g.along=d=>g.toWorld(...g.alongLocal(d));
g.alongD=(lx,ly)=>{const c2=Math.cos(cp.chord*DEG),s2=Math.sin(cp.chord*DEG);return Math.max(0,Math.min(len,(lx-cp.start[0])*c2+(ly-cp.start[1])*s2));};
}else{
g.along=d=>g.toWorld((spline?spline.s0:0)+d,0);
g.headingAt=()=>t.yaw;
g.alongD=lx=>Math.max(0,Math.min(len,lx-(spline?spline.s0:0)));
}
if(spline){
const[sx,sy]=g.along(0),[ex,ey]=g.along(len),ss=spline.s0?surfaceAt(sx,sy,g,ctx):g.surf,se=surfaceAt(ex,ey,g,ctx);
const off=num(prop(def,'BuildGhostOffsetZ'),0);
g.zStart=isFinite(ss.z)?ss.z+off:g.Pz;g.zEnd=isFinite(se.z)?se.z+off:g.Pz;
g.splineZ=d=>g.zStart+(g.zEnd-g.zStart)*(len>0?d/len:0);
}else{g.zStart=g.zEnd=g.Pz;g.splineZ=()=>g.Pz;}
const sockW=list=>list.map(so=>{
const[wx,wy]=g.toWorld(so.p[0],so.p[1]);
const base=spline?g.splineZ(g.alongD(so.p[0],so.p[1])):g.Pz+gx*(wx-t.x)+gy*(wy-t.y);
const a=(so.yaw||0)*Math.PI/180,N=GAME.SOCKET_LANDSCAPE_NUDGE;
const[nx,ny]=g.toWorld(so.p[0]+N*Math.cos(a),so.p[1]+N*Math.sin(a));
const nbase=spline?base:g.Pz+gx*(nx-t.x)+gy*(ny-t.y);
return Object.assign({},so,{x:wx,y:wy,z:base+(so.p[2]||0),nx,ny,nz:nbase+(so.p[2]||0)});
});
g.landSocketsW=sockW(landSockets(def,t));
g.allSocketsW=sockW(landSockets(def,t,true));
g.shapes=isFinite(g.Pz)?buildShapes(g,ctx):[];
g.links=socketLinks(g,ctx);
const checks=[];
let decider=null;
for(const ch of CHECKS){
if(!isFinite(g.Pz)&&ch.id!=='data'&&ch.id!=='C5'&&ch.id!=='footprint')continue;
let r;
try{r=ch.fn(g,ctx);}catch(e){r=warn(104,ch.id+': '+e.message);console.warn('[rules]',ch.id,e);}
if(!r)continue;
r.check=ch.id;
checks.push(r);
if(r.status==='invalid'&&!OK_SET.has(r.num)){decider=r;break;}
}
decider=decider||checks.find(r=>r.status==='warning')||checks.find(r=>r.note);
const zMetric=Object.assign(metrics,{Pz:g.Pz,surface:g.surf.kind,length:spline?len:undefined});
return{
status:decider?decider.status:'valid',num:decider?decider.num:0,code:decider?decider.code:'Valid',
reason:decider?(decider.reason||decider.detail):'Valid placement',detail:decider?decider.detail:'',
details:{checks,metrics:zMetric,poly,shapes:g.shapes.map(s=>s.poly),onFoundation:g.surf.kind==='foundation',at:decider&&decider.at},
};
}
export function makeContext({terrain,blockerIndex,plannedIndex,features,inHex,hex,options}){
return{
height:terrain?(x,y)=>terrain.height(x,y):()=>NaN,
slope:terrain?(x,y)=>terrain.slope(x,y):()=>NaN,
waterSurface:terrain?(x,y)=>terrain.waterSurface(x,y):()=>-Infinity,
isWater:terrain?(x,y)=>terrain.isWater(x,y):()=>false,
isRoad:terrain?(x,y)=>terrain.isRoad(x,y):()=>false,
roadValue:terrain&&terrain.road?(x,y)=>terrain.maskAt(terrain.road,x,y):null,
rockTop:terrain&&terrain.hasRocks?(x,y)=>terrain.rockTop(x,y):null,
rockStep:terrain?terrain.cell:100,
inHex:inHex||(()=>true),
inHexGrid:!(hex&&hex.inHexGrid===false),
blockers:blockerIndex?{query:(bb,fn)=>blockerIndex.query(bb,fn)}:null,
planned:plannedIndex?{query:(bb,fn)=>plannedIndex.query(bb,fn)}:null,
features:features||{},
options:options||{},
};
}
