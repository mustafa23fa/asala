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
</style>`);
box.insertAdjacentHTML('beforebegin','<button type="button" class="btn ghost" id="edAI" hidden>أعد القص والترشيح</button><button type="button" class="btn ghost" id="edDups" hidden></button><button type="button" class="btn gold" id="edStudio" hidden>نقل الصور إلى التمبلت</button><button type="button" class="btn" id="edAll" hidden>حفظ كل الصور</button>');
document.body.insertAdjacentHTML('beforeend',`<div id="edView" hidden><header><button type="button" id="edClose">✕</button><span id="edN"></span></header><img id="edA" alt=""><div class="edt"></div></div>`);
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
 const parts=[{text:'These are furniture photos for a shop, numbered. Group photos showing the same item from nearly the same viewpoint (duplicates or retakes). A clearly different angle, a close-up detail or a different item is a separate group. In each group pick the best one: sharp, whole product visible, well framed. Return JSON only: {"groups":[{"photos":[1,2],"best":2}]} covering every photo. Also give for EVERY photo a crop frame as "crops":[{"photo":1,"box":[ymin,xmin,ymax,xmax]}] on a 0-1000 scale, in this shop style: loose around the main furniture (or the whole furniture set) so it fills the frame, leaving generous breathing space on all sides; remove empty floor, ceiling, walls, plants and partial neighbouring items at the edges; NEVER cut any part of the main furniture, its legs or cushions.'}];
 for(const[n,it]of list.entries()){const small=it.p.box?(await render(it.file,420,{...it.p,box:null})).blob:await(await fetch(it.url)).blob(),data=await new Promise(res=>{const r=new FileReader();r.onload=()=>res(r.result.split(',')[1]);r.readAsDataURL(small);});parts.push({text:'Photo '+(n+1)},{inline_data:{mime_type:'image/jpeg',data}});}
 const t=await gemini(parts,{max:4000,temp:0,json:true,pref:'lite'},()=>{}),o=JSON.parse(t.replace(/```json|```/g,'').trim()),tag=Date.now();
 o.groups.forEach((g,k)=>g.photos.forEach(n=>{const it=list[n-1];if(it){it.g=`${tag}-${k}`;it.ai=n===g.best;it.star=false;}}));
 (o.crops||[]).forEach(({photo,box})=>{const it=list[photo-1];if(!it||it.manual||!Array.isArray(box))return;const[a,b,c,d]=box.map(v=>v/1000),x=[Math.max(0,b-.08),Math.max(0,a-.08),Math.min(1,d+.08),Math.min(1,c+.08)],area=(x[2]-x[0])*(x[3]-x[1]);
  // refuse crops that would turn a scene into a small detail
  it.p={...it.p,box:area>=.4&&area<.7?x:null};});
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
 $('#edCount').textContent=items.length?`تم تعديل ${ok} من ${items.length} (الإصدار 14)`:'اختر أي عدد من الصور (الإصدار 14)';
 $('#edClear').hidden=!items.length;$('#edAll').hidden=$('#edStudio').hidden=!ok;
 group(items);const n=items.filter(i=>i.dup).length;
 items.forEach(i=>{i.el.hidden=i.dup&&!showDups;const t=i.el.querySelector('.tag2');if(t)t.innerHTML=!i.many?'':i.dup?'متكررة <button type="button" data-act="star">اعتمدها</button>':'⭐ المرشحة';});
 $('#edAI').hidden=!items.some(i=>i.v);$('#edDups').hidden=!n;$('#edDups').textContent=showDups?'إخفاء المتكررات':`عرض المتكررات (${n})`;
}
function paint(it){
 it.el.className='ed-item';
 it.el.innerHTML=`${it.url?`<img src="${it.url}" alt="" loading="lazy">`:'<div class="ed-ph"></div>'}<button type="button" aria-label="حذف" data-act="del">✕</button>
 <figcaption><b>${it.failed?'تعذرت قراءتها':it.p?'تم التعديل، اضغط للمقارنة':'جاري التعديل…'}</b><br>${it.p?esc(it.p.note)+(it.p.a?`، تعديل ميلان ${Math.abs(it.p.a)}°`:'، بدون تدوير')+(it.p.box?'، مقصوصة':''):''}<div class="tag2"></div>${it.p?'<button type="button" class="btn ghost sm" data-act="cut">قص</button>':''}</figcaption>`;count();
}
async function pump(){
 if(busy)return;busy=true;let it;
 while((it=items.find(i=>!i.url&&!i.failed))){
  try{const r=await render(it.file,420,it.p);it.p=r.p;it.url=URL.createObjectURL(r.blob);Object.assign(it,await sig(r.blob));}catch(e){it.failed=true;logErr('editor',e);}
  if(items.includes(it)){paint(it);if(!it.failed)await keep(it);}else if(it.url)URL.revokeObjectURL(it.url);
 }
 busy=false;autoCrop();
}
async function thumb(it){const r=await render(it.file,420,it.p);URL.revokeObjectURL(it.url);it.url=URL.createObjectURL(r.blob);paint(it);if(items.includes(it))keep(it);}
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
 show(it);
};
let showing=0;
async function show(it,orig){const n=++showing;open=it;const{blob}=await render(it.file,1600,orig?null:it.p);if(n!==showing)return;
 URL.revokeObjectURL(urls[0]);urls=[URL.createObjectURL(blob)];$('#edA').src=urls[0];const l=listOf(it).filter(i=>i.p);$('#edN').textContent=(orig?'الأصل · ':'')+`${l.indexOf(it)+1} / ${l.length}`;$('#edView').hidden=false;}
$('#edClose').onclick=()=>$('#edView').hidden=true;
$('#edAll').onclick=async()=>{const b=$('#edAll'),list=chosen(items);let n=0,bad=0;b.disabled=true;
 for(const it of list){b.textContent=`جاري الحفظ ${++n} / ${list.length}`;try{await save(it);}catch(x){bad++;logErr('save',x);}await sleep(600);}
 b.disabled=false;b.textContent='حفظ كل الصور';toast(bad?`تعذر حفظ ${bad}`:'تم الحفظ في التنزيلات ✅');};
// hand the edited copies to the existing template studio
$('#edStudio').onclick=async()=>{
 if(jobRun)return toast('انتظر انتهاء العملية الجارية');
 if(busy)return toast('انتظر لين يكمل تعديل كل الصور');
 const list=chosen(items),size=+$('#stSize').value,max=size?Math.max(size,2400):8192,files=[];
 jobStart('نقل الصور إلى التمبلت');
 try{for(const it of list){if(cancelled)break;jobMsg(`تجهيز ${files.length+1} / ${list.length}`);
   const{blob}=await render(it.file,max,it.p,.93);
   files.push(new File([blob],String(files.length+1).padStart(3,'0')+'-'+it.file.name.replace(/\.[^.]+$/,'')+'.jpg',{type:'image/jpeg'}));}
  if(!cancelled){$('#stPick').onchange({target:{files}});go('studio');toast(`تم نقل ${files.length} صورة ✅`);clearAll();}
 }catch(x){toast('تعذر نقل الصور');logErr('toStudio',x);}
 jobEnd();
};
$('#edClear').onclick=()=>{if(confirm('حذف كل الصور من المحرر؟'))clearAll();};
store(o=>o.getAll()).then(l=>{l.forEach(add);pump();}).catch(e=>logErr('edRestore',e));
$('#edAI').onclick=()=>{if(jobRun||busy)return toast('انتظر انتهاء العملية الجارية');autoCrop(true);};
$('#edDups').onclick=()=>{showDups=!showDups;count();};
count();
// full auto on the add page: board photo + product photos, two Gemini calls as before
$('#formWrap .card').insertAdjacentHTML('afterend',`<div class="card"><div class="step"><i>★</i>تجهيز تلقائي كامل</div>
<label class="btn ghost">صور المنتج<input type="file" id="auPick" accept="image/*" multiple hidden></label><p class="muted" id="auInfo">صوّر اللوحة فوق، ثم اختر صور المنتج</p>
<button type="button" class="btn gold" id="auRun">جهّز كل شيء</button><div id="auOut" class="thumbs"></div><details id="auDupBox" class="more" hidden><summary>الصور المتكررة المستبعدة</summary><div id="auDup" class="thumbs"></div></details><button type="button" class="btn" id="auShare" hidden>حفظ الصور</button></div>`);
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
 const stop=cancelled;jobEnd();if(!stop){await $('#genPost').onclick();toast('راجع البيانات والمنشور ثم احفظ المنتج');}
};
// straight to the phone (Download folder, shown in the gallery), no share menu
async function saveReady(){
 for(const x of ready){const a=document.createElement('a');a.href=URL.createObjectURL(x);a.download=x.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);await sleep(600);}
 if(ready.length)toast(`تم حفظ ${ready.length} صورة على الجهاز ✅`);
}
$('#auShare').onclick=saveReady;
// a new product starts with a clean auto card
const resetApp=window.resetForm;window.resetForm=(keep)=>{resetApp(keep);if(!keep){auFiles=[];ready=[];$('#auOut').innerHTML=$('#auDup').innerHTML='';$('#auDupBox').hidden=$('#auShare').hidden=true;$('#auInfo').textContent='صوّر اللوحة فوق، ثم اختر صور المنتج';}};
const openAdd=()=>{if(mode!=='edit'&&((dirty&&hasData())||(auFiles.length&&!ready.length)))go('add');else newProduct();};
[$('#homeAdd'),...document.querySelectorAll('nav [data-go=add]')].forEach(b=>b.onclick=openAdd);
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
// swipe or tap a side to move, like the gallery
function swipe(el,go){let x=null;el.draggable=false;el.onpointerdown=e=>x=e.clientX;el.onpointercancel=()=>x=null;el.onpointerup=e=>{if(x===null)return;const d=e.clientX-x,f=e.clientX/innerWidth;x=null;if(Math.abs(d)>40)go(d<0?1:-1);};}
document.head.insertAdjacentHTML('beforeend',`<style>#edView,#gv,#cutView{position:fixed;inset:0;z-index:61;background:#0d0506;color:#fff;display:flex;flex-direction:column;align-items:center;gap:10px;padding:10px}#edView[hidden],#gv[hidden],#cutView[hidden]{display:none}
#edView header,#gv header{display:flex;justify-content:space-between;width:100%;align-items:center}#edView button,#gv button,#cutView button{background:#ffffff14;color:#fff;border:0;border-radius:12px;padding:8px 11px;font:600 12px Cairo,sans-serif}
#edView>img,#gv>img{flex:1;min-height:0;width:100%;object-fit:contain;touch-action:none}.edt{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
#cutF{overflow:hidden;position:relative;touch-action:none;outline:2px solid #fff;margin:auto}#cutImg{position:absolute;left:0;top:0;max-width:none;transform-origin:0 0;pointer-events:none}
#cutS{position:absolute;border:2px solid #fff;box-shadow:0 0 0 999px #000a;pointer-events:none}#cutS i{position:absolute;width:32px;height:32px;background:#c9a24b;border-radius:8px;pointer-events:auto;touch-action:none}
nav .fab.on{background:linear-gradient(135deg,#f4e4b8,#c9a24b);color:#2a1a05}</style>`);
$('#edView .edt').innerHTML=[['cut','قص'],['l','⟲'],['r','⟳'],['o','الأصل'],['s','حفظ']].map(([k,t])=>`<button type="button" data-k="${k}">${t}</button>`).join('');
let orig=false;
swipe($('#edA'),d=>{const l=listOf(open).filter(i=>i.p),n=l[(l.indexOf(open)+d+l.length)%l.length];orig=false;if(n)show(n);});
$('#edView .edt').onclick=async e=>{const k=e.target.dataset.k,it=open;if(!k)return;
 if(k==='cut')cutOpen(it);else if(k==='o'){orig=!orig;show(it,orig);}else if(k==='s'){await save(it);toast('تم الحفظ ✅');}
 else{it.p.a=Math.max(-8,Math.min(8,(it.p.a||0)+(k==='l'?-.5:.5)));orig=false;await thumb(it);show(it);}};
document.body.insertAdjacentHTML('beforeend',`<div id="gv" hidden><header><button type="button" id="gvX">✕</button><span id="gvN"></span></header><img id="gvI" alt=""></div>
<div id="cutView" hidden><p>اسحب الزوايا، أو حرّك الصورة وكبّرها بصبعين</p><div id="cutF" dir="ltr"><img id="cutImg" alt=""><div id="cutS"><i data-h="00" style="left:0;top:0"></i><i data-h="10" style="right:0;top:0"></i><i data-h="01" style="left:0;bottom:0"></i><i data-h="11" style="right:0;bottom:0"></i></div></div><div class="edt" id="cutR">${[['حر',0],['أصلي',-1],['1:1',1],['4:5',.8],['3:4',.75],['16:9',1.7778]].map(([t,v])=>`<button type="button" data-ratio="${v}">${t}</button>`).join('')}</div><div class="edt"><button type="button" id="cutOk" style="background:#c9a24b;color:#1c0509">اعتماد القص</button><button type="button" id="cutNo">إلغاء</button></div></div>`);
let gl=[],gi=0;const gshow=d=>{gi=(gi+d+gl.length)%gl.length;$('#gvI').src=gl[gi];$('#gvN').textContent=`${gi+1} / ${gl.length}`;};
swipe($('#gvI'),gshow);$('#gvX').onclick=()=>$('#gv').hidden=true;
document.addEventListener('click',e=>{const img=e.target.closest('#auOut img,#auDup img,#photos img,#product img');if(!img)return;e.stopPropagation();e.preventDefault();
 const all=[...img.closest('#auOut,#auDup,#photos,#product').querySelectorAll('img')];gl=all.map(i=>i.src);gi=all.indexOf(img);$('#gv').hidden=false;gshow(0);},true);
let cut=null,W=0,H=0,z=1,tx=0,ty=0,base=1;const P=new Map(),CF=$('#cutF'),I=$('#cutImg');
function place(){const s=base*z;tx=Math.min(0,Math.max(W-I.naturalWidth*s,tx));ty=Math.min(0,Math.max(H-I.naturalHeight*s,ty));I.style.transform=`translate(${tx}px,${ty}px) scale(${s})`;}
let sel=[0,0,1,1],ratio=0;
const drawS=()=>Object.assign($('#cutS').style,{left:sel[0]+'px',top:sel[1]+'px',width:sel[2]-sel[0]+'px',height:sel[3]-sel[1]+'px'});
function frame(box){const iw=I.naturalWidth,ih=I.naturalHeight,a=iw/ih;W=Math.min(innerWidth-24,innerHeight*.6*a);H=W/a;CF.style.width=W+'px';CF.style.height=H+'px';base=W/iw;z=1;tx=ty=0;ratio=0;place();
 sel=box?[box[0]*W,box[1]*H,box[2]*W,box[3]*H]:[0,0,W,H];drawS();}
document.querySelectorAll('#cutS i').forEach(h=>{let o=null;
 h.onpointerdown=e=>{e.stopPropagation();h.setPointerCapture(e.pointerId);o={x:e.clientX,y:e.clientY,s:[...sel]};};
 h.onpointerup=h.onpointercancel=e=>{e.stopPropagation();o=null;};
 h.onpointermove=e=>{e.stopPropagation();if(!o)return;const R=h.dataset.h[0]==='1',B=h.dataset.h[1]==='1',ax=R?o.s[0]:o.s[2],ay=B?o.s[1]:o.s[3],maxW=R?W-ax:ax,maxH=B?H-ay:ay,min=70;
  let w=Math.min(maxW,Math.max(min,(R?o.s[2]-ax:ax-o.s[0])+(e.clientX-o.x)*(R?1:-1))),t=Math.min(maxH,Math.max(min,(B?o.s[3]-ay:ay-o.s[1])+(e.clientY-o.y)*(B?1:-1)));
  if(ratio){t=w/ratio;if(t>maxH){t=maxH;w=t*ratio;}}
  sel=[R?ax:ax-w,B?ay:ay-t,R?ax+w:ax,B?ay+t:ay];drawS();};});
async function cutOpen(it){const{blob}=await render(it.file,1600,{...it.p,box:null});URL.revokeObjectURL(I.src);I.src=URL.createObjectURL(blob);await I.decode();cut=it;$('#cutView').hidden=false;
 frame(it.p.box);}
CF.onpointerdown=e=>{CF.setPointerCapture(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);};
CF.onpointerup=CF.onpointercancel=e=>P.delete(e.pointerId);
CF.onpointermove=e=>{if(!P.has(e.pointerId))return;const o=[...P.values()],old=P.get(e.pointerId);P.set(e.pointerId,[e.clientX,e.clientY]);const n=[...P.values()];
 const mid=a=>[a.reduce((t,p)=>t+p[0],0)/a.length,a.reduce((t,p)=>t+p[1],0)/a.length];
 if(n.length<2){tx+=e.clientX-old[0];ty+=e.clientY-old[1];}else{const d=a=>Math.hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]),m=mid(o),k=mid(n),r=CF.getBoundingClientRect(),nz=Math.min(6,Math.max(1,z*d(n)/(d(o)||1))),f=nz/z;
  tx=k[0]-r.left-(m[0]-r.left-tx)*f;ty=k[1]-r.top-(m[1]-r.top-ty)*f;z=nz;}
 place();};
$('#cutR').onclick=e=>{const v=e.target.dataset.ratio;if(v===undefined)return;ratio=+v<0?W/H:+v;if(!ratio)return;const w=Math.min(W,H*ratio),h=w/ratio;sel=[(W-w)/2,(H-h)/2,(W+w)/2,(H+h)/2];drawS();};
$('#cutNo').onclick=()=>$('#cutView').hidden=true;
$('#cutOk').onclick=async()=>{const s=base*z,iw=I.naturalWidth*s,ih=I.naturalHeight*s,b=[(sel[0]-tx)/iw,(sel[1]-ty)/ih,(sel[2]-tx)/iw,(sel[3]-ty)/ih],full=b[2]-b[0]>.995&&b[3]-b[1]>.995;
 cut.p={...cut.p,box:full?null:b};cut.manual=cut.tried=true;$('#cutView').hidden=true;await thumb(cut);if(!$('#edView').hidden)show(cut);toast('تم القص ✅');};
// phone back button: close what is open, then return home; from home it exits
let armed=false,skip=false;
const top1=()=>['cutView','gv','edView','zoom'].find(id=>!$('#'+id).hidden),deep=()=>!!top1()||!$('#home').classList.contains('on');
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
const row=$('#camIn').closest('.row'),pick=$('#auPick').closest('label');row.append(pick);
const tile=(lb,t)=>{[...lb.childNodes].forEach(n=>{if(n.nodeName!=='INPUT')n.remove();});lb.insertAdjacentHTML('afterbegin',`<b>${t[0]}</b><span>${t[1]}</span>`);};
tile($('#camIn').closest('label'),['📷','صوّر اللوحة']);tile($('#galIn').closest('label'),['🏷️','لوحة من المعرض']);tile(pick,['🛋️','صور المنتج']);
$('#add .auhero .step').textContent='ابدأ من الصور';
const fold=document.createElement('details');fold.className='card more';fold.innerHTML='<summary>بيانات المنتج</summary>';$('#pf').before(fold);fold.append($('#pf'));
new MutationObserver(()=>{if(document.body.classList.contains('mode-edit'))fold.open=true;}).observe(document.body,{attributes:true,attributeFilter:['class']});
new MutationObserver(()=>{if(!$('#auShare').hidden)fold.open=true;}).observe($('#auShare'),{attributes:true,attributeFilter:['hidden']});
$('#analyze').addEventListener('click',()=>fold.open=true);
document.head.insertAdjacentHTML('beforeend',`<style>#add{background:#faf8f5}#add .card{box-shadow:none;border:1px solid #eee6da;border-radius:22px}#add #pf{border:0;padding:0;margin:0}#pf .step{display:none}
#add .auhero{background:transparent;border:0;padding:0;box-shadow:none}#add .auhero .step{justify-content:center;border:0;color:#8a7376;font-weight:600}
#add .auhero .row{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#add .auhero .row label{display:flex;flex-direction:column;justify-content:center;gap:4px;height:96px;margin:0;padding:6px;background:#fff;border:1px solid #eee6da;border-radius:20px;color:#4a2a30}
#add .auhero .row b{font-size:26px}#add .auhero .row span{font-size:11.5px;text-align:center}
#add .auhero #auRun{background:#5e1220;color:#fff;box-shadow:none;border-radius:999px;min-height:52px;font-size:16px}
#add .thumbs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#add .thumbs .th{width:auto;height:auto;aspect-ratio:1;border:0}#add .thumbs .th img{width:100%;height:100%;object-fit:cover}</style>`);
// ===== modern grid: you choose, the star only suggests =====
const ico=d=>`<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const D={cut:'M6 2v16h16M2 6h16v16',l:'M3 7v6h6M3.5 13a9 9 0 1 0 2-7L3 9',r:'M21 7v6h-6M20.5 13a9 9 0 1 1-2-7L21 9',o:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',s:'M12 3v12M7 11l5 5 5-5M5 21h14',x:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14',v:'M5 13l4 4L19 7'};
const tools=(k,t)=>`<button type="button" data-k="${k}">${ico(D[k])}<small>${t}</small></button>`;
let auList=[];
function listOf(it){return auList.includes(it)?auList:items;}
function chosen(l){const x=l.filter(i=>i.p&&i.sel);return x.length?x:l.filter(i=>i.p);}
group=function(list){
 const sets=[];for(const i of list.filter(i=>i.v)){const g=sets.find(g=>i.g?g[0].g===i.g:!g[0].g&&g.some(x=>similar(x,i)));g?g.push(i):sets.push([i]);}
 sets.forEach((g,n)=>{const best=g.find(i=>i.ai)||g.reduce((a,b)=>b.q>a.q?b:a);g.forEach(i=>{i.set=n;i.dup=false;i.best=i===best&&(g.length>1||!!i.ai);});});
};
function marks(l){group(l);l.forEach(i=>{i.el.classList.toggle('best',!!i.best);i.el.classList.toggle('sel',!!i.sel);i.el.hidden=false;});}
count=function(){
 const n=items.filter(i=>i.sel).length,ok=items.some(i=>i.p);marks(items);marks(auList);
 $('#edCount').textContent=items.length?`${items.length} صورة · المختارة ${n} (الإصدار 16)`:'اختر أي عدد من الصور (الإصدار 16)';
 $('#edClear').hidden=!items.length;$('#edAll').hidden=$('#edStudio').hidden=$('#edAI').hidden=!ok;$('#edDups').hidden=true;
 $('#edAll').textContent=n?'حفظ المختارة':'حفظ الكل';$('#edStudio').textContent=n?'المختارة للتمبلت':'الكل للتمبلت';
 const t=$('#auTpl');if(t){const m=auList.filter(i=>i.sel).length;t.hidden=!auList.length;t.disabled=!m;t.textContent=m?`تركيب التمبلت على ${m} صورة`:'اختر الصور من الدائرة';}
};
paint=function(it){
 it.el.className='ed-item'+(it.url?'':' wait');
 it.el.innerHTML=`${it.url?`<img src="${it.url}" alt="">`:`<div class="ed-ph">${it.failed?'تعذرت قراءتها':''}</div>`}<button type="button" data-act="sel" aria-label="اختيار">${ico(D.v)}</button><em>★</em>`;count();
};
function tiles(list){return e=>{const el=e.target.closest('.ed-item');if(!el)return;const it=list().find(i=>i.id===+el.dataset.id);
 if(e.target.closest('[data-act=sel]')){it.sel=!it.sel;count();}else if(it.p){orig=false;show(it);}};}
box.onclick=tiles(()=>items);
let note=null;
autoCrop=async function(all,list){
 list=list||items;const l=list.filter(i=>i.p&&i.url&&(all||!i.tried));if(!l.length)return;
 l.forEach(i=>i.tried=true);cancelled=false;
 try{for(let k=0;k<l.length;k+=8){note.textContent=`Gemini يحلل الصور ${Math.min(k+8,l.length)} / ${l.length}، وتقدر تكمل شغلك`;const part=l.slice(k,k+8);await aiGroup(part);for(const i of part)if(list.includes(i))await thumb(i);}note.textContent='';}
 catch(x){note.textContent='تعذر القص الذكي: '+x.message;logErr('crop',x);}
};
$('#edAI').onclick=()=>autoCrop(true);
const bin=()=>{const it=open,list=listOf(it),ready=list.filter(i=>i.p),n=ready[(ready.indexOf(it)+1)%ready.length];list.splice(list.indexOf(it),1);it.el.remove();if(list===items)store(o=>o.delete(it.id));count();n&&n!==it?show(n):$('#edView').hidden=true;};
$('#edView .edt').innerHTML=tools('cut','قص')+tools('l','يسار')+tools('r','يمين')+tools('o','الأصل')+tools('s','حفظ')+tools('v','اختيار')+tools('x','حذف');
$('#edView .edt').onclick=async e=>{const b=e.target.closest('[data-k]'),it=open;if(!b)return;const k=b.dataset.k;
 if(k==='cut')cutOpen(it);else if(k==='o'){orig=!orig;show(it,orig);}else if(k==='s'){await save(it);toast('تم الحفظ');}
 else if(k==='x')bin();else if(k==='v'){it.sel=!it.sel;count();toast(it.sel?'اختيرت':'أُلغي اختيارها');}
 else{it.p.a=Math.max(-8,Math.min(8,(it.p.a||0)+(k==='l'?-.5:.5)));orig=false;await thumb(it);show(it);}};
// the photo follows the finger, then the next one slides in
{const el=$('#edA');let x=null;el.draggable=false;
 el.onpointerdown=e=>{x=e.clientX;el.style.transition='none';el.setPointerCapture(e.pointerId);};
 el.onpointermove=e=>{if(x!==null)el.style.transform=`translateX(${e.clientX-x}px)`;};
 el.onpointerup=el.onpointercancel=async e=>{if(x===null)return;const d=e.clientX-x;x=null;el.style.transition='.2s ease';
  const l=listOf(open).filter(i=>i.p),n=l[(l.indexOf(open)+(d<0?1:-1)+l.length)%l.length];
  if(Math.abs(d)<45||l.length<2||e.type==='pointercancel'){el.style.transform='';return;}
  el.style.transform=`translateX(${Math.sign(d)*100}%) scale(.9)`;el.style.opacity=0;orig=false;await show(n);await el.decode().catch(()=>{});
  el.style.transition='none';el.style.transform=`translateX(${-Math.sign(d)*40}%) scale(.94)`;el.offsetWidth;el.style.transition='.28s cubic-bezier(.2,.8,.2,1)';el.style.transform='';el.style.opacity=1;};}
// add page: same tools, you pick the photos
$('#auOut').insertAdjacentHTML('beforebegin','<p class="muted" id="auNote"></p><div id="auGrid"></div>');
$('#auGrid').insertAdjacentHTML('afterend','<button type="button" class="btn gold" id="auTpl" hidden></button>');
$('#edCount').insertAdjacentHTML('afterend','<p class="muted" id="edNote"></p>');
$('#auDupBox').style.display='none';$('#auGrid').onclick=tiles(()=>auList);
const dropAu=()=>{auList=[];$('#auGrid').innerHTML='';$('#auNote').textContent='';count();};
const prevReset=window.resetForm;window.resetForm=k=>{prevReset(k);if(!k)dropAu();};
$('#auRun').onclick=async()=>{
 if(jobRun)return toast('انتظر انتهاء العملية الجارية');
 if(!imgData||!auFiles.length)return toast('اختر صورة اللوحة وصور المنتج');
 await $('#analyze').onclick();const f=getForm();if(cancelled||(!f.name&&!f.code))return toast('لم تُستخرج البيانات، أعد المحاولة');
 dropAu();ready=[];$('#auOut').innerHTML='';$('#auShare').hidden=true;jobStart('تعديل صور المنتج');
 for(const[n,file]of auFiles.entries()){if(cancelled)break;jobMsg(`${n+1} / ${auFiles.length}`);
  try{const it={id:Date.now()+n,file,el:document.createElement('figure')},r=await render(file,420);it.p=r.p;it.url=URL.createObjectURL(r.blob);Object.assign(it,await sig(r.blob));it.el.dataset.id=it.id;auList.push(it);$('#auGrid').append(it.el);paint(it);}catch(x){logErr('auto',x);}}
 jobEnd();photos.length=0;for(const i of auList.slice(0,4))photos.push(await compress(i.file,1000,.72));
 await $('#genPost').onclick();photos.length=0;renderPhotos();
 note=$('#auNote');autoCrop(false,auList);
};
$('#auTpl').onclick=async()=>{
 if(jobRun)return toast('انتظر انتهاء العملية الجارية');const list=auList.filter(i=>i.sel);if(!list.length)return;
 jobStart('تركيب التمبلت');ready=[];
 try{const tpl=await tplLoad(),o=stOpts(),code=String(getForm().code||'asala').replace(/[^\w-]+/g,'_');
  for(const it of list){if(cancelled)break;jobMsg(`${ready.length+1} / ${list.length}`);const c=stDraw(await bmp((await render(it.file,o.size||8192,it.p,.93)).blob),tpl,o,o.size);
   const out=await new Promise(res=>c.toBlob(res,'image/jpeg',.92));c.width=c.height=0;ready.push(new File([out],`${code}-${ready.length+1}.jpg`,{type:'image/jpeg'}));}
  photos.length=0;for(const x of ready.slice(0,12))photos.push(await compress(x,1000,.72));renderPhotos();dirty=true;
  $('#auOut').innerHTML=photos.map(u=>`<div class="th"><img src="${u}" alt=""></div>`).join('');$('#auShare').hidden=false;
 }catch(x){toast('تعذر تركيب التمبلت');logErr('tpl',x);}
 jobEnd();
};
const ai=autoCrop;autoCrop=(a,l)=>{note=l&&l===auList?$('#auNote'):$('#edNote');return ai(a,l);};
$('#edAI').textContent='قص وترشيح ذكي';$('#edAI').onclick=()=>autoCrop(true);
document.head.insertAdjacentHTML('beforeend',`<style>
#editor .card{background:transparent;border:0;box-shadow:none;padding:0}
#editor .card>.btn.gold:first-child{background:#fff;color:#5e1220;border:1.5px dashed #c9a24b;box-shadow:none;border-radius:20px;min-height:60px}
#edList,#auGrid{display:grid!important;grid-template-columns:repeat(3,1fr);gap:4px!important;margin:8px 0 80px}#auGrid{margin:8px 0}
.ed-item{margin:0;position:relative;aspect-ratio:1;border:0!important;border-radius:14px!important;overflow:hidden;background:#eee6da!important;animation:edin .35s ease both}
@keyframes edin{from{opacity:0;transform:scale(.85)}}@keyframes edsh{50%{opacity:.4}}
.ed-item img,.ed-ph{width:100%!important;height:100%;object-fit:cover!important;display:flex;align-items:center;justify-content:center;font-size:11px}.ed-item.wait{animation:edsh 1.1s infinite}
.ed-item>button[data-act=sel]{position:absolute;top:6px!important;inset-inline-end:6px!important;width:28px!important;height:28px!important;padding:3px;border-radius:50%;border:2px solid #fff!important;background:#0005!important;color:transparent}
.ed-item.sel>button[data-act=sel]{background:#5e1220!important;color:#fff}.ed-item.sel img{transform:scale(.9);border-radius:12px;transition:.2s}
.ed-item em{display:none;position:absolute;bottom:5px;inset-inline-start:6px;color:#ffd45e;font-style:normal;font-size:19px;text-shadow:0 1px 4px #000}.ed-item.best em{display:block}
#edAll,#edStudio,#edAI{border-radius:999px;box-shadow:none;margin:4px 0;width:100%}#edAll,#edAI{background:#fff;color:#5e1220;border:1px solid #e6dccb}#edStudio{background:#5e1220;color:#fff}
#edView .edt{width:100%;justify-content:space-around;flex-wrap:nowrap;background:#ffffff10;border-radius:22px;padding:6px 2px;gap:0}
#edView .edt button{background:none;display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 4px;font-size:10px}#editor #edAll,#editor #edStudio,#editor #edAI{display:inline-flex;justify-content:center;width:32%;margin:4px .6%;padding:10px 2px;font-size:12px;min-height:46px}#editor #edAll[hidden],#editor #edStudio[hidden],#editor #edAI[hidden]{display:none}#auTpl{width:100%}#auTpl:disabled{opacity:.5}</style>`);
count();
})();
