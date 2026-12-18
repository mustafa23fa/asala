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
