// AI Photo Editor: upload and preview. Originals are never modified.
(()=>{
const items=[];let busy=false,seq=0,zurl='';
const LABEL={queued:'في الانتظار',reading:'جاري التجهيز',ready:'جاهزة للمعاينة',failed:'تعذرت قراءتها'};
const box=$('#edList');
function count(){
 const done=items.filter(i=>i.state==='ready'||i.state==='failed').length;
 $('#edCount').textContent=items.length?`تم تجهيز ${done} من ${items.length}`:'اختر أي عدد من الصور';
 $('#edClear').hidden=!items.length;
}
// update one card only, so large batches stay smooth
function paint(it){
 it.el.className='ed-item '+it.state;
 it.el.innerHTML=`${it.url?`<img src="${it.url}" alt="${esc(it.file.name)}" loading="lazy" decoding="async">`:'<div class="ed-ph"></div>'}
 <button type="button" data-act="del" aria-label="حذف الصورة">✕</button>
 <figcaption><b>${LABEL[it.state]}</b><small dir="ltr">${it.w?it.w+' × '+it.h:esc(it.file.name)}</small>
 ${it.state==='failed'?'<button type="button" data-act="retry">إعادة المحاولة</button>':''}</figcaption>`;
 count();
}
async function scale(file,max){
 // imageOrientation applies the phone's EXIF rotation
 const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
 const w=bmp.width,h=bmp.height,k=Math.min(1,max/Math.max(w,h));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*k));c.height=Math.max(1,Math.round(h*k));
 const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,c.width,c.height);bmp.close();
 const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88));c.width=c.height=0;
 if(!blob)throw new Error('toBlob failed');
 return{w,h,url:URL.createObjectURL(blob)};
}
// one image at a time, small thumbnails: keeps phone memory low
async function pump(){
 if(busy)return;busy=true;let it;
 while((it=items.find(i=>i.state==='queued'))){
  it.state='reading';paint(it);
  try{const p=await scale(it.file,420);
   if(!items.includes(it)){URL.revokeObjectURL(p.url);continue;}
   Object.assign(it,p,{state:'ready'});}
  catch(e){it.state='failed';logErr('editor',e);}
  if(items.includes(it))paint(it);
 }
 busy=false;
}
$('#edPick').onchange=e=>{
 const files=[...e.target.files];e.target.value='';
 files.forEach(file=>{const it={id:++seq,file,state:'queued',el:document.createElement('figure')};
  it.el.dataset.id=it.id;items.push(it);box.appendChild(it.el);paint(it);});
 pump();
};
box.onclick=async e=>{
 const el=e.target.closest('.ed-item');if(!el)return;
 const it=items.find(i=>i.id===+el.dataset.id),act=e.target.dataset.act;
 if(act==='del'){if(it.url)URL.revokeObjectURL(it.url);items.splice(items.indexOf(it),1);el.remove();count();}
 else if(act==='retry'){it.state='queued';paint(it);pump();}
 else if(e.target.tagName==='IMG'){
  // the large preview is built only when opened
  try{const p=await scale(it.file,1600);if(zurl)URL.revokeObjectURL(zurl);zurl=p.url;openZoom(zurl);}
  catch(x){toast('تعذر فتح الصورة');logErr('editor',x);}
 }
};
$('#edClear').onclick=()=>{if(!confirm('حذف كل الصور من المحرر؟'))return;items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));items.length=0;box.innerHTML='';count();};
count();
})();
