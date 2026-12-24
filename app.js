const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const FIELDS=['name','code','price','color','pieces','maker','country','type','specs','components','dims','notes'];
const TYPES=['غرفة نوم فردية','غرفة نوم زوجية','دولاب','طقم صالون','طقم سفرة','كنب','منتجات أخرى'];
const API='https://generativelanguage.googleapis.com/v1beta/';
let parts=[],cur=null,imgData=null,db,jobRun=false,cancelled=false,ctrl=null,filt='',lastModel='',dirty=false,published=false,cart=[];const bad=new Set(),noThink=new Set();
const r3=x=>Math.round(x*1000)/1000;
let postVars=[],pvIdx=0,photos=[],viewing=null,prevView='archive',mode='add',addStash=null;
function logErr(w,e){try{const l=JSON.parse(localStorage.getItem('errlog')||'[]');l.unshift({t:new Date().toLocaleString('en-GB'),w,m:String(e&&e.message||e),k:(e&&e.kind)||'',model:lastModel});localStorage.setItem('errlog',JSON.stringify(l.slice(0,30)));}catch{}}
addEventListener('error',e=>logErr('window',e.error||e.message));addEventListener('unhandledrejection',e=>logErr('promise',e.reason));
// ---------- DB ----------
function openDB(){return new Promise((res,rej)=>{const r=indexedDB.open('asala',2);
 r.onupgradeneeded=()=>{const d=r.result;if(!d.objectStoreNames.contains('products')){const s=d.createObjectStore('products',{keyPath:'id'});s.createIndex('code','code');}if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta');};
 r.onsuccess=()=>{db=r.result;res()};r.onerror=()=>rej(r.error);});}
const tx=(m,f)=>new Promise((res,rej)=>{const t=db.transaction('products',m),s=t.objectStore('products');const q=f(s);t.oncomplete=()=>res(q&&q.result);t.onerror=()=>rej(t.error);});
const idbGet=k=>new Promise((res,rej)=>{const q=db.transaction('meta').objectStore('meta').get(k);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error);});
const idbPut=(k,v)=>new Promise((res,rej)=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').put(v,k);t.oncomplete=res;t.onerror=()=>rej(t.error);});
const idbDel=k=>new Promise((res,rej)=>{const t=db.transaction('meta','readwrite');t.objectStore('meta').delete(k);t.oncomplete=res;t.onerror=()=>rej(t.error);});
const dbAll=()=>tx('readonly',s=>s.getAll()),dbPut=p=>tx('readwrite',s=>s.put(p)),dbDel=id=>tx('readwrite',s=>s.delete(id));
const norm=c=>normDigits(c).toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g,'');
async function findByCode(code){if(!norm(code))return null;return (await dbAll()).find(p=>norm(p.code)===norm(code))||null;}
// ---------- UI ----------
function toast(t){const e=$('#toast');e.textContent=t;e.style.display='block';clearTimeout(e._t);e._t=setTimeout(()=>e.style.display='none',3500);}
function go(v){if(mode==='edit'&&v!=='edit'){if(dirty&&!confirm('لديك تعديلات غير محفوظة. هل تريد تجاهلها؟'))return;dirty=false;leaveEdit();}
 const nv=(v==='product'||v==='edit')?'archive':v;$$('.view').forEach(x=>x.classList.toggle('on',x.id===v));$$('nav [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===nv));if(v==='archive')renderList();if(v==='home')refreshHome();if(v==='invoice')renderCart();if(v==='studio')stInit();if(v==='settings')renderProtect();scrollTo(0,0);}
$$('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$$('[data-copy]').forEach(b=>b.onclick=async()=>{const e=$('#'+b.dataset.copy),t=e.value;if(!t)return toast('لا يوجد نص');try{await navigator.clipboard.writeText(t)}catch{e.select();document.execCommand('copy')}toast('تم النسخ ✅');});
$$('.tabs button').forEach(b=>b.onclick=()=>{$$('.tabs button').forEach(x=>x.classList.toggle('on',x===b));$$('.panel').forEach(p=>p.classList.toggle('on',p.id===b.dataset.tab));});
function setSteps(a){$('#steps').innerHTML=a.map(x=>`<div>${esc(x)}</div>`).join('');}
function getForm(){const o={};FIELDS.forEach(f=>o[f]=$(`[name=${f}]`).value.trim());return o;}
function syncChips(){const v=$('[name=type]').value;$$('#types .chip').forEach(c=>c.classList.toggle('on',c.dataset.v===v));}
function setForm(o){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);if(o[f]!==undefined&&o[f]!==null)e.value=o[f];});syncChips();}
function applyRules(){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);let v=strip(e.value);if(f==='code')v=cleanCode(v,$('[name=type]').value,$('[name=name]').value);if(f==='name'&&isSalon($('[name=type]').value,v))v=fixSalonName(v);if(f==='maker'&&/best\s*home|بست\s*هوم/i.test(v))v='';if(v!==e.value)e.value=v;});}
// parts (items of a product, for invoices)
function renderParts(){$('#parts').innerHTML=parts.map((p,i)=>`<div class="part" data-i="${i}"><div class="pr1"><input class="pn" value="${esc(p.name)}" placeholder="اسم البند (مثال: السرير)"><button type="button" class="px" aria-label="حذف">✕</button></div><div class="pr2"><input class="pc" dir="ltr" value="${esc(p.code)}" placeholder="الكود"><input class="pp" inputmode="decimal" value="${esc(p.price)}" placeholder="السعر"></div><input class="pd" value="${esc(p.dims)}" placeholder="المقاس (اختياري)"></div>`).join('');$('#partsCard').open=parts.length>0;}
$('#parts').addEventListener('input',e=>{const r=e.target.closest('.part');if(!r)return;const p=parts[+r.dataset.i],c=e.target.classList;if(c.contains('pn'))p.name=e.target.value;else if(c.contains('pc'))p.code=e.target.value;else if(c.contains('pp'))p.price=e.target.value;else if(c.contains('pd'))p.dims=e.target.value;});
$('#parts').addEventListener('click',e=>{const r=e.target.closest('.part');if(r&&e.target.classList.contains('px')&&confirm('حذف هذا البند؟')){parts.splice(+r.dataset.i,1);renderParts();saveDraft();}});
$('#partAdd').onclick=()=>{parts.push({name:'',code:'',price:'',dims:''});renderParts();$('#partsCard').open=true;saveDraft();};
const cleanParts=()=>parts.map(p=>({name:strip(p.name),code:cleanCode(String(p.code||'').trim(),$('[name=type]').value,$('[name=name]').value),price:parsePrice(p.price)===null?'':String(parsePrice(p.price)),dims:String(p.dims||'').trim()})).filter(p=>p.name||p.code||p.price);
// publish status
function renderPub(){const b=$('#pubBtn');b.className='pubbtn '+(published?'yes':'no');b.innerHTML=published?'<svg class="ic"><use href="#i-check"/></svg>تم نشر المنتج<small>اضغط للتراجع</small>':'<svg class="ic"><use href="#i-alert"/></svg>لم يُنشر بعد<small>اضغط هنا بعد نشر المنتج للتأكيد</small>';}
$('#pubBtn').onclick=async()=>{if(!published&&!confirm('هل تم نشر المنتج فعلاً؟'))return;published=!published;renderPub();
 if(cur){cur.published=published;cur.publishedAt=published?Date.now():null;await dbPut(cur);toast(published?'تم تأكيد النشر ✅':'تم إلغاء حالة النشر');}else toast('ستُحفظ الحالة مع المنتج');if(mode!=='edit')saveDraft();};
function renderPhotos(){$('#photos').innerHTML=photos.map((s,i)=>`<div class="th"><img src="${s}" alt=""><button type="button" data-i="${i}">✕</button></div>`).join('');$('#photos').querySelectorAll('button').forEach(b=>b.onclick=()=>{photos.splice(+b.dataset.i,1);renderPhotos();dirty=true;});}
$('#phIn').onchange=async e=>{const fs=[...e.target.files];e.target.value='';if(!fs.length)return;let n=0;toast('جاري تجهيز الصور...');for(const f of fs){if(photos.length>=12){toast('الحد الأقصى ١٢ صورة لكل منتج');break;}try{photos.push(await compress(f,1000,.72));n++;}catch(x){logErr('photo',x);}}renderPhotos();dirty=true;toast('تمت إضافة '+n+' صورة ✅');};
function resetForm(keep){photos=[];renderPhotos();postVars=[];pvIdx=0;renderVars();cur=null;imgData=null;dirty=false;published=false;parts=[];$('#pf').reset();$('[name=type]').value=TYPES[0];syncChips();$('#post').value='';$('#msg').value='';renderParts();renderPub();$('#prev').hidden=true;$('#zhint').hidden=true;$('#analyze').hidden=true;$('#del').hidden=true;$('#dupBox').hidden=true;$('#offer').checked=false;$('#formTitle').textContent='منتج جديد';setSteps([]);if(!keep)localStorage.removeItem('draft');}
function hasData(){const f=getForm();return !!(imgData||f.name||f.code||f.price);}
function newProduct(){if(jobRun)return toast('انتظر انتهاء العملية الجارية');if(mode==='edit'){if(dirty&&!confirm('لديك تعديلات غير محفوظة. هل تريد تجاهلها؟'))return;dirty=false;leaveEdit();}if(dirty&&hasData()&&!confirm('لديك بيانات غير محفوظة. بدء منتج جديد؟'))return;resetForm();go('add');}
$('#homeAdd').onclick=newProduct;$$('nav [data-go=add]').forEach(b=>b.onclick=newProduct);$('#newp').onclick=newProduct;
function saveDraft(){dirty=true;if(mode==='edit')return;try{localStorage.setItem('draft',JSON.stringify({f:getForm(),offer:$('#offer').checked,img:imgData,post:$('#post').value,msg:$('#msg').value,cid:cur?cur.id:null,parts,published}))}catch{}}
let dt;['input','change'].forEach(ev=>$('#formWrap').addEventListener(ev,()=>{clearTimeout(dt);dt=setTimeout(saveDraft,400);}));
async function restoreDraft(){try{const d=JSON.parse(localStorage.getItem('draft')||'null');if(!d)return;setForm(d.f);$('#offer').checked=!!d.offer;$('#post').value=d.post||'';$('#msg').value=d.msg||'';parts=d.parts||[];published=!!d.published;renderParts();renderPub();
 if(d.img){imgData=d.img;showImg();}dirty=true;}catch{}}
let jt=null,j0=0;
function jobStart(m){jobRun=true;cancelled=false;j0=Date.now();$('#jobbar').hidden=false;$('#jobtxt').textContent=m;$('#jobtime').textContent='0 ث';clearInterval(jt);jt=setInterval(()=>$('#jobtime').textContent=Math.floor((Date.now()-j0)/1000)+' ث',500);}
const jobMsg=m=>$('#jobtxt').textContent=m;
function jobEnd(){jobRun=false;clearInterval(jt);$('#jobbar').hidden=true;}
$('#jobcancel').onclick=()=>{cancelled=true;if(ctrl)ctrl.abort();};
// ---------- images ----------
function compress(file,max=1600,q=.85){return new Promise((res,rej)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{let{width:w,height:h}=im;const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',q));};im.onerror=()=>rej(new Error('تعذر قراءة الصورة'));im.src=u;});}
function showImg(){$('#prev').src=imgData;$('#prev').hidden=false;$('#zhint').hidden=false;$('#analyze').hidden=false;}
async function onPick(e){const f=e.target.files[0];if(!f)return;try{imgData=await compress(f);showImg();setSteps(['✅ تم تجهيز الصورة (مضغوطة)']);saveDraft();}catch(x){toast(x.message)}e.target.value='';}
$('#camIn').onchange=onPick;$('#galIn').onchange=onPick;
// ---------- Gemini ----------
class GErr extends Error{constructor(kind,msg){super(msg);this.kind=kind}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function countdown(on,sec,txt){for(let s=sec;s>0;s--){if(cancelled)throw new GErr('cancel','تم الإلغاء.');on(`${txt} ${s} ث`);await sleep(1000);}}
async function rankModels(key,pref){const s=localStorage.getItem('gmodel');if(s)return[s];let list=null;
 try{const c=JSON.parse(localStorage.getItem('gml')||'null');if(c&&Date.now()-c.t<432e6)list=c.l;}catch{}
 if(!list){try{const r=await fetch(API+'models?pageSize=200',{headers:{'x-goog-api-key':key}});const d=await r.json();
  list=(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/','')).filter(n=>/flash/.test(n)&&!/tts|image|live|audio|native|robot|computer|embed|banana|omni|lyria|transcribe|gemma|exp|thinking|latest|-\d{3}$/.test(n));
  if(list.length)localStorage.setItem('gml',JSON.stringify({t:Date.now(),l:list}));}catch{}}
 if(!list||!list.length)list=pref==='lite'?['gemini-flash-lite-latest','gemini-flash-latest']:['gemini-flash-latest','gemini-flash-lite-latest'];
 const sc=n=>{const v=parseFloat((n.match(/gemini-(\d+(?:\.\d+)?)/)||[])[1]||0),lite=/lite/.test(n);return(pref==='lite'?(lite?1000:0):(lite?0:1000))+v*10-(/preview/.test(n)?5:0);};
 let r=list.filter(n=>!bad.has(n)).sort((a,b)=>sc(b)-sc(a));if(!r.length){bad.clear();r=list.sort((a,b)=>sc(b)-sc(a));}return r;}
async function gemini(parts,{max=1024,temp=.2,json=false,pref='lite'}={},on=()=>{}){
 const key=localStorage.getItem('gkey')||'';if(!key)throw new GErr('key','لم تُدخل مفتاح API. افتح الإعدادات.');
 const models=await rankModels(key,pref);
 const mk=m=>JSON.stringify({contents:[{role:'user',parts}],generationConfig:{temperature:temp,maxOutputTokens:max,...(json?{responseMimeType:'application/json'}:{}),...(/lite/.test(m)||noThink.has(m)?{}:{thinkingConfig:{thinkingLevel:'low'}})}});
 let last=null;
 for(let mi=0;mi<models.length&&mi<3;mi++){const model=models[mi];lastModel=model;
  for(let a=0;a<2;a++){
   if(cancelled)throw new GErr('cancel','تم الإلغاء.');
   on(`جاري الإرسال إلى ${model}${a?' (محاولة ثانية)':''}...`);
   let r;ctrl=new AbortController();const to=setTimeout(()=>ctrl.abort(),50000);
   try{r=await fetch(API+'models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':key},body:mk(model),signal:ctrl.signal});}
   catch(e){clearTimeout(to);if(cancelled)throw new GErr('cancel','تم الإلغاء.');const t=e.name==='AbortError';last=new GErr(t?'timeout':'net',t?'انتهت مهلة الاتصال (٥٠ ثانية).':'لا يوجد اتصال بالإنترنت أو تعذر الوصول لـ Google.');if(a===0){await countdown(on,3,'فشل الاتصال، إعادة المحاولة بعد');continue;}break;}
   clearTimeout(to);
   if(r.ok){const d=await r.json();const t=(d.candidates?.[0]?.content?.parts||[]).map(p=>p.text||'').join('').trim();
    if(!t){last=new GErr('empty','لم يصل رد صالح من Gemini (قد يكون محجوباً). أعد المحاولة.');break;}return t;}
   let m='';try{m=(await r.json()).error?.message||''}catch{}
   if(r.status===400&&/think/i.test(m)&&!noThink.has(model)){noThink.add(model);a--;continue;}
   if(r.status===400&&/api key/i.test(m)||r.status===401||r.status===403)throw new GErr('key','مفتاح API غير صحيح أو غير مفعّل أو لا يملك صلاحية.');
   if(r.status===404){bad.add(model);localStorage.removeItem('gml');last=new GErr('model','النموذج "'+model+'" غير متاح لمفتاحك.');break;}
   if(r.status===429||r.status===503){last=new GErr(r.status===429?'quota':'busy',r.status===429?'انتهت الحصة المجانية (أو تجاوزت حد الطلبات). انتظر قليلاً أو حتى تتجدد الحصة ثم أعد المحاولة.':'الخدمة تحت ضغط مؤقت. حاول بعد دقائق.');
    if(a===0){await countdown(on,4,(r.status===429?'ضغط على الحصة':'الخدمة مشغولة')+'، إعادة المحاولة بعد');continue;}
    if(mi+1<models.length&&mi<2)on('تجربة نموذج آخر...');break;}
   throw new GErr('http','خطأ من Gemini ('+r.status+').');}
 }
 throw last||new GErr('http','فشل الاتصال بـ Gemini.');
}
// analyze
$('#analyze').onclick=async()=>{if(jobRun)return;if(!imgData)return toast('اختر صورة أولاً');const img=imgData,st=['✅ الصورة جاهزة (مضغوطة)'];setSteps(st);jobStart('تحليل صورة اللوحة');
 const prompt=`هذه صورة لوحة مواصفات أثاث. استخرج البيانات فقط كما هي مكتوبة. لا تخمّن: أي معلومة غير واضحة اتركها "" فارغة. ملاحظة: "Best Home" اسم فرع لشركة الأصالة وليس شركة مصنعة، فلا تكتبه في maker. أعد JSON فقط بالمفاتيح: name, code, price, color, pieces, maker, country, type, specs, components, dims, notes, parts. type يجب أن تكون واحدة من (وإن كان المنتج طقم أرائك وكراسي صالون فاختر طقم صالون): ${TYPES.join('، ')}، أو "" إن لم تتضح. كل القيم نصوص عدا parts. إذا احتوت اللوحة على قطع أو بنود لكل منها اسم وكود وسعر (مثل غرف النوم الفردية): code هو الكود الرئيسي للمنتج، وضع القطع في parts كمصفوفة عناصرها {name, code, price, dims} (price أرقام فقط، و dims هو المقاس أو الأبعاد المكتوبة لذلك البند إن وجدت وإلا \"\"). وإذا وُجد مربع مكتوب فيه "ج :" ورقم فهو السعر الإجمالي للمنتج كاملاً، فضعه في price. لا تخمّن أي سعر أو كود غير واضح. وإن لم توجد قطع فاجعل parts مصفوفة فارغة.`;
 const on=m=>{jobMsg(m);setSteps([...st,'⏳ '+m]);};
 try{const t=await gemini([{text:prompt},{inline_data:{mime_type:'image/jpeg',data:img.split(',')[1]}}],{max:3000,temp:0,json:true,pref:'flash'},on);
  let o;try{o=JSON.parse(t.replace(/```json|```/g,'').trim())}catch{throw new GErr('parse','تعذر قراءة نتيجة Gemini. أعد المحاولة.')}
  if(Array.isArray(o))o=o[0]||{};if(!TYPES.includes(o.type))delete o.type;
  parts=(Array.isArray(o.parts)?o.parts:[]).map(x=>({name:strip(x&&x.name||''),code:String(x&&x.code||'').trim(),price:parsePrice(x&&x.price)===null?'':String(parsePrice(x.price)),dims:String(x&&x.dims||'').trim()})).filter(x=>x.name||x.code||x.price);delete o.parts;if(parts.length&&!o.type)o.type='غرفة نوم فردية';
  setForm(o);applyRules();parts.forEach(p=>p.code=cleanCode(p.code,$('[name=type]').value,$('[name=name]').value));renderParts();saveDraft();setSteps([...st,'✅ تم الاستخراج بنجاح — راجع البيانات وعدّلها ثم احفظ']);toast('تم استخراج البيانات ✅');await checkDup();
 }catch(e){setSteps([...st,'❌ '+e.message]);toast('❌ '+e.message);logErr('analyze',e);}
 jobEnd();};
$('[name=code]').addEventListener('change',()=>{applyRules();checkDup();});$('[name=type]').addEventListener('change',()=>{syncChips();applyRules();});
async function checkDup(){const d=await findByCode($('[name=code]').value),box=$('#dupBox');
 if(d&&(!cur||d.id!==cur.id)){box.hidden=false;box.innerHTML=`⚠️ الكود موجود مسبقاً: <b>${esc(d.name)}</b>. عند الحفظ سيُسأل عن تحديث السجل الموجود.`;return d;}box.hidden=true;return null;}
async function doSave(){applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل اسم المنتج أو الكود');
 const d=await checkDup();let rec;
 if(mode==='edit'){if(d)return toast('هذا الكود مستخدم لمنتج آخر: '+(d.name||d.code));rec=cur;}
 else if(d){if(!confirm('الكود موجود: '+d.name+'\nهل تريد تحديث بياناته بالبيانات الحالية؟'))return;rec=d;}
 else rec={id:crypto.randomUUID(),created:Date.now()};
 Object.assign(rec,f,{price:f.price?(parsePrice(f.price)===null?f.price:String(parsePrice(f.price))):'',offer:$('#offer').checked,image:imgData||rec.image||null,post:$('#post').value,priceMsg:$('#msg').value,parts:cleanParts(),photos:photos.slice(),published,publishedAt:published?(rec.publishedAt||Date.now()):null,updated:Date.now()});
 await dbPut(rec);
 if(mode==='edit'){dirty=false;viewing=rec;renderProduct();toast('تم حفظ التعديل ✅');go('product');}
 else{resetForm();toast('تم حفظ المنتج ✅ — جاهز للمنتج التالي');scrollTo(0,0);}}
$('#save').onclick=doSave;$('#saveEdit').onclick=doSave;
$('#del').onclick=async()=>{if(mode==='edit'&&cur&&confirm('حذف هذا المنتج نهائياً؟')){await dbDel(cur.id);toast('تم الحذف');dirty=false;go('archive');}};
$('#genMsg').onclick=()=>{applyRules();$('#msg').value=buildPriceMsg(getForm(),$('#offer').checked);saveDraft();};
$('#genPost').onclick=async()=>{if(jobRun)return toast('انتظر انتهاء العملية الجارية');applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل بيانات المنتج أولاً');
 jobStart('كتابة المنشور');const out=$('#post');
 const ks=['name','code','color','type','pieces','specs','notes'];if(isBrand(f.maker))ks.push('maker');if(isTR(f.country))ks.push('country');const g={...f,name:scrubText(f.name,f),specs:scrubText(f.specs,f),notes:scrubText(f.notes,f)};const data=ks.filter(k=>g[k]).map(k=>k+': '+g[k]).join('\n');
 const prompt=`أنت كاتب محتوى تسويقي محترف (Copywriting) لصفحة فيسبوك شركة "الأصالة للأثاث" في ليبيا. حوّل بيانات المنتج أدناه إلى منشور جاهز للنشر باللهجة الليبية البيضاء المفهومة.
الأسلوب: حماسي وجذاب من أول سطر، تجاري احترافي، بدون مبالغة أو عبارات مستهلكة، ونوّع في المقدمة والخاتمة. استخدم الإيموجي بسخاء ولكن بذوق (حوالي ٨ إلى ١٢ إيموجي): في المقدمة، وفي بداية كل نقطة ميزة إيموجي يناسب معناها (مثل 🛏️ للسرير، 🎨 للون، ✨ للتصميم، 🪵 للخامة، 💎 للفخامة، 🔥 للحماس).
الهيكل المطلوب، وبين كل قسم وآخر سطر فارغ تماماً (مهم جداً لتكون الفقرات متباعدة ومريحة للقراءة):
1) مقدمة تسويقية قوية من سطر واحد تناسب نوع المنتج مع إيموجي.
(سطر فارغ)
2) اسم المنتج، ثم أهم المميزات على شكل نقاط قصيرة كل نقطة في سطر وتبدأ بإيموجي مناسب، من ٣ إلى ٥ نقاط من البيانات الموجودة فقط.
(سطر فارغ)
3) الكود في سطر مستقل بهذا الشكل: 🔖 كود المنتج: (الكود)
(سطر فارغ)
4) دعوة للتواصل: 📩 للاستفسار عن السعر، ابعتلنا كود المنتج مع صورته في رسالة على الصفحة.
(سطر فارغ)
5) خاتمة قصيرة تعزز اسم الأصالة وتشجع على زيارة صالات العرض 🏬.
(سطر فارغ)
6) ٢ إلى ٣ هاشتاقات منها #الأصالة_للأثاث.
قواعد صارمة: لا تخترع أي معلومة. لا تذكر السعر. لا تذكر الأبعاد أو المقاسات. لا تذكر المكونات. لا تذكر أي بلد صنع إلا إذا كان تركيا فقط وورد في البيانات أدناه، وحتى لو ذُكر بلد آخر في المواصفات تجاهله تماماً. لا تذكر اسم أي شركة مصنعة إلا إذا وردت في البيانات أدناه بحقل maker. لا تذكر النقل أو التركيب أو الضمان أو التقسيط. لا تذكر الفروع ولا أرقام هواتف ولا عبارة تخفيضات كبرى أو عروض. لا تشرح ولا تكتب مقدمة خارج المنشور. اكتب ٣ صيغ مختلفة للمنشور (تختلف في المقدمة والخاتمة وترتيب النقاط)، وافصل بين الصيغ بسطر فيه === فقط، بلا ترقيم.
بيانات المنتج:
${data}`;
 try{const t=await gemini([{text:prompt},...postExtra()],{max:3500,temp:.8,pref:'lite'},jobMsg);setVars(t.split(/^\s*={3,}\s*$/m).map(x=>spacePost(scrubOutput(strip(x),f))).filter(Boolean));toast('المنشور جاهز ✅ (اختر الصيغة المناسبة)');}catch(e){toast('❌ '+e.message);logErr('post',e);}
 jobEnd();};
function renderVars(){const b=$('#pvars');b.innerHTML=postVars.length>1?postVars.map((_,i)=>`<button type="button" class="chip${i===pvIdx?' on':''}" data-i="${i}">صيغة ${i+1}</button>`).join(''):'';b.querySelectorAll('.chip').forEach(c=>c.onclick=()=>{postVars[pvIdx]=$('#post').value;pvIdx=+c.dataset.i;$('#post').value=postVars[pvIdx];renderVars();saveDraft();});}
function setVars(a){postVars=a.slice(0,3);pvIdx=0;$('#post').value=postVars[0]||'';renderVars();saveDraft();}
$('#post').addEventListener('input',()=>{if(postVars.length)postVars[pvIdx]=$('#post').value;});
// zoom board
const openZoom=s=>{$('#zimg').src=s;$('#zimg').classList.remove('big');$('#zoom').hidden=false;};$('#prev').onclick=()=>openZoom(imgData);$('#zimg').onclick=e=>e.target.classList.toggle('big');$('#zclose').onclick=()=>$('#zoom').hidden=true;
// ---------- archive / home ----------
function card(p,quick){const pr=fmtPrice(p.price);return `<div class="item" data-id="${p.id}">${p.image?`<img src="${p.image}" alt="">`:'<div class="ph"></div>'}<div class="m"><b>${esc(p.name||'بدون اسم')}</b><div><span class="tag code">${esc(p.code||'—')}</span><span class="tag">${esc(p.type||'')}</span><span class="st ${p.published?'ok':'no'}">${p.published?'منشور':'لم يُنشر'}</span></div></div>${quick?`<button type="button" class="qpub" data-id="${p.id}">تم النشر ✓</button>`:(pr!=='******'?`<div class="pr">${pr}<small>دينار</small></div>`:'')}</div>`;}
function bindCards(box,all){box.querySelectorAll('.item').forEach(e=>e.onclick=()=>viewProduct(all.find(p=>p.id===e.dataset.id)));
 box.querySelectorAll('.qpub').forEach(b=>b.onclick=async ev=>{ev.stopPropagation();const p=all.find(x=>x.id===b.dataset.id);if(!p||!confirm('هل تم نشر "'+(p.name||p.code)+'" فعلاً؟'))return;p.published=true;p.publishedAt=Date.now();await dbPut(p);toast('تم تأكيد النشر ✅');refreshHome();});}
async function renderList(){const q=norm($('#q').value),all=(await dbAll()).sort((a,b)=>b.updated-a.updated);
 const l=all.filter(p=>(!q||norm(p.name).includes(q)||norm(p.code).includes(q))&&(!filt||(filt==='__unpub'?!p.published:p.type===filt)));
 $('#list').innerHTML=l.length?l.map(p=>card(p)).join(''):'<p class="muted">لا توجد منتجات.</p>';bindCards($('#list'),all);}
$('#q').oninput=renderList;
function buildFilters(){$('#ftypes').innerHTML=['','__unpub',...TYPES].map(t=>`<button class="chip${t===filt?' on':''}" data-v="${t}">${t===''?'الكل':t==='__unpub'?'🔴 غير منشور':t}</button>`).join('');$$('#ftypes .chip').forEach(c=>c.onclick=()=>{filt=c.dataset.v;buildFilters();renderList();});}
async function refreshHome(){const all=(await dbAll()).sort((a,b)=>b.updated-a.updated),un=all.filter(p=>!p.published);
 $('#cnt').textContent=all.length;$('#cntUnpub').textContent=un.length;renderBackupNote();$('#cntPub').textContent=all.length-un.length;$('#unpubN').textContent=un.length;
 $('#unpub').innerHTML=un.length?un.map(p=>card(p,true)).join(''):'<p class="muted">🎉 كل المنتجات منشورة</p>';
 $('#recent').innerHTML=all.length?all.slice(0,5).map(p=>card(p)).join(''):'<p class="muted">لم تضف منتجات بعد.</p>';bindCards($('#unpub'),all);bindCards($('#recent'),all);}
function snapshot(){return{f:getForm(),offer:$('#offer').checked,img:imgData,post:$('#post').value,msg:$('#msg').value,pv:postVars.slice(),pi:pvIdx,parts:parts.map(x=>({...x})),photos:photos.slice(),pub:published,dirty,steps:$('#steps').innerHTML,dup:$('#dupBox').innerHTML,dupH:$('#dupBox').hidden};}
function applySnap(s){resetForm(true);if(!s)return;setForm(s.f);$('#offer').checked=s.offer;$('#post').value=s.post;$('#msg').value=s.msg;postVars=s.pv;pvIdx=s.pi;renderVars();parts=s.parts;photos=s.photos;renderParts();renderPhotos();published=s.pub;renderPub();if(s.img){imgData=s.img;showImg();}$('#steps').innerHTML=s.steps;$('#dupBox').innerHTML=s.dup;$('#dupBox').hidden=s.dupH;dirty=s.dirty;}
function setModeUI(){const e=mode==='edit';document.body.classList.toggle('mode-edit',e);$('#formTitle').textContent=e?'تعديل المنتج':'منتج جديد';$('#newp').hidden=e;$('#editBack').hidden=!e;$('#del').hidden=!e;}
function enterEdit(p){if(!p)return;if(jobRun)return toast('انتظر انتهاء العملية الجارية');
 if(mode==='add')addStash=snapshot();mode='edit';resetForm(true);cur=p;setForm(p);$('#offer').checked=!!p.offer;$('#post').value=p.post||'';$('#msg').value=p.priceMsg||'';
 parts=(p.parts||[]).map(x=>({name:x.name||'',code:x.code||'',price:x.price||'',dims:x.dims||''}));photos=(p.photos||[]).slice();published=!!p.published;renderPhotos();renderParts();renderPub();
 if(p.image){imgData=p.image;showImg();}dirty=false;$('#edit').appendChild($('#formWrap'));setModeUI();go('edit');}
function leaveEdit(){mode='add';$('#add').appendChild($('#formWrap'));applySnap(addStash);addStash=null;setModeUI();}
$('#editBack').onclick=()=>go('product');
setInterval(()=>{const s=mode==='edit'&&dirty;$('#editBar').hidden=!s;document.body.classList.toggle('pad-bar',s);},300);
// ---------- product page (store-like view) ----------
function viewProduct(p){if(!p)return;viewing=p;const v=document.querySelector('.view.on');prevView=v&&v.id!=='product'?v.id:'archive';renderProduct();go('product');}
function renderProduct(){const p=viewing,pics=(p.photos&&p.photos.length)?p.photos:(p.image?[p.image]:[]);
 const show=s=>{$('#gMain').src=s;$('#gMain').onclick=()=>openZoom(s);$$('#gThumbs img').forEach(i=>i.classList.toggle('on',i.src===s||i.dataset.s===s));};
 $('.gal').hidden=!pics.length;$('#gMain').hidden=!pics.length;$('#gThumbs').innerHTML=pics.length>1?pics.map((s,i)=>`<img src="${s}" data-i="${i}" alt="">`).join(''):'';
 $$('#gThumbs img').forEach(im=>im.onclick=()=>{$('#gMain').src=pics[+im.dataset.i];$('#gMain').onclick=()=>openZoom(pics[+im.dataset.i]);$$('#gThumbs img').forEach(x=>x.classList.toggle('on',x===im));});
 if(pics.length){$('#gMain').src=pics[0];$('#gMain').onclick=()=>openZoom(pics[0]);const f=$('#gThumbs img');if(f)f.classList.add('on');}
 $('#pName').textContent=p.name||'بدون اسم';$('#pTags').innerHTML=`<span class="tag code">${esc(p.code||'—')}</span><span class="tag">${esc(p.type||'')}</span>`;
 const pr=fmtPrice(p.price);$('#pPrice').innerHTML=pr==='******'?'<small>السعر غير محدد</small>':`${pr}<small>دينار</small>`;
 const L=[['اللون',p.color],['عدد القطع',p.pieces],['الشركة المصنعة',p.maker],['بلد التصنيع',p.country],['المواصفات',p.specs],['المكونات',p.components],['الأبعاد',p.dims],['ملاحظات',p.notes]].filter(x=>x[1]&&String(x[1]).trim());
 $('#pRows').innerHTML=L.map(x=>`<div class="prow"><span>${x[0]}</span><div>${esc(x[1])}</div></div>`).join('')||'<p class="muted">لا توجد تفاصيل إضافية.</p>';
 const ps=(p.parts||[]).filter(x=>x.name||x.code||x.price);$('#pPartsCard').hidden=!ps.length;
 $('#pParts').innerHTML=ps.map(x=>{const q=fmtPrice(x.price);return `<div class="pitem"><div><b>${esc(x.name||x.code)}</b><small>${x.code&&x.name?'<span dir="ltr">'+esc(x.code)+'</span>':''}</small>${x.dims?`<small>المقاس: ${esc(x.dims)}</small>`:''}</div><div class="pr">${q==='******'?'—':q+'<small>دينار</small>'}</div></div>`;}).join('');
 $('#pBoardCard').hidden=!(p.photos&&p.photos.length&&p.image);if(p.image)$('#pBoardImg').src=p.image;$('#pBoardImg').onclick=()=>openZoom(p.image);
 const s=$('#pPub');s.className='st '+(p.published?'ok':'no');s.textContent=p.published?'منشور':'لم يُنشر';renderPPub();}
function renderPPub(){const b=$('#pPubBtn'),y=!!viewing.published;b.className='pubbtn '+(y?'yes':'no');b.innerHTML=y?'<svg class="ic"><use href="#i-check"/></svg>تم نشر المنتج<small>اضغط للتراجع</small>':'<svg class="ic"><use href="#i-alert"/></svg>لم يُنشر بعد<small>اضغط هنا بعد نشر المنتج للتأكيد</small>';}
$('#pPubBtn').onclick=async()=>{const p=viewing;if(!p.published&&!confirm('هل تم نشر المنتج فعلاً؟'))return;p.published=!p.published;p.publishedAt=p.published?Date.now():null;await dbPut(p);renderProduct();toast(p.published?'تم تأكيد النشر ✅':'تم إلغاء حالة النشر');};
$('#pBack').onclick=()=>go(prevView||'archive');$('#pEdit').onclick=()=>enterEdit(viewing);
$('#pInv').onclick=()=>{cart.push(itemFromProduct(viewing));saveCart();renderCart();toast('تمت الإضافة للفاتورة ✅');go('invoice');};
const cp=async s=>{try{await navigator.clipboard.writeText(s)}catch{}};
$('#pCopyPost').onclick=async()=>{if(!viewing.post)return toast('لا يوجد منشور محفوظ لهذا المنتج');await cp(viewing.post);toast('تم نسخ المنشور ✅');};
$('#pCopyMsg').onclick=async()=>{const m=viewing.priceMsg||buildPriceMsg(viewing,!!viewing.offer);await cp(m);toast('تم نسخ رسالة السعر ✅');};
// ---------- invoice ----------
function saveCart(){try{localStorage.setItem('cart',JSON.stringify({cart,cust:$('#icust').value,trans:$('#itrans').value,disc:$('#idisc').value}))}catch{}}
function itemFromProduct(p){const ps=(p.parts||[]).filter(x=>x.name||x.code||x.price),multi=ps.length>0,single=p.type==='غرفة نوم فردية';let lines;
 if(multi){lines=[];if(parsePrice(p.price)!==null)lines.push({label:single?'الغرفة كاملة':'السعر الكامل',code:p.code,price:p.price,qty:0,whole:true});ps.forEach(x=>lines.push({label:x.name||x.code,code:x.code,price:x.price,qty:0}));}
 else lines=[{label:p.name,code:p.code,price:p.price,qty:1}];
 return{name:p.name,code:p.code,multi,offer:!!p.offer&&single,lines};}
function renderCart(){$('#cart').innerHTML=cart.map((it,i)=>`<div class="card citem" data-i="${i}"><div class="chead"><div><b>${it.free?'بند حر':esc(it.name)}</b>${it.code?`<span class="tag code">${esc(it.code)}</span>`:''}</div><button type="button" class="px cx">✕</button></div>${it.multi?'<div class="row"><button type="button" class="btn ghost sm cAll">تحديد كل القطع</button><button type="button" class="btn ghost sm cNone">مسح</button></div>':''}${it.lines.map((l,j)=>`<div class="cline" data-j="${j}">${it.free?`<input class="ln" placeholder="اسم البند" value="${esc(l.label)}">`:`<div class="lt"><b>${esc(l.label)}</b>${l.code&&it.multi?`<small dir="ltr">${esc(l.code)}</small>`:''}</div>`}<input class="lp" inputmode="decimal" placeholder="السعر" value="${esc(l.price)}"><div class="qty"><button type="button" class="qm">−</button><b>${l.qty}</b><button type="button" class="qp">+</button></div></div>`).join('')}</div>`).join('')||'<p class="muted">السلة فاضية. ابحث عن منتج أو أضف بند حر.</p>';updateSums();}
function calc(){let sub=0;cart.forEach(it=>it.lines.forEach(l=>{sub+=(l.qty|0)*(parsePrice(l.price)||0)}));sub=r3(sub);const d=parsePrice($('#idisc').value)||0,t=(parsePrice($('#itrans').value)||0)+(parsePrice($('#iinst')?.value)||0);return{sub,d,t,tot:r3(sub-d+t)};}
function updateSums(){const c=calc(),f=n=>fmtPrice(String(n));$('#sSub').textContent=f(c.sub);$('#rDisc').hidden=!c.d;$('#sDisc').textContent='-'+f(c.d);$('#rTrans').hidden=!c.t;$('#sTrans').textContent=f(c.t);$('#sTot').textContent=f(c.tot)+' دينار';}
$('#cart').addEventListener('input',e=>{const r=e.target.closest('.cline'),c=e.target.closest('.citem');if(!r)return;const l=cart[+c.dataset.i].lines[+r.dataset.j];if(e.target.classList.contains('lp'))l.price=e.target.value;else if(e.target.classList.contains('ln'))l.label=e.target.value;updateSums();saveCart();});
$('#cart').addEventListener('click',e=>{const c=e.target.closest('.citem');if(!c)return;const it=cart[+c.dataset.i],cl=e.target.classList;
 if(cl.contains('cx')){cart.splice(+c.dataset.i,1);renderCart();saveCart();return;}
 if(cl.contains('cAll')){it.lines.forEach(l=>l.qty=l.whole?0:Math.max(1,l.qty));renderCart();saveCart();return;}
 if(cl.contains('cNone')){it.lines.forEach(l=>l.qty=0);renderCart();saveCart();return;}
 const r=e.target.closest('.cline');if(r&&(cl.contains('qm')||cl.contains('qp'))){const l=it.lines[+r.dataset.j];l.qty=Math.max(0,Math.min(99,l.qty+(cl.contains('qp')?1:-1)));
  if(it.multi&&l.qty>0)it.lines.forEach(x=>{if(x!==l&&(l.whole||x.whole))x.qty=0;});
  if(it.multi)renderCart();else{r.querySelector('.qty b').textContent=l.qty;updateSums();}saveCart();}});
$('#itrans').addEventListener('input',()=>{updateSums();saveCart();});$('#idisc').addEventListener('input',()=>{updateSums();saveCart();});$('#icust').addEventListener('input',saveCart);
async function searchInv(){const q=norm($('#isearch').value),box=$('#ires');if(!q&&!window.pickAll){box.innerHTML='';return[];}const all=(await dbAll()).filter(p=>norm(p.name).includes(q)||norm(p.code).includes(q)).slice(0,q?6:999);
 box.innerHTML=all.map(p=>card(p).replace('class="item"','class="item res"')).join('')||'<p class="muted">ما فيه نتيجة. جرّب بند حر.</p>';
 box.querySelectorAll('.res').forEach(e=>e.onclick=()=>{addProduct(all.find(p=>p.id===e.dataset.id));});return all;}
function addProduct(p){cart.push(itemFromProduct(p));$('#isearch').value='';$('#ires').innerHTML='';renderCart();saveCart();toast('تمت الإضافة: '+(p.name||p.code));}
$('#isearch').oninput=searchInv;$('#isearch').addEventListener('keydown',async e=>{if(e.key==='Enter'){const r=await searchInv();if(r.length===1)addProduct(r[0]);}});
$('#addFree').onclick=()=>{cart.push({free:true,name:'',code:'',multi:false,lines:[{label:'',code:'',price:'',qty:1}]});renderCart();saveCart();};
$('#invNew').onclick=()=>{if(cart.length&&!confirm('بدء فاتورة جديدة؟ ستُمسح البنود الحالية.'))return;cart=[];['icust','itrans','idisc','inv'].forEach(i=>$('#'+i).value='');renderCart();saveCart();};
$('#genInv').onclick=()=>{const items=[];let free=false;
 cart.forEach(it=>{const ls=it.lines.filter(l=>(l.qty|0)>0);if(!ls.length)return;items.push({title:it.free?(ls[0].label||'بند'):it.name,code:it.code,multi:it.multi,lines:ls});
  const nw=it.lines.filter(l=>!l.whole);if(it.offer&&(it.lines.some(l=>l.whole&&l.qty>0)||(nw.length&&nw.every(l=>l.qty>0))))free=true;});
 if(!items.length)return toast('اختر بنداً واحداً على الأقل');
 if(items.some(i=>i.lines.some(l=>parsePrice(l.price)===null)))toast('تنبيه: بعض البنود بدون سعر');
 $('#inv').value=buildInvoiceFull({customer:$('#icust').value,items,discount:$('#idisc').value,transport:$('#itrans').value,freeTransport:free,...invExtra()}).text;saveCart();};
function loadCart(){try{const d=JSON.parse(localStorage.getItem('cart')||'null');if(!d)return;cart=d.cart||[];$('#icust').value=d.cust||'';$('#itrans').value=d.trans||'';$('#idisc').value=d.disc||'';}catch{}}
// ---------- backup ----------
async function makeBackup(){const all=await dbAll();return{file:new File([JSON.stringify({app:'asala',version:1,exported:Date.now(),products:all})],'asala-backup-'+new Date().toISOString().slice(0,10)+'.json',{type:'application/json'}),n:all.length};}
function dlFile(f){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),8000);}
function markBackup(){localStorage.setItem('lastBackup',String(Date.now()));renderBackupNote();renderProtect();}
async function renderBackupNote(){const n=(await dbAll()).length,last=+localStorage.getItem('lastBackup')||0,days=last?Math.floor((Date.now()-last)/864e5):null,b=$('#bkBanner');
 if(!n||(last&&days<7)){b.hidden=true;return;}b.hidden=false;$('#bkTxt').textContent=last?'⚠️ آخر نسخة احتياطية قبل '+days+' يوم':'⚠️ لم تأخذ نسخة احتياطية بعد';}
async function renderProtect(){const last=+localStorage.getItem('lastBackup')||0;$('#bkInfo').textContent=last?'آخر نسخة احتياطية: '+new Date(last).toLocaleDateString('en-GB'):'لم تأخذ نسخة احتياطية بعد';
 let p=null;try{p=navigator.storage&&navigator.storage.persisted?await navigator.storage.persisted():null}catch{}$('#persistInfo').textContent=p===true?'🔒 التخزين محمي من المسح التلقائي':p===false?'⚠️ المتصفح قد يمسح البيانات عند امتلاء الذاكرة — خذ نسخة احتياطية':'';}
async function shareBackup(){const{file,n}=await makeBackup();try{if(navigator.canShare&&navigator.canShare({files:[file]})){await navigator.share({files:[file],title:'نسخة احتياطية - الأصالة'});markBackup();toast('تمت المشاركة ✅ ('+n+' منتج)');return;}}catch(e){if(e.name==='AbortError')return;logErr('share',e);}dlFile(file);markBackup();toast('تم تنزيل الملف ('+n+' منتج) — احفظه في مكان آمن');}
$('#exp').onclick=async()=>{const{file,n}=await makeBackup();dlFile(file);markBackup();toast('تم التصدير ('+n+' منتج)');};
$('#shareBk').onclick=shareBackup;$('#bkNow').onclick=shareBackup;
$('#showLog').onclick=()=>{const l=JSON.parse(localStorage.getItem('errlog')||'[]');$('#logBox').value=l.length?l.map(x=>`${x.t} | ${x.w} | ${x.k} | ${x.model||''} | ${x.m}`).join('\n'):'السجل فارغ';$('#logBox').hidden=false;$('#copyLog').hidden=false;};
$('#copyLog').onclick=async()=>{try{await navigator.clipboard.writeText($('#logBox').value);toast('تم النسخ ✅')}catch{$('#logBox').select();document.execCommand('copy')}};
$('#clearLog').onclick=()=>{localStorage.removeItem('errlog');$('#logBox').value='';toast('تم مسح السجل');};
$('#imp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.app!=='asala'||!Array.isArray(d.products))throw 0;
 let add=0,upd=0,skip=0;const cu=await dbAll(),byId=new Map(cu.map(p=>[p.id,p]));
 for(const p of d.products){const ex=byId.get(p.id)||cu.find(x=>norm(x.code)&&norm(x.code)===norm(p.code));
  if(!ex){await dbPut(p);add++;}else if((p.updated||0)>(ex.updated||0)){await dbPut({...p,id:ex.id});upd++;}else skip++;}
 toast(`استيراد: جديد ${add} • محدّث ${upd} • متجاهَل ${skip}`);renderList();refreshHome();}catch{toast('ملف النسخة الاحتياطية غير صالح');}e.target.value='';};
// ---------- settings ----------
function loadSet(){$('#key').value=localStorage.getItem('gkey')||'';$('#model').value=localStorage.getItem('gmodel')||'';}
$('#saveSet').onclick=()=>{localStorage.setItem('gkey',$('#key').value.trim());const m=$('#model').value.trim();if(m)localStorage.setItem('gmodel',m);else localStorage.removeItem('gmodel');localStorage.removeItem('gml');bad.clear();toast('تم حفظ الإعدادات ✅');};
$('#testKey').onclick=async()=>{if(jobRun)return;$('#saveSet').click();$('#setOut').innerHTML='<div>⏳ جاري الاختبار...</div>';jobStart('اختبار الاتصال');
 try{const t=await gemini([{text:'أجب بكلمة واحدة: تمام'}],{max:300},m=>{jobMsg(m);$('#setOut').innerHTML=`<div>${esc(m)}</div>`;});$('#setOut').innerHTML='<div>✅ الاتصال يعمل. الرد: '+esc(t)+'</div><div dir="ltr">model: '+esc(lastModel)+'</div>';}catch(e){$('#setOut').innerHTML='<div>❌ '+esc(e.message)+'</div>';logErr('test',e);}jobEnd();};
$('#listModels').onclick=async()=>{const k=$('#key').value.trim();if(!k)return toast('أدخل المفتاح أولاً');
 try{const r=await fetch(API+'models?pageSize=200',{headers:{'x-goog-api-key':k}});if(!r.ok)throw 0;
  const d=await r.json();const l=(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/',''));
  $('#models').innerHTML=l.map(x=>`<option value="${x}">`).join('');$('#setOut').innerHTML='<div>النماذج المتاحة:</div>'+l.map(x=>`<div dir="ltr">${esc(x)}</div>`).join('');}
 catch{toast('تعذر جلب النماذج (تحقق من المفتاح والإنترنت)');}};
// ---------- studio (batch template overlay) ----------
let tplImg=null,stFiles=[],stOut=[];
async function tplLoad(){if(tplImg)return tplImg;let blob=null;try{blob=await idbGet('tpl');}catch{}
 tplImg=await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('تعذر تحميل التمبلت'));i.src=blob?URL.createObjectURL(blob):'template.png';});return tplImg;}
async function bmp(f){try{return await createImageBitmap(f,{imageOrientation:'from-image'});}catch{return await new Promise((res,rej)=>{const i=new Image();i.onload=()=>res(i);i.onerror=()=>rej(new Error('تعذر قراءة صورة'));i.src=URL.createObjectURL(f);});}}
const stOpts=()=>({scale:+$('#stScale').value,op:+$('#stOp').value,size:+$('#stSize').value});
function stDraw(src,tpl,o,max){let w=src.width,h=src.height;const k=max?Math.min(1,max/Math.max(w,h)):1;w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(src,0,0,w,h);
 const tw=w*o.scale/100,th=tw*tpl.naturalHeight/tpl.naturalWidth;x.globalAlpha=o.op/100;x.drawImage(tpl,(w-tw)/2,h-th,tw,th);return c;}
async function stPreview(){const box=$('#stPrev');box.innerHTML='';if(!stFiles.length)return;try{const tpl=await tplLoad(),b=await bmp(stFiles[0]);box.appendChild(stDraw(b,tpl,stOpts(),900));if(b.close)b.close();}catch(e){logErr('stPreview',e);}}
async function stInit(){try{const tpl=await tplLoad();$('#tplPrev').src=tpl.src;}catch(e){logErr('tpl',e);}stPreview();}
function stSave(){localStorage.setItem('st',JSON.stringify({...stOpts(),batch:$('#stBatch').value,split:$('#stSplit').checked}));$('#vScale').textContent=$('#stScale').value;$('#vOp').textContent=$('#stOp').value;}
(function(){try{const s=JSON.parse(localStorage.getItem('st')||'null');if(s){$('#stScale').value=s.scale;$('#stOp').value=s.op;$('#stSize').value=String(s.size);$('#stBatch').value=s.batch||10;$('#stSplit').checked=!!s.split;}$('#stBatchWrap').hidden=!$('#stSplit').checked;}catch{}$('#vScale').textContent=$('#stScale').value;$('#vOp').textContent=$('#stOp').value;})();
let sdt;['stScale','stOp'].forEach(i=>$('#'+i).addEventListener('input',()=>{stSave();clearTimeout(sdt);sdt=setTimeout(stPreview,200);}));$('#stSize').onchange=stSave;$('#stBatch').onchange=()=>{stSave();renderOut();};$('#stSplit').onchange=()=>{$('#stBatchWrap').hidden=!$('#stSplit').checked;stSave();renderOut();};
$('#stPick').onchange=e=>{stFiles=[...e.target.files].sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));stOut=[];$('#stResCard').hidden=true;$('#stBar').style.width='0';$('#stCount').textContent=stFiles.length?'تم اختيار '+stFiles.length+' صورة':'لم تختر صوراً بعد';stPreview();e.target.value='';};
$('#tplFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{await idbPut('tpl',f);tplImg=null;await stInit();toast('تم حفظ التمبلت الجديد ✅');}catch(x){toast('تعذر حفظ التمبلت');logErr('tplSave',x);}e.target.value='';};
$('#tplReset').onclick=async()=>{try{await idbDel('tpl');}catch{}tplImg=null;await stInit();toast('تمت استعادة التمبلت الافتراضي');};
$('#stRun').onclick=async()=>{if(jobRun)return toast('انتظر انتهاء العملية الجارية');if(!stFiles.length)return toast('اختر الصور أولاً');stSave();
 const o=stOpts();stOut=[];$('#stResCard').hidden=true;$('#stBar').style.width='0';jobStart('تركيب التمبلت');
 try{const tpl=await tplLoad();let i=0;for(const f of stFiles){if(cancelled)break;i++;jobMsg('تركيب التمبلت '+i+' / '+stFiles.length);$('#stBar').style.width=Math.round(i/stFiles.length*100)+'%';
   const b=await bmp(f),c=stDraw(b,tpl,o,o.size);if(b.close)b.close();const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.92));c.width=c.height=0;
   if(!blob)throw new Error('فشل إنشاء الصورة '+i);stOut.push({name:String(i).padStart(2,'0')+'-'+(f.name||'img').replace(/\.[^.]+$/,'')+'-asala.jpg',blob});await sleep(0);}
 }catch(e){logErr('studio',e);toast('❌ '+e.message);}
 jobEnd();renderOut();};
const batchN=()=>$('#stSplit').checked?Math.max(1,Math.min(30,+$('#stBatch').value||10)):Math.max(1,stOut.length);
function renderOut(){const n=stOut.length,B=batchN(),box=$('#stOutBox');$('#stResCard').hidden=!n;if(!n){box.innerHTML='';return;}
 let h=`<div class="okline">✅ تم تجهيز ${n} صورة${n<stFiles.length?' (من '+stFiles.length+')':''}</div>`;
 for(let g=0;g*B<n;g++){const m=Math.min(B,n-g*B);h+=`<div class="grp" data-g="${g}"><b>${$('#stSplit').checked?'المجموعة '+(g+1)+' · ':'كل الصور · '}${m} صور</b><button class="btn gold sm" data-act="sh">مشاركة</button><button class="btn ghost sm" data-act="zip">ZIP</button></div>`;}
 box.innerHTML=h;}
$('#stOutBox').addEventListener('click',async e=>{const r=e.target.closest('.grp'),a=e.target.dataset.act;if(!r||!a)return;const B=batchN(),g=+r.dataset.g,items=stOut.slice(g*B,g*B+B);
 if(a==='sh'){const files=items.map(x=>new File([x.blob],x.name,{type:'image/jpeg'}));try{if(navigator.canShare&&navigator.canShare({files})){await navigator.share({files});return;}toast('المشاركة غير مدعومة هنا — استعمل ZIP');}catch(x){if(x.name!=='AbortError'){logErr('share',x);toast('تعذرت المشاركة — جرّب ZIP، أو فعّل تقسيم المجموعات');}}return;}
 try{const z=makeZip(await Promise.all(items.map(async x=>({name:x.name,data:new Uint8Array(await x.blob.arrayBuffer())}))));dlFile(new File([z],'asala-photos-'+(g+1)+'.zip',{type:'application/zip'}));toast('تم تنزيل ZIP');}catch(x){logErr('zip',x);toast('❌ تعذر إنشاء ZIP');}});
// ---------- init ----------
if(!localStorage.getItem('v3')){localStorage.removeItem('gml');localStorage.removeItem('gauto_lite');localStorage.removeItem('gauto_flash');localStorage.setItem('v3','1');}
function today(){try{$('#today').textContent=new Date().toLocaleDateString('ar-LY',{weekday:'long',day:'numeric',month:'long'});}catch{}}
function net(){$('#net').textContent=navigator.onLine?'متصل':'دون إنترنت';}
addEventListener('online',net);addEventListener('offline',net);
const sel=$('[name=type]');sel.innerHTML=TYPES.map(t=>`<option>${t}</option>`).join('');
$('#types').innerHTML=TYPES.map(t=>`<button type="button" class="chip" data-v="${t}">${t}</button>`).join('');
$$('#types .chip').forEach(c=>c.onclick=()=>{sel.value=c.dataset.v;sel.dispatchEvent(new Event('change'));saveDraft();});
buildFilters();loadCart();try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist();}catch{}
openDB().then(async()=>{loadSet();net();today();setModeUI();syncChips();renderPub();renderParts();await restoreDraft();renderCart();go('home');});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
