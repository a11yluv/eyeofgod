(() => {
  'use strict';
  const key='eyeofgod.clearance.v9', assessment='eyeofgod.assessment.v5';
  const recovery=document.getElementById('session-recovery');
  function clearSession(){[key,assessment,'eyeofgod.clearance','eyeofgod.clearance.v2','eyeofgod.clearance.v3','eyeofgod.clearance.v4','eyeofgod.clearance.v5','eyeofgod.clearance.v6','eyeofgod.clearance.v7','eyeofgod.clearance.v8','eyeofgod.assessment.v1','eyeofgod.assessment.v2','eyeofgod.assessment.v3','eyeofgod.assessment.v4'].forEach(k=>sessionStorage.removeItem(k));}
  function reset(){clearSession();location.replace(new URL('index.html?retry=1',document.baseURI).href);}
  function fail(message){document.documentElement.classList.add('eyeofgod-recovery');recovery.hidden=false;document.getElementById('session-recovery-message').textContent=message;}
  let clearance;try{clearance=JSON.parse(sessionStorage.getItem(key)||'null');}catch(e){fail('The browser could not read this verification session. Return to the gate and try again.');return;}
  const token=new URL(location.href).searchParams.get('eg')||'';
  if(!clearance||clearance.version!==9||typeof clearance.proof!=='string'||!/^[a-f0-9]{64}$/i.test(clearance.proof)||typeof clearance.token!=='string'||!/^[A-HJ-NP-Z2-9]{8}$/.test(clearance.token)||token!==clearance.token){clearSession();fail('This verification session is missing, expired, or from an older version. Return to the gate to verify again.');return;}
  window.eyeOfGodAssessment=(()=>{try{return JSON.parse(sessionStorage.getItem(assessment)||'null');}catch(_){return null;}})();
  window.eyeOfGodResetVerification=reset;
  document.getElementById('reset-verification').addEventListener('click',reset);
  document.getElementById('retry-verification').addEventListener('click',reset);
  const marks=document.querySelectorAll('.eye-mark');
  window.addEventListener('pointermove',event=>marks.forEach(mark=>{const pupil=mark.querySelector('.eye-pupil');if(!pupil)return;const r=mark.getBoundingClientRect(),x=(event.clientX-(r.left+r.width/2))/Math.max(1,r.width/2),y=(event.clientY-(r.top+r.height/2))/Math.max(1,r.height/2),range=Number(mark.dataset.pupilRange)||4;pupil.style.transform='translate3d('+Math.round(Math.max(-1,Math.min(1,x))*range)+'px,'+Math.round(Math.max(-1,Math.min(1,y))*range*.34)+'px,0)';}),{passive:true});
})();