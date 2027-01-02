(() => {
'use strict';
const API='https://eog-api.eyeofgods.workers.dev/api/v1/themes',PROFILE_KEY='eyeofgod.theme-profile.v1',DEVICE_KEY='eyeofgod.theme-device-key.v1',MAX_THEMES=8;
const root=document.documentElement,dialog=document.getElementById('eog-theme-dialog'),open=document.getElementById('eog-theme-open');if(!dialog||!open)return;
const $=id=>document.getElementById(id),mode=$('eog-theme-mode'),bg=$('eog-theme-background'),accent=$('eog-theme-accent'),accentValue=$('eog-theme-accent-value'),name=$('eog-theme-name'),custom=$('eog-custom-theme-controls'),saved=$('eog-theme-saved'),swatches=$('eog-theme-swatches'),banner=$('eog-theme-preview-banner'),caption=$('eog-theme-preview-caption'),status=$('eog-theme-status');
const parse=v=>{try{return JSON.parse(v)}catch(_){return null}},hex=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
function valid(t){return !!t&&['black','white','custom'].includes(t.mode)&&['black','white'].includes(t.background)&&typeof t.name==='string'&&t.name.length<=32&&(t.mode!=='custom'||hex(t.accent))}
function normalise(v){if(!v||v.schemaVersion!==1||!valid(v.activeTheme))return null;return{schemaVersion:1,updatedAt:typeof v.updatedAt==='string'?v.updatedAt:new Date(0).toISOString(),activeTheme:v.activeTheme,savedThemes:Array.isArray(v.savedThemes)?v.savedThemes.filter(t=>valid(t)&&t.mode==='custom').slice(0,MAX_THEMES):[]}}
function initial(){try{return normalise(parse(localStorage.getItem(PROFILE_KEY)||'null'))}catch(_){return null}}
let profile=initial()||{schemaVersion:1,updatedAt:new Date().toISOString(),activeTheme:{mode:'black',background:'black',accent:'#ededed',name:'Black'},savedThemes:[]};
const message=s=>status.textContent=s;
function persist(){profile.updatedAt=new Date().toISOString();try{localStorage.setItem(PROFILE_KEY,JSON.stringify(profile))}catch(_){message('Local storage unavailable; preview remains active for this page.')}}
function rgb(x){return{r:parseInt(x.slice(1,3),16),g:parseInt(x.slice(3,5),16),b:parseInt(x.slice(5,7),16)}}
function hsl({r,g,b}){r/=255;g/=255;b/=255;const M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2;let h=0,s=0;if(M!==m){const d=M-m;s=l>.5?d/(2-M-m):d/(M+m);if(M===r)h=(g-b)/d+(g<b?6:0);else if(M===g)h=(b-r)/d+2;else h=(r-g)/d+4;h/=6}return{h:h*360,s,l}}
function toHex(h,s,l){h=((h%360)+360)%360/360;const f=(p,q,t)=>{if(t<0)t++;if(t>1)t--;if(t<1/6)return p+(q-p)*6*t;if(t<1/2)return q;if(t<2/3)return p+(q-p)*(2/3-t)*6;return p};let r,g,b;if(!s)r=g=b=l;else{const q=l<.5?l*(1+s):l+s-l*s,p=2*l-q;r=f(p,q,h+1/3);g=f(p,q,h);b=f(p,q,h-1/3)}return'#'+[r,g,b].map(v=>Math.round(v*255).toString(16).padStart(2,'0')).join('')}
function lum(x){const c=rgb(x),f=v=>{v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4)};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)}
function contrast(x){const l=lum(x);return 1.05/(l+.05)>=(l+.05)/.05?'#fff':'#000'}
function palette(t){
 const background=t.mode==='white'?'white':t.background;
 let main=t.mode==='white'?'#171717':t.mode==='black'?'#ededed':t.accent;
 let h=hsl(rgb(main)),lightness=h.l;
 if(background==='black'){
   while(lum(main)<.18&&lightness<.92){lightness=Math.min(.92,lightness+.05);main=toHex(h.h,h.s,lightness)}
 }else{
   while(lum(main)>.16&&lightness>.08){lightness=Math.max(.08,lightness-.05);main=toHex(h.h,h.s,lightness)}
 }
 h=hsl(rgb(main));
 const hover=toHex(h.h,h.s,background==='black'?Math.min(.92,Math.max(.68,h.l+.13)):Math.max(.12,Math.min(.38,h.l-.12)));
 const soft=toHex(h.h,Math.min(.32,h.s*.38),background==='black'?.16:.94);
 const second=toHex(h.h+34,Math.min(.85,Math.max(.35,h.s)),background==='black'?.58:.42);
 return{main,hover,soft,second,text:contrast(main),gradient:'linear-gradient(125deg,'+main+' 0%,'+second+' 100%)'};
}
function preview(t,p){banner.style.backgroundImage=p.gradient;swatches.textContent='';[p.main,p.second,p.hover,p.soft,t.background==='black'?'#000':'#fff'].forEach(c=>{const n=document.createElement('span');n.className='eog-theme-swatch';n.style.backgroundColor=c;swatches.append(n)});caption.textContent=t.mode==='custom'?t.name+' · '+t.background+' canvas · palette generated locally':t.mode.charAt(0).toUpperCase()+t.mode.slice(1)+' theme'}
function apply(t){if(!valid(t))return;const background=t.mode==='white'?'white':t.background,p=palette(t);root.dataset.eogTheme=t.mode;root.dataset.eogBackground=background;root.style.setProperty('--eog-accent',p.main);root.style.setProperty('--eog-accent-strong',p.hover);root.style.setProperty('--eog-accent-soft',p.soft);root.style.setProperty('--eog-accent-contrast',p.text);root.style.setProperty('--eog-accent-gradient',p.gradient);document.querySelectorAll('meta[name="theme-color"]').forEach(m=>m.content=background==='black'?'#000000':'#ffffff');mode.value=t.mode;bg.value=background;if(t.mode==='custom'){accent.value=t.accent;name.value=t.name}accentValue.textContent=(t.accent||p.main).toUpperCase();custom.hidden=t.mode!=='custom';preview(t,p)}
function formTheme(){if(mode.value==='black')return{mode:'black',background:'black',accent:'#ededed',name:'Black'};if(mode.value==='white')return{mode:'white',background:'white',accent:'#171717',name:'White'};return{mode:'custom',background:bg.value==='white'?'white':'black',accent:hex(accent.value)?accent.value.toLowerCase():'#7c5cff',name:name.value.trim().slice(0,32)||'My theme'}}
function renderSaved(){const old=saved.value;saved.textContent='';const o=document.createElement('option');o.value='';o.textContent=profile.savedThemes.length?'Choose a saved custom theme':'No saved custom themes yet';saved.append(o);profile.savedThemes.forEach(t=>{const n=document.createElement('option');n.value=t.id;n.textContent=t.name;saved.append(n)});if(profile.savedThemes.some(t=>t.id===old))saved.value=old}
function saveLocal(){const t=formTheme();profile.activeTheme=t;if(t.mode==='custom'){const old=profile.savedThemes.find(x=>x.name===t.name),v={...t,id:old?.id||crypto.randomUUID()};profile.savedThemes=[v,...profile.savedThemes.filter(x=>x.id!==v.id)].slice(0,MAX_THEMES)}persist();apply(t);renderSaved();message('Saved on this device.');return profile}
function deviceKey(){try{let k=localStorage.getItem(DEVICE_KEY);if(!/^[a-f0-9]{64}$/i.test(k||'')){const b=new Uint8Array(32);crypto.getRandomValues(b);k=Array.from(b,x=>x.toString(16).padStart(2,'0')).join('');localStorage.setItem(DEVICE_KEY,k)}return k}catch(_){throw Error('Enable browser storage before syncing themes.')}}
async function bucket(method,body){const r=await fetch(API,{method,headers:{accept:'application/json','X-EOG-Theme-Key':deviceKey(),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',credentials:'omit',mode:'cors',redirect:'error'}),p=await r.json().catch(()=>({}));if(!r.ok||p.ok!==true)throw Error((p.error||'theme_sync_failed')+' (HTTP '+r.status+')');return p}
async function sync(){saveLocal();const b=$('eog-theme-sync');b.disabled=true;message('Saving unencrypted preferences to the private bucket…');try{const r=await bucket('PUT',profile);message(r.archive?.created?'Synced. Older revisions were ZIP-archived; current themes remain live.':'Synced to the bucket without EOG PGP encryption.')}catch(e){message('Local save succeeded; bucket sync failed: '+e.message)}finally{b.disabled=false}}
async function load(){const b=$('eog-theme-load');b.disabled=true;message('Loading from the private bucket…');try{const r=await bucket('GET'),v=normalise(r.theme);if(!v){message('No theme synced for this device key yet.');return}profile=v;persist();apply(profile.activeTheme);renderSaved();message('Theme loaded from the private bucket.')}catch(e){message('Bucket load failed: '+e.message)}finally{b.disabled=false}}
function exportBackup(){saveLocal();const blob=new Blob([JSON.stringify(profile,null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='eog-theme-backup-'+new Date().toISOString().slice(0,10)+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Backup exported. The device sync key is not included.')}
function importBackup(file){const reader=new FileReader();reader.onload=()=>{const v=normalise(parse(String(reader.result||'')));if(!v){message('That is not a valid EOG theme backup.');return}profile=v;persist();apply(profile.activeTheme);renderSaved();message('Imported locally. Sync it to the bucket to make it available here.')};reader.onerror=()=>message('Could not read backup.');reader.readAsText(file)}
open.addEventListener('click',()=>{apply(profile.activeTheme);renderSaved();if(dialog.showModal)dialog.showModal();else dialog.setAttribute('open','');mode.focus()});$('eog-theme-close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('close',()=>{
 const keyField=$('eog-theme-sync-key');
 if(keyField){keyField.value='';keyField.type='password'}
});
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
mode.addEventListener('change',()=>apply(formTheme()));[bg,accent,name].forEach(x=>x.addEventListener('input',()=>{mode.value='custom';custom.hidden=false;apply(formTheme())}));
saved.addEventListener('change',()=>{const t=profile.savedThemes.find(x=>x.id===saved.value);if(t){mode.value='custom';bg.value=t.background;accent.value=t.accent;name.value=t.name;apply(t)}});
$('eog-theme-copy-key').addEventListener('click',async()=>{
  try {
    const key=deviceKey();
    if(!navigator.clipboard?.writeText)throw new Error('clipboard_unavailable');
    await navigator.clipboard.writeText(key);
    message('Private sync key copied. Paste it into the theme settings on your other device.');
  } catch (_) {
    const input=$('eog-theme-sync-key');
    try {
      input.value=deviceKey();
      input.type='text';
      input.focus();
      input.select();
      message('Clipboard access is unavailable. Your key is shown in the field; copy it manually and keep it private.');
    } catch (error) {
      message('Could not access this browser\'s sync key: '+error.message);
    }
  }
});
$('eog-theme-use-key').addEventListener('click',async()=>{
  const input=$('eog-theme-sync-key');
  const key=input.value.trim();
  if(!/^[a-f0-9]{64}$/i.test(key)){message('Enter a 64-character hexadecimal sync key.');return}
  try {
    localStorage.setItem(DEVICE_KEY,key.toLowerCase());
    input.value='';
    input.type='password';
    message('Sync key set. Loading the matching theme profile…');
    await load();
  } catch (error) {
    message('Could not set this sync key: '+error.message);
  }
});
$('eog-theme-save').addEventListener('click',saveLocal);$('eog-theme-sync').addEventListener('click',sync);$('eog-theme-load').addEventListener('click',load);$('eog-theme-export').addEventListener('click',exportBackup);$('eog-theme-import').addEventListener('click',()=>$('eog-theme-import-file').click());$('eog-theme-import-file').addEventListener('change',e=>{if(e.target.files?.[0])importBackup(e.target.files[0]);e.target.value=''});
apply(profile.activeTheme);renderSaved();
})();