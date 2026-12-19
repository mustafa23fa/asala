const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const FIELDS=['name','code','price','color','pieces','maker','country','type','specs','components','dims','notes'];
const TYPES=['غرفة نوم فردية','غرفة نوم زوجية','دولاب','طقم صالون','طقم سفرة','كنب','منتجات أخرى'];
const API='https://generativelanguage.googleapis.com/v1beta/';
let parts=[],cur=null,imgData=null,db,jobRun=false,cancelled=false,ctrl=null,filt='',lastModel='',dirty=false;const bad=new Set(),noThink=new Set();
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
function go(v){$$('.view').forEach(x=>x.classList.toggle('on',x.id===v));$$('nav [data-go]').forEach(b=>b.classList.toggle('on',b.dataset.go===v));if(v==='archive')renderList();if(v==='home')refreshHome();scrollTo(0,0);}
$$('[data-go]').forEach(b=>b.onclick=()=>go(b.dataset.go));
$$('[data-copy]').forEach(b=>b.onclick=async()=>{const e=$('#'+b.dataset.copy),t=e.value;if(!t)return toast('لا يوجد نص');try{await navigator.clipboard.writeText(t)}catch{e.select();document.execCommand('copy')}toast('تم النسخ ✅');});
$$('.tabs button').forEach(b=>b.onclick=()=>{$$('.tabs button').forEach(x=>x.classList.toggle('on',x===b));$$('.panel').forEach(p=>p.classList.toggle('on',p.id===b.dataset.tab));});
function setSteps(a){$('#steps').innerHTML=a.map(x=>`<div>${esc(x)}</div>`).join('');}
function getForm(){const o={};FIELDS.forEach(f=>o[f]=$(`[name=${f}]`).value.trim());return o;}
function syncChips(){const v=$('[name=type]').value;$$('#types .chip').forEach(c=>c.classList.toggle('on',c.dataset.v===v));togglePartsUI();}
function togglePartsUI(){const s=$('[name=type]').value==='غرفة نوم فردية';$('#partsCard').hidden=!s;const tb=$('[data-tab=panelInv]');tb.hidden=!s;if(!s&&tb.classList.contains('on'))$('[data-tab=panelPost]').click();}
function renderParts(){$('#parts').innerHTML=parts.map((p,i)=>`<div class="part" data-i="${i}"><div class="pr1"><input class="pn" value="${esc(p.name)}" placeholder="اسم القطعة"><button type="button" class="px" aria-label="حذف">✕</button></div><div class="pr2"><input class="pc" dir="ltr" value="${esc(p.code)}" placeholder="الكود"><input class="pp" inputmode="decimal" value="${esc(p.price)}" placeholder="السعر"><div class="qty"><button type="button" class="qm">−</button><b>${p.qty||0}</b><button type="button" class="qp">+</button></div></div></div>`).join('')||'<p class="muted">لا توجد قطع. حلّل الصورة أو أضف قطعة.</p>';updateTotal();}
function updateTotal(){const t=sumParts(parts);$('#ptotal').textContent=fmtPrice(String(t))+' دينار';const pw=$('#pwarn'),room=parsePrice($('[name=price]').value);
 if(parts.length&&parts.every(p=>(p.qty|0)===1)&&room!==null&&Math.abs(t-room)>0.001){pw.hidden=false;pw.textContent='⚠️ مجموع كل القطع ('+fmtPrice(String(t))+') لا يطابق إجمالي الغرفة ('+fmtPrice(String(room))+'). راجع الأسعار.';}else pw.hidden=true;}
$('#parts').addEventListener('input',e=>{const r=e.target.closest('.part');if(!r)return;const p=parts[+r.dataset.i],c=e.target.classList;if(c.contains('pn'))p.name=e.target.value;else if(c.contains('pc'))p.code=e.target.value;else if(c.contains('pp'))p.price=e.target.value;updateTotal();});
$('#parts').addEventListener('click',e=>{const r=e.target.closest('.part');if(!r)return;const i=+r.dataset.i,c=e.target.classList;
 if(c.contains('px')){if(confirm('حذف هذه القطعة؟')){parts.splice(i,1);renderParts();saveDraft();}return;}
 if(c.contains('qm')||c.contains('qp')){parts[i].qty=Math.max(0,Math.min(99,(parts[i].qty|0)+(c.contains('qp')?1:-1)));r.querySelector('.qty b').textContent=parts[i].qty;updateTotal();saveDraft();}});
$('#partAll').onclick=()=>{parts.forEach(p=>{if(!(p.qty>0))p.qty=1});renderParts();saveDraft();};
$('#partNone').onclick=()=>{parts.forEach(p=>p.qty=0);renderParts();saveDraft();};
$('#partAdd').onclick=()=>{parts.push({name:'',code:'',price:'',qty:0});renderParts();saveDraft();};
$('[name=price]').addEventListener('input',updateTotal);
const cleanParts=()=>parts.map(p=>({name:strip(p.name),code:String(p.code||'').trim(),price:parsePrice(p.price)===null?'':String(parsePrice(p.price)),qty:p.qty|0})).filter(p=>p.name||p.code||p.price);
$('#genInv').onclick=()=>{applyRules();const f=getForm(),sel=parts.filter(p=>(p.qty|0)>0);if(!sel.length)return toast('اختر قطعة واحدة على الأقل');
 if(sel.some(p=>parsePrice(p.price)===null))toast('تنبيه: بعض القطع بدون سعر');
 const full=parts.every(p=>(p.qty|0)>0);$('#inv').value=buildInvoice({name:f.name,code:f.code},sel,$('#offer').checked&&full);saveDraft();};
function setForm(o){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);if(o[f]!==undefined&&o[f]!==null)e.value=o[f];});syncChips();}
function applyRules(){FIELDS.forEach(f=>{const e=$(`[name=${f}]`);let v=strip(e.value);if(f==='code')v=cleanCode(v,$('[name=type]').value);if(f==='maker'&&/best\s*home|بست\s*هوم/i.test(v))v='';if(v!==e.value)e.value=v;});}
function resetForm(){cur=null;imgData=null;dirty=false;$('#pf').reset();$('[name=type]').value=TYPES[0];syncChips();$('#post').value='';$('#msg').value='';$('#inv').value='';parts=[];renderParts();$('#prev').hidden=true;$('#analyze').hidden=true;$('#del').hidden=true;$('#dupBox').hidden=true;$('#offer').checked=false;$('#formTitle').textContent='منتج جديد';setSteps([]);localStorage.removeItem('draft');}
function hasData(){const f=getForm();return !!(imgData||f.name||f.code||f.price);}
function newProduct(){if(jobRun)return toast('انتظر انتهاء العملية الجارية');if(dirty&&hasData()&&!confirm('لديك بيانات غير محفوظة. بدء منتج جديد؟'))return;resetForm();go('add');}
$('#homeAdd').onclick=newProduct;$('#newp').onclick=newProduct;
// draft (survives app reload / switching apps)
function saveDraft(){dirty=true;try{localStorage.setItem('draft',JSON.stringify({f:getForm(),offer:$('#offer').checked,img:imgData,post:$('#post').value,msg:$('#msg').value,cid:cur?cur.id:null,parts,inv:$('#inv').value}))}catch{}}
let dt;['input','change'].forEach(ev=>$('#add').addEventListener(ev,()=>{clearTimeout(dt);dt=setTimeout(saveDraft,400);}));
async function restoreDraft(){try{const d=JSON.parse(localStorage.getItem('draft')||'null');if(!d)return;setForm(d.f);$('#offer').checked=!!d.offer;$('#post').value=d.post||'';$('#msg').value=d.msg||'';parts=d.parts||[];$('#inv').value=d.inv||'';renderParts();
 if(d.cid)cur=(await dbAll()).find(p=>p.id===d.cid)||null;if(d.img){imgData=d.img;showImg();}if(cur){$('#del').hidden=false;$('#formTitle').textContent='تعديل منتج';}dirty=true;}catch{}}
// job bar (visible on every page)
let jt=null,j0=0;
function jobStart(m){jobRun=true;cancelled=false;j0=Date.now();$('#jobbar').hidden=false;$('#jobtxt').textContent=m;$('#jobtime').textContent='0 ث';clearInterval(jt);jt=setInterval(()=>$('#jobtime').textContent=Math.floor((Date.now()-j0)/1000)+' ث',500);}
const jobMsg=m=>$('#jobtxt').textContent=m;
function jobEnd(){jobRun=false;clearInterval(jt);$('#jobbar').hidden=true;}
$('#jobcancel').onclick=()=>{cancelled=true;if(ctrl)ctrl.abort();};
// ---------- images ----------
function compress(file,max=1600,q=.85){return new Promise((res,rej)=>{const im=new Image(),u=URL.createObjectURL(file);im.onload=()=>{let{width:w,height:h}=im;const k=Math.min(1,max/Math.max(w,h));w=Math.round(w*k);h=Math.round(h*k);const c=document.createElement('canvas');c.width=w;c.height=h;c.getContext('2d').drawImage(im,0,0,w,h);URL.revokeObjectURL(u);res(c.toDataURL('image/jpeg',q));};im.onerror=()=>rej(new Error('تعذر قراءة الصورة'));im.src=u;});}
function showImg(){$('#prev').src=imgData;$('#prev').hidden=false;$('#analyze').hidden=false;}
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
 const prompt=`هذه صورة لوحة مواصفات أثاث. استخرج البيانات فقط كما هي مكتوبة. لا تخمّن: أي معلومة غير واضحة اتركها "" فارغة. ملاحظة: "Best Home" اسم فرع لشركة الأصالة وليس شركة مصنعة، فلا تكتبه في maker. أعد JSON فقط بالمفاتيح: name, code, price, color, pieces, maker, country, type, specs, components, dims, notes. type يجب أن تكون واحدة من: ${TYPES.join('، ')}، أو "" إن لم تتضح. كل القيم نصوص عدا parts. إذا كانت اللوحة لغرفة نوم فردية: code هو الكود الرئيسي للغرفة، وتحته قطع لكل منها اسم وكود وسعر؛ ضعها في parts كمصفوفة عناصرها {name, code, price} (price أرقام فقط). وإذا وُجد مربع مكتوب فيه "ج :" ورقم فهو السعر الإجمالي للغرفة كاملة، فضعه في price. لا تخمّن أي سعر أو كود غير واضح. وإن لم توجد قطع فاجعل parts مصفوفة فارغة.`;
 const on=m=>{jobMsg(m);setSteps([...st,'⏳ '+m]);};
 try{const t=await gemini([{text:prompt},{inline_data:{mime_type:'image/jpeg',data:img.split(',')[1]}}],{max:3000,temp:0,json:true,pref:'flash'},on);
  let o;try{o=JSON.parse(t.replace(/```json|```/g,'').trim())}catch{throw new GErr('parse','تعذر قراءة نتيجة Gemini. أعد المحاولة.')}
  if(Array.isArray(o))o=o[0]||{};if(!TYPES.includes(o.type))delete o.type;
  parts=(Array.isArray(o.parts)?o.parts:[]).map(x=>({name:strip(x&&x.name||''),code:String(x&&x.code||'').trim(),price:parsePrice(x&&x.price)===null?'':String(parsePrice(x.price)),qty:0})).filter(x=>x.name||x.code||x.price);delete o.parts;if(parts.length&&!o.type)o.type='غرفة نوم فردية';
  setForm(o);applyRules();renderParts();saveDraft();setSteps([...st,'✅ تم الاستخراج بنجاح — راجع البيانات وعدّلها ثم احفظ']);toast('تم استخراج البيانات ✅');await checkDup();
 }catch(e){setSteps([...st,'❌ '+e.message]);toast('❌ '+e.message);}
 jobEnd();};
$('[name=code]').addEventListener('change',()=>{applyRules();checkDup();});$('[name=type]').addEventListener('change',()=>{syncChips();applyRules();});
async function checkDup(){const d=await findByCode($('[name=code]').value),box=$('#dupBox');
 if(d&&(!cur||d.id!==cur.id)){box.hidden=false;box.innerHTML=`⚠️ الكود موجود مسبقاً: <b>${esc(d.name)}</b>. عند الحفظ سيُسأل عن تحديث السجل الموجود.`;return d;}box.hidden=true;return null;}
// save / delete
$('#save').onclick=async()=>{applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل اسم المنتج أو الكود');
 const d=await checkDup();let rec;
 if(d){if(!confirm('الكود موجود: '+d.name+'\nهل تريد تحديث بياناته بالبيانات الحالية؟'))return;rec=d;}else rec=cur||{id:crypto.randomUUID(),created:Date.now()};
 Object.assign(rec,f,{price:f.price?(parsePrice(f.price)===null?f.price:String(parsePrice(f.price))):'',offer:$('#offer').checked,image:imgData||rec.image||null,post:$('#post').value,priceMsg:$('#msg').value,parts:cleanParts(),invoice:$('#inv').value,updated:Date.now()});
 await dbPut(rec);cur=rec;dirty=false;localStorage.removeItem('draft');$('#del').hidden=false;$('#formTitle').textContent='تعديل منتج';toast('تم الحفظ ✅');};
$('#del').onclick=async()=>{if(cur&&confirm('حذف هذا المنتج نهائياً؟')){await dbDel(cur.id);toast('تم الحذف');resetForm();go('archive');}};
$('#genMsg').onclick=()=>{applyRules();$('#msg').value=buildPriceMsg(getForm(),$('#offer').checked);saveDraft();};
$('#genPost').onclick=async()=>{if(jobRun)return toast('انتظر انتهاء العملية الجارية');applyRules();const f=getForm();if(!f.name&&!f.code)return toast('أدخل بيانات المنتج أولاً');
 jobStart('كتابة المنشور');const out=$('#post');
 const ks=['name','code','color','type','pieces','specs','notes'];if(isBrand(f.maker))ks.push('maker');if(isTR(f.country))ks.push('country');const data=ks.filter(k=>f[k]).map(k=>k+': '+f[k]).join('\n');
 const prompt=`أنت كاتب محتوى تسويقي محترف (Copywriting) لصفحة فيسبوك شركة "الأصالة للأثاث" في ليبيا. حوّل بيانات المنتج أدناه إلى منشور جاهز للنشر باللهجة الليبية البيضاء المفهومة.
الأسلوب: حماسي وجذاب من أول سطر، تجاري احترافي، بدون مبالغة أو عبارات مستهلكة، إيموجي باعتدال، ونوّع في المقدمة والخاتمة.
الهيكل (قصير، لا يزيد عن ٨ أسطر تقريباً):
1) مقدمة تسويقية قوية من سطر واحد تناسب نوع المنتج (مثل: الأناقة اللي تستحقها! / فخامة تليق ببيتك! / غيّر أجواء بيتك!).
2) اسم المنتج، ثم أهم المميزات على شكل نقاط قصيرة (✅ أو •)، من ٣ إلى ٥ نقاط من البيانات الموجودة فقط.
3) الكود في سطر مستقل بهذا الشكل: 🔖 كود المنتج: (الكود)
4) دعوة للتواصل: 📩 للاستفسار عن السعر، ابعتلنا كود المنتج مع صورته في رسالة على الصفحة.
5) خاتمة قصيرة تعزز اسم الأصالة وتشجع على زيارة صالات العرض، ثم ٢ إلى ٣ هاشتاقات منها #الأصالة_للأثاث.
قواعد صارمة: لا تخترع أي معلومة. لا تذكر السعر. لا تذكر الأبعاد أو المقاسات. لا تذكر المكونات. لا تذكر بلد الصنع أو الشركة المصنعة إلا إذا وردت في البيانات أدناه. لا تذكر النقل أو التركيب أو الضمان أو التقسيط. لا تذكر الفروع ولا أرقام هواتف ولا عبارة تخفيضات كبرى أو عروض. لا تشرح ولا تكتب مقدمة خارج المنشور؛ أعد نص المنشور فقط.
بيانات المنتج:
${data}`;
 try{const t=await gemini([{text:prompt}],{max:1500,temp:.8,pref:'lite'},jobMsg);out.value=strip(t);saveDraft();toast('المنشور جاهز ✅');}catch(e){toast('❌ '+e.message);}
 jobEnd();};
// ---------- archive / home ----------
function card(p){const pr=fmtPrice(p.price);return `<div class="item" data-id="${p.id}">${p.image?`<img src="${p.image}" alt="">`:'<div class="ph"></div>'}<div class="m"><b>${esc(p.name||'بدون اسم')}</b><span class="tag code">${esc(p.code||'—')}</span><span class="tag">${esc(p.type||'')}</span></div>${pr!=='******'?`<div class="pr">${pr}<small>دينار</small></div>`:''}</div>`;}
function bindCards(all){$$('.item').forEach(e=>e.onclick=()=>openProduct(all.find(p=>p.id===e.dataset.id)));}
async function renderList(){const q=norm($('#q').value),all=(await dbAll()).sort((a,b)=>b.updated-a.updated);
 const l=all.filter(p=>(!q||norm(p.name).includes(q)||norm(p.code).includes(q))&&(!filt||p.type===filt));
 $('#list').innerHTML=l.length?l.map(card).join(''):'<p style="text-align:center;color:#8a7a7d">لا توجد منتجات.</p>';bindCards(all);}
$('#q').oninput=renderList;
function buildFilters(){$('#ftypes').innerHTML=['',...TYPES].map(t=>`<button class="chip${t===filt?' on':''}" data-v="${t}">${t||'الكل'}</button>`).join('');$$('#ftypes .chip').forEach(c=>c.onclick=()=>{filt=c.dataset.v;buildFilters();renderList();});}
async function refreshHome(){const all=(await dbAll()).sort((a,b)=>b.updated-a.updated);$('#cnt').textContent=all.length;$('#cntPosts').textContent=all.filter(p=>p.post).length;
 $('#recent').innerHTML=all.length?all.slice(0,5).map(card).join(''):'<p style="text-align:center;color:#8a7a7d">لم تضف منتجات بعد.</p>';bindCards(all);}
function openProduct(p){if(jobRun)return toast('انتظر انتهاء العملية الجارية');resetForm();cur=p;setForm(p);$('#offer').checked=!!p.offer;$('#post').value=p.post||'';$('#msg').value=p.priceMsg||'';$('#inv').value=p.invoice||'';parts=(p.parts||[]).map(x=>({...x}));renderParts();
 if(p.image){imgData=p.image;showImg();}$('#del').hidden=false;$('#formTitle').textContent='تعديل منتج';go('add');}
// ---------- backup ----------
$('#exp').onclick=async()=>{const all=await dbAll();const b=new Blob([JSON.stringify({app:'asala',version:1,exported:Date.now(),products:all})],{type:'application/json'});
 const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='asala-backup-'+new Date().toISOString().slice(0,10)+'.json';a.click();toast('تم التصدير ('+all.length+' منتج)');};
$('#imp').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(d.app!=='asala'||!Array.isArray(d.products))throw 0;
 let add=0,upd=0,skip=0;const cu=await dbAll(),byId=new Map(cu.map(p=>[p.id,p]));
 for(const p of d.products){const ex=byId.get(p.id)||cu.find(x=>norm(x.code)&&norm(x.code)===norm(p.code));
  if(!ex){await dbPut(p);add++;}else if((p.updated||0)>(ex.updated||0)){await dbPut({...p,id:ex.id});upd++;}else skip++;}
 toast(`استيراد: جديد ${add} • محدّث ${upd} • متجاهَل ${skip}`);renderList();}catch{toast('ملف النسخة الاحتياطية غير صالح');}e.target.value='';};
// ---------- settings ----------
function loadSet(){$('#key').value=localStorage.getItem('gkey')||'';$('#model').value=localStorage.getItem('gmodel')||'';}
$('#saveSet').onclick=()=>{localStorage.setItem('gkey',$('#key').value.trim());const m=$('#model').value.trim();if(m)localStorage.setItem('gmodel',m);else localStorage.removeItem('gmodel');localStorage.removeItem('gml');bad.clear();toast('تم حفظ الإعدادات ✅');};
$('#testKey').onclick=async()=>{if(jobRun)return;$('#saveSet').click();$('#setOut').innerHTML='<div>⏳ جاري الاختبار...</div>';jobStart('اختبار الاتصال');
 try{const t=await gemini([{text:'أجب بكلمة واحدة: تمام'}],{max:300},m=>{jobMsg(m);$('#setOut').innerHTML=`<div>${esc(m)}</div>`;});$('#setOut').innerHTML='<div>✅ الاتصال يعمل. الرد: '+esc(t)+'</div><div dir="ltr">model: '+esc(lastModel)+'</div>';}catch(e){$('#setOut').innerHTML='<div>❌ '+esc(e.message)+'</div>';}jobEnd();};
$('#listModels').onclick=async()=>{const k=$('#key').value.trim();if(!k)return toast('أدخل المفتاح أولاً');
 try{const r=await fetch(API+'models?pageSize=200',{headers:{'x-goog-api-key':k}});if(!r.ok)throw 0;
  const d=await r.json();const l=(d.models||[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>m.name.replace('models/',''));
  $('#models').innerHTML=l.map(x=>`<option value="${x}">`).join('');$('#setOut').innerHTML='<div>النماذج المتاحة:</div>'+l.map(x=>`<div dir="ltr">${esc(x)}</div>`).join('');}
 catch{toast('تعذر جلب النماذج (تحقق من المفتاح والإنترنت)');}};
// ---------- init ----------
if(!localStorage.getItem('v3')){localStorage.removeItem('gml');localStorage.removeItem('gauto_lite');localStorage.removeItem('gauto_flash');localStorage.setItem('v3','1');}
function net(){$('#net').textContent=navigator.onLine?'متصل':'دون إنترنت';}
addEventListener('online',net);addEventListener('offline',net);
const sel=$('[name=type]');sel.innerHTML=TYPES.map(t=>`<option>${t}</option>`).join('');
$('#types').innerHTML=TYPES.map(t=>`<button type="button" class="chip" data-v="${t}">${t}</button>`).join('');
$$('#types .chip').forEach(c=>c.onclick=()=>{sel.value=c.dataset.v;sel.dispatchEvent(new Event('change'));saveDraft();});
buildFilters();
openDB().then(async()=>{loadSet();net();syncChips();await restoreDraft();go('home');});
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
