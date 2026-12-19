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
 let t=`${v(p.name)}\nالكود: ${v(p.code)}\nاللون: ${v(p.color)}\n\n💰 السعر: ${fmtPrice(p.price)} دينار\n\nمتوفرة خدمة الحجز لدينا.\n\nللحجز يرجى التواصل عبر واتساب:\n0923070015\n\nوإرسال:\n- الاسم الكامل.\n- رقم الهاتف.\n- العنوان.\n\nملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
 if(p.type==='غرفة نوم فردية'&&offer)t+='\n\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.';
 return t;}
if(typeof module!=='undefined')module.exports={parsePrice,fmtPrice,buildPriceMsg,normDigits};
const BANNED=/(ال)?تخفيضات\s*(ال)?كبرى/g;
function strip(s){return String(s??'').replace(BANNED,'').replace(/[ \t]{2,}/g,' ').trim();}
function cleanCode(code,type){let c=String(code||'').trim();if(type==='طقم صالون'){const seen=new Set();c=c.replace(/k/gi,'').split(/[\s\/,،]+/).filter(x=>{const u=x.toUpperCase();if(!x||seen.has(u))return false;seen.add(u);return true;}).join(' ');}return c;}
const BR=[/بيانو|piano/i,/بيقنش|بيكنش|بيكينش|bekenş|bekens|bekinesh|bekins/i,/نسمة|نسمه|nesma/i,/[اأإ]ويا|oya/i,/[اإأ]نفنتي|[اإأ]نفينيتي|infinity/i];
const isBrand=m=>BR.some(r=>r.test(m||''));
const isTR=c=>/تركيا|تركي|turk|türk/i.test(c||'');
if(typeof module!=='undefined')Object.assign(module.exports,{strip,cleanCode,isBrand,isTR});
function sumParts(parts){const s=(parts||[]).reduce((a,p)=>a+(Number(p.qty)||0)*(parsePrice(p.price)||0),0);return Math.round(s*1000)/1000;}
function buildInvoice(room,sel,offer){const v=x=>(x&&String(x).trim())||'******';
 const lines=sel.map((p,i)=>{const pr=parsePrice(p.price),q=Number(p.qty)||1;
  return `${i+1}) ${v(p.name)}${p.code?' — '+String(p.code).trim():''}\n   ${q} × ${fmtPrice(p.price)} = ${pr===null?'******':fmtPrice(String(Math.round(pr*q*1000)/1000))} دينار`;}).join('\n');
 let t=`🧾 فاتورة / عرض سعر\nالأصالة للأثاث\n\nالغرفة: ${v(room.name)}\nكود الغرفة: ${v(room.code)}\n\nالقطع المطلوبة:\n${lines}\n\n━━━━━━━━━━\n💰 الإجمالي: ${fmtPrice(String(sumParts(sel)))} دينار\n\nمتوفرة خدمة الحجز لدينا.\n\nللحجز يرجى التواصل عبر واتساب:\n0923070015\n\nوإرسال:\n- الاسم الكامل.\n- رقم الهاتف.\n- العنوان.\n\nملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
 if(offer)t+='\n\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.';return t;}
if(typeof module!=='undefined')Object.assign(module.exports,{sumParts,buildInvoice});
function buildInvoiceFull({customer,items,discount,transport,freeTransport}){
 const v=x=>(x&&String(x).trim())||'******',r3=x=>Math.round(x*1000)/1000;let sub=0;
 const blocks=items.map(it=>{const ls=it.lines.map(l=>{const pr=parsePrice(l.price),q=Number(l.qty)||1,s=pr===null?null:r3(pr*q);if(s!==null)sub+=s;
  const calc=`${q} × ${fmtPrice(l.price)} = ${s===null?'******':fmtPrice(String(s))} دينار`;
  return it.multi?`   • ${v(l.label)}${l.code?' ('+String(l.code).trim()+')':''}: ${calc}`:`   ${calc}`;});
  return `📦 ${v(it.title)}${it.code?' — '+String(it.code).trim():''}\n${ls.join('\n')}`;});
 sub=r3(sub);const d=parsePrice(discount)||0,t=parsePrice(transport)||0,tot=r3(sub-d+t),f=n=>fmtPrice(String(n));
 let s=`🧾 فاتورة / عرض سعر\nالأصالة للأثاث\n`;if(customer&&customer.trim())s+=`👤 الزبون: ${customer.trim()}\n`;
 s+=`\n━━━━━━━━━━\n${blocks.join('\n\n')}\n━━━━━━━━━━\n`;
 if(d||t)s+=`المجموع: ${f(sub)} دينار\n`;if(d)s+=`🔻 التخفيض: ${f(d)}- دينار\n`;if(t)s+=`🚚 النقل والتركيب: ${f(t)} دينار\n`;
 s+=`💰 الإجمالي: ${f(tot)} دينار\n`;if(freeTransport&&!t)s+=`\n🚚 نقل وتركيب مجاني داخل طرابلس عند شراء الغرفة كاملة.\n`;
 s+=`\nمتوفرة خدمة الحجز لدينا.\n\nللحجز يرجى التواصل عبر واتساب:\n0923070015\n\nوإرسال:\n- الاسم الكامل.\n- رقم الهاتف.\n- العنوان.\n\nملاحظة: الزبون مسؤول عن تنزيل الأثاث من السيارة إلى داخل المنزل.`;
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
