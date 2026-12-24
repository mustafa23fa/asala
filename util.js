function normDigits(s){return String(s??'').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776).replace(/٬/g,',').replace(/٫/g,'.').replace(/[\s\u00a0]/g,'');}
function parsePrice(raw){let s=normDigits(raw).replace(/[^0-9.,]/g,'');if(!s)return null;
 const c=s.lastIndexOf(','),d=s.lastIndexOf('.');
 if(c>-1&&d>-1){const dec=c>d?',':'.';const th=dec===','?'.':',';s=s.split(th).join('').replace(dec,'.');}
 else if(c>-1){s=/^\d{1,3}(,\d{3})+$/.test(s)?s.split(',').join(''):s.replace(',','.');}
 else if(d>-1&&/^\d{1,3}(\.\d{3})+$/.test(s)){s=s.split('.').join('');}
 const n=Number(s);return Number.isFinite(n)?n:null;}
function fmtPrice(raw){const n=parsePrice(raw);if(n===null)return'******';
 return Number.isInteger(n)?n.toLocaleString('en-US'):n.toLocaleString('en-US',{maximumFractionDigits:3});}
function buildPriceMsg(p,offer){const v=x=>(x&&String(x).trim())||'******';
 let t=`🛋️ ${v(p.name)}\n🔖 الكود: ${v(p.code)}\n🎨 اللون: ${v(p.color)}\n\n💰 السعر: ${fmtPrice(p.price)} دينار\n\n✅ متوفرة خدمة الحجز لدينا.\n\n📲 للحجز يرجى التواصل عبر واتساب:\n📞 0923070015\n\n📝 وإرسال:\n👤 الاسم الكامل.\n📱 رقم الهاتف.\n📍 العنوان.\n\n⛔️ ملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
 if(p.type==='غرفة نوم فردية'&&offer)t+='\n\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.';
 return t;}
if(typeof module!=='undefined')module.exports={parsePrice,fmtPrice,buildPriceMsg,normDigits};
const BANNED=/(ال)?تخفيضات\s*(ال)?كبرى/g;
function strip(s){return String(s??'').replace(BANNED,'').replace(/[ \t]{2,}/g,' ').trim();}
const isSalon=(type,name)=>type==='طقم صالون'||/صالون/.test(name||'');
function cleanCode(code,type,name){let c=String(code||'').trim();if(!isSalon(type,name))return c;
 const k=s=>s.toUpperCase().replace(/[^A-Z0-9]/g,''),seen=new Set(),out=[];
 for(let t of c.replace(/k/gi,'').split(/[\s\/,،|()\[\]]+/).filter(Boolean)){
  const m=t.match(/^(.{4,}?)\1+$/);if(m)t=m[1];
  const ps=t.split('-');if(ps.length>1&&new Set(ps.map(k)).size<ps.length){const s2=new Set();t=ps.filter(p=>{const q=k(p);if(!q||s2.has(q))return false;s2.add(q);return true;}).join('-');}
  const key=k(t);if(!key||seen.has(key))continue;seen.add(key);out.push(t.toUpperCase());}
  return out.join(' ');}
const fixSalonName=n=>String(n||'').replace(/\b[A-Za-z]*[Kk][A-Za-z]*\d{2,}[A-Za-z]*\b/g,m=>m.replace(/k/gi,''));
const BR=[/بيانو|piano/i,/بيقنش|بيكنش|بيكينش|bekenş|bekens|bekinesh|bekins/i,/نسمة|نسمه|nesma/i,/[اأإ]ويا|oya/i,/[اإأ]نفنتي|[اإأ]نفينيتي|infinity/i];
const isBrand=m=>BR.some(r=>r.test(m||''));
const isTR=c=>/تركيا|تركي|turk|türk/i.test(c||'');
if(typeof module!=='undefined')Object.assign(module.exports,{strip,cleanCode,isBrand,isTR});
function sumParts(parts){const s=(parts||[]).reduce((a,p)=>a+(Number(p.qty)||0)*(parsePrice(p.price)||0),0);return Math.round(s*1000)/1000;}
function buildInvoice(room,sel,offer){const v=x=>(x&&String(x).trim())||'******';
 const lines=sel.map((p,i)=>{const pr=parsePrice(p.price),q=Number(p.qty)||1;
  return `${i+1}) ${v(p.name)}${p.code?' — '+String(p.code).trim():''}\n   ${q} × ${fmtPrice(p.price)} = ${pr===null?'******':fmtPrice(String(Math.round(pr*q*1000)/1000))} دينار`;}).join('\n');
 let t=`🧾 فاتورة مبدئية\nالأصالة للأثاث\n\nالغرفة: ${v(room.name)}\nكود الغرفة: ${v(room.code)}\n\nالقطع المطلوبة:\n${lines}\n\n━━━━━━━━━━\n💰 الإجمالي: ${fmtPrice(String(sumParts(sel)))} دينار\n\n✅ متوفرة خدمة الحجز لدينا.\n\n📲 للحجز يرجى التواصل عبر واتساب:\n📞 0923070015\n\n📝 وإرسال:\n👤 الاسم الكامل.\n📱 رقم الهاتف.\n📍 العنوان.\n\n⛔️ ملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
 if(offer)t+='\n\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.';return t;}
if(typeof module!=='undefined')Object.assign(module.exports,{sumParts,buildInvoice});
function buildInvoiceFull({customer,items,discount,transport,freeTransport,install,showSub,info}){
 const v=x=>(x&&String(x).trim())||'******',r3=x=>Math.round(x*1000)/1000;let sub=0;
 const blocks=items.map(it=>{const ls=it.lines.map(l=>{const pr=parsePrice(l.price),q=Number(l.qty)||1,s=pr===null?null:r3(pr*q);if(s!==null)sub+=s;
  const calc=`${q} × ${fmtPrice(l.price)} = ${s===null?'******':fmtPrice(String(s))} دينار`;
  return it.multi?`   • ${v(l.label)}${l.code&&showSub?' ('+String(l.code).trim()+')':''}: ${calc}`:`   ${calc}`;});
  return `📦 ${v(it.title)}${it.code?' — '+String(it.code).trim():''}\n${ls.join('\n')}`;});
 sub=r3(sub);const d=parsePrice(discount)||0,t=parsePrice(transport)||0,ins=parsePrice(install)||0,tot=r3(sub-d+t+ins),f=n=>fmtPrice(String(n));
 let s=`🧾 فاتورة مبدئية\nالأصالة للأثاث\n`;if(customer&&customer.trim())s+=`👤 الزبون: ${customer.trim()}\n`;
 (info||[]).forEach(([k,x])=>{if(x&&x.trim())s+=`${k}: ${x.trim()}\n`;});
 s+=`\n━━━━━━━━━━\n${blocks.join('\n\n')}\n━━━━━━━━━━\n`;
 if(d||t||ins)s+=`المجموع: ${f(sub)} دينار\n`;if(d)s+=`🔻 التخفيض: ${f(d)}- دينار\n`;if(t)s+=`🚚 قيمة النقل: ${f(t)} دينار\n`;if(ins)s+=`🔧 قيمة التركيب: ${f(ins)} دينار\n`;
 s+=`💰 الإجمالي: ${f(tot)} دينار\n`;if(freeTransport&&!t)s+=`\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.\n`;
 s+=`\n✅ متوفرة خدمة الحجز لدينا.\n\n📲 للحجز يرجى التواصل عبر واتساب:\n📞 0923070015\n\n📝 وإرسال:\n👤 الاسم الكامل.\n📱 رقم الهاتف.\n📍 العنوان.\n\n⛔️ ملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
 return {text:s,sub,total:tot};}
if(typeof module!=='undefined')Object.assign(module.exports,{buildInvoiceFull});
function crc32(u8){let t=crc32.t;if(!t){t=crc32.t=new Uint32Array(256);for(let n=0,c;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}}let r=-1;for(let i=0;i<u8.length;i++)r=t[(r^u8[i])&255]^(r>>>8);return(r^-1)>>>0;}
function makeZip(files){const enc=new TextEncoder(),parts=[],cd=[];let off=0;
 for(const f of files){const nm=enc.encode(f.name),d=f.data,crc=crc32(d);
  const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,d.length,true);h.setUint32(22,d.length,true);h.setUint16(26,nm.length,true);
  parts.push(new Uint8Array(h.buffer),nm,d);
  const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,d.length,true);c.setUint32(24,d.length,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
  cd.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+d.length;}
 const cs=cd.reduce((s,x)=>s+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
 return new Blob([...parts,...cd,new Uint8Array(e.buffer)],{type:'application/zip'});}
if(typeof module!=='undefined')Object.assign(module.exports,{crc32,makeZip});

const _CL='إيطاليا|ايطاليا|الصين|صيني(?!ة)|ماليزيا|إندونيسيا|اندونيسيا|مصر|ألمانيا|المانيا|بولندا|إسبانيا|اسبانيا|فرنسا|رومانيا|تايوان|فيتنام|ليبيا|الإمارات|الامارات|السعودية|الأردن|الاردن|لبنان|سوريا|البرتغال|بلجيكا|هولندا|بريطانيا|أمريكا|امريكا|اليابان|كوريا|الهند|تايلاند|روسيا|أوكرانيا|بلغاريا|صربيا|اليونان|تونس|المغرب|الجزائر|إيطالي|ايطالي|ألماني|الماني|إسباني|اسباني|italy|italian|china|chinese|malaysia|indonesia|egypt|germany|german|poland|spain|spanish|france|french|romania|taiwan|vietnam|libya|portugal|belgium|netherlands|japan|korea|india|thailand|russia|ukraine|bulgaria|serbia|greece';
const FOREIGN=new RegExp('(?<![\\u0621-\\u064A])[بلوفك]?(?:'+_CL+')(?![\\u0621-\\u064A])','i');
const MADEIN=/صنع\s*في|صُنع|بلد\s*(ال)?(منشأ|صنع|تصنيع)|made\s*in|origin/i;
function _bad(seg,f){if(isTR(seg))return false;const mk=f&&f.maker&&!isBrand(f.maker)?String(f.maker).trim().toLowerCase():'';return FOREIGN.test(seg)||MADEIN.test(seg)||(mk&&seg.toLowerCase().includes(mk));}
function scrubText(text,f){return String(text||'').split('\n').map(l=>l.split(/[،,;|]/).map(s=>s.trim()).filter(s=>s&&!_bad(s,f)).join('، ')).filter(l=>l.trim()).join('\n');}
function scrubOutput(text,f){return String(text||'').split('\n').filter(l=>!_bad(l,f)).join('\n');}
function spacePost(t){t=String(t||'').replace(/\r/g,'').trim();if(/\n\s*\n/.test(t))return t.replace(/\n{3,}/g,'\n\n');
 const L=t.split('\n').map(x=>x.trim()).filter(Boolean),o=[];L.forEach((l,i)=>{if(i>0&&(i===1||/^(🔖|📩|#)/.test(l)||/^📩/.test(L[i-1])))o.push('');o.push(l);});return o.join('\n');}
if(typeof module!=='undefined')Object.assign(module.exports,{isSalon,fixSalonName,scrubText,scrubOutput,spacePost,cleanCode});
