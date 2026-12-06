export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const lerp=(a,b,t)=>a+(b-a)*t;
export const DEG=Math.PI/180;
const _siteMeta=typeof document!=='undefined'?document.querySelector('meta[name="hexplanner-site"]'):null;
export const SITE_MANIFEST=_siteMeta?_siteMeta.getAttribute('content'):null;
export const STATIC=!!SITE_MANIFEST;
export const CACHE=STATIC?'default':'no-store';
export const normDeg=d=>{d%=360;if(d>180)d-=360;if(d<=-180)d+=360;return d;};
let _id=Date.now()%1e6;
export const newId=(p='i')=>p+(++_id).toString(36)+Math.random().toString(36).slice(2,5);
export function el(spec,attrs,...kids){
const m=/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i.exec(spec)||[];
const node=document.createElement(m[1]||'div');
for(const part of(m[2]||'').match(/[.#][\w-]+/g)||[]){
if(part[0]==='.')node.classList.add(part.slice(1));else node.id=part.slice(1);
}
if(attrs&&(typeof attrs!=='object'||attrs instanceof Node||Array.isArray(attrs))){kids.unshift(attrs);attrs=null;}
for(const[k,v]of Object.entries(attrs||{})){
if(v==null||v===false)continue;
if(k.startsWith('on')&&typeof v==='function')node.addEventListener(k.slice(2),v);
else if(k==='style'&&typeof v==='object')Object.assign(node.style,v);
else if(k==='text')node.textContent=v;
else if(k==='html')node.innerHTML=v;
else if(k in node&&typeof v!=='string')node[k]=v;
else node.setAttribute(k,v===true?'':v);
}
for(const k of kids.flat(Infinity))if(k!=null&&k!==false)node.append(k instanceof Node?k:document.createTextNode(String(k)));
return node;
}
export function fmtM(cm,digits=1){
const m=cm/100;
return Math.abs(m)>=1000?(m/1000).toFixed(2)+' km':m.toFixed(digits)+' m';
}
export function download(name,data,type='application/json'){
const blob=data instanceof Blob?data:new Blob([data],{type});
const a=el('a',{href:URL.createObjectURL(blob),download:name});
document.body.append(a);a.click();a.remove();
setTimeout(()=>URL.revokeObjectURL(a.href),5000);
}
export function pickFile(accept){
return new Promise(res=>{
const i=el('input',{type:'file',accept});
i.onchange=()=>res(i.files[0]||null);
i.click();
});
}
export function storage(key,value){
try{
if(value===undefined){const v=localStorage.getItem(key);return v==null?null:JSON.parse(v);}
if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,JSON.stringify(value));
}catch(e){return null;}
return value;
}
export async function fetchJSON(url){
const r=await fetch(url,{cache:CACHE});
if(!r.ok)throw new Error(url+': HTTP '+r.status);
return r.json();
}
export function toast(msg,kind='info',ms=3500){
let box=document.getElementById('toasts');
if(!box){box=el('div#toasts');document.body.append(box);}
const t=el('div.toast.'+kind,msg);
box.append(t);
setTimeout(()=>{t.classList.add('out');setTimeout(()=>t.remove(),400);},ms);
}
export const debounce=(fn,ms)=>{let t;return(...a)=>{clearTimeout(t);t=setTimeout(()=>fn(...a),ms);};};
