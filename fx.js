// motion: intro, ripple, 3D tilt
(()=>{
document.body.insertAdjacentHTML('beforeend','<div id="intro"><img src="icon-red-512.png" alt=""></div>');
setTimeout(()=>document.getElementById('intro')?.remove(),1800);
addEventListener('pointerdown',e=>{
 if(e.target.closest('button,.btn,label')){const r=document.createElement('i');r.className='rip';r.style.left=e.clientX+'px';r.style.top=e.clientY+'px';document.body.append(r);setTimeout(()=>r.remove(),600);}
 const t=e.target.closest('.tile');if(!t)return;const b=t.getBoundingClientRect();
 t.style.setProperty('--ry',((e.clientX-b.left)/b.width-.5)*18+'deg');t.style.setProperty('--rx',(.5-(e.clientY-b.top)/b.height)*18+'deg');
 const up=()=>{t.style.removeProperty('--rx');t.style.removeProperty('--ry');};addEventListener('pointerup',up,{once:true});addEventListener('pointercancel',up,{once:true});
},true);
})();
