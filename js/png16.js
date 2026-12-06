async function inflate(bytes){
const ds=new DecompressionStream('deflate');
const stream=new Blob([bytes]).stream().pipeThrough(ds);
return new Uint8Array(await new Response(stream).arrayBuffer());
}
export async function decodePNG(buf){
const u8=new Uint8Array(buf),dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength);
if(dv.getUint32(0)!==0x89504e47)throw new Error('not a PNG');
let pos=8,width=0,height=0,depth=8,ctype=0,interlace=0;
const idat=[];
while(pos<u8.length){
const len=dv.getUint32(pos),type=String.fromCharCode(...u8.subarray(pos+4,pos+8));
const body=u8.subarray(pos+8,pos+8+len);
if(type==='IHDR'){
const h=new DataView(body.buffer,body.byteOffset,body.byteLength);
width=h.getUint32(0);height=h.getUint32(4);depth=body[8];ctype=body[9];interlace=body[12];
}else if(type==='IDAT')idat.push(body);
else if(type==='IEND')break;
pos+=12+len;
}
if(interlace)throw new Error('interlaced PNG not supported');
const channels={0:1,2:3,4:2,6:4}[ctype];
if(!channels||(depth!==8&&depth!==16))throw new Error('unsupported PNG type '+ctype+'/'+depth);
let total=0;
for(const c of idat)total+=c.length;
const z=new Uint8Array(total);
let o=0;
for(const c of idat){z.set(c,o);o+=c.length;}
const raw=await inflate(z);
const bpp=channels*depth/8,stride=width*bpp;
const out=new Uint8Array(stride*height);
let prev=new Uint8Array(stride);
for(let y=0;y<height;y++){
const f=raw[y*(stride+1)],src=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1));
const row=out.subarray(y*stride,(y+1)*stride);
for(let i=0;i<stride;i++){
const a=i>=bpp?row[i-bpp]:0,b=prev[i],c=i>=bpp?prev[i-bpp]:0;
let v=src[i];
switch(f){
case 1:v+=a;break;
case 2:v+=b;break;
case 3:v+=(a+b)>>1;break;
case 4:{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);v+=pa<=pb&&pa<=pc?a:pb<=pc?b:c;break;}
}
row[i]=v;
}
prev=row;
}
if(depth===8)return{width,height,channels,depth,data:out};
const d16=new Uint16Array(width*height*channels);
for(let i=0;i<d16.length;i++)d16[i]=(out[2*i]<<8)|out[2*i+1];
return{width,height,channels,depth,data:d16};
}
