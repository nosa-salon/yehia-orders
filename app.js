import {initializeApp,deleteApp} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js';
import {getAuth,onAuthStateChanged,signInWithEmailAndPassword,createUserWithEmailAndPassword,signOut} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js';
import {getFirestore,collection,doc,query,where,orderBy,limit,onSnapshot,getDocs,getDoc,writeBatch,updateDoc,setDoc,deleteDoc,getAggregateFromServer,sum,count} from 'https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js';
import {firebaseConfig,MANAGER_EMAIL} from './config.js';

const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app);
const $=id=>document.getElementById(id);
let admin=false,filter='all',editing=null,picked=null,previewUrl=null,saving=false,size=100,orders=[],shareFile=null,unsubs=[],totals=null,found=null,searchSeq=0,installEvt=null;
const priv=new Map();
const digits=s=>String(s||'').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776);
const phoneNorm=s=>{let p=digits(s).replace(/\D/g,'');if(/^(0020|20)1\d{9}$/.test(p))p='0'+p.slice(-10);return p};
const textNorm=s=>digits(s).toLowerCase().replace(/[ً-ْـ]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/عبد\s+/g,'عبد').replace(/\s+/g,' ').trim();
const money=n=>Number(n||0).toLocaleString('ar-EG');
const day=t=>t?new Date(t).toLocaleString('ar-EG',{day:'numeric',month:'long',hour:'numeric',minute:'2-digit'}):'';
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
let tt;function toast(m){const open=[...document.querySelectorAll('dialog[open]')].pop();(open||document.body).append($('toast'));$('toast').textContent=m;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,3500)}
const why=e=>e&&e.code==='permission-denied'?'حسابك مش مسموح له بده':e&&e.code==='resource-exhausted'?'الحد المجاني خلص النهارده':'حصلت مشكلة، اتأكد من النت وجرب تاني';
const nameKey=textNorm;
const full=o=>({...o,...(priv.get(o.id)||{})});
const itemsOf=o=>Array.isArray(o.items)&&o.items.length?o.items:[{name:o.service||'',qty:1}];
const TO_NUMS={};let cfg={nums:[],branches:[]};
const toLabel=n=>TO_NUMS[n]?TO_NUMS[n]+' — '+n:n;
const joinItems=a=>a.map(i=>i.name+' ×'+i.qty).join(' + ');
function addItem(name='',qty=1){
  const row=el('div','item'),n=el('input'),q=el('input'),x=el('button','danger','✕');
  n.value=name;n.placeholder='اسم المنتج';n.setAttribute('aria-label','اسم المنتج');
  q.value=qty;q.inputMode='numeric';q.setAttribute('aria-label','العدد');
  x.type='button';x.setAttribute('aria-label','حذف المنتج');x.onclick=()=>{row.remove();if(!$('items').children.length)addItem()};
  row.append(n,q,x);$('items').append(row);
}
$('addItem').onclick=()=>addItem();
const parseItems=v=>v.split('+').map(p=>{const m=p.trim().match(/^(.*?)\s*[×xX]\s*([0-9٠-٩]+)$/);return m?{name:m[1],qty:Number(digits(m[2]))}:{name:p.trim(),qty:1}}).filter(i=>i.name);

async function shotOf(o){
  if(o.shotData)return o.shotData;
  const s=await getDoc(doc(db,'shots',o.id)),d=s.exists()&&s.data().image;
  return typeof d==='string'&&d.startsWith('data:image/jpeg;base64,')?d:null;
}
const loadImg=src=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=src});
async function drawOrder(o){
  const W=1080,P=64,F='Cairo, Tahoma, sans-serif';
  try{await Promise.all([600,800].map(w=>document.fonts.load(w+' 40px Cairo','يحيى')))}catch(e){}
  let shot=null,missing=false;
  if(o.hasShot){try{shot=await loadImg(await shotOf(o))}catch(e){missing=true}}
  const m=document.createElement('canvas').getContext('2d'),ops=[];let y=200;
  const text=(t,size,weight,color,ltr)=>{
    m.font=weight+' '+size+'px '+F;const lines=[];let line='';
    for(let word of String(t).split(/\s+/)){
      const next=line?line+' '+word:word;
      if(m.measureText(next).width<=W-2*P){line=next;continue}
      if(line)lines.push(line);line='';
      for(const ch of word){if(m.measureText(line+ch).width>W-2*P){lines.push(line);line=''}line+=ch}
    }
    lines.push(line);
    for(const l of lines){y+=size*1.6;ops.push({l,y,font:m.font,color,ltr})}
  };
  const field=(label,value,ltr)=>{y+=14;text(label,28,600,'#7a6f60');text(value,44,800,'#241d16',ltr)};
  field('اسم العميل',o.name);field('رقم التليفون',o.phone,true);
  y+=14;text('المنتجات المطلوبة',28,600,'#7a6f60');
  itemsOf(o).forEach(i=>text(i.name+'  —  العدد: '+money(i.qty),40,800,'#241d16'));
  field('مكان الاستلام',o.branch||'—');
  if(o.paid!=null&&o.paid!=='')field('المبلغ المدفوع',money(o.paid)+' جنيه');
  if(o.from)field('الرقم المحول منه',o.from,true);
  if(o.to)field('الرقم المحول إليه',toLabel(o.to));
  if(o.notes)field('ملاحظات',o.notes);
  let box=null;
  if(shot){y+=14;text('سكرين الدفع',28,600,'#7a6f60');const k=Math.min((W-2*P)/shot.width,1500/shot.height);box={w:shot.width*k,h:shot.height*k,y:y+24};y=box.y+box.h}
  const H=Math.ceil(y+130),cv=document.createElement('canvas');cv.width=W;cv.height=H;const c=cv.getContext('2d');
  c.fillStyle='#f8f4ec';c.fillRect(0,0,W,H);c.fillStyle='#1a1511';c.fillRect(0,0,W,180);c.fillStyle='#c9a55c';c.fillRect(0,180,W,8);
  c.direction='rtl';c.textAlign='center';c.fillStyle='#f8eed6';c.font='800 54px '+F;c.fillText('✨ يحيى كوزمتكس',W/2,90);c.font='600 32px '+F;c.fillText('تأكيد الحجز',W/2,146);
  for(const t of ops){c.font=t.font;c.fillStyle=t.color;c.direction=t.ltr?'ltr':'rtl';c.textAlign='right';c.fillText(t.l,W-P,t.y)}
  if(box)c.drawImage(shot,(W-box.w)/2,box.y,box.w,box.h);
  c.direction='rtl';c.textAlign='center';c.fillStyle='#1a1511';c.font='800 34px '+F;c.fillText('يحيى كوزمتكس… جمالك يبدأ هنا',W/2,H-50);
  const blob=await new Promise((ok,no)=>cv.toBlob(b=>b?ok(b):no(),'image/png'));
  return {blob,url:cv.toDataURL('image/png'),missing};
}
async function openShare(o){
  try{
    const r=await drawOrder(o);
    if(r.missing){toast('سكرين الدفع ما اتحملش، جرب تاني');return}
    const p=phoneNorm(o.phone),name='yehia-order-'+p+'.png';
    shareFile=new File([r.blob],name,{type:'image/png'});
    $('shareImg').src=r.url;$('saveImg').href=r.url;$('saveImg').download=name;
    const pm=o.to?`تأكيد تحويل ✅\nالعميل: ${o.name}\nالمبلغ: ${o.paid!=null?money(o.paid)+' جنيه':'—'}${o.from?'\nمن رقم: '+o.from:''}\nإلى رقم: ${o.to}\nمن فضلك أكد لي وصول المبلغ ولا لا 🙏`:'';
    shareFile.payeeText=pm;$('payeeBox').hidden=!o.to;
    if(o.to)$('waPayee').href='https://wa.me/'+(/^01\d{9}$/.test(o.to)?'2'+o.to:o.to)+'?text='+encodeURIComponent(pm);
    $('waCustomer').href='https://wa.me/'+(/^01\d{9}$/.test(p)?'2'+p:p);
    $('share').showModal();
  }catch(e){toast('الصورة ما اتعملتش، جرب تاني')}
}
$('shareBtn').onclick=async()=>{
  if(!navigator.canShare||!navigator.canShare({files:[shareFile]}))return toast('المتصفح ده ما بيشاركش صور. افتح التطبيق من Chrome');
  try{await navigator.share({files:[shareFile]})}catch(e){if(e.name!=='AbortError')toast('المشاركة ما اشتغلتش. احفظ الصورة وشاركها')}
};
$('payeeShare').onclick=async()=>{
  if(!navigator.canShare||!navigator.canShare({files:[shareFile]}))return toast('المتصفح ده ما بيشاركش صور. احفظ الصورة وافتح محادثة الرقم');
  try{await navigator.share({files:[shareFile],text:shareFile.payeeText})}catch(e){if(e.name!=='AbortError')toast('المشاركة ما اشتغلتش. احفظ الصورة وافتح محادثة الرقم')}
};
$('closeShare').onclick=()=>$('share').close();
$('closeViewer').onclick=()=>$('viewer').close();

const message=o=>`🤍 تأكيد الحجز – يحيى كوزمتكس ✨

عميلتنا الجميلة، تم تسجيل حجزك بنجاح 🌸

الاسم: ${o.name}
رقم التليفون: ${o.phone}
الخدمة: ${joinItems(itemsOf(o))}
مكان الاستلام: ${o.branch||''} 📍

شكرًا لاختيارك يحيى كوزمتكس، ومستنيينك تنوري فرعنا ❤️

يحيى كوزمتكس… جمالك يبدأ هنا ✨`;
function copy(text){
  const manual=()=>{const a=el('textarea');a.value=text;a.rows=10;a.readOnly=true;const d=el('dialog'),b=el('button','','إغلاق');b.onclick=()=>d.remove();d.append(el('p','','حددي الرسالة وانسخيها'),a,b);document.body.append(d);d.showModal();a.select()};
  try{navigator.clipboard.writeText(text).then(()=>toast('اتنسخت الرسالة'),manual)}catch(e){manual()}
}

const looking=()=>{const q=$('search').value.trim(),d=digits(q),isPhone=/^[\d\s+\-()]+$/.test(d);return {q,isPhone,qd:phoneNorm(q),qt:textNorm(q),ok:isPhone?phoneNorm(q).length>=11:textNorm(q).length>=3}};

function render(){
  const s=looking();
  let base=orders;
  if(s.q){
    base=admin?orders.map(full).filter(o=>s.isPhone?phoneNorm(o.phone).includes(s.qd):textNorm(o.name).includes(s.qt)):[];
    if(found&&found.q===s.q){const m=new Map(base.concat(found.list).map(o=>[o.id,o]));base=[...m.values()].map(o=>orders.find(x=>x.id===o.id)||o)}
  }
  const done=base.filter(o=>o.received).length;
  $('cAll').textContent=money(base.length);$('cDone').textContent=money(done);$('cPending').textContent=money(base.length-done);
  $('summary').hidden=!admin||!s.q||!base.length;
  $('summary').textContent='إجمالي مدفوع نتيجة البحث: '+money(base.reduce((t,o)=>t+(Number(full(o).paid)||0),0))+' جنيه';
  const noPay=o=>{const f=full(o);return !!f.to&&!f.payOk};$('cNoPay').textContent=money(base.filter(noPay).length);
  const shown=base.filter(o=>filter==='all'||(filter==='nopay'?noPay(o):(filter==='done')===!!o.received));
  $('list').replaceChildren(...shown.map(o=>card(full(o),admin||(!!s.q&&s.ok&&priv.has(o.id)))));
  if(!shown.length)$('list').append(el('div','empty',!s.q?'مفيش أوردرات هنا لسه.':!admin&&!s.ok?'اكتب الرقم كامل أو 3 حروف من أول الاسم.':'مفيش نتيجة. جرب الرقم كامل.'));
  $('more').hidden=!!s.q||orders.length<size;
  fillBranches();
  dashboard();factory();
}
const statusOf=o=>o.received?'استلم ✓':o.atBranch?'🚚 في '+(o.branch||'الفرع'):'🏭 في المصنع';
async function setBranch(ids,v,btn){
  if(!navigator.onLine)return toast('مفيش نت');btn.disabled=true;const patch={atBranch:v,atBranchAt:v?Date.now():null};
  try{const w=writeBatch(db);ids.forEach(id=>w.update(doc(db,'orders',id),patch));await w.commit();ids.forEach(id=>patchFound(id,patch));toast('اتحفظ')}
  catch(e){toast(why(e));btn.disabled=false}
}
function factory(){
  $('factoryBox').hidden=!admin;if(!admin)return;
  const open=orders.filter(o=>!o.received),inside=open.filter(o=>!o.atBranch),out=open.filter(o=>o.atBranch);
  $('factoryTitle').textContent='🏭 شاشة المصنع · في المصنع '+money(inside.length)+' · في الفروع '+money(out.length);
  const nodes=[];
  const section=(title,list,sent)=>{
    nodes.push(el('h2','',title));
    if(!list.length)return nodes.push(el('div','muted','مفيش أوردرات.'));
    const groups=new Map();
    list.forEach(o=>{const name=o.branch||'من غير فرع',k=textNorm(name);if(!groups.has(k))groups.set(k,{name,list:[]});groups.get(k).list.push(o)});
    groups.forEach(g=>{
      const box=el('article','order'),head=el('div','row between');head.append(el('span','name','📍 '+g.name),el('span','badge'+(sent?' done':''),money(g.list.length)+' أوردر'));box.append(head);
      const sum=new Map();g.list.forEach(o=>itemsOf(o).forEach(i=>{const k=textNorm(i.name),x=sum.get(k)||{name:i.name,n:0};x.n+=Number(i.qty)||0;sum.set(k,x)}));
      box.append(el('strong','',(sent?'المنتجات: ':'المطلوب تجهيزه: ')+[...sum.values()].map(x=>x.name+' ×'+money(x.n)).join('، ')));
      if(!sent){const all=el('button','primary','سلمت كل أوردرات الفرع');let sure=false;
        all.onclick=()=>{if(!sure){sure=true;all.textContent='تأكيد تسليم '+money(g.list.length)+' أوردر؟';setTimeout(()=>{sure=false;all.textContent='سلمت كل أوردرات الفرع'},4000);return}setBranch(g.list.map(o=>o.id),true,all)};
        box.append(all)}
      g.list.forEach(o=>{const r=el('div','row between'),x=el('button','',sent?'رجّعه للمصنع':'سلمته للفرع');x.onclick=()=>setBranch([o.id],!sent,x);
        r.append(el('span','',o.name+' — '+joinItems(itemsOf(o))),x);box.append(r)});
      nodes.push(box);
    });
  };
  section('لسه في المصنع',inside,false);section('وصلت الفروع ومستنية العميلة',out,true);
  if(orders.length>=size)nodes.push(el('div','muted','المعروض أحدث الأوردرات بس. للأقدم دوس «عرض أوردرات أقدم» تحت.'));
  $('factoryList').replaceChildren(...nodes);
}
function dashboard(){
  $('dash').hidden=!admin;if(!admin)return;
  const list=orders.map(full),total=a=>a.reduce((t,o)=>t+(Number(o.paid)||0),0),today=list.filter(o=>new Date(o.createdAt).toDateString()===new Date().toDateString());
  const stats=el('div','stats');
  [['إجمالي المدفوع (كل الوقت)',totals?totals.paid:total(list)],['عدد الأوردرات (كل الوقت)',totals?totals.n:list.length],['مدفوع النهارده',total(today)],['أوردرات النهارده',today.length]].forEach(([k,v])=>{const d=el('div','',k);d.prepend(el('b','',money(v)));stats.append(d)});
  const table=(title,key,rows)=>{
    const m=new Map();rows.forEach(([name,n,done])=>{const k=textNorm(name),x=m.get(k)||{name,all:0,left:0};x.all+=n;if(!done)x.left+=n;m.set(k,x)});
    const t=el('table'),line=(tag,v)=>{const tr=el('tr');v.forEach(c=>tr.append(el(tag,'',c)));t.append(tr)};
    line('th',[key,'المطلوب','لسه']);[...m.values()].sort((a,b)=>b.all-a.all).forEach(x=>line('td',[x.name,money(x.all),money(x.left)]));
    const w=el('div','scroll');w.append(el('strong','',title),t);return w;
  };
  $('dash').replaceChildren(el('h2','','لوحة الإدارة'),stats,
    table('المنتجات (من الأوردرات المعروضة)','المنتج',list.flatMap(o=>itemsOf(o).map(i=>[i.name,Number(i.qty)||0,o.received]))),
    table('الفروع (من الأوردرات المعروضة)','الفرع',list.map(o=>[o.branch||'غير محدد',1,o.received])));
}
async function refreshTotals(){
  if(!admin)return;
  try{const a=(await getAggregateFromServer(collection(db,'private'),{paid:sum('paid'),n:count()})).data();totals=a;dashboard()}catch(e){totals=null}
}

function card(o,reveal){
  const c=el('article','order');
  const top=el('div','row between');top.append(el('span','name',o.name),el('span','badge'+(o.received?' done':''),statusOf(o)));
  c.append(top);
  if(reveal)c.append(el('span','phone',o.phone||''));
  c.append(el('div','',joinItems(itemsOf(o))));
  const info=[reveal&&o.paid!=null?'مدفوع '+money(o.paid)+' جنيه':'',o.branch,reveal&&o.to?'محول إلى '+toLabel(o.to):'',reveal&&o.from?'محول من '+o.from:'',reveal?o.notes:''].filter(Boolean).join(' · ');
  if(info)c.append(el('div','',info));
  if(admin&&o.by)c.append(el('div','','✍️ سجله: '+(o.byName?o.byName+' · ':'')+o.by));
  c.append(el('div','muted','اتسجل '+day(o.createdAt)+(o.atBranch&&o.atBranchAt?' — وصل الفرع '+day(o.atBranchAt):'')+(o.received&&o.receivedAt?' — استلم '+day(o.receivedAt):'')));
  if(reveal&&o.to)c.append(el('div','badge'+(o.payOk?' done':''),o.payOk?'💰 المبلغ وصل ✓':'⏳ المبلغ لسه ما اتأكدش'));
  const acts=el('div','row');
  const t=el('button','',o.received?'رجّعه «لسه»':'تم الاستلام');
  t.onclick=async()=>{if(!navigator.onLine)return toast('مفيش نت');t.disabled=true;const patch={received:!o.received,receivedAt:o.received?null:Date.now()};
    try{await updateDoc(doc(db,'orders',o.id),patch);patchFound(o.id,patch);toast('اتحفظ')}catch(e){toast(why(e));t.disabled=false}};
  acts.append(t);
  if(reveal&&o.to&&canPay){const p=el('button','',o.payOk?'رجّع «المبلغ لسه»':'وصل المبلغ ✓');p.onclick=async()=>{if(!navigator.onLine)return toast('مفيش نت');p.disabled=true;const patch={payOk:!o.payOk,payOkAt:o.payOk?null:Date.now()};
    try{await updateDoc(doc(db,'orders',o.id),patch);patchFound(o.id,patch);toast('اتحفظ')}catch(e){toast(why(e));p.disabled=false}};acts.append(p)}
  if(admin&&!o.received){const f=el('button','',o.atBranch?'رجّعه للمصنع':'سلمته للفرع');f.onclick=()=>setBranch([o.id],!o.atBranch,f);acts.append(f)}
  if(reveal){
    if(o.hasShot){const v=el('button','','سكرين الدفع');v.onclick=async()=>{v.disabled=true;try{const src=await shotOf(o);if(!src)throw 0;$('big').src=src;$('viewer').showModal()}catch(e){toast('السكرين ما اتحملش')}v.disabled=false};acts.append(v)}
    const sh=el('button','primary','صورة للواتساب');sh.onclick=async()=>{sh.disabled=true;await openShare(o);sh.disabled=false};acts.append(sh);
    if(admin){
      const ed=el('button','','تعديل');ed.onclick=()=>openForm(o);
      const del=el('button','danger','حذف');let armed=false;
      del.onclick=async()=>{if(!armed){armed=true;del.textContent='تأكيد الحذف؟';setTimeout(()=>{armed=false;del.textContent='حذف'},4000);return}
        if(!navigator.onLine)return toast('مفيش نت');
        try{const b=writeBatch(db);['orders','private','shots'].forEach(n=>b.delete(doc(db,n,o.id)));await b.commit();if(found)found.list=found.list.filter(x=>x.id!==o.id);toast('اتحذف');refreshTotals();render()}catch(e){toast(why(e))}};
      acts.append(ed,del);
    }
  }
  c.append(acts);return c;
}
function patchFound(id,p){if(found){found.list=found.list.map(o=>o.id===id?{...o,...p}:o);render()}}

let st;
function search(){
  found=null;render();clearTimeout(st);const seq=++searchSeq,s=looking();
  if(!s.q||!s.ok)return;
  st=setTimeout(async()=>{
    try{
      let list=[];
      if(s.isPhone){
        const r=await getDocs(query(collection(db,'private'),where('phone','==',s.qd),limit(10)));
        for(const d of r.docs){priv.set(d.id,d.data());const o=await getDoc(doc(db,'orders',d.id));if(o.exists())list.push({...o.data(),id:o.id})}
      }else{
        const r=await getDocs(query(collection(db,'orders'),where('nameKey','>=',s.qt),where('nameKey','<=',s.qt+''),limit(10)));
        list=r.docs.map(d=>({...d.data(),id:d.id}));
        for(const o of list)if(!priv.has(o.id)){const p=await getDoc(doc(db,'private',o.id));if(p.exists())priv.set(o.id,p.data())}
      }
      if(seq!==searchSeq)return;
      found={q:s.q,list:list.sort((a,b)=>b.createdAt-a.createdAt)};render();
    }catch(e){toast(why(e))}
  },700);
}
$('search').oninput=search;
document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{filter=b.dataset.f;document.querySelectorAll('[data-f]').forEach(x=>x.setAttribute('aria-pressed',x===b));render()});

$('paste').addEventListener('input',()=>{
  const t=$('paste').value,clean=s=>s.replace(/[\p{Extended_Pictographic}️*_]/gu,'').trim();
  const get=k=>{const m=t.match(new RegExp('(?:'+k+')[ \\t]*(?:\\([^)\\n]*\\))?[ \\t]*[:：][ \\t]*(.*)'));return m?clean(m[1]):''};
  const name=get('اسم العميلة|اسم العميل|الاسم');if(name)$('fName').value=name;
  const ph=get('رقم (?:التليفون|الهاتف|الموبايل)');if(ph)$('fPhone').value=phoneNorm(ph);
  const it=get('المنتجات|الخدمات|الخدمة');if(it){$('items').replaceChildren();parseItems(it).forEach(i=>addItem(i.name,i.qty))}
  const paid=digits(get('المبلغ المدفوع')).match(/\d+(?:[.,٫]\d+)?/);if(paid)$('fPaid').value=paid[0].replace(/[,٫]/,'.');
  const br=get('مكان الاستلام');if(br)$('fBranch').value=br;
  const nt=get('ملاحظات');if(nt&&!/^(لا يوجد|لايوجد|مفيش|-|—)$/.test(nt))$('fNotes').value=nt;
  const fr=phoneNorm(get('الرقم المحول منه'));if(fr.length>=8)$('fFrom').value=fr;
  const at=t.search(/الرقم المحول (?:إليه|اليه|الية)/);
  if(at>=0){const u=[...new Set(digits(t.slice(at)).match(/01\d{9}/g)||[])];if(u.length===1)$('fTo').value=u[0]}
});

function setPreview(src){$('preview').hidden=!src;if(src)$('preview').src=src;else $('preview').removeAttribute('src')}
function openForm(o){
  editing=o||null;picked=null;$('form').reset();$('pasteBox').open=false;$('pasteBox').hidden=!!o;$('formErr').textContent='';
  $('formTitle').textContent=o?'تعديل الأوردر':'أوردر جديد';
  if(o){$('fName').value=o.name||'';$('fPhone').value=o.phone||'';$('fPaid').value=o.paid??'';$('fBranch').value=o.branch||'';$('fNotes').value=o.notes||'';$('fFrom').value=o.from||'';$('fTo').value=o.to||'';if(o.to&&$('fTo').value!==o.to){const x=document.createElement('option');x.value=x.textContent=o.to;$('fTo').append(x);$('fTo').value=o.to}}
  $('items').replaceChildren();(o?itemsOf(o):[{name:'',qty:1}]).forEach(i=>addItem(i.name,i.qty));
  setPreview(null);$('sheet').showModal();
  if(o&&o.hasShot)shotOf(o).then(src=>{if(editing===o&&!picked)setPreview(src)}).catch(()=>{});
}
$('add').onclick=()=>openForm();
$('cancel').onclick=()=>$('sheet').close();
$('sheet').addEventListener('cancel',e=>{if(saving)e.preventDefault()});
$('fShot').onchange=()=>{picked=$('fShot').files[0]||null;if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=picked?URL.createObjectURL(picked):null;setPreview(previewUrl)};
// screenshot is stored in the database, so it must fit in one document
async function shrink(file){
  const url=URL.createObjectURL(file);
  try{const img=await loadImg(url);
    for(let side=1800;side>=600;side-=200){
      const k=Math.min(1,side/Math.max(img.width,img.height)),cv=document.createElement('canvas');
      cv.width=Math.round(img.width*k);cv.height=Math.round(img.height*k);const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(img,0,0,cv.width,cv.height);
      for(const quality of [.85,.7,.55]){const d=cv.toDataURL('image/jpeg',quality);if(d.length<=200000)return d}
    }
    throw new Error('big');
  }finally{URL.revokeObjectURL(url)}
}

$('form').onsubmit=async e=>{
  e.preventDefault();if(saving)return;
  const name=$('fName').value.trim(),phone=phoneNorm($('fPhone').value),rows=[...$('items').children].map(x=>{const [n,q]=x.querySelectorAll('input');return {name:n.value.trim(),qty:Number(digits(q.value).trim())}}).filter(i=>i.name),paidRaw=digits($('fPaid').value).replace('٫','.').trim();
  const fail=m=>$('formErr').textContent=m;
  if(!name)return fail('اكتب اسم العميلة');
  if(!/^\d{8,15}$/.test(phone))return fail('رقم التليفون مش صحيح');
  if(!rows.length)return fail('اكتب منتج أو خدمة واحدة على الأقل');
  if(rows.some(i=>!Number.isInteger(i.qty)||i.qty<1))return fail('العدد لازم يكون 1 أو أكتر');
  if(paidRaw&&!(Number(paidRaw)>=0))return fail('المبلغ لازم يكون رقم');
  const fromN=phoneNorm($('fFrom').value),toN=phoneNorm($('fTo').value);
  if(fromN&&!/^\d{8,15}$/.test(fromN))return fail('الرقم المحول منه مش صحيح');
  if(toN&&!/^\d{8,15}$/.test(toN))return fail('الرقم المحول إليه مش صحيح');
  if(!navigator.onLine)return fail('مفيش نت. الأوردر لسه ما اتحفظش');
  const target=editing,file=picked;
  saving=true;$('save').disabled=$('cancel').disabled=true;fail('');$('save').textContent='جاري الحفظ…';
  try{
    let image=null;
    if(file){try{image=await shrink(file)}catch(x){return fail('الصورة دي مش بتتقري، اختار سكرين تاني')}}
    const ref=target?doc(db,'orders',target.id):doc(collection(db,'orders'));
    const pub={name,nameKey:nameKey(name),items:rows,branch:$('fBranch').value.trim(),hasShot:!!image||!!(target&&target.hasShot),
      received:target?!!target.received:false,receivedAt:target?target.receivedAt||null:null,createdAt:target?target.createdAt:Date.now()};
    const secret={phone,paid:paidRaw?Number(paidRaw):null,notes:$('fNotes').value.trim(),from:fromN,to:toN,createdAt:pub.createdAt};
    if(!target){secret.by=auth.currentUser.email;secret.byName=owner?'الإدارة':myName}
    else if(target.by){secret.by=target.by;secret.byName=target.byName||''}
    if(target){delete pub.received;delete pub.receivedAt}
    const b=writeBatch(db);
    if(target)b.update(ref,pub);else b.set(ref,pub);
    b.set(doc(db,'private',ref.id),secret);
    if(image)b.set(doc(db,'shots',ref.id),{image});
    await b.commit();
    priv.set(ref.id,secret);patchFound(ref.id,pub);
    $('sheet').close();toast('اتحفظ الأوردر');refreshTotals();render();
    await openShare({...(target||{}),...pub,...secret,id:ref.id,...(image?{shotData:image}:{})});
  }catch(x){fail(why(x))}
  finally{saving=false;$('save').disabled=$('cancel').disabled=false;$('save').textContent='حفظ الأوردر'}
};

function fillBranches(){
  $('branches').replaceChildren(...[...new Set([...(cfg.branches||[]),...orders.map(o=>o.branch)].filter(Boolean))].map(b=>{const x=el('option');x.value=b;return x}));
}
function applyCfg(){
  Object.keys(TO_NUMS).forEach(k=>delete TO_NUMS[k]);(cfg.nums||[]).forEach(x=>TO_NUMS[x.n]=x.l);
  const s=$('fTo'),keep=s.value;
  s.replaceChildren(...[['','— اختار —'],...(cfg.nums||[]).map(x=>[x.n,x.l+' — '+x.n])].map(([v,t])=>{const x=el('option','',t);x.value=v;return x}));
  if(keep&&![...s.options].some(o=>o.value===keep)){const x=el('option','',keep);x.value=keep;s.append(x)}
  s.value=keep;fillBranches();
  if(admin)drawCfg();
}
const saveCfg=async n=>{if(!navigator.onLine)return toast('مفيش نت');try{await setDoc(doc(db,'settings','main'),n);toast('اتحفظ')}catch(e){toast(why(e))}};
async function cleanShots(days,btn){
  if(!navigator.onLine)return toast('مفيش نت');btn.disabled=true;const old=btn.textContent;btn.textContent='جاري التنضيف...';
  try{
    const cut=Date.now()-days*864e5,r=await getDocs(query(collection(db,'orders'),where('hasShot','==',true),limit(400)));
    const ids=r.docs.filter(d=>d.data().received&&d.data().receivedAt&&d.data().receivedAt<cut).map(d=>d.id);
    for(let i=0;i<ids.length;i+=200){const b=writeBatch(db);ids.slice(i,i+200).forEach(id=>{b.delete(doc(db,'shots',id));b.update(doc(db,'orders',id),{hasShot:false})});await b.commit()}
    toast(ids.length?'اتمسح '+money(ids.length)+' سكرين قديم':'مفيش سكرينات قديمة تتمسح')
  }catch(e){toast(why(e))}
  btn.disabled=false;btn.textContent=old;
}
function drawCfg(){
  const box=$('cfgList'),nums=cfg.nums||[],brs=cfg.branches||[];box.replaceChildren();
  const part=(title,items,txt,del,ph1,ph2,add)=>{
    box.append(el('h3','',title));
    items.forEach((it,i)=>{const r=el('div','row between');r.append(el('span','phone',txt(it)));const x=el('button','danger','مسح');x.onclick=()=>del(i);r.append(x);box.append(r)});
    if(!items.length)box.append(el('div','muted','لسه مفيش حاجة مضافة'));
    const f=el('div','row'),i1=el('input'),i2=el('input'),b=el('button','primary','إضافة');i1.placeholder=ph1;i2.placeholder=ph2;i2.dir='ltr';
    if(title.startsWith('الفروع'))i2.dir='rtl';
    b.onclick=()=>{if(add(i1.value.trim(),i2.value.trim())===false)return;i1.value=i2.value=''};f.append(i1,i2,b);box.append(f)};
  part('أرقام التحويل',nums,x=>x.l+' — '+x.n,i=>saveCfg({...cfg,nums:nums.filter((_,k)=>k!==i)}),'الاسم (مثال: فودافون كاش الفرع)','الرقم',(l,n)=>{n=phoneNorm(n);if(!l||!/^\d{8,15}$/.test(n)){toast('اكتب الاسم والرقم صح');return false}
    saveCfg({...cfg,nums:[...nums.filter(x=>x.n!==n),{n,l}]})});
  box.append(el('h3','','تنضيف السكرينات القديمة'));box.append(el('div','muted','بيمسح صور الدفع للأوردرات اللي اتسلمت من أكتر من المدة المختارة، والأوردرات نفسها بتفضل زي ما هي. اعمله كل فترة عشان التطبيق ما يتقلش.'));
  const cr=el('div','row'),sel=el('select');[['30','أقدم من 30 يوم'],['60','أقدم من 60 يوم'],['90','أقدم من 90 يوم']].forEach(([v,t])=>{const o=el('option','',t);o.value=v;sel.append(o)});
  const cb=el('button','danger','نضّف دلوقتي');let sure=false;cb.onclick=()=>{if(!sure){sure=true;cb.textContent='تأكيد المسح؟';setTimeout(()=>{sure=false;cb.textContent='نضّف دلوقتي'},4000);return}sure=false;cleanShots(+sel.value,cb)};cr.append(sel,cb);box.append(cr);
  part('الفروع والمحافظات',brs,x=>x,i=>saveCfg({...cfg,branches:brs.filter((_,k)=>k!==i)}),'اسم الفرع','المحافظة',(nm,g)=>{if(!nm){toast('اكتب اسم الفرع');return false}
    const v=g?nm+' – '+g:nm;saveCfg({...cfg,branches:[...brs.filter(x=>x!==v),v]})});
}
function listen(){
  unsubs.forEach(u=>u());unsubs=[];
  const sub=(q,f)=>unsubs.push(onSnapshot(q,f,e=>toast(why(e))));
  sub(query(collection(db,'orders'),orderBy('createdAt','desc'),limit(size)),s=>{orders=s.docs.map(d=>({...d.data(),id:d.id}));render()});
  sub(doc(db,'settings','main'),s=>{cfg=s.exists()?{nums:[],branches:[],...s.data()}:{nums:[],branches:[]};applyCfg()});
  if(admin){
    sub(query(collection(db,'private'),orderBy('createdAt','desc'),limit(size)),s=>{s.docs.forEach(d=>priv.set(d.id,d.data()));render();refreshTotals()});
    sub(collection(db,'requests'),s=>{$('reqBox').hidden=!s.docs.length;$('reqList').replaceChildren(...s.docs.map(d=>{
      const q=d.data(),c=el('article','order'),acts=el('div','row'),yes=el('button','primary','موافقة'),no=el('button','danger','رفض');
      c.append(el('span','name',q.name),el('span','phone',q.phone),el('span','phone',d.id));
      const run=ok=>async()=>{if(!navigator.onLine)return toast('مفيش نت');yes.disabled=no.disabled=true;
        try{const b=writeBatch(db);if(ok)b.set(doc(db,'staff',d.id),{addedAt:Date.now(),name:q.name,phone:q.phone});b.delete(doc(db,'requests',d.id));await b.commit();toast(ok?'اتفعّل الأدمن':'اترفض الطلب')}
        catch(x){toast(why(x));yes.disabled=no.disabled=false}};
      yes.onclick=run(true);no.onclick=run(false);acts.append(yes,no);c.append(acts);return c;
    }))});
    sub(collection(db,'staff'),s=>$('staffList').replaceChildren(...s.docs.map(d=>{const r=el('div','row between');r.append(el('span','phone',(d.data().role==='manager'?'✨ إدارة · ':d.data().canPay?'💰 ':'')+(d.data().name?d.data().name+' · ':'')+d.id));const x=el('button','danger','إلغاء صلاحيته');
      x.onclick=()=>deleteDoc(doc(db,'staff',d.id)).catch(e=>toast(why(e)));const boss=d.data().role==='manager',m=el('button','',boss?'رجّعه أدمن عادي':'خليه إدارة');let sure=false;
      m.onclick=()=>{if(!boss&&!sure){sure=true;m.textContent='تأكيد؟ هيشوف كل الأرقام';setTimeout(()=>{sure=false;m.textContent='خليه إدارة'},4000);return}
        updateDoc(doc(db,'staff',d.id),{role:boss?'':'manager'}).then(()=>toast('اتحفظ'),e=>toast(why(e)))};
      const pay=el('button','',d.data().canPay?'يأكد وصول المبلغ: ✓ (دوس يتشال)':'يأكد وصول المبلغ: ✗ (دوس يتفعّل)');
      pay.onclick=()=>updateDoc(doc(db,'staff',d.id),{canPay:!d.data().canPay}).then(()=>toast('اتحفظ'),e=>toast(why(e)));
      if(d.id!==auth.currentUser.email.toLowerCase()){if(boss)r.append(m,x);else r.append(pay,m,x)}
      return r})));
  }
}
$('more').onclick=()=>{size+=300;listen()};
$('staffForm').onsubmit=async e=>{
  e.preventDefault();const email=$('sEmail').value.trim().toLowerCase(),pass=$('sPass').value,err=m=>$('staffErr').textContent=m;err('');
  if(!email.includes('@')||pass.length<8)return err('اكتب إيميل صحيح وباسورد 8 على الأقل');
  // a second app instance creates the account without signing the manager out
  const second=initializeApp(firebaseConfig,'staff-'+Date.now());
  try{
    let existed=false;
    try{await createUserWithEmailAndPassword(getAuth(second),email,pass)}catch(x){if(x.code!=='auth/email-already-in-use')throw x;existed=true}
    await setDoc(doc(db,'staff',email),{addedAt:Date.now()});$('staffForm').reset();
    toast(existed?'الإيميل ليه حساب قبل كده: اتفعّل بالباسورد القديم':'اتضاف الأدمن');
  }catch(x){err(why(x))}finally{deleteApp(second).catch(()=>{})}
};

$('loginForm').onsubmit=async e=>{
  e.preventDefault();$('loginErr').textContent='';$('loginBtn').disabled=true;
  try{await signInWithEmailAndPassword(auth,$('lEmail').value.trim(),$('lPass').value)}catch(x){$('loginErr').textContent=x.code==='auth/network-request-failed'?'مفيش نت':'الإيميل أو الباسورد غلط'}
  $('loginBtn').disabled=false;
};
// reload on logout so nothing stays in memory for the next user
$('logout').onclick=async()=>{await signOut(auth);location.reload()};
$('loginBtn').disabled=$('joinOpen').disabled=false;$('boot').hidden=true;
let owner=false,canPay=false,myName='';
const joinView=v=>{$('loginForm').hidden=$('joinOpen').hidden=v!=='login';$('joinForm').hidden=v!=='form';$('joinDone').hidden=v!=='done'};
$('joinOpen').onclick=()=>joinView('form');
$('joinBack').onclick=$('joinLogin').onclick=()=>joinView('login');
$('joinForm').onsubmit=async e=>{
  e.preventDefault();const name=$('jName').value.trim(),phone=phoneNorm($('jPhone').value),email=$('jEmail').value.trim().toLowerCase(),pass=$('jPass').value,err=m=>$('joinErr').textContent=m;err('');
  if(name.length<3)return err('اكتب اسمك');
  if(phone.length<11||phone.length>20)return err('اكتب رقم تليفون صحيح');
  if(!email.includes('@')||pass.length<8)return err('اكتب إيميل صحيح وباسورد 8 على الأقل');
  if(!navigator.onLine)return err('مفيش نت');
  $('joinBtn').disabled=true;
  // a second app instance, so the login screen stays signed out
  const second=initializeApp(firebaseConfig,'join-'+Date.now()),a=getAuth(second);
  try{
    try{await createUserWithEmailAndPassword(a,email,pass)}catch(x){if(x.code!=='auth/email-already-in-use')throw x;await signInWithEmailAndPassword(a,email,pass)}
    await setDoc(doc(getFirestore(second),'requests',email),{name,phone,createdAt:Date.now()});
    await signOut(a);
    $('joinWa').href='https://wa.me/?text='+encodeURIComponent('طلب انضمام لتطبيق أوردرات يحيى كوزمتكس\nالاسم: '+name+'\nالتليفون: '+phone+'\nالإيميل: '+email+'\nافتح التطبيق ووافق على الطلب.');
    $('joinForm').reset();joinView('done');
  }catch(x){err(x.code==='auth/network-request-failed'?'مفيش نت':x.code==='auth/invalid-email'?'الإيميل مش صحيح':/^auth\/(invalid-credential|wrong-password|email-already-in-use)$/.test(x.code)?'الإيميل ده ليه حساب بباسورد تاني':why(x))}
  finally{$('joinBtn').disabled=false;deleteApp(second).catch(()=>{})}
};
onAuthStateChanged(auth,async user=>{
  if(!user){$('login').hidden=false;$('app').hidden=true;return}
  const email=user.email.toLowerCase();admin=owner=canPay=email===MANAGER_EMAIL.toLowerCase();
  if(!admin){
    try{const s=await getDoc(doc(db,'staff',email));if(!s.exists())throw {code:'not-approved'};admin=s.data().role==='manager';canPay=admin||s.data().canPay===true;myName=s.data().name||''}
    catch(e){await signOut(auth);$('loginErr').textContent=e.code==='not-approved'||e.code==='permission-denied'?'الحساب لسه ما اتفعلش. استنى موافقة الإدارة':why(e);return}
  }
  $('login').hidden=true;$('app').hidden=false;$('staffBox').hidden=!admin;$('cfgBox').hidden=!admin;$('who').textContent=(admin?'الإدارة':'أدمن')+' · '+email;
  listen();render();
});
// install buttons are wired in index.html, so they work before Firebase loads
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
