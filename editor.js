// AI Photo Editor: on-device auto enhance. Originals are never modified, no Gemini calls.
(()=>{
const items=[];let busy=false,seq=Date.now(),urls=[],open=null;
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
box.insertAdjacentHTML('beforebegin','<button type="button" class="btn ghost" id="edAI" hidden>أعد القص والترشيح</button><button type="button" class="btn ghost" id="edDups" hidden></button><button type="button" class="btn gold" id="edStudio" hidden>نقل الصور إلى التمبلت</button><button type="button" class="btn" id="edAll" hidden>حفظ كل الصور</button>');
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
// similar shots: tolerant to hand movement and small zoom; sharpness picks the best
async function sig(blob){
 const bmp=await createImageBitmap(blob),px=n=>{const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';x.drawImage(bmp,0,0,n,n);return x.getImageData(0,0,n,n).data;};
 const lum=d=>Float32Array.from({length:d.length/4},(_,i)=>d[i*4]*.3+d[i*4+1]*.6+d[i*4+2]*.1),d=px(32),g=lum(px(256)),rgb=[0,0,0];
 for(let i=0;i<d.length;i+=4)for(let c=0;c<3;c++)rgb[c]+=d[i+c]/1024;
 let q=0;for(let i=257;i<g.length-257;i++){const l=4*g[i]-g[i-1]-g[i+1]-g[i-256]-g[i+256];q+=l*l;}bmp.close();return{v:lum(d),rgb,q,m:new Map()};
}
function corr(a,b){
 let best=0;
 for(const z of[.85,.92,1,1.09,1.18])for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
  let n=0,p=0,q=0,pp=0,qq=0,pq=0;
  for(let y=0;y<32;y+=2){const Y=Math.round((y-16)*z+16+dy);if(Y<0||Y>31)continue;for(let x=0;x<32;x+=2){const X=Math.round((x-16)*z+16+dx);if(X<0||X>31)continue;const u=a[y*32+x],w=b[Y*32+X];n++;p+=u;q+=w;pp+=u*u;qq+=w*w;pq+=u*w;}}
  if(n>120)best=Math.max(best,(pq-p*q/n)/Math.sqrt((pp-p*p/n)*(qq-q*q/n)||1));
 }
 return best;
}
function similar(a,b){
 if(!a.m.has(b))a.m.set(b,a.rgb.every((c,i)=>Math.abs(c-b.rgb[i])<35)&&Math.max(corr(a.v,b.v),corr(b.v,a.v))>.77);
 return a.m.get(b);
}
// Gemini result (g = set, ai = its pick) wins over the local comparison
function group(list){
 const sets=[];for(const i of list.filter(i=>i.v)){const g=sets.find(g=>i.g?g[0].g===i.g:!g[0].g&&g.some(x=>similar(x,i)));g?g.push(i):sets.push([i]);}
 sets.forEach((g,n)=>{const best=g.find(i=>i.star)||g.find(i=>i.ai)||g.reduce((a,b)=>b.q>a.q?b:a);g.forEach(i=>{i.set=n;i.dup=i!==best;i.many=g.length>1;});});
}
// one request for the whole batch
async function aiGroup(list){
 const parts=[{text:'These are furniture photos for a shop, numbered. Group photos showing the same item from nearly the same viewpoint (duplicates or retakes). A clearly different angle, a close-up detail or a different item is a separate group. In each group pick the best one: sharp, whole product visible, well framed. Return JSON only: {"groups":[{"photos":[1,2],"best":2}]} covering every photo. Also give for EVERY photo a crop frame as "crops":[{"photo":1,"box":[ymin,xmin,ymax,xmax]}] on a 0-1000 scale, in this shop style: tight around the main furniture (or the whole furniture set) so it fills the frame, with a small even margin; remove empty floor, ceiling, walls, plants and partial neighbouring items at the edges; NEVER cut any part of the main furniture, its legs or cushions.'}];
 for(const[n,it]of list.entries()){const small=(await render(it.file,640,{...it.p,box:null})).blob,data=await new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.readAsDataURL(small);});parts.push({text:'Photo '+(n+1)},{inline_data:{mime_type:'image/jpeg',data}});}
 const t=await gemini(parts,{max:4000,temp:0,json:true,pref:'flash'},jobMsg),o=JSON.parse(t.replace(/```json|```/g,'').trim()),tag=Date.now();
 o.groups.forEach((g,k)=>g.photos.forEach(n=>{const it=list[n-1];if(it){it.g=`${tag}-${k}`;it.ai=n===g.best;it.star=false;}}));
 (o.crops||[]).forEach(({photo,box})=>{const it=list[photo-1];if(!it||it.manual||!Array.isArray(box))return;const[a,b,c,d]=box.map(v=>v/1000),x=[Math.max(0,b-.02),Math.max(0,a-.02),Math.min(1,d+.02),Math.min(1,c+.02)],area=(x[2]-x[0])*(x[3]-x[1]);
  // refuse crops that would turn a scene into a small detail
  it.p={...it.p,box:area>=.4&&area<.97?x:null};});
}
let showDups=false;
// pictures stay saved until deleted or sent to the template (separate DB, archive untouched)
const edb=new Promise((res,rej)=>{const r=indexedDB.open('asala-editor',1);r.onupgradeneeded=()=>r.result.createObjectStore('imgs',{keyPath:'id'});r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
const store=async f=>{const d=await edb;return new Promise((res,rej)=>{const t=d.transaction('imgs','readwrite'),q=f(t.objectStore('imgs'));t.oncomplete=()=>res(q&&q.result);t.onerror=t.onabort=()=>rej(t.error);});};
const keep=it=>store(o=>o.put({id:it.id,file:it.file,p:it.p,tried:it.tried,manual:it.manual,star:it.star,g:it.g,ai:it.ai})).catch(e=>{toast('تعذر حفظ الصور، ربما المساحة ممتلئة');logErr('edStore',e);});
function add(o){const it={...o,el:document.createElement('figure')};it.el.dataset.id=it.id;items.push(it);box.appendChild(it.el);paint(it);return it;}
function clearAll(){items.forEach(i=>i.url&&URL.revokeObjectURL(i.url));items.length=0;box.innerHTML='';count();store(o=>o.clear()).catch(e=>logErr('edStore',e));}
// tilt from long near-vertical lines; returns 0 when not confident
function tilt(bmp){
 const k=600/Math.max(bmp.width,bmp.height),w=Math.round(bmp.width*k),h=Math.round(bmp.height*k),c=document.createElement('canvas');c.width=w;c.height=h;
 const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(bmp,0,0,w,h);const d=x.getImageData(0,0,w,h).data,g=new Float32Array(w*h),pts=[];
 for(let i=0;i<w*h;i++)g[i]=d[i*4]*.3+d[i*4+1]*.6+d[i*4+2]*.1;
 for(let y=1;y<h-1;y++)for(let X=1;X<w-1;X++){const i=y*w+X,gx=g[i-w+1]+2*g[i+1]+g[i+w+1]-g[i-w-1]-2*g[i-1]-g[i+w-1],gy=g[i+w-1]+2*g[i+w]+g[i+w+1]-g[i-w-1]-2*g[i-w]-g[i-w+1];
  if(Math.abs(gx)>40&&Math.abs(gx)>3*Math.abs(gy))pts.push(X,y);}
 if(pts.length<400)return 0;
 const sc=[];let best=0,ba=0;
 for(let a=-8;a<=8;a+=.25){const t=Math.tan(a*Math.PI/180),bin=new Float32Array(w+2*h);for(let i=0;i<pts.length;i+=2)bin[Math.round(pts[i]-pts[i+1]*t)+h]++;
  let v=0;for(const n of bin)v+=n*n;sc.push(v);if(v>best){best=v;ba=a;}}
 const mid=sc.sort((a,b)=>a-b)[sc.length>>1];
 return best/mid>1.12&&Math.abs(ba)>=.5&&Math.abs(ba)<=6?ba:0;
}
// p: undefined = analyze and apply, null = original
async function render(file,max,p,q=.9){
 const bmp=await createImageBitmap(file,{imageOrientation:'from-image'});
 const k=Math.min(1,max/Math.max(bmp.width,bmp.height));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(bmp.width*k));c.height=Math.max(1,Math.round(bmp.height*k));
 const x=c.getContext('2d',{willReadFrequently:true});x.imageSmoothingQuality='high';
 const a=p===null?0:p?p.a||0:tilt(bmp),r=Math.abs(a)*Math.PI/180,W=c.width,H=c.height,z=Math.cos(r)+Math.sin(r)*Math.max(W/H,H/W);
 x.translate(W/2,H/2);x.rotate(a*Math.PI/180);x.scale(z,z);x.drawImage(bmp,-W/2,-H/2,W,H);x.setTransform(1,0,0,1,0,0);bmp.close();
 if(p!==null){const im=x.getImageData(0,0,c.width,c.height);p=p||{...analyze(im.data),a};apply(im.data,p);x.putImageData(im,0,0);}
 let o=c;if(p&&p.box){const[x0,y0,x1,y1]=p.box;o=document.createElement('canvas');o.width=Math.round((x1-x0)*c.width);o.height=Math.round((y1-y0)*c.height);o.getContext('2d').drawImage(c,x0*c.width,y0*c.height,o.width,o.height,0,0,o.width,o.height);}
 const blob=await new Promise(r=>o.toBlob(r,'image/jpeg',q));c.width=c.height=o.width=o.height=0;
 if(!blob)throw new Error('toBlob failed');return{blob,p};
}
function count(){
 const ok=items.filter(i=>i.p).length;
 $('#edCount').textContent=items.length?`تم تعديل ${ok} من ${items.length} (الإصدار 12)`:'اختر أي عدد من الصور (الإصدار 12)';
 $('#edClear').hidden=!items.length;$('#edAll').hidden=$('#edStudio').hidden=!ok;
 group(items);const n=items.filter(i=>i.dup).length;
 items.forEach(i=>{i.el.hidden=i.dup&&!showDups;const t=i.el.querySelector('.tag2');if(t)t.innerHTML=!i.many?'':i.dup?'متكررة <button type="button" data-act="star">اعتمدها</button>':'⭐ المرشحة';});
 $('#edAI').hidden=!items.some(i=>i.v);$('#edDups').hidden=!n;$('#edDups').textContent=showDups?'إخفاء المتكررات':`عرض المتكررات (${n})`;
}
function paint(it){
 it.el.className='ed-item';
 it.el.innerHTML=`${it.url?`<img src="${it.url}" alt="" loading="lazy">`:'<div class="ed-ph"></div>'}<button type="button" aria-label="حذف" data-act="del">✕</button>
 <figcaption><b>${it.failed?'تعذرت قراءتها':it.p?'تم التعديل، اضغط للمقارنة':'جاري التعديل…'}</b><br>${it.p?esc(it.p.note)+(it.p.a?`، تعديل ميلان ${Math.abs(it.p.a)}°`:'، بدون تدوير')+(it.p.box?'، مقصوصة':''):''}<div class="tag2"></div>${it.p?'<button type="button" class="btn ghost sm" data-act="cut">✂️ قص</button>':''}</figcaption>`;count();
}
async function pump(){
 if(busy)return;busy=true;let it;
 while((it=items.find(i=>!i.url&&!i.failed))){
  try{const r=await render(it.file,420,it.p);it.p=r.p;it.url=URL.createObjectURL(r.blob);Object.assign(it,await sig(r.blob));}catch(e){it.failed=true;logErr('editor',e);}
  if(items.includes(it)){paint(it);if(!it.failed)await keep(it);}else if(it.url)URL.revokeObjectURL(it.url);
 }
 busy=false;autoCrop();
}
async function thumb(it){const r=await render(it.file,420,it.p);URL.revokeObjectURL(it.url);it.url=URL.createObjectURL(r.blob);paint(it);keep(it);}
// one Gemini request per 20 new photos: crop boxes + best shot
async function autoCrop(all){
 const list=items.filter(i=>i.p&&(all||!i.tried));if(!list.length||jobRun)return;jobStart('القص الذكي');
 try{for(let k=0;k<list.length&&!cancelled;k+=20){const part=list.slice(k,k+20);part.forEach(i=>i.tried=true);await aiGroup(part);for(const i of part)if(items.includes(i))await thumb(i);}toast('تم القص والترشيح ✅');}
 catch(x){toast('القص ما خدمش: '+x.message);logErr('crop',x);list.forEach(i=>i.url&&keep(i));}
 jobEnd();
}
async function save(it){
 const{blob}=await render(it.file,8192,it.p,.93),a=document.createElement('a');
 a.href=URL.createObjectURL(blob);a.download=it.file.name.replace(/\.[^.]+$/,'')+'-asala.jpg';
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$('#edPick').onchange=e=>{[...e.target.files].forEach(file=>keep(add({id:++seq,file})));e.target.value='';pump();};
box.onclick=async e=>{
 const el=e.target.closest('.ed-item');if(!el)return;const it=items.find(i=>i.id===+el.dataset.id);
 if(e.target.dataset.act==='cut'){cutOpen(it);return;}
 if(e.target.dataset.act==='star'){items.filter(x=>x.set===it.set).forEach(x=>{x.star=x===it;keep(x);});count();return;}
 if(e.target.tagName==='BUTTON'){if(it.url)URL.revokeObjectURL(it.url);items.splice(items.indexOf(it),1);el.remove();count();store(o=>o.delete(it.id));return;}
 if(!it.p)return;
 try{const a=await render(it.file,1600,it.p),b=await render(it.file,1600,null);
  urls.forEach(URL.revokeObjectURL);urls=[a,b].map(r=>URL.createObjectURL(r.blob));
  open=it;$('#edA').src=urls[0];$('#edB').src=urls[1];$('#edR').value=50;slide();$('#edView').hidden=false;}
 catch(x){toast('تعذر فتح الصورة');logErr('editor',x);}
};
const slide=()=>$('#edA').style.clipPath=`inset(0 0 0 ${$('#edR').value}%)`;
$('#edR').oninput=slide;$('#edA').onload=()=>{const c=!!(open&&open.p.box);$('#edB').hidden=false;$('#edA').style.objectFit=c?'contain':'fill';$('#edA').style.background=c?'#120306':'';};$('#edClose').onclick=()=>$('#edView').hidden=true;
$('#edSave').onclick=async()=>{try{await save(open);toast('تم الحفظ في التنزيلات ✅');}catch(x){toast('تعذر الحفظ');logErr('save',x);}};
$('#edAll').onclick=async()=>{const b=$('#edAll'),list=items.filter(i=>i.p&&!i.dup);let n=0,bad=0;b.disabled=true;
 for(const it of list){b.textContent=`جاري الحفظ ${++n} / ${list.length}`;try{await save(it);}catch(x){bad++;logErr('save',x);}await sleep(600);}
 b.disabled=false;b.textContent='حفظ كل الصور';toast(bad?`تعذر حفظ ${bad}`:'تم الحفظ في التنزيلات ✅');};
// hand the edited copies to the existing template studio
$('#edStudio').onclick=async()=>{
 if(jobRun)return toast('انتظر انتهاء العملية الجارية');
 if(busy)return toast('انتظر لين يكمل تعديل كل الصور');
 const list=items.filter(i=>i.p&&!i.dup),size=+$('#stSize').value,max=size?Math.max(size,2400):8192,files=[];
 jobStart('نقل الصور إلى التمبلت');
 try{for(const it of list){if(cancelled)break;jobMsg(`تجهيز ${files.length+1} / ${list.length}`);
   const{blob}=await render(it.file,max,it.p,.93);
   files.push(new File([blob],String(files.length+1).padStart(3,'0')+'-'+it.file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));}
  if(!cancelled){$('#stPick').onchange({target:{files}});go('studio');toast(`تم نقل ${files.length} صورة ✅`);clearAll();}
 }catch(x){toast('تعذر نقل الصور');logErr('toStudio',x);}
 jobEnd();
};
$('#edClear').onclick=()=>{if(confirm('حذف كل الصور من المحرر؟'))clearAll();};
// manual fallback for tilt, half a degree per tap
$('#edSave').insertAdjacentHTML('beforebegin','<div class="row"><button type="button" class="btn ghost" data-r="-0.5">⟲ ميلان</button><button type="button" class="btn ghost" data-r="0.5">⟳ ميلان</button></div>');
document.querySelectorAll('#edView [data-r]').forEach(btn=>btn.onclick=async()=>{const it=open;it.p.a=Math.max(-8,Math.min(8,(it.p.a||0)+Number(btn.dataset.r)));
 const big=await render(it.file,1600,it.p),small=await render(it.file,420,it.p);URL.revokeObjectURL(urls[0]);urls[0]=URL.createObjectURL(big.blob);$('#edA').src=urls[0];
 URL.revokeObjectURL(it.url);it.url=URL.createObjectURL(small.blob);paint(it);keep(it);});
$('#edSave').insertAdjacentHTML('beforebegin','<button type="button" class="btn ghost" id="edCrop">إلغاء / إرجاع القص</button>');
$('#edCrop').onclick=async()=>{const it=open,p=it.p;if(p.box){it.old=p.box;it.p={...p,box:null};}else if(it.old)it.p={...p,box:it.old};else return toast('لا يوجد قص لهذه الصورة');
 const big=await render(it.file,1600,it.p);URL.revokeObjectURL(urls[0]);urls[0]=URL.createObjectURL(big.blob);$('#edA').src=urls[0];await thumb(it);};
store(o=>o.getAll()).then(l=>{l.forEach(add);pump();}).catch(e=>logErr('edRestore',e));
$('#edAI').onclick=()=>{if(jobRun||busy)return toast('انتظر انتهاء العملية الجارية');autoCrop(true);};
$('#edDups').onclick=()=>{showDups=!showDups;count();};
count();
// full auto on the add page: board photo + product photos, two Gemini calls as before
$('#formWrap .card').insertAdjacentHTML('afterend',`<div class="card"><div class="step"><i>★</i>تجهيز تلقائي كامل</div>
<label class="btn ghost">صور المنتج<input type="file" id="auPick" accept="image/*" multiple hidden></label><p class="muted" id="auInfo">صوّر اللوحة فوق، ثم اختر صور المنتج</p>
<button type="button" class="btn gold" id="auRun">جهّز كل شيء</button><div id="auOut" class="thumbs"></div><details id="auDupBox" class="more" hidden><summary>الصور المتكررة المستبعدة</summary><div id="auDup" class="thumbs"></div></details><button type="button" class="btn" id="auShare" hidden>حفظ الصور مرة ثانية</button></div>`);
let auFiles=[],ready=[];
$('#auPick').onchange=e=>{auFiles=[...e.target.files];$('#auInfo').textContent=`تم اختيار ${auFiles.length} صورة`;};
$('#auRun').onclick=async()=>{
 if(jobRun)return toast('انتظر انتهاء العملية الجارية');
 if(!imgData||!auFiles.length)return toast('اختر صورة اللوحة وصور المنتج');
 await $('#analyze').onclick();
 const f=getForm();if(cancelled||(!f.name&&!f.code))return toast('لم تُستخرج البيانات، أعد المحاولة');
 jobStart('تعديل صور المنتج');ready=[];$('#auOut').innerHTML='';$('#auShare').hidden=true;
 try{const list=[];
  for(const file of auFiles){if(cancelled)break;jobMsg(`تعديل ${list.length+1} / ${auFiles.length}`);
   try{const r=await render(file,420);list.push({file,p:r.p,blob:r.blob,...await sig(r.blob)});}catch(x){logErr('auto',x);}}
  if(list.length&&!cancelled)try{await aiGroup(list);}catch(x){logErr('aiGroup',x);toast('ترشيح Gemini ما خدمش، استعملت المقارنة المحلية');}
  group(list);const best=list.filter(i=>!i.dup),tpl=await tplLoad(),o=stOpts();
  for(const it of best){if(cancelled)break;jobMsg(`تركيب التمبلت ${ready.length+1} / ${best.length}`);
   const b=await bmp((await render(it.file,o.size||8192,it.p,.93)).blob),c=stDraw(b,tpl,o,o.size);
   const out=await new Promise(res=>c.toBlob(res,'image/jpeg',.92));c.width=c.height=0;
   ready.push(new File([out],`${String(f.code||'asala').replace(/[^\w-]+/g,'_')}-${ready.length+1}.jpg`,{type:'image/jpeg'}));}
  const out=list.filter(i=>i.dup);$('#auDupBox').hidden=!out.length;$('#auDup').innerHTML=out.map(i=>`<div class="th"><img src="${URL.createObjectURL(i.blob)}" alt=""></div>`).join('');
  photos.length=0;for(const x of ready.slice(0,12))photos.push(await compress(x,1000,.72));
  renderPhotos();dirty=true;$('#auOut').innerHTML=photos.map(u=>`<div class="th"><img src="${u}" alt=""></div>`).join('');$('#auShare').hidden=!ready.length;
  $('#auInfo').textContent=`جاهزة ${ready.length} صورة، واستُبعدت ${list.length-best.length} متكررة`;
 }catch(x){toast('تعذر تجهيز الصور');logErr('auto',x);}
 const stop=cancelled;jobEnd();if(!stop)await saveReady();if(!stop){await $('#genPost').onclick();toast('راجع البيانات والمنشور ثم احفظ المنتج');}
};
// straight to the phone (Download folder, shown in the gallery), no share menu
async function saveReady(){
 for(const x of ready){const a=document.createElement('a');a.href=URL.createObjectURL(x);a.download=x.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);await sleep(600);}
 if(ready.length)toast(`تم حفظ ${ready.length} صورة على الجهاز ✅`);
}
$('#auShare').onclick=saveReady;
// a new product starts with a clean auto card
['#newp','#homeAdd','nav [data-go=add]'].forEach(q=>$(q).addEventListener('click',()=>{auFiles=[];ready=[];$('#auOut').innerHTML=$('#auDup').innerHTML='';$('#auDupBox').hidden=$('#auShare').hidden=true;$('#auInfo').textContent='صوّر اللوحة فوق، ثم اختر صور المنتج';}));
$('#auDup').onclick=ev=>{if(ev.target.tagName==='IMG')openZoom(ev.target.src);};
// invoice: product list and customer / employee fields
const F=[['iplace','📦 مكان السحب'],['icust'],['iphone','📱 رقم الهاتف'],['iaddr','📍 العنوان'],['iinst'],['iemp','🧑‍💼 الموظف'],['ienum','🔢 الرقم الوظيفي']];
const lab=(id,t,m='')=>`<label>${t}<input id="${id}" ${m}></label>`;
$('#itrans').closest('label').firstChild.textContent='قيمة النقل';
$('#itrans').closest('label').insertAdjacentHTML('afterend',lab('iinst','قيمة التركيب','inputmode="decimal"'));
$('#icust').closest('label').firstChild.textContent='اسم الزبون';
$('#icust').closest('label').insertAdjacentHTML('afterend',lab('iphone','رقم الهاتف','inputmode="tel"')+lab('iaddr','العنوان')+lab('iplace','مكان السحب')+'<div class="g2">'+lab('iemp','اسم الموظف')+lab('ienum','الرقم الوظيفي')+'</div><label class="chk"><input type="checkbox" id="isub"><span>إظهار الكود الفرعي للبنود</span></label>');
const extra=['iplace','iphone','iaddr','iinst','iemp','ienum'];
try{const v=JSON.parse(localStorage.getItem('invx')||'{}');extra.forEach(k=>$('#'+k).value=v[k]||'');$('#isub').checked=!!v.sub;}catch{}
const keepInv=()=>{try{localStorage.setItem('invx',JSON.stringify({...Object.fromEntries(extra.map(k=>[k,$('#'+k).value])),sub:$('#isub').checked}));}catch{}updateSums();};
$('#invoice').addEventListener('input',keepInv);
$('#invNew').addEventListener('click',()=>{if(!cart.length){extra.forEach(k=>$('#'+k).value='');keepInv();}});
window.invExtra=()=>({install:$('#iinst').value,showSub:$('#isub').checked,info:F.filter(x=>x[1]).map(([id,t])=>[t,$('#'+id).value])});
$('#isearch').closest('.search').insertAdjacentHTML('beforebegin','<button type="button" class="btn gold" id="ipick">اختر من قائمة المنتجات</button>');
$('#ipick').onclick=async()=>{window.pickAll=!window.pickAll;$('#ipick').textContent=window.pickAll?'إغلاق القائمة':'اختر من قائمة المنتجات';const l=await searchInv();if(window.pickAll&&!l.length)toast('الأرشيف فارغ');};
// post: look at the product photos
window.postExtra=()=>[{text:'تعليمات لها الأولوية: انظر إلى صور المنتج المرفقة واستخرج ٣ نقاط قوة ظاهرة فعلاً (التصميم، التفاصيل، شكل القماش أو الخشب، الراحة الظاهرة)، واكتب كل نقطة في فقرة قصيرة منفصلة. لا تخترع خامة أو مواصفة غير ظاهرة ولا مذكورة. ممنوع البدء بعبارة «لو تبي تجدد» أو ما يشبهها، وابدأ من ميزة خاصة بهذا المنتج.'},...photos.slice(0,4).map(u=>({inline_data:{mime_type:'image/jpeg',data:u.split(',')[1]}}))];
// cleaner add page: one main card, one main button
const card=$('#auRun').parentElement,first=$('#camIn').closest('.card');first.before(card);
card.classList.add('auhero');card.querySelector('.step').after(...[...first.children].filter(n=>!n.classList.contains('step')));first.remove();
document.head.insertAdjacentHTML('beforeend',`<style>#ires{max-height:50vh;overflow:auto}
#add .auhero{border:0;box-shadow:0 10px 30px #3a0a1418}#add .auhero .row label,#add label[for],#add .auhero>label.btn{border:1.5px dashed var(--line);background:transparent;box-shadow:none;border-radius:16px}
#add .auhero #auRun{width:100%;min-height:56px;font-size:17px;border-radius:18px}#add #analyze,#add #auShare,#add [data-copy],#add #newp{background:transparent;border:0;box-shadow:none;color:inherit;text-decoration:underline;font-size:13px}</style>`);
// manual crop screen
document.head.insertAdjacentHTML('beforeend',`<style>#cutView{position:fixed;inset:0;z-index:61;background:#120306;color:#fff;overflow:auto;padding:14px;text-align:center}#cutView[hidden]{display:none}
#cutWrap{position:relative;width:fit-content;margin:auto;overflow:hidden}#cutWrap img{display:block;max-width:100%;max-height:60vh;pointer-events:none}
#cutBox{position:absolute;border:2px solid #fff;box-shadow:0 0 0 999px #000a;touch-action:none}#cutBox i{position:absolute;width:34px;height:34px;background:#d9b45b;border-radius:50%;touch-action:none}
#cutView .btn{margin:6px 3px}</style>`);
document.body.insertAdjacentHTML('beforeend',`<div id="cutView" hidden><p>اسحب الإطار، أو كبّره من الزوايا</p><div id="cutWrap" dir="ltr"><img id="cutImg" alt=""><div id="cutBox">
<i data-h="00" style="left:0;top:0"></i><i data-h="10" style="right:0;top:0"></i><i data-h="01" style="left:0;bottom:0"></i><i data-h="11" style="right:0;bottom:0"></i></div></div>
<div>${[['حر',0],['أصلي',-1],['1:1',1],['4:5',.8],['16:9',1.7778]].map(([t,v])=>`<button type="button" class="btn ghost sm" data-ratio="${v}">${t}</button>`).join('')}</div>
<button type="button" class="btn gold" id="cutOk">اعتماد القص</button><button type="button" class="btn ghost" id="cutNo">إلغاء</button></div>`);
let cut=null,r=[0,0,1,1],ratio=0,drag=null;
const draw=()=>Object.assign($('#cutBox').style,{left:r[0]*100+'%',top:r[1]*100+'%',width:(r[2]-r[0])*100+'%',height:(r[3]-r[1])*100+'%'});
async function cutOpen(it){
 const{blob}=await render(it.file,1600,{...it.p,box:null}),img=$('#cutImg');URL.revokeObjectURL(img.src);img.src=URL.createObjectURL(blob);
 cut=it;ratio=0;r=it.p.box?[...it.p.box]:[0,0,1,1];draw();$('#cutView').hidden=false;
}
$('#cutBox').onpointerdown=e=>{drag={h:e.target.dataset.h,x:e.clientX,y:e.clientY,r:[...r]};$('#cutBox').setPointerCapture(e.pointerId);};
$('#cutBox').onpointerup=$('#cutBox').onpointercancel=()=>drag=null;
$('#cutBox').onpointermove=e=>{
 if(!drag)return;const b=$('#cutWrap').getBoundingClientRect(),dx=(e.clientX-drag.x)/b.width,dy=(e.clientY-drag.y)/b.height,o=drag.r,cl=(v,a,z)=>Math.max(a,Math.min(z,v));
 if(!drag.h){const x=cl(o[0]+dx,0,1-(o[2]-o[0])),y=cl(o[1]+dy,0,1-(o[3]-o[1]));r=[x,y,x+o[2]-o[0],y+o[3]-o[1]];}
 else{const R=drag.h[0]==='1',B=drag.h[1]==='1',ax=R?o[0]:o[2],ay=B?o[1]:o[3],maxW=R?1-ax:ax,maxH=B?1-ay:ay;
  let w=cl((R?o[2]+dx:o[0]+dx)-ax,-1,1),h=cl((B?o[3]+dy:o[1]+dy)-ay,-1,1);w=cl(R?w:-w,.15,maxW);h=cl(B?h:-h,.15,maxH);
  if(ratio){const k=b.width/b.height/ratio;h=w*k;if(h>maxH){h=maxH;w=h/k;}}
  r=[R?ax:ax-w,B?ay:ay-h,R?ax+w:ax,B?ay+h:ay];}
 draw();
};
$('#cutView').addEventListener('click',e=>{const v=e.target.dataset.ratio;if(v===undefined)return;
 const b=$('#cutWrap').getBoundingClientRect(),I=b.width/b.height;ratio=+v<0?I:+v;
 if(!ratio)return;const w=Math.min(1,ratio/I),h=Math.min(1,I/ratio);r=[(1-w)/2,(1-h)/2,(1+w)/2,(1+h)/2];draw();});
$('#cutNo').onclick=()=>$('#cutView').hidden=true;
$('#cutOk').onclick=async()=>{const full=r[2]-r[0]>.995&&r[3]-r[1]>.995;cut.p={...cut.p,box:full?null:[...r]};cut.manual=true;cut.tried=true;$('#cutView').hidden=true;await thumb(cut);toast('تم القص ✅');};
// phone back button: close what is open, then return home; from home it exits
let armed=false,skip=false;
const top1=()=>['cutView','edView','zoom'].find(id=>!$('#'+id).hidden),deep=()=>!!top1()||!$('#home').classList.contains('on');
const arm=()=>{if(deep()){if(!armed){history.pushState({a:1},'');armed=true;}}else if(armed){armed=false;skip=true;history.back();}};
new MutationObserver(arm).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class','hidden']});
addEventListener('pointerup',arm);
addEventListener('popstate',()=>{
 if(skip){skip=false;return;}armed=false;const o=top1();
 if(o)$('#'+o).hidden=true;
 else if($('#edit')?.classList.contains('on'))$('#editBack').click();
 else if($('#product')?.classList.contains('on'))go('archive');
 else if(!$('#home').classList.contains('on'))go('home');
});
})();
