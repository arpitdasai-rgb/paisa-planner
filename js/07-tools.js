/* Paisa Planner · tools: delete data, Recently deleted, habits, help, bank statement matching.
   Classic script loaded in order with defer; it shares globals with the other js/ files. */
"use strict";
/* ================= delete data (choose what, which period, narrow down, preview) ================= */
// [key, label, hint, icon, tied to dates?]
const DEL_TYPES=[
  ['entries','Entries','Expenses, income and self transfers','list',true],
  ['budgets','One-month budgets','Budget changes made for a single month','budget',true],
  ['bills','Bill marks','Paid and skipped marks on bills','receipt',true],
  ['repeats','Repeats','Monthly salary, SIP and rent rules','repeat',false],
  ['cards','Credit cards','Cards, or just their statements for a period','card',true],
  ['loans','Loans','Loan details and payoff plans','bank',false],
  ['goals','Goals','Savings and payoff goals','target',false],
  ['accounts','Bank accounts','Accounts and their balances','bank',false],
  ['assets','Net worth','Investments, or just monthly snapshots for a period','chart',true],
  ['log','Activity history','Who added or changed what','doc',true]];
const DEL_PERIODS=[['this','This month'],['last','Last month'],['month','Pick a month'],['3m','Last 3 months'],['fy','Financial year'],['range','Date range'],['All','Everything']];
const DEL_SRC=[['','Any way'],['import','Imported'],['manual','Typed in'],['recurring','From repeats']];
let DEL=null;
function delAllowed(k){if(ROLE==='Viewer')return false;if(ROLE==='Member')return k==='entries';return true}
function openDelete(preset={}){
  if(!canWrite()){toast("Your role can't delete data.");return}
  const k=curKey();
  DEL={step:0,what:{entries:true},period:'this',month:k,fy:Number(k.slice(5))>=4?Number(k.slice(0,4)):Number(k.slice(0,4))-1,from:mStart(k),to:todayISO(),
    f:{cats:[],kinds:['out','in','xfer'],acct:'',mode:'',who:'',src:'',min:'',max:'',q:''},pick:{},keep:true,typed:'',ids:null,...preset};
  if(preset.f)DEL.f={...{cats:[],kinds:['out','in','xfer'],acct:'',mode:'',who:'',src:'',min:'',max:'',q:''},...preset.f};
  renderDelete();
}
function delRange(){
  const D0=DEL,k=curKey();
  switch(D0.period){
    case 'this':return[mStart(k),mEnd(k)];
    case 'last':return[mStart(addM(k,-1)),mEnd(addM(k,-1))];
    case 'month':return[mStart(D0.month),mEnd(D0.month)];
    case '3m':return[mStart(addM(k,-2)),mEnd(k)];
    case 'fy':return[D0.fy+'-04-01',(D0.fy+1)+'-03-31'];
    case 'range':return[D0.from<=D0.to?D0.from:D0.to,D0.from<=D0.to?D0.to:D0.from];
    default:return['0000-01-01','9999-12-31'];
  }
}
function delPeriodLabel(){
  const D0=DEL,k=curKey();
  if(D0.ids)return'';
  switch(D0.period){case 'this':return mLong(k)+' '+k.slice(0,4);case 'last':return mLong(addM(k,-1))+' '+addM(k,-1).slice(0,4);case 'month':return mLong(D0.month)+' '+D0.month.slice(0,4);
    case '3m':return mLabel(addM(k,-2))+' to '+mLabel(k);case 'fy':return'FY '+D0.fy+'–'+String(D0.fy+1).slice(2);case 'range':{const[a,b]=delRange();return dShort(a)+' '+a.slice(0,4)+' to '+dShort(b)+' '+b.slice(0,4)}default:return'all time'}
}
function delKeysIn(a,b){const all=new Set([...Object.keys(D.months),...Object.keys(D.bills),...Object.keys(txIndex())]);return[...all].filter(k=>/^\d{4}-\d\d$/.test(k)&&mEnd(k)>=a&&mStart(k)<=b)}
const delDated=()=>DEL_TYPES.some(([k,,,,d])=>d&&DEL.what[k]);
const delPicky=()=>['repeats','loans','goals','accounts'].some(k=>DEL.what[k])||(DEL.period==='All'&&(DEL.what.cards||DEL.what.assets));
function delSteps(){if(DEL.ids)return[3];const s=[0];if(delDated())s.push(1);if(DEL.what.entries||delPicky())s.push(2);s.push(3);return s}
function delPickList(k){
  if(k==='repeats')return recList().map(r=>[r.id,(r.note||D.cats[r.cat].name)+' · '+fmt(r.amt)]);
  if(k==='loans')return Object.entries(D.loans).map(([id,l])=>[id,l.name||'Loan']);
  if(k==='goals')return Object.entries(D.goals).map(([id,g])=>[id,g.name||'Goal']);
  if(k==='accounts')return acctList(true).map(a=>[a.id,acctLabel(a)]);
  if(k==='cards')return Object.entries(D.cards).map(([id,c])=>[id,c.name+' card']);
  if(k==='assets')return Object.entries(D.assets).filter(([,a])=>a.kind!=='snap').map(([id,a])=>[id,a.name||a.type]);
  return[];
}
const delPicked=(k,id)=>!DEL.pick[k]||DEL.pick[k].includes(id);
// entries that match the period and filters (and the person's role)
function delEntries(){
  const F0=DEL.f;let L=Object.entries(D.tx).filter(([,t])=>t&&t.date).map(([id,t])=>({...t,id}));
  if(DEL.ids){const s=new Set(DEL.ids);return L.filter(t=>s.has(t.id)&&canEditTx(t))}
  const[a,b]=delRange();L=L.filter(t=>t.date>=a&&t.date<=b&&canEditTx(t));
  const kind=t=>isXfer(t)?'xfer':D.cats[t.cat]&&D.cats[t.cat].section==='income'?'in':'out';
  if(hideInc())L=L.filter(t=>kind(t)!=='in');
  L=L.filter(t=>F0.kinds.includes(kind(t)));
  if(F0.cats.length)L=L.filter(t=>F0.cats.includes(t.cat));
  if(F0.acct)L=L.filter(t=>t.acct===F0.acct||t.from===F0.acct||t.to===F0.acct||(F0.acct.startsWith('card:')&&t.mode==='Card'&&t.card===F0.acct.slice(5)));
  if(F0.mode)L=L.filter(t=>t.mode===F0.mode);
  if(F0.who)L=L.filter(t=>(t.by||'local')===F0.who);
  if(F0.src)L=L.filter(t=>(t.src||'manual')===F0.src);
  const mn=parseAmt(F0.min),mx=parseAmt(F0.max);if(mn>0)L=L.filter(t=>t.amt>=mn);if(mx>0)L=L.filter(t=>t.amt<=mx);
  const q=F0.q.trim().toLowerCase();if(q)L=L.filter(t=>(t.note||'').toLowerCase().includes(q));
  return L.sort((x,y)=>y.date.localeCompare(x.date));
}
// what deleting would remove (dels) and change (patches), with a plain summary
function delPlan(){
  const dels=[],P={},lines=[];const[a,b]=delRange();const all=DEL.period==='All'&&!DEL.ids;
  const patch=(col,id,fn)=>{const cur=P[col+'/'+id]?P[col+'/'+id].data:(D[col][id]?JSON.parse(JSON.stringify(D[col][id])):null);P[col+'/'+id]={col,id,data:fn(cur)}};
  const W=DEL.ids?{entries:true}:DEL.what;let ents=[];
  if(W.entries){ents=delEntries();ents.forEach(t=>dels.push({col:'tx',id:t.id}));
    if(ents.length){const isIn=t=>!isXfer(t)&&D.cats[t.cat]&&D.cats[t.cat].section==='income';const out=ents.filter(t=>!isXfer(t)&&!isIn(t)).reduce((s,t)=>s+t.amt,0),inn=ents.filter(isIn).reduce((s,t)=>s+t.amt,0),xf=ents.filter(isXfer).length;
      lines.push(`${ents.length.toLocaleString('en-IN')} entr${ents.length===1?'y':'ies'}`+[out?` · ${fmt(out)} out`:'',inn?` · ${fmt(inn)} in`:'',xf?` · ${xf} transfer${xf>1?'s':''}`:''].join(''))}}
  if(W.budgets){let n=0;delKeysIn(a,b).forEach(k=>{const m=D.months[k];if(m&&m.b&&Object.keys(m.b).length){n++;patch('months',k,cur=>{const o={...cur};delete o.b;return o})}});if(n)lines.push(`One-month budgets in ${n} month${n>1?'s':''}`)}
  if(W.bills){const ks=delKeysIn(a,b).filter(k=>D.bills[k]);ks.forEach(k=>dels.push({col:'bills',id:k}));if(ks.length)lines.push(`Bill marks in ${ks.length} month${ks.length>1?'s':''}`)}
  for(const k of ['repeats','loans','goals','accounts']){if(!W[k])continue;const col={repeats:'recurring',loans:'loans',goals:'goals',accounts:'accounts'}[k];
    const ids=delPickList(k).map(x=>x[0]).filter(id=>delPicked(k,id));ids.forEach(id=>dels.push({col,id}));
    if(ids.length)lines.push(`${ids.length} ${{repeats:'repeat',loans:'loan',goals:'goal',accounts:'bank account'}[k]}${ids.length>1?'s':''}`)}
  if(W.cards){if(all){const ids=delPickList('cards').map(x=>x[0]).filter(id=>delPicked('cards',id));ids.forEach(id=>dels.push({col:'cards',id}));if(ids.length)lines.push(`${ids.length} credit card${ids.length>1?'s':''}`)}
    else{let n=0;Object.entries(D.cards).forEach(([id,c])=>{const ks=Object.keys(c.stmts||{}).filter(k=>mEnd(k)>=a&&mStart(k)<=b);if(ks.length){n+=ks.length;patch('cards',id,cur=>{const o={...cur,stmts:{...cur.stmts}};ks.forEach(k=>delete o.stmts[k]);return o})}});if(n)lines.push(`${n} card statement${n>1?'s':''}`)}}
  if(W.assets){const snaps=Object.entries(D.assets).filter(([,x])=>x.kind==='snap'&&(all||(mEnd(x.month)>=a&&mStart(x.month)<=b))).map(([id])=>id);snaps.forEach(id=>dels.push({col:'assets',id}));
    let n=0;if(all){const ids=delPickList('assets').map(x=>x[0]).filter(id=>delPicked('assets',id));n=ids.length;ids.forEach(id=>dels.push({col:'assets',id}))}
    if(n||snaps.length)lines.push([n?`${n} investment${n>1?'s':''}`:'',snaps.length?`${snaps.length} net worth snapshot${snaps.length>1?'s':''}`:''].filter(Boolean).join(' and '))}
  if(W.log){const ids=Object.entries(D.log).filter(([,l])=>{const d=iso(new Date(l.at||0));return d>=a&&d<=b}).map(([id])=>id);ids.forEach(id=>dels.push({col:'log',id}));if(ids.length)lines.push(`${ids.length} activity line${ids.length>1?'s':''}`)}
  // money impact of the entries
  const sign=t=>isXfer(t)?0:D.cats[t.cat]&&D.cats[t.cat].section==='income'?-t.amt:t.amt;   // + means left-to-spend goes up
  const ck=curKey();const cur=ents.filter(t=>keyOf(t.date)===ck).reduce((s,t)=>s+sign(t),0);const tot=ents.reduce((s,t)=>s+sign(t),0);
  const lastK=ents.length||W.budgets?keyOf(DEL.ids?ents.reduce((m,t)=>t.date>m?t.date:m,'0000-01-01'):(b>'9000'?todayISO():b)):null;
  const nk=lastK?addM(lastK,1):null;const later=!!(nk&&nk<=ck&&S()&&nk>S().startMonth&&(ents.length||W.budgets));
  // keep later months: pin the next month's starting money, and keep bank balances where they are
  if(later&&DEL.keep&&tot){const open=month(nk).open;if(!(D.months[nk]&&D.months[nk].open!=null))patch('months',nk,c=>({...(c||{}),open}))}
  const acctFx={};ents.forEach(t=>{const bump=(id,v)=>{const ac=D.accounts[id];if(!ac||t.date<(ac.asOf||'0000'))return;if(t.date===ac.asOf&&ac.createdAt&&(t.at||0)<ac.createdAt)return;acctFx[id]=(acctFx[id]||0)+v};
    if(isXfer(t)){if(t.to)bump(t.to,-t.amt);if(t.from)bump(t.from,t.amt);return}
    if(t.mode==='Card'||!t.acct||!D.cats[t.cat])return;bump(t.acct,D.cats[t.cat].section==='income'?-t.amt:t.amt)});
  const deletingAcct=new Set(dels.filter(d=>d.col==='accounts').map(d=>d.id));
  if(later&&DEL.keep)Object.entries(acctFx).forEach(([id,v])=>{if(v&&!deletingAcct.has(id))patch('accounts',id,c=>({...c,adj:(c.adj||0)-v}))});
  const impact=[];
  if(cur)impact.push(`Left to spend for ${mLong(ck)} goes ${cur>0?'up':'down'} by ${fmt(Math.abs(cur))}.`);
  if(later&&tot)impact.push(DEL.keep?`Months after ${mLabel(lastK)} and bank balances stay as they are.`:`Every month after ${mLabel(lastK)} starts with ${fmt(Math.abs(tot))} ${tot>0?'more':'less'}.`);
  if(!(later&&DEL.keep))Object.entries(acctFx).forEach(([id,v])=>{if(v&&!deletingAcct.has(id))impact.push(`${acctName(id)} balance goes ${v>0?'up':'down'} by ${fmt(Math.abs(v))}.`)});
  // a deleted bank account's entries stay; say so
  if(deletingAcct.size&&!W.entries)impact.push('Entries made from deleted accounts stay, marked "Removed account".');
  return{dels,patches:Object.values(P).filter(p=>!dels.some(d=>d.col===p.col&&d.id===p.id)),lines,impact,ents,later,tot};
}
function delCountLine(){const p=delPlan();return p.lines.length?p.lines.join(' · '):'Nothing matches yet.'}
function renderDelete(){
  const st=delSteps();if(!st.includes(DEL.step))DEL.step=st[0];const i=st.indexOf(DEL.step);
  const chip=(act,k,on,l,extra='')=>`<button class="chip" data-act="${act}" data-k="${k}" aria-pressed="${on}" ${extra}>${l}</button>`;
  const head=`<div class="sheet-h"><h2>${DEL.ids?'Delete selected':'Delete data'}</h2><button class="x" data-act="close" aria-label="Close">${ui('close',20)}</button></div>
    ${st.length>1?`<div class="dsteps" aria-label="Step ${i+1} of ${st.length}">${st.map((s,j)=>`<i class="${j<=i?'on':''}"></i>`).join('')}</div>`:''}`;
  let body='';
  if(DEL.step===0){
    const all=DEL_TYPES.filter(([k])=>delAllowed(k));const types=DEL.allkinds||Object.keys(DEL.what).some(k=>DEL.what[k]&&k!=='entries')?all:all.filter(([k])=>k==='entries');
    body=`<p class="dq">What do you want to delete?</p>
    <div class="tcard">${types.map(([k,l,h,ic])=>`<button class="trow" data-act="delwhat" data-k="${k}" aria-pressed="${!!DEL.what[k]}"><span class="ti">${ui(ic,20)}</span><span class="tt"><b>${l}</b><small>${h}</small></span><span class="tick" aria-hidden="true"></span></button>`).join('')}</div>
    ${types.length<all.length?'<button class="link small" data-act="delallkinds" style="padding:10px 2px 0">More kinds of data: bills, repeats, cards, loans, goals, accounts, history</button>':''}
    ${canAdmin()?`<button class="trow danger" style="border:1px solid var(--line);border-radius:18px;margin-top:10px" data-act="delfresh"><span class="ti">${ui('repeat',20)}</span><span class="tt"><b>Start fresh</b><small>Clear all money data, keep categories, budgets and family</small></span>${CHEV}</button>`:''}
    ${ROLE==='Member'?'<p class="small muted" style="margin:10px 2px 0">As a Member you can delete entries you added yourself.</p>':''}
    ${canAdmin()?'<p class="small muted" style="margin:10px 2px 0">To delete a category, open it on the Month tab.</p>':''}`;
  }
  if(DEL.step===1){
    const years=[...new Set([DEL.fy,...Object.keys(txIndex()).map(k=>Number(k.slice(5))>=4?Number(k.slice(0,4)):Number(k.slice(0,4))-1)])].sort((x,y)=>y-x);
    body=`<p class="dq">Which period?</p>
    <div class="chips" style="margin-bottom:12px">${DEL_PERIODS.map(([k,l])=>chip('delper',k,DEL.period===k,l)).join('')}</div>
    ${DEL.period==='month'?`<input class="input" type="month" id="del-m" value="${DEL.month}" data-delf style="margin-bottom:12px">`:''}
    ${DEL.period==='fy'?`<select class="input" id="del-fy" data-delf style="margin-bottom:12px">${years.map(y=>`<option value="${y}" ${DEL.fy===y?'selected':''}>April ${y} – March ${y+1}</option>`).join('')}</select>`:''}
    ${DEL.period==='range'?`<div class="two" style="margin-bottom:6px"><div class="field"><label for="del-from">From</label><input class="input" type="date" id="del-from" value="${DEL.from}" data-delf></div><div class="field"><label for="del-to">To</label><input class="input" type="date" id="del-to" value="${DEL.to}" data-delf></div></div>`:''}
    ${DEL.period!=='All'&&!DEL.what.entries&&DEL.what.cards?'<p class="small muted" style="margin:0 0 8px">For a period, only card statements are deleted. Pick Everything to delete whole cards.</p>':''}
    ${delPicky()&&DEL.period!=='All'&&['repeats','loans','goals','accounts'].some(k=>DEL.what[k])?'<p class="small muted" style="margin:0 0 8px">Repeats, loans, goals and accounts aren\'t tied to dates. You\'ll pick them next.</p>':''}
    <p class="small" id="del-count" style="color:var(--muted);margin:8px 0 0">${delPeriodLabel()} · ${delCountLine()}</p>`;
  }
  if(DEL.step===2){
    const[a,b]=delRange();const F0=DEL.f;
    const inPeriod=Object.values(D.tx).filter(t=>t&&t.date>=a&&t.date<=b&&canEditTx(t));
    const cc={};inPeriod.forEach(t=>{if(t.cat&&D.cats[t.cat])cc[t.cat]=(cc[t.cat]||0)+1});
    const people=[...new Set(inPeriod.map(t=>t.by||'local'))];
    const accts=[...acctList(true).map(x=>[x.id,acctLabel(x)]),...Object.entries(D.cards).map(([id,c])=>['card:'+id,c.name+' card'])];
    body=`${DEL.what.entries?`<p class="dq">Which entries?</p>
      <div class="chips" style="margin-bottom:12px">${[['out','Expenses'],...(hideInc()?[]:[['in','Income']]),['xfer','Self transfers']].map(([k,l])=>chip('delkind',k,F0.kinds.includes(k),l)).join('')}</div>
      ${Object.keys(cc).length?`<div class="flabel" style="margin-bottom:6px">Categories <span class="muted">· none picked means all</span></div>
      <div class="chips" style="margin-bottom:12px;max-height:132px;overflow:auto">${catsAll().filter(c=>cc[c.id]).map(c=>chip('delcat',c.id,F0.cats.includes(c.id),`${esc(c.name)} <span class="muted">${cc[c.id]}</span>`)).join('')}</div>`:''}
      <div class="flabel" style="margin-bottom:6px">How it was added</div>
      <div class="chips" style="margin-bottom:12px">${DEL_SRC.map(([k,l])=>chip('delsrc',k,F0.src===k,l)).join('')}</div>
      <button class="link small" data-act="delmore" style="padding:0 0 10px">${DEL.more?'Fewer filters':'More filters: account, payment mode, person, amount, note'}</button>
      ${DEL.more?`<div class="filters" style="margin-bottom:12px">
        ${accts.length?`<select class="input" id="del-acct" data-delf style="grid-column:1/-1" aria-label="Account or card"><option value="">Any account or card</option>${accts.map(([id,l])=>`<option value="${id}" ${F0.acct===id?'selected':''}>${esc(l)}</option>`).join('')}</select>`:''}
        <select class="input" id="del-mode" data-delf aria-label="Payment mode" ${people.length>1?'':'style="grid-column:1/-1"'}><option value="">Any payment mode</option>${MODES.map(x=>`<option ${F0.mode===x?'selected':''}>${x}</option>`).join('')}</select>
        ${people.length>1?`<select class="input" id="del-who" data-delf aria-label="Added by"><option value="">Anyone</option>${people.map(p=>`<option value="${esc(p)}" ${F0.who===p?'selected':''}>${esc(who(p))}</option>`).join('')}</select>`:''}
        <input class="input num" id="del-min" data-delf inputmode="decimal" placeholder="Min ₹" value="${esc(F0.min)}" aria-label="Minimum amount">
        <input class="input num" id="del-max" data-delf inputmode="decimal" placeholder="Max ₹" value="${esc(F0.max)}" aria-label="Maximum amount">
        <input class="input" id="del-q" data-delf style="grid-column:1/-1" placeholder="Note contains, e.g. Swiggy" value="${esc(F0.q)}" aria-label="Note contains"></div>`:''}`:''}
      ${[...['repeats','loans','goals','accounts'],...(DEL.period==='All'?['cards','assets']:[])].filter(k=>DEL.what[k]).map(k=>{const L=delPickList(k);const name=DEL_TYPES.find(x=>x[0]===k)[1];
        return `<div class="flabel" style="margin:6px 0 6px">${name}</div>${L.length?`<div class="chips" style="margin-bottom:12px">${L.map(([id,l])=>chip('delpick',k,delPicked(k,id),esc(l),`data-id="${id}"`)).join('')}</div>`:'<p class="small muted" style="margin:0 0 12px">None added.</p>'}`}).join('')}
      <p class="small" id="del-count" style="color:var(--muted);margin:4px 0 0">${delPeriodLabel()} · ${delCountLine()}</p>`;
  }
  if(DEL.step===3){
    const p=delPlan();const n=p.dels.length+(p.lines.length&&!p.dels.length?1:0);
    const big=p.dels.length>=20;
    body=p.lines.length?`<p class="dq">${DEL.ids?'Delete these?':'Ready to delete'}</p>
      <div class="dsum">${p.lines.map(l=>`<div>${esc(l)}</div>`).join('')}${DEL.ids?'':`<div class="small muted">${esc(delPeriodLabel())}</div>`}</div>
      ${p.ents.length?`<div class="dsample">${p.ents.slice(0,5).map(t=>`<div class="kv"><span>${dShort(t.date)} · ${esc(isXfer(t)?acctName(t.from)+' → '+acctName(t.to):(t.note||(D.cats[t.cat]||{}).name||''))}</span><b class="num">${fmt(t.amt)}</b></div>`).join('')}${p.ents.length>5?`<div class="small muted" style="padding-top:6px">and ${p.ents.length-5} more</div>`:''}</div>`:''}
      ${p.impact.length?`<div class="dimpact">${p.impact.map(x=>`<div>${esc(x)}</div>`).join('')}</div>`:''}
      ${p.later&&p.tot?`<label class="check" style="border:0;margin:4px 0 6px"><input type="checkbox" id="del-keep" ${DEL.keep?'checked':''} data-act="delkeep"><span class="small">Keep later months and bank balances as they are</span></label>`:''}
      <button class="btn block" data-act="delbackup" style="margin:6px 0 10px">${ui('download',18)} Download a backup first</button>
      ${big?`<div class="field"><label for="del-type">Type <b>${p.dels.length}</b> to confirm</label><input class="input num" id="del-type" inputmode="numeric" autocomplete="off" value="${esc(DEL.typed)}" data-delf></div>`:''}
      <button class="btn danger block" id="del-go" data-act="delgo" ${big&&DEL.typed!==String(p.dels.length)?'disabled':''}>Delete ${p.dels.length?p.dels.length.toLocaleString('en-IN')+' item'+(p.dels.length===1?'':'s'):'now'}</button>
      <p class="small muted" style="text-align:center;margin:8px 0 0">You can restore it from Recently deleted for 30 days.</p>`
      :`<p class="dq">Nothing to delete</p><p class="small muted">Nothing matches what you picked. Go back and change the period or filters.</p>`;
  }
  const nav=DEL.step===3?(i>0?`<div class="snav"><button class="btn block" data-act="delback">Back</button></div>`:'')
    :`<div class="btns snav">${i>0?'<button class="btn" data-act="delback">Back</button>':''}<button class="btn primary grow" data-act="delnext" ${DEL.step===0&&!Object.values(DEL.what).some(Boolean)?'disabled':''}>Next</button></div>`;
  openSheet(head+`<div class="sscroll">${body}</div>`+nav);
}
function delRead(){
  const g=id=>{const e=$('#'+id);return e?e.value:null};const F0=DEL.f;
  if(g('del-m'))DEL.month=g('del-m');if(g('del-fy'))DEL.fy=Number(g('del-fy'));if(g('del-from'))DEL.from=g('del-from');if(g('del-to'))DEL.to=g('del-to');
  for(const k of ['acct','mode','who','min','max','q'])if(g('del-'+k)!==null)F0[k]=g('del-'+k);
  if(g('del-type')!==null)DEL.typed=g('del-type').trim();
  const kp=$('#del-keep');if(kp)DEL.keep=kp.checked;
}
function delLive(){
  delRead();const c=$('#del-count');if(c)c.textContent=delPeriodLabel()+' · '+delCountLine();
  const go=$('#del-go');if(go&&$('#del-type')){const n=delPlan().dels.length;go.disabled=DEL.typed!==String(n)}
}
function delLabel(p){return p.lines.join(', ')+(DEL.ids?'':' · '+delPeriodLabel())}
async function delGo(){
  delRead();const p=delPlan();if(!p.dels.length&&!p.patches.length)return;
  if(p.dels.length>=20&&DEL.typed!==String(p.dels.length))return;
  closeSheet();const label=delLabel(p);
  await delCommit({dels:p.dels,patches:p.patches,label});
  if(SEL){SEL=null;render()}
}
/* one place that deletes: saves a copy to Recently deleted, writes in batches, offers Undo */
async function delCommit({dels,patches=[],label}){
  const before=[];
  dels.forEach(d=>{const cur=D[d.col][d.id];if(cur!==undefined)before.push({col:d.col,id:d.id,data:cur})});
  patches.forEach(x=>before.push({col:x.col,id:x.id,data:D[x.col][x.id]===undefined?null:D[x.col][x.id]}));
  const ops=[...dels.map(d=>({col:d.col,id:d.id,data:null})),...patches.map(x=>({col:x.col,id:x.id,data:x.data}))];
  const tid='t'+uid();
  try{await bulkSet(ops)}catch(e){writeErr(e);return}
  trashSave(tid,{at:Date.now(),by:ME||'local',label,n:dels.length,items:before});
  log('deleted','data',label);
  toast(`Deleted ${label}.`,{action:'Undo',ms:10000,fn:()=>restoreTrash(tid)});
}
// many writes at once: one upload per 1,000 items, queued if offline
async function bulkSet(ops){
  if(!ops.length)return;
  ops.forEach(o=>{const n={...D[o.col]};if(o.data==null)delete n[o.id];else n[o.id]=o.data;D[o.col]=n});
  if(MODE==='local'){saveLocal();changed();return}
  cacheSoon();changed();
  const rows=ops.map(o=>({family_id:FID,col:o.col,id:o.id,data:o.data,deleted:o.data==null}));
  for(let i=0;i<rows.length;i+=1000){
    const chunk=rows.slice(i,i+1000);const q=()=>chunk.forEach(r=>queueOut({col:r.col,id:r.id,data:r.data,deleted:r.deleted}));
    if(!navigator.onLine){q();continue}
    const {error}=await SB.from('docs').upsert(chunk,{onConflict:'family_id,col,id'});
    if(error){if(isNetErr(error)){q();continue}chunk.forEach(r=>refetchDoc(r.col,r.id));throw{code:error.code==='42501'?'invalid_argument':'server',message:errMsg(error)}}
  }
}
/* ---- Recently deleted (30 days) ---- */
const TRASH_DAYS=30;
const trashLKey=()=>'paisa-trash-'+(FID||'local');
function trashLocal(){try{return JSON.parse(lsGet(trashLKey())||'{}')}catch(e){return{}}}
function trashAll(){return{...trashLocal(),...(D.trash||{})}}
function trashSave(id,obj){
  if(MODE==='cloud'){
    D.trash={...D.trash,[id]:obj};cacheSoon();
    pushDoc({col:'trash',id,data:obj,deleted:false}).catch(()=>{   // database not updated for it yet: keep the copy on this phone
      const n={...D.trash};delete n[id];D.trash=n;const L=trashLocal();L[id]=obj;try{localStorage.setItem(trashLKey(),JSON.stringify(L))}catch(e){}scheduleRender()});
    return}
  store.set('trash',id,obj).catch(()=>{});
}
function trashDrop(id){
  const L=trashLocal();if(L[id]){delete L[id];try{localStorage.setItem(trashLKey(),JSON.stringify(L))}catch(e){}}
  if(D.trash&&D.trash[id]){if(MODE==='cloud'){const n={...D.trash};delete n[id];D.trash=n;cacheSoon();pushDoc({col:'trash',id,data:null,deleted:true}).catch(()=>{});scheduleRender()}else store.del('trash',id).catch(()=>{})}
}
function trashPrune(){const cut=Date.now()-TRASH_DAYS*864e5;Object.entries(trashAll()).forEach(([id,t])=>{if((t.at||0)<cut&&(canAdmin()||t.by===ME))trashDrop(id)})}
async function restoreTrash(id){
  const t=trashAll()[id];if(!t){toast('That was already restored or removed.');return}
  const ops=(t.items||[]).map(x=>({col:x.col,id:x.id,data:x.data}));
  try{await bulkSet(ops)}catch(e){writeErr(e);return}
  trashDrop(id);log('restored','data',t.label);toast(`Restored ${t.label}.`);
}
function trashBody(){
  trashPrune();
  const L=Object.entries(trashAll()).filter(([,t])=>canAdmin()||t.by===ME).sort((a,b)=>(b[1].at||0)-(a[1].at||0));
  if(!L.length)return`<section class="card"><p class="small muted" style="margin:0">Nothing deleted in the last ${TRASH_DAYS} days. Anything you delete stays here for ${TRASH_DAYS} days so you can bring it back.</p></section>`;
  return`<p class="small muted" style="margin:0 2px">Deleted items stay here for ${TRASH_DAYS} days, then go for good.</p>
  <div class="tcard">${L.map(([id,t])=>{const left=Math.max(1,TRASH_DAYS-Math.floor((Date.now()-t.at)/864e5));
    return`<div class="trow static"><span class="ti">${ui('backup',20)}</span><span class="tt"><b>${esc(t.label)}</b><small>${new Date(t.at).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}${whoTag(t.by)} · ${left} day${left>1?'s':''} left</small></span>
      <span class="nacts"><button class="pillbtn sm" data-act="trashrestore" data-id="${id}">Restore</button><button class="x sm" data-act="trashdrop" data-id="${id}" aria-label="Delete for good">${ui('close',20)}</button></span></div>`}).join('')}</div>`;
}
/* ---- Start fresh ---- */
function openFresh(){
  const left=month(curKey()).left;
  openSheet(`${sheetHead('Start fresh?')}<p class="small" style="margin-top:0">Clears every entry, bill mark, repeat, card, loan, goal, bank account, investment and the activity history. <b>Categories, budgets and family stay.</b> Your budget restarts in ${mLong(curKey())}.</p>
    <div class="field"><label for="fr-open">Money you have right now (₹)</label><input class="input num" id="fr-open" inputmode="decimal" value="${rupees(Math.max(0,left))}"></div>
    <button class="btn block" data-act="delbackup" style="margin:0 0 10px">${ui('download',18)} Download a backup first</button>
    <div class="field"><label for="fr-type">Type <b>FRESH</b> to confirm</label><input class="input" id="fr-type" autocomplete="off" autocapitalize="characters" data-frtype></div>
    <button class="btn danger block" id="fr-go" data-act="freshgo" disabled>Start fresh</button>`);
}
async function freshGo(){
  const open=amtOrNull('fr-open');if(open==null){toast('Enter the money you have now, or 0.');return}
  const dels=[];['tx','months','bills','recurring','loans','cards','goals','accounts','assets','log'].forEach(col=>Object.keys(D[col]).forEach(id=>dels.push({col,id})));
  const s=S();const patches=[{col:'settings',id:'main',data:{...s,startMonth:curKey(),opening:open}}];
  closeSheet();await delCommit({dels,patches,label:'Start fresh ('+dels.length+' items)'});
}
/* ---- delete a category: move its entries or delete them too ---- */
function openCatDelete(id){
  const c=catById(id);if(!c)return;const n=Object.values(D.tx).filter(t=>t.cat===id).length;
  const others=catsAll().filter(x=>x.id!==id&&!x.archived&&(x.section==='income')===(c.section==='income')).sort((a,b)=>(b.section===c.section)-(a.section===c.section));
  openSheet(`${sheetHead('Delete '+esc(c.name)+'?')}
    ${n?`<p class="small" style="margin-top:0">${n} entr${n===1?'y uses':'ies use'} this category. What should happen to ${n===1?'it':'them'}?</p>
    <div class="seg" role="group" style="margin-bottom:12px"><button data-act="catdelmode" data-k="move" aria-pressed="true">Move ${n===1?'it':'them'}</button><button data-act="catdelmode" data-k="del" aria-pressed="false">Delete ${n===1?'it':'them'} too</button></div>
    <div class="field" id="cd-movewrap"><label for="cd-to">Move to</label><select class="input" id="cd-to">${others.map(x=>`<option value="${x.id}">${esc(x.name)}</option>`).join('')}</select></div>`
    :'<p class="small" style="margin-top:0">No entries use it. Its budget and any repeat for it go too.</p>'}
    <button class="btn danger block" data-act="catdelgo" data-id="${id}">Delete category</button>
    <p class="small muted" style="text-align:center;margin:8px 0 0">You can restore it from Recently deleted for 30 days.</p>`);
  CATDEL='move';
}
let CATDEL='move';
async function catDelGo(id){
  const c=D.cats[id];if(!c)return;const tx=Object.entries(D.tx).filter(([,t])=>t.cat===id);
  const to=$('#cd-to')?$('#cd-to').value:'';if(tx.length&&CATDEL==='move'&&!to){toast('Pick a category to move them to.');return}
  const dels=[{col:'cats',id}],patches=[];
  if(tx.length){if(CATDEL==='del')tx.forEach(([tid])=>dels.push({col:'tx',id:tid}));else tx.forEach(([tid,t])=>patches.push({col:'tx',id:tid,data:{...t,cat:to,ub:ME||'local',uat:Date.now()}}))}
  recList().filter(r=>r.cat===id).forEach(r=>dels.push({col:'recurring',id:r.id}));
  Object.entries(D.loans).filter(([,l])=>l.cat===id).forEach(([lid,l])=>patches.push({col:'loans',id:lid,data:{...l,cat:''}}));
  closeSheet();
  await delCommit({dels,patches,label:`${c.name} category${tx.length?CATDEL==='del'?` and ${tx.length} entr${tx.length===1?'y':'ies'}`:` (${tx.length} moved to ${D.cats[to]?D.cats[to].name:''})`:''}`});
}
/* ---- select mode on Entries ---- */
let SEL=null;
function selBar(){
  if(!SEL||route!=='transactions')return'';
  return`<div class="selbar" role="toolbar" aria-label="Selected entries"><button class="link" data-act="selcancel">Cancel</button><b>${SEL.size} selected</b><button class="link" data-act="selall">All shown</button><button class="btn danger sm" data-act="seldel" ${SEL.size?'':'disabled'}>Delete</button></div>`;
}
/* ================= Habits: the PRD's own success measures, from the family's data ================= */
function habitStats(){
  const t=todayISO(),tx=Object.values(D.tx).filter(x=>x&&x.date);
  const mine=tx.filter(x=>MODE!=='cloud'||x.by===ME);
  const secs=mine.filter(x=>typeof x.secs==='number'&&x.secs>0&&x.secs<300).sort((a,b)=>(b.at||0)-(a.at||0)).slice(0,30).map(x=>x.secs).sort((a,b)=>a-b);
  const median=secs.length?secs[Math.floor(secs.length/2)]:null;
  const from=addDays(t,-27);const days=new Set(mine.filter(x=>x.at).map(x=>iso(new Date(x.at))).filter(d=>d>=from&&d<=t));
  const perWeek=Math.round(days.size/4*10)/10;
  const s=S();const closed=[1,2,3].map(n=>addM(curKey(),-n)).filter(k=>s&&k>=s.startMonth);
  const done=closed.filter(k=>billsFor(k).every(b=>b.st==='paid'||b.st==='skip'));
  let late=0,billN=0;closed.forEach(k=>billsFor(k).forEach(b=>{billN++;if(b.st==='skip')return;const paid=(txIndex()[k]||{list:[]}).list.filter(x=>x.cat===b.id).map(x=>x.date).sort()[0];if(!paid||daysBetween(b.due,paid)>3)late++}));
  const missedPerMonth=closed.length?Math.round(late/closed.length*10)/10:null;
  const L=acctList();const checked=L.filter(a=>a.checkedAt&&daysBetween(a.checkedAt,t)<=7).length;
  const recent=tx.filter(x=>x.date>=from&&!isXfer(x));const src={manual:0,quick:0,import:0,recurring:0,other:0};
  recent.forEach(x=>{const k=x.src==='manual'||!x.src?'manual':x.src==='share'?'quick':x.src==='import'?'import':x.src==='recurring'?'recurring':'other';src[k]++});
  return{median,secsN:secs.length,perWeek,daysN:days.size,closed:closed.length,done:done.length,missedPerMonth,late,billN,accts:L.length,checked,src,recentN:recent.length};
}
function habitsView(){
  const h=habitStats();
  const row=(title,val,target,ok,note)=>`<div class="hab"><div class="grow"><div class="hab-t">${title}</div><div class="hab-n">${note}</div></div><div class="hab-v ${ok==null?'':ok?'good':'warn'}">${val}<span>${target}</span></div></div>`;
  return topbar('Your habits',{month:false,back:'more'})+`<div class="stack">
  <p class="heroline" style="margin:0">The few habits that keep left to spend true. Worked out on this phone from your own entries; nothing is sent anywhere.</p>
  <section class="tgroup"><div class="eyebrow">Logging</div><div class="tcard habs">
    ${row('Time to add an entry',h.median==null?'—':h.median+'s','Goal: 5 s',h.median==null?null:h.median<=5,h.secsN?`Middle of your last ${h.secsN>1?h.secsN+" entries":"entry"}. Try “Type or paste” or one-tap repeats to go faster.`:'Shows after your next few entries.')}
    ${row('Days you logged',h.perWeek+' days a week','Goal: 4',h.daysN?h.perWeek>=4:null,`${h.daysN} of the last 28 days.${h.perWeek<4?' The evening reminder helps: Settings → Reminders.':''}`)}
    ${row('Entries that weren\'t typed by hand',h.recentN?Math.round((h.src.quick+h.src.import+h.src.recurring)/h.recentN*100)+'%':'—','More is easier',null,h.recentN?`Last 28 days: ${h.src.manual} on the keypad, ${h.src.quick} typed or pasted, ${h.src.recurring} from repeats, ${h.src.import} imported.`:'No entries in the last 28 days.')}
  </div></section>
  <section class="tgroup"><div class="eyebrow">Bills and months</div><div class="tcard habs">
    ${row('Months closed cleanly',h.closed?`${h.done} of ${h.closed}`:'—','All bills done',h.closed?h.done===h.closed:null,h.closed?'Every bill and EMI marked paid or skipped.':'Shows after your first full month.')}
    ${row('Late or missed payments',h.missedPerMonth==null?'—':h.missedPerMonth+' a month','Goal: 0',h.missedPerMonth==null?null:h.missedPerMonth<.2,h.closed?`${h.late} of ${h.billN} bills in the last ${h.closed} month${h.closed>1?'s':''} were paid more than 3 days late or not marked.`:'Shows after your first full month.')}
  </div></section>
  ${h.accts?`<section class="tgroup"><div class="eyebrow">Trust</div><div class="tcard habs">
    ${row('Bank accounts checked this week',`${h.checked} of ${h.accts}`,'All',h.checked===h.accts,'A weekly check keeps left to spend matching your bank.')}
  </div></section>`:''}
  </div>`;
}
/* ================= Help & FAQ ================= */
// [topic, question, answer (simple HTML), extra search words, [button label, data-act, data-k]]
const FAQ_TOPICS=[['start','Getting started','home'],['add','Adding entries','list'],['budget','Month plan','budget'],['bills','Bills & reminders','bell'],['wallet','Money: accounts, cards, loans','card'],['family','Family & sharing','users'],['data','Import, export & backup','upload'],['delete','Deleting & restoring','backup'],['privacy','Privacy & security','shield'],['app','App & troubleshooting','gear']];
// The 65 answers live in js/faq.js and load the first time Help or search needs them (cached offline by sw.js).
let FAQ=[],FAQ_LOADING=null;
function loadFaq(){if(FAQ.length)return Promise.resolve();return FAQ_LOADING||(FAQ_LOADING=loadScript('js/faq.js').then(()=>{FAQ=window.PAISA_FAQ||[];scheduleRender()}).catch(()=>{FAQ_LOADING=null}))}
let HELPQ='',HELPT='';
function faqNorm(s){return String(s).toLowerCase().replace(/<[^>]+>/g,'').replace(/[^a-z0-9₹ ]+/g,' ')}
function faqFind(q,topic){
  const words=faqNorm(q).split(/\s+/).filter(w=>w.length>1&&!['how','do','i','the','my','to','a','is','can','what','does','and','of','in','an','it','for'].includes(w));
  return FAQ.map((f,i)=>{const[t,qq,a,tags]=f;if(topic&&t!==topic)return null;if(!words.length)return{i,s:0};
    const Q=faqNorm(qq),A=faqNorm(a),T=faqNorm(tags);let s=0;
    for(const w of words){const stem=w.length>4?w.replace(/(ing|ed|es|s)$/,''):w;let hit=0;if(Q.includes(stem))hit=3;else if(T.includes(stem))hit=2;else if(A.includes(stem))hit=1;if(!hit)return null;s+=hit}
    return{i,s}}).filter(Boolean).sort((x,y)=>y.s-x.s);
}
function faqMark(html,q){
  const words=faqNorm(q).split(/\s+/).filter(w=>w.length>2);if(!words.length)return html;
  return html.replace(/(^|>)([^<]+)/g,(m,a,txt)=>a+words.reduce((s,w)=>s.replace(new RegExp('('+w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+')','ig'),'<mark>$1</mark>'),txt));
}
function faqItem(i,open){
  const[t,q,a,,act]=FAQ[i];
  const btn=act?(act[1]==='link'?`<a class="pillbtn sm" href="${act[2]}">${act[0]}</a>`:`<button class="pillbtn sm" data-act="${act[1]}" data-k="${act[2]}">${act[0]}</button>`):'';
  return`<details class="faq" ${open?'open':''}><summary><span>${faqMark(esc(q),HELPQ)}</span>${CHEV}</summary><div class="fa"><p>${faqMark(a,HELPQ)}</p>${btn}</div></details>`;
}
function helpView(){
  if(!FAQ.length){loadFaq();return topbar('Help & FAQ',{month:false,back:'more'})+'<p class="empty-state" role="status">Loading answers…</p>'}
  return topbar('Help & FAQ',{month:false,back:'more'})+`<div class="stack">
  <label class="msearch">${ui('search',20)}<input id="help-q" type="search" placeholder="Search: reminders, import, delete…" value="${esc(HELPQ)}" data-helpq autocomplete="off" aria-label="Search help"></label>
  <div class="hscroll" style="margin-top:-4px">${[['','All'],...FAQ_TOPICS.map(([k,l])=>[k,l])].map(([k,l])=>`<button class="chip ${HELPT===k?'':'outline'}" data-act="helptopic" data-k="${k}" aria-pressed="${HELPT===k}">${l}</button>`).join('')}</div>
  <div id="helpres">${helpResults()}</div></div>`;
}
function helpResults(){
  const q=HELPQ.trim();
  if(q){const r=faqFind(q,HELPT);
    if(!r.length)return`<div class="empty-state" style="padding:28px 8px"><p style="margin:0 0 6px"><b>No answers for "${esc(q)}"</b></p><p class="small muted" style="margin:0 0 14px">Try a shorter word, like "bill", "card" or "family".</p><div class="chips" style="justify-content:center">${['reminders','import','delete','family','balance'].map(w=>`<button class="chip outline" data-act="helpq" data-k="${w}">${w}</button>`).join('')}</div></div>`;
    return`<p class="small muted" style="margin:0 2px 8px">${r.length} answer${r.length>1?'s':''}</p><div class="faqs">${r.map((x,j)=>faqItem(x.i,j===0&&r.length<=3)).join('')}</div>`}
  const topics=FAQ_TOPICS.filter(([k])=>!HELPT||k===HELPT);
  return topics.map(([k,l,ic])=>`<section class="tgroup"><div class="eyebrow">${l}</div><div class="faqs">${FAQ.map((f,i)=>f[0]===k?faqItem(i,false):'').join('')}</div></section>`).join('')
    +`<p class="small muted center legal" style="margin:6px 0 0">Still stuck? Ask your family Owner, or check <a href="privacy.html">Privacy</a> and <a href="terms.html">Terms</a>.</p>`;
}
function helpRefresh(){const r=$('#helpres');if(r)r.innerHTML=helpResults()}
// the More search shows the best help answers too
function helpHits(q){if(!FAQ.length){loadFaq();return[]}return faqFind(q,'').slice(0,3).map(x=>x.i)}
/* ================= Match a bank statement: add what's missing, skip what's already logged ================= */
let STM=null;
function openStmMatch(acct){
  if(!canWrite()){toast("Your role can't add entries.");return}
  const L=acctList();if(!L.length){toast('Add your bank account first, in Money.');return}
  STM={step:'pick',acct:acct&&D.accounts[acct]?acct:defaultAcct()||L[0].id};renderStm();
}
function stmDate(v){
  if(v instanceof Date&&!isNaN(v))return iso(v);
  if(typeof v==='number'&&v>20000&&v<80000){const d=new Date(Math.round((v-25569)*864e5));return d.toISOString().slice(0,10)}
  const s=String(v||'').trim();let m;
  if((m=s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)))return m[1]+'-'+pad(+m[2])+'-'+pad(+m[3]);
  if((m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/))){const y=m[3].length===2?2000+(+m[3]):+m[3];const d=+m[1],mo=+m[2];if(mo>=1&&mo<=12&&d>=1&&d<=31)return y+'-'+pad(mo)+'-'+pad(d)}
  if((m=s.match(/^(\d{1,2})[\s\-\/]([A-Za-z]{3})[A-Za-z]*[\s\-\/,]+(\d{2,4})/))){const mo=MON.findIndex(x=>x.toLowerCase()===m[2].toLowerCase())+1;const y=m[3].length===2?2000+(+m[3]):+m[3];if(mo)return y+'-'+pad(mo)+'-'+pad(+m[1])}
  return null;
}
function stmAmt(v){if(typeof v==='number')return Math.round(Math.abs(v)*100);const s=String(v||'').replace(/[₹,\s]|inr|rs\.?/gi,'').replace(/(cr|dr)$/i,'');const n=parseFloat(s);return isFinite(n)?Math.round(Math.abs(n)*100):0}
const STM_STOP=/^(upi|dr|cr|imps|neft|rtgs|pos|atm|p2a|p2m|payment|paid|transfer|trf|to|by|from|ref|txn|ach|nach|ecs|mmt|bil|onl|inb|vps|ybl|okaxis|okhdfcbank|okicici|oksbi|paytm|axl|ibl|apl|upi ref|purchase|debit|credit|card|ending|india|pvt|ltd|limited|the|and|via|online)$/i;
function stmMerchant(desc){
  const s=String(desc||'');const vpa=s.match(/([a-z0-9._-]{3,})@[a-z]+/i);
  const toks=s.split(/[\/|\-:*#]+|\s{2,}/).map(x=>x.trim()).filter(Boolean);
  for(const tk of toks){if(/^[A-Z]{4}0/.test(tk))continue;   // bank branch codes (IFSC)
    const w=tk.replace(/[^A-Za-z&' ]+/g,' ').split(/\s+/).filter(x=>x.length>2&&!STM_STOP.test(x)&&!/^x+$/i.test(x)).join(' ');
    if(w.length<3)continue;return w.toLowerCase().replace(/\b\w/g,c=>c.toUpperCase()).slice(0,28)}
  return vpa?vpa[1].replace(/[._-]+/g,' ').replace(/\d+/g,'').trim().replace(/\b\w/g,c=>c.toUpperCase()):'';
}
const STM_KEYS=[[/swiggy|zomato|domino|mcdonald|kfc|pizza|cafe|restaurant|starbucks|eatsure/i,/eat|food|dining|restaurant/i],[/bigbasket|blinkit|zepto|dmart|grofers|jiomart|grocery|supermarket|more retail|instamart/i,/grocer/i],
  [/uber|ola|rapido|petrol|fuel|hpcl|bpcl|iocl|indian oil|shell|metro|irctc|fastag/i,/transport|fuel|travel|commute/i],[/amazon|flipkart|myntra|ajio|nykaa|meesho|tata cliq/i,/shop/i],
  [/apollo|pharm|medplus|1mg|hospital|clinic|diagnostic|netmeds/i,/health|medical/i],[/netflix|hotstar|spotify|prime|youtube|jio|airtel|vodafone|vi |bsnl|electric|bescom|tata power|gas|water|broadband/i,/bill|utilit|phone|internet|subscri|electric/i],
  [/salary|sal cr|payroll/i,/salary|income/i],[/interest/i,/interest|income/i]];
function stmGuessCat(r){
  const inc=r.dir==='in';const pool=catsAll().filter(c=>!c.archived&&(inc?c.section==='income':c.section!=='income'));
  const g=guessCat(r.amt,r.merchant);if(g&&pool.some(c=>c.id===g))return g;
  for(const [re,catRe] of STM_KEYS)if(re.test(r.desc)){const c=pool.find(c=>catRe.test(c.name));if(c)return c.id}
  if(inc&&!/salary|sal cr|payroll/i.test(r.desc)){const c=pool.find(c=>/other|misc|refund|interest|cashback/i.test(c.name))||pool.find(c=>!/salary/i.test(c.name));if(c)return c.id}
  return(pool.find(c=>/misc|other/i.test(c.name))||pool.find(c=>c.section==='expenses')||pool[0]||{}).id||'';
}
async function stmRead(file){
  let X;try{X=await loadXLSX()}catch(e){toast("Couldn't load the reader. Check your connection.");return null}
  let wb;try{wb=/\.csv$/i.test(file.name)?X.read(await file.text(),{type:'string',raw:true}):X.read(await file.arrayBuffer(),{cellDates:true})}catch(e){toast("Couldn't read that file. Download the statement as Excel or CSV.");return null}
  for(const name of wb.SheetNames){
    const rows=X.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:true,defval:''});
    const hi=rows.findIndex(r=>r.some(c=>/date/i.test(String(c)))&&r.some(c=>/withdraw|debit|dr\b|amount/i.test(String(c))));if(hi<0)continue;
    const H=rows[hi].map(c=>String(c).trim().toLowerCase());const f=re=>H.findIndex(h=>re.test(h));
    const ci={date:[/^(txn|tran|transaction)\.?\s*date/,/^date/,/date/].map(f).find(i=>i>=0),desc:f(/narration|description|particular|details|remark/),dr:f(/withdraw|debit|^dr\b|dr amount/),cr:f(/deposit|credit|^cr\b|cr amount/),amt:f(/^amount|txn amount|transaction amount/),type:f(/dr\s*\/\s*cr|cr\s*\/\s*dr|^type$/),bal:f(/balance/)};
    const out=[];let closing=null,lastDate=null;
    for(const r of rows.slice(hi+1)){const date=stmDate(r[ci.date]);if(!date)continue;
      let dr=ci.dr>=0?stmAmt(r[ci.dr]):0,cr=ci.cr>=0?stmAmt(r[ci.cr]):0;
      if(!dr&&!cr&&ci.amt>=0){const v=r[ci.amt];const a=stmAmt(v);const t=ci.type>=0?String(r[ci.type]):String(v);if(/cr/i.test(t)&&!/dr/i.test(t))cr=a;else if(typeof v==='number'&&v>0&&ci.type<0)cr=a;else dr=a}
      if(!dr&&!cr)continue;const desc=String(ci.desc>=0?r[ci.desc]:'').replace(/\s+/g,' ').trim();
      out.push({date,desc,dir:dr?'out':'in',amt:dr||cr,merchant:stmMerchant(desc)});
      if(ci.bal>=0&&String(r[ci.bal]).trim()!==''){closing=stmAmt(r[ci.bal]);lastDate=date}}
    if(out.length)return{rows:out,closing,lastDate};
  }
  toast("Couldn't find the transactions in that file. It needs Date and Withdrawal/Deposit (or Amount) columns.");return null;
}
// pair each statement line with an entry already in Paisa: same amount, same direction, within 3 days
function stmMatch(rows,acct){
  const used=new Set();const pool=Object.entries(D.tx).map(([id,t])=>({...t,id}));
  const dirOf=t=>isXfer(t)?(t.from===acct?'out':t.to===acct?'in':null):(D.cats[t.cat]&&D.cats[t.cat].section==='income'?'in':'out');
  rows.forEach(r=>{let best=null,bd=9;
    for(const t of pool){if(used.has(t.id)||t.amt!==r.amt||dirOf(t)!==r.dir)continue;if(!isXfer(t)&&t.acct&&t.acct!==acct)continue;if(!isXfer(t)&&t.mode==='Card')continue;
      const d=Math.abs(daysBetween(t.date,r.date));if(d<=3&&(d<bd||(d===bd&&t.acct===acct))){best=t;bd=d}}
    if(best){used.add(best.id);r.match=best.id}else{r.match=null;r.cat=stmGuessCat(r);r.on=true}});
  return rows;
}
function renderStm(){
  const S0=STM;const L=acctList();
  if(S0.step==='pick')return openSheet(`${sheetHead('Match a bank statement')}
    <p class="small" style="margin-top:0">Download a statement from your bank app or net banking (Excel or CSV). Paisa skips what you already logged and lists only what's missing.</p>
    <div class="field"><label for="stm-acct">Which account is it for?</label><select class="input" id="stm-acct">${L.map(a=>`<option value="${a.id}" ${a.id===S0.acct?'selected':''}>${esc(acctLabel(a))}</option>`).join('')}</select></div>
    <label class="btn primary block" for="stm-file" style="display:flex;justify-content:center;align-items:center;gap:8px">${ui('upload',18)} Choose statement file</label>
    <input type="file" id="stm-file" accept=".csv,.xls,.xlsx" hidden>
    <p class="small muted" style="margin:10px 2px 0">Read on this phone only. The file isn't uploaded or kept.</p>`);
  const R=S0.rows,miss=R.filter(r=>!r.match),on=miss.filter(r=>r.on),a=acctById(S0.acct);
  const from=R.reduce((m,r)=>r.date<m?r.date:m,'9999'),to=R.reduce((m,r)=>r.date>m?r.date:m,'0000');
  const outCats=catsAll().filter(c=>!c.archived&&c.section!=='income'),inCats=catsAll().filter(c=>!c.archived&&c.section==='income');
  const before=a&&a.asOf?miss.filter(r=>r.date<a.asOf).length:0;
  const paisaThen=S0.lastDate?acctBalanceAt(S0.acct,addDays(S0.lastDate,1)):null;
  openSheet(`${sheetHead('Statement check')}
    <div class="dsum"><div>${R.length} lines · ${dShort(from)} to ${dShort(to)}</div><div class="small muted" style="font-weight:500">${esc(acctLabel(a))}</div></div>
    <div class="kv"><span>Already in Paisa</span><b class="num">${R.length-miss.length}</b></div>
    <div class="kv"><span>Missing from Paisa</span><b class="num ${miss.length?'over':''}">${miss.length}</b></div>
    ${S0.closing!=null&&paisaThen!=null?`<div class="kv"><span>Bank balance on ${dShort(S0.lastDate)}</span><b class="num">${fmt(S0.closing)}</b></div><div class="kv"><span>Paisa had</span><b class="num">${fmt(paisaThen)}</b></div>`:''}
    ${miss.length?`<p class="dq" style="font-size:17px;margin:16px 0 8px">Add the missing ${miss.length>1?miss.length+' entries':'entry'}?</p>
    ${before?`<p class="small muted" style="margin:-4px 0 8px">${before} ${before>1?'are':'is'} from before you added this account; they count in the budget but not the balance.</p>`:''}
    <div class="stmlist">${miss.map((r,i)=>{const idx=R.indexOf(r);const cats=r.dir==='in'?inCats:outCats;return`<div class="stmrow ${r.on?'':'off'}">
      <button class="stmtick" data-act="stmtoggle" data-i="${idx}" aria-pressed="${!!r.on}" aria-label="Include"></button>
      <div class="grow"><div class="t">${esc(r.merchant||r.desc.slice(0,28)||'Bank entry')}</div><div class="s">${dShort(r.date)} · ${esc(r.desc.slice(0,48))}</div>
      <select class="input tsel" data-stmcat="${idx}" aria-label="Category">${cats.map(c=>`<option value="${c.id}" ${c.id===r.cat?'selected':''}>${esc(c.name)}</option>`).join('')}</select></div>
      <b class="num ${r.dir==='in'?'':''}" style="${r.dir==='in'?'color:var(--good)':''}">${r.dir==='in'?'+':''}${fmt(r.amt)}</b></div>`}).join('')}</div>
    <button class="btn primary block" style="margin-top:12px" data-act="stmsave" ${on.length?'':'disabled'}>Add ${on.length} entr${on.length===1?'y':'ies'}</button>`
    :`<p class="small" style="margin:14px 0 0">Everything on this statement is already in Paisa. Nice.</p><button class="btn primary block" style="margin-top:12px" data-act="close">Done</button>`}`);
}
async function stmLoad(file){
  STM.acct=$('#stm-acct')?$('#stm-acct').value:STM.acct;{const l=document.querySelector('label[for=stm-file]');if(l){l.setAttribute('aria-busy','true');l.lastChild.textContent=' Reading statement…'}}const r=await stmRead(file);if(!r)return;
  STM={...STM,step:'review',rows:stmMatch(r.rows,STM.acct),closing:r.closing,lastDate:r.lastDate};renderStm();
}
async function stmSave(){
  const S0=STM;document.querySelectorAll('[data-stmcat]').forEach(s=>{S0.rows[+s.dataset.stmcat].cat=s.value});
  const add=S0.rows.filter(r=>!r.match&&r.on&&r.cat&&D.cats[r.cat]);if(!add.length)return;const now=Date.now();
  const ops=add.map((r,i)=>({col:'tx',id:uid()+i,data:{byName:MYNAME||'',cat:r.cat,amt:r.amt,date:r.date,mode:/upi/i.test(r.desc)?'UPI':'Net banking',note:r.merchant||r.desc.slice(0,40),card:'',acct:S0.acct,src:'statement',by:ME||'local',at:now,ub:ME||'local',uat:now}}));
  closeSheet();try{await bulkSet(ops)}catch(e){writeErr(e);return}
  const ids=ops.map(o=>o.id);log('added','statement entries',`${add.length} from ${acctName(S0.acct)}`);
  const ok=S0.closing!=null&&S0.lastDate&&acctBalanceAt(S0.acct,addDays(S0.lastDate,1))===S0.closing;
  if(ok&&S0.lastDate>=addDays(todayISO(),-2))store.set('accounts',S0.acct,{...D.accounts[S0.acct],checkedAt:todayISO()}).catch(()=>{});
  toast(`Added ${add.length} entr${add.length===1?'y':'ies'} from the statement.${ok?' Balance matches the bank.':''}`,{action:'Undo',ms:10000,fn:()=>bulkSet(ids.map(id=>({col:'tx',id,data:null}))).catch(()=>{})});
  STM=null;
}
