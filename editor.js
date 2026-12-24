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
// STYLE is measured from the owner's own before/after edit of a sofa photo
const STYLE={"c":[[0.0,43.0,74.0,105.0,130.0,148.0,167.0,183.0,198.0,209.0,221.0,232.0,241.0,248.0,254.0,255.0,255.0],[0.0,43.0,74.0,100.0,120.0,141.0,159.0,175.0,188.0,201.0,212.0,223.0,233.0,242.0,249.0,254.0,255.0],[1.0,36.0,66.0,90.0,108.0,129.0,149.0,165.0,178.0,192.0,204.0,216.0,227.0,237.0,246.0,250.0,255.0]],"sat":1.049,"m0":127,"m1":189};
// strength follows the photo: darker gets more, already bright gets less
function analyze(d){
 const h=new Array(256).fill(0),total=d.length/4;
 for(let i=0;i<d.length;i+=4)h[(d[i]*3+d[i+1]*6+d[i+2])/10|0]++;
 let n=0,med=0;for(;med<255;med++){n+=h[med];if(n>=total/2)break;}
 const k=Math.round(Math.min(1.15,Math.max(.15,(STYLE.m1-med)/(STYLE.m1-STYLE.m0)))*100)/100;
 return{k,note:`أسلوبك: إضاءة وألوان زاهية (قوة ${Math.round(k*100)}%)`};
}
function apply(d,p){
 const lut=STYLE.c.map(c=>{const t=new Uint8ClampedArray(256);for(let v=0;v<256;v++){const x=v/255*16,j=Math.min(15,x|0),y=c[j]+(c[j+1]-c[j])*(x-j);t[v]=v+p.k*(y-v);}return t;});
 const s=1+(STYLE.sat-1)*p.k;
 for(let i=0;i<d.length;i+=4){const r=lut[0][d[i]],g=lut[1][d[i+1]],b=lut[2][d[i+2]],y=.3*r+.6*g+.1*b;d[i]=y+(r-y)*s;d[i+1]=y+(g-y)*s;d[i+2]=y+(b-y)*s;}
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
 $('#edCount').textContent=items.length?`تم تعديل ${ok} من ${items.length} (الإصدار 4)`:'اختر أي عدد من الصور (الإصدار 4)';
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
