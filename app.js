const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const FIELDS=['name','code','price','color','pieces','maker','country','type','specs','components','dims','notes'];
const BASE='https://generativelanguage.googleapis.com/v1beta/models/';
let cur=null,imgData=null,db;
// ---------- DB ----------
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('asala',1);
 r.onupgradeneeded=()=>{const s=r.result.createObjectStore('products',{keyPath:'id'});s.createIndex('code','code');};
 r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error);});}
const tx=(m,f)=>new Promise((res,rej)=>{const t=db.transaction('products',m),s=t.objectStore('products');const q=f(s);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);});
const dbAll=()=>tx('readonly',s=>s.getAll()),dbPut=p=>tx('readwrite',s=>s.put(p)),dbDel=id=>tx('readwrite',s=>s.delete(id));
const norm=c=>normDigits(c).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g,'');
async function findByCode(code){if(!norm(code))return null;return (await dbAll()).find(p=>norm(p.code)===norm(code))||null;}
// ---------- UI ----------
function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',3500);}
function go(v){$$('.view').forEach(x=>x.classList.toggle('on',x.id===v));if(v==='archive')renderList();if(v==='home')count();$$('nav button').forEach(b=>b.classList.toggle('on',b.dataset.go===v));window.scrollTo(0,0);}
async function count(){$('#cnt').textContent=(await dbAll()).length;}
$$('[data-go]').forEach(b=>b.onclick=()=>{if(b.dataset.go==='add'&&b.closest('nav'))resetForm();go(b.dataset.go)});
$$('[data-copy]').forEach(b=>b.onclick=async()=>{const t=$('#'+b.dataset.copy).value;if(!t)return toast('لا يوجد نص');try{await navigator.clipboard.writeText(t)}catch{$('#'+b.dataset.copy).select();document.execCommand('copy')}toast('تم النسخ ✅');});
function setSteps(arr){$('#steps').innerHTML=arr.map(x=>`<div>${x}</div>`).join('');}
function getForm(){const o={};FIELDS.forEach(f=>o[f]=$(`[name=${f}]`).value.trim());return o;}
function setForm(o){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);if(o[f]!==undefined&&o[f]!==null)e.value=o[f];});}
function resetForm(){cur=null;imgData=null;$('#pf').reset();$('#post').value='';$('#msg').value='';$('#prev').hidden=true;$('#analyze').hidden=true;$('#del').hidden=true;$('#dupBox').hidden=true;$('#offer').checked=false;$('#formTitle').textContent='إضافة منتج';setSteps([]);}
// ---------- images ----------
function compress(file,max=1600,q=.85){return new Promise((res,rej)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{let{width:w,height:h}=im;const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',q));};im.onerror=()=>rej(new Error('تعذر قراءة الصورة'));im.src=u;});}
$('#img').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{imgData=await compress(f);$('#prev').src=imgData;$('#prev').hidden=false;$('#analyze').hidden=false;setSteps(['✅ تم تجهيز الصورة (مضغوطة)'])}catch(x){toast(x.message)}};
// ---------- Gemini ----------
const cfg=()=>({key:localStorage.getItem('gkey')||'',model:localStorage.getItem('gmodel')||''});
let lastModel='';const bad=new Set();
async function pickModel(key,pref){const s=localStorage.getItem('gmodel');if(s)return s;const ck='gauto_'+pref;
 try{const c=JSON.parse(localStorage.getItem(ck)||'null');if(c&&!bad.has(c.m)&&Date.now()-c.t<6048e5)return c.m;}catch{}
 try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':key}});const d=await r.json();
  const ok=(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')).filter(n=>/flash/.test(n)&&!/tts|image|live|audio|native|robot|computer|embed|banana|omni|lyria|transcribe|gemma|exp|thinking|latest|-\d{3}$/.test(n)&&!bad.has(n));
  const sc=n=>{const v=parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/)||[])[1]||0);const lite=/lite/.test(n);return (pref==='lite'?(lite?1000:0):(lite?0:1000))+v*10-(/preview/.test(n)?5:0);};
  ok.sort((a,b)=>sc(b)-sc(a));if(ok[0]){localStorage.setItem(ck,JSON.stringify({m:ok[0],t:Date.now()}));return ok[0];}}catch{}
 return pref==='lite'?'gemini-flash-lite-latest':'gemini-flash-latest';}
function applyRules(){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);let v=strip(e.value);if(f==='code')v=cleanCode(v,$('[name=type]').value);if(v!==e.value)e.value=v;});}
class GErr extends Error{constructor(kind,msg){super(msg);this.kind=kind}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function gemini(parts,{max=1024,temp=.2,json=false,pref='lite'}={},onStatus=()=>{}){
 const{key}=cfg();if(!key)throw new GErr('key','لم تُدخل مفتاح API. افتح قسم إعدادات Gemini.');let model=await pickModel(key,pref);lastModel=model;
 const body={contents:[{role:'user',parts}],generationConfig:{temperature:temp,maxOutputTokens:max,...(json?{responseMimeType:'application/json'}:{})}};
 const waits=[2000,5000,10000];
 for(let a=0;;a++){
  let r;try{r=await fetch(BASE+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(body)});}
  catch{throw new GErr('net','لا يوجد اتصال بالإنترنت أو تعذر الوصول لـ Google.');}
  if(r.ok){const d=await r.json();const t=(d.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
   if(!t)throw new GErr('empty','لم يصل رد صالح من Gemini (قد يكون الرد محجوباً). أعد المحاولة.');return t;}
  let m='';try{m=(await r.json()).error?.message||''}catch{}
  if(r.status===400&&/api key/i.test(m)||r.status===401||r.status===403)throw new GErr('key','مفتاح API غير صحيح أو غير مفعّل أو لا يملك صلاحية.');
  if(r.status===404){if(!cfg().model&&bad.size<4){bad.add(model);localStorage.removeItem('gauto_'+pref);model=await pickModel(key,pref);lastModel=model;continue;}}
  if(r.status===404)throw new GErr('model','النموذج "'+model+'" غير متاح لمفتاحك. اضغط "عرض النماذج المتاحة" في الإعدادات واختر آخر.');
  if(r.status===429||r.status===503){
   if(a<waits.length){onStatus(`⏳ ${r.status===429?'ضغط على الحصة':'الخدمة مشغولة'}، إعادة المحاولة ${a+1}/3 بعد ${waits[a]/1000} ثوانٍ...`);await sleep(waits[a]);continue;}
   throw new GErr(r.status===429?'quota':'busy',r.status===429?'انتهت الحصة المجانية (أو تجاوزت حد الطلبات). انتظر قليلاً أو حتى تتجدد الحصة ثم أعد المحاولة.':'الخدمة تحت ضغط مؤقت. حاول بعد دقائق.');}
  throw new GErr('http','خطأ من Gemini ('+r.status+').');}
}
const dataParts=()=>[{inline_data:{mime_type:'image/jpeg',data:imgData.split(',')[1]}}];
$('#analyze').onclick=async()=>{const b=$('#analyze');b.disabled=true;const st=['✅ الصورة جاهزة','⏳ إرسال الصورة إلى Gemini...'];setSteps(st);
 const prompt=`هذه صورة لوحة مواصفات أثاث. استخرج البيانات فقط كما هي مكتوبة. لا تخمّن: أي معلومة غير واضحة اتركها "" فارغة. أعد JSON فقط بالمفاتيح: name, code, price, color, pieces, maker, country, type, specs, components, dims, notes. type يجب أن تكون واحدة من: غرفة نوم فردية، غرفة نوم زوجية، دولاب، طقم صالون، طقم سفرة، كنب، منتجات أخرى، أو "" إن لم تتضح. كل القيم نصوص.`;
 try{const t=await gemini([{text:prompt},...dataParts()],{max:1500,temp:0,json:true,pref:'flash'},m=>setSteps([...st,m]));
  setSteps([...st,'✅ تم الاستلام','⏳ قراءة البيانات...']);
  let o;try{o=JSON.parse(t.replace(/```json|```/g,'').trim())}catch{throw new GErr('parse','تعذر قراءة نتيجة Gemini. أعد المحاولة.')}
  if(Array.isArray(o))o=o[0]||{};
  const ok=['غرفة نوم فردية','غرفة نوم زوجية','دولاب','طقم صالون','طقم سفرة','كنب','منتجات أخرى'];if(!ok.includes(o.type))delete o.type;
  setForm(o);applyRules();setSteps([...st,'✅ تم الاستخراج — راجع البيانات وعدّلها ثم احفظ']);await checkDup();
 }catch(e){setSteps([...st,'❌ '+e.message]);}b.disabled=false;};
$('[name=code]').addEventListener('change',()=>{applyRules();checkDup();});$('[name=type]').addEventListener('change',applyRules);
async function checkDup(){const code=$('[name=code]').value,d=await findByCode(code),box=$('#dupBox');
 if(d&&(!cur||d.id!==cur.id)){box.hidden=false;box.innerHTML=`⚠️ الكود موجود مسبقاً: <b>${esc(d.name)}</b>. عند الحفظ سيُسأل عن تحديث السجل الموجود.`;return d;}box.hidden=true;return null;}
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
// ---------- save ----------
$('#save').onclick=async()=>{applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل اسم المنتج أو الكود');
 const d=await checkDup();let rec;
 if(d){if(!confirm('الكود موجود: '+d.name+'\nهل تريد تحديث بياناته بالبيانات الحالية؟'))return;rec=d;}else rec=cur||{id:crypto.randomUUID(),created:Date.now()};
 Object.assign(rec,f,{price:f.price?fmtPrice(f.price)==='******'?f.price:String(parsePrice(f.price)):'',offer:$('#offer').checked,image:imgData||rec.image||null,post:$('#post').value,priceMsg:$('#msg').value,updated:Date.now()});
 await dbPut(rec);cur=rec;$('#del').hidden=false;$('#formTitle').textContent='تعديل منتج';toast('تم الحفظ ✅');};
$('#del').onclick=async()=>{if(cur&&confirm('حذف هذا المنتج نهائياً؟')){await dbDel(cur.id);toast('تم الحذف');resetForm();go('archive');}};
$('#genMsg').onclick=()=>{applyRules();$('#msg').value=buildPriceMsg(getForm(),$('#offer').checked);};
$('#genPost').onclick=async()=>{applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل بيانات المنتج أولاً');
 const b=$('#genPost');b.disabled=true;const out=$('#post');out.value='';toast('⏳ جاري كتابة المنشور...');
 const ks=['name','code','color','type','pieces','specs','dims','notes'];if(isBrand(f.maker))ks.push('maker');if(isTR(f.country))ks.push('country');const data=ks.filter(k=>f[k]).map(k=>k+': '+f[k]).join('\n');
 const prompt=`اكتب منشور فيسبوك لصفحة "الأصالة للأثاث" في ليبيا باللهجة الليبية الطبيعية. أسلوب احترافي وحماسي يلفت الانتباه من أول سطر (افتتاحية قوية)، طول متوسط (٥ إلى ٨ أسطر قصيرة)، مع ٤ إلى ٦ إيموجي مناسبة موزعة بذكاء، وفي الآخر ٣ إلى ٥ هاشتاقات (منها #الأصالة_للأثاث وهاشتاق يخص نوع المنتج). اذكر اسم المنتج والكود وأهم المواصفات الموجودة فقط. لا تذكر المكونات. لا تذكر بلد الصنع أو اسم الشركة المصنعة إلا إذا وردت في البيانات أدناه. ممنوع: عبارة تخفيضات كبرى أو عروض، اختراع مواصفات أو أسعار، المبالغة والوعود، أرقام هواتف، ذكر الفروع. ينتهي بدعوة للتواصل والاستفسار. أعد نص المنشور فقط بلا مقدمة.
بيانات المنتج:
${data}`;
 try{const t=await gemini([{text:prompt}],{max:700,temp:.8});out.value=strip(t);toast('تم ✅');}catch(e){toast('❌ '+e.message);}b.disabled=false;};
// ---------- archive ----------
async function renderList(){const q=norm($('#q').value),all=(await dbAll()).sort((a,b)=>b.updated-a.updated);
 const l=all.filter(p=>!q||norm(p.name).includes(q)||norm(p.code).includes(q));
 $('#list').innerHTML=l.length?l.map(p=>`<div class="item" data-id="${p.id}">${p.image?`<img src="${p.image}">`:''}<div><b>${esc(p.name)}</b><br><small>${esc(p.code)} • ${esc(p.type)}</small></div></div>`).join(''):'<p>لا توجد منتجات.</p>';
 $$('.item').forEach(e=>e.onclick=()=>openProduct(all.find(p=>p.id===e.dataset.id)));}
$('#q').oninput=renderList;
function openProduct(p){resetForm();cur=p;setForm(p);$('#offer').checked=!!p.offer;$('#post').value=p.post||'';$('#msg').value=p.priceMsg||'';
 if(p.image){imgData=p.image;$('#prev').src=p.image;$('#prev').hidden=false;$('#analyze').hidden=false;}$('#del').hidden=false;$('#formTitle').textContent='تعديل منتج';go('add');}
// ---------- backup ----------
$('#exp').onclick=async()=>{const all=await dbAll();const b=new Blob([JSON.stringify({app:'asala',version:1,exported:Date.now(),products:all})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='asala-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();toast('تم التصدير ('+all.length+' منتج)');};
$('#imp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.app!=='asala'||!Array.isArray(d.products))throw 0;
 let add=0,upd=0,skip=0;const cur=await dbAll(),byId=new Map(cur.map(p=>[p.id,p]));
 for(const p of d.products){const ex=byId.get(p.id)||cur.find(x=>norm(x.code)&&norm(x.code)===norm(p.code));
  if(!ex){await dbPut(p);add++;}else if((p.updated||0)>(ex.updated||0)){await dbPut({...p,id:ex.id});upd++;}else skip++;}
 toast(`استيراد: جديد ${add} • محدّث ${upd} • متجاهَل ${skip}`);renderList();}catch{toast('ملف النسخة الاحتياطية غير صالح');}e.target.value='';};
// ---------- settings ----------
function loadSet(){const c=cfg();$('#key').value=c.key;$('#model').value=c.model;}
$('#saveSet').onclick=()=>{localStorage.setItem('gkey',$('#key').value.trim());{const m=$('#model').value.trim();if(m)localStorage.setItem('gmodel',m);else{localStorage.removeItem('gmodel');localStorage.removeItem('gauto_lite');localStorage.removeItem('gauto_flash');}}toast('تم حفظ الإعدادات ✅');};
$('#testKey').onclick=async()=>{$('#saveSet').click();$('#setOut').innerHTML='<div>⏳ جاري الاختبار...</div>';
 try{const t=await gemini([{text:'أجب بكلمة واحدة: تمام'}],{max:20},m=>$('#setOut').innerHTML=`<div>${m}</div>`);$('#setOut').innerHTML='<div>✅ الاتصال يعمل. الرد: '+esc(t)+'</div><div dir="ltr">model: '+esc(lastModel)+'</div>';}catch(e){$('#setOut').innerHTML='<div>❌ '+e.message+'</div>';}};
$('#listModels').onclick=async()=>{const k=$('#key').value.trim();if(!k)return toast('أدخل المفتاح أولاً');
 try{const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':k}});if(!r.ok)throw 0;
  const d=await r.json();const l=(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/',''));
  $('#models').innerHTML=l.map(x=>`<option value="${x}">`).join('');$('#setOut').innerHTML='<div>النماذج المتاحة:</div>'+l.map(x=>`<div dir="ltr">${x}</div>`).join('');}
 catch{toast('تعذر جلب النماذج (تحقق من المفتاح والإنترنت)');}};
// ---------- init ----------
if(!localStorage.getItem('v2')){localStorage.removeItem('gmodel');localStorage.setItem('v2','1');}
function net(){$('#net').textContent=navigator.onLine?'🟢 متصل':'🔴 دون إنترنت';}
addEventListener('online',net);addEventListener('offline',net);
openDB().then(()=>{loadSet();net();count();go('home');});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
