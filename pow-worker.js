'use strict';
const enc=new TextEncoder(),hex=b=>[...new Uint8Array(b)].map(v=>v.toString(16).padStart(2,'0')).join(''),sha=async v=>hex(await crypto.subtle.digest('SHA-256',v));
self.onmessage=async({data:d})=>{try{
if(d.mode==='pow'){let c=d.worker,n=0;for(;;){const h=await sha(enc.encode(d.salt+d.nonce+c));n++;c+=d.workers;if(h.startsWith('0000')){postMessage({type:'found',hash:h});return}if((n&511)===0){postMessage({type:'hashes',count:n});n=0}}}
if(d.mode==='remaining'){
const size=16*1024*1024,mem=new Uint32Array(size);let seed=parseInt(d.stageOneHash.slice(0,8),16)>>>0;
for(let i=0;i<size;i++){seed=(Math.imul(seed^i,1664525)+1013904223)>>>0;mem[i]=seed}
const rounds=2048,perRound=1024;
for(let r=0;r<rounds;r++){for(let j=0;j<perRound;j++){seed=(Math.imul(seed^(r+j),1664525)+1013904223)>>>0;const a=seed&(size-1),b=(a+104729)&(size-1);mem[a]=(mem[a]^mem[b]^seed)>>>0}if((r&31)===0)postMessage({type:'progress',progress:r/rounds*.44})}
const memHash=await crypto.subtle.digest('SHA-256',mem),key=await crypto.subtle.importKey('raw',memHash,'PBKDF2',false,['deriveBits']);
const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:enc.encode(d.salt),iterations:120000,hash:'SHA-512'},key,512),stageTwo=hex(bits);
postMessage({type:'progress',progress:.46});
const mod=(1n<<521n)-1n;let x=BigInt('0x'+stageTwo.slice(0,64))%mod;if(x<2n)x=5n;
for(let i=0;i<150000;i++){x=x*x%mod;if(i%3000===0)postMessage({type:'progress',progress:.46+.54*i/150000})}
const proof=await sha(enc.encode(d.salt+d.nonce+d.stageOneHash+stageTwo+x.toString(16)));postMessage({type:'progress',progress:1});postMessage({type:'done',proof})
}}catch(e){postMessage({type:'error',message:String(e)})}};