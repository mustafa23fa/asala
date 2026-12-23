// AI Photo Editor: on-device auto enhance. Originals are never modified, no Gemini calls.
(()=>{
const items=[];let busy=false,seq=0,urls=[],open=null;
const box=$('#edList');
document.head.insertAdjacentHTML('beforeend',`<style>
.ed-tile{grid-column:1/-1}#edList{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ed-item{margin:0;min-width:0;position:relative;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:#fff}
.ed-item img,.ed-ph{display:block;width:100%;aspect-ratio:1;object-fit:contain;background:var(--sand)}
.ed-item>button{position:absolute;top:6px;inset-inline-end:6px;width:34px;height:34px;border-radius:50%;border:0;background:#1c0509cc;color:#fff}
.ed-item figcaption{padding:8px;font-size:12px;overflow-wrap:anywhere}
#edView{position:fixed;inset:0;z-index:60;background:#120306;color:#fff;overflow:auto;padding:14px;text-align:center}#edView[hidden]{display:none}
#edView .cmp{position:relative;width:fit-content;max-width:100%;margin:auto}#edView .cmp img{display:block;max-width:100%;max-height:62vh}
#edA{position:absolute;inset:0;width:100%;height:100%}#edR{width:100%;margin:14px 0}</style>`);
box.insertAdjacentHTML('beforebegin','<button type="button" class="btn" id="edAll" hidden>حفظ كل الصور</button>');
document.body.insertAdjacentHTML('beforeend',`<div id="edView" hidden><div class="cmp" dir="ltr"><img id="edB" alt="الأصل"><img id="edA" alt="بعد التعديل"></div>
<input type="range" id="edR" dir="ltr" value="50"><p>حرّك الشريط: اليسار الأصل، اليمين بعد التعديل</p>
<button type="button" class="btn gold" id="edSave">حفظ الصورة</button><button type="button" class="btn ghost" id="edClose">إغلاق</button></div>`);
// decide what this photo needs; limits are tight so furniture colors stay true
function analyze(d){
 const h=new Array(256).fill(0),s=[0,0,0];let n=0,total=d.length/4;
 for(let i=0;i<d.length;i+=4){const r=d[i],g=d[i+1],b=d[i+2],y=(r*3+g*6+b)/10|0,mx=Math.max(r,g,b);h[y]++;
  if(y>80&&y<245&&(mx-Math.min(r,g,b))/mx<.33){s[0]+=r;s[1]+=g;s[2]+=b;n++;}}
 const pct=q=>{let c=0,i=0;for(;i<255;i++){c+=h[i];if(c>=total*q)break;}return i;};
 let lo=Math.min(pct(.005),18),hi=Math.max(pct(.995),220);if(lo<6)lo=0;if(hi>248)hi=255;
 const m=(s[0]+s[1]+s[2])/3,gain=s.map(v=>n>total*.03?Math.min(1.08,Math.max(.92,1+(m/v-1)*.6)):1);
 const med=Math.max(.05,(pct(.5)-lo)/(hi-lo));
 // only brighten when the whole scene is dark, not just dark wood
 const gamma=med<.42&&pct(.9)<200?Math.max(.72,Math.log(.46)/Math.log(med)):1;
 const note=[];if(gamma<.98)note.push('تفتيح');if(lo>0||hi<255)note.push('ضبط التباين');
 if(gain[2]-gain[0]>.02)note.push('تخفيف الاصفرار');if(gain[0]-gain[2]>.02)note.push('تخفيف الزرقة');
 return{lo,hi,gain,gamma,note:note.join('، ')||'الصورة جيدة، بدون تغيير يذكر'};
}
// tone curve works on brightness only, scaling R,G,B together so hues are kept
function apply(d,p){
 const t=new Float32Array(256);for(let y=0;y<256;y++)t[y]=255*Math.pow(Math.min(1,Math.max(0,(y-p.lo)/(p.hi-p.lo))),p.gamma)/(y||1);
 const[gr,gg,gb]=p.gain;
 for(let i=0;i<d.length;i+=4){const r=d[i]*gr,g=d[i+1]*gg,b=d[i+2]*gb,y=Math.min(255,(r*3+g*6+b)/10|0),f=Math.min(t[y],255/Math.max(r,g,b,1));d[i]=r*f;d[i+1]=g*f;d[i+2]=b*f;}
}
// p: undefined = analyze and apply, null = original
async function render(file,max,p,q=.9){
 const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
 const k=Math.min(1,max/Math.max(bmp.width,bmp.height));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*k));c.height=Math.max(1,Math.round(bmp.height*k));
 const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,c.width,c.height);bmp.close();
 if(p!==null){const im=x.getImageData(0,0,c.width,c.height);p=p||analyze(im.data);apply(im.data,p);x.putImageData(im,0,0);}
 const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',q));c.width=c.height=0;
 if(!blob)throw new Error('toBlob failed');return{blob,p};
}
function count(){
 const ok=items.filter(i=>i.p).length;
 $('#edCount').textContent=items.length?`تم تعديل ${ok} من ${items.length} (الإصدار 3)`:'اختر أي عدد من الصور (الإصدار 3)';
 $('#edClear').hidden=!items.length;$('#edAll').hidden=!ok;
}
function paint(it){
 it.el.className='ed-item';
 it.el.innerHTML=`${it.url?`<img src="${it.url}" alt="" loading="lazy">`:'<div class="ed-ph"></div>'}<button type="button" aria-label="حذف">✕</button>
 <figcaption><b>${it.failed?'تعذرت قراءتها':it.p?'تم التعديل، اضغط للمقارنة':'جاري التعديل…'}</b><br>${it.p?esc(it.p.note):''}</figcaption>`;count();
}
async function pump(){
 if(busy)return;busy=true;let it;
 while((it=items.find(i=>!i.p&&!i.failed))){
  try{const r=await render(it.file,420);it.p=r.p;it.url=URL.createObjectURL(r.blob);}catch(e){it.failed=true;logErr('editor',e);}
  if(items.includes(it))paint(it);else if(it.url)URL.revokeObjectURL(it.url);
 }
 busy=false;
}
async function save(it){
 const{blob}=await render(it.file,8192,it.p,.93),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=it.file.name.replace(/\.[^.]+$/,'')+'-asala.jpg';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('#edPick').onchange=e=>{[...e.target.files].forEach(file=>{const it={id:++seq,file,el:document.createElement('figure')};it.el.dataset.id=it.id;items.push(it);box.appendChild(it.el);paint(it);});e.target.value='';pump();};
box.onclick=async e=>{
 const el=e.target.closest('.ed-item');if(!el)return;const it=items.find(i=>i.id===+el.dataset.id);
 if(e.target.tagName==='BUTTON'){if(it.url)URL.revokeObjectURL(it.url);items.splice(items.indexOf(it),1);el.remove();count();return;}
 if(!it.p)return;
 try{const a=await render(it.file,1600,it.p),b=await render(it.file,1600,null);
  urls.forEach(URL.revokeObjectURL);urls=[a,b].map(r=>URL.createObjectURL(r.blob));
  open=it;$('#edA').src=urls[0];$('#edB').src=urls[1];$('#edR').value=50;slide();$('#edView').hidden=false;}
 catch(x){toast('تعذر فتح الصورة');logErr('editor',x);}
};
const slide=()=>$('#edA').style.clipPath=`inset(0 0 0 ${$('#edR').value}%)`;
$('#edR').oninput=slide;$('#edClose').onclick=()=>$('#edView').hidden=true;
$('#edSave').onclick=async()=>{try{await save(open);toast('تم الحفظ في التنزيلات ✅');}catch(x){toast('تعذر الحفظ');logErr('save',x);}};
$('#edAll').onclick=async()=>{const b=$('#edAll'),list=items.filter(i=>i.p);let n=0,bad=0;b.disabled=true;
 for(const it of list){b.textContent=`جاري الحفظ ${++n} / ${list.length}`;try{await save(it);}catch(x){bad++;logErr('save',x);}await sleep(600);}
 b.disabled=false;b.textContent='حفظ كل الصور';toast(bad?`تعذر حفظ ${bad}`:'تم الحفظ في التنزيلات ✅');};
$('#edClear').onclick=()=>{if(!confirm('حذف كل الصور من المحرر؟'))return;items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));items.length=0;box.innerHTML='';count();};
count();
})();
