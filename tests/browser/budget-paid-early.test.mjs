// Starting a pay month on the day the pay actually arrived (migration 070, planly_budget_scopes.actual_paydays).
// Payday is the 26th (Friday before when it falls on a Saturday, Sunday or Monday), and months are named after the month
// the pay arrives in. 26 Dec 2026 is a Saturday, so December would start on Friday 25 Dec, Christmas Day; the pay came on
// Tuesday 22 Dec. In the 10 days before payday the budget's owner sees "Paid? Start December": the tap keeps 22 Dec as
// December's payday, brings November's repeating pay and bills into December (the pay on 22 Dec, each bill on its due
// day, nothing twice) and opens December, 22 Dec – 25 Jan; November ends on 21 Dec. Undo takes the carried items out
// and puts the payday back. Laki sees the new dates but not the button; the Household screen's budget card uses the same dates.
// Outside the 10 days, with calendar months, offline, on a server without 070 or over a stale budget nothing changes.
// Run: node tests/browser/budget-paid-early.test.mjs (see tests/browser/README.md).
import {startServer,launchBrowser,makeDb,newPhone,openApp,OWNER,PARTNER,HOUSEHOLD} from './harness.mjs';
const server=await startServer();const browser=await launchBrowser();
let pass=0,fail=0;const check=(n,c,d='')=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' — '+d));c?pass++:fail++};
const W=ms=>new Promise(r=>setTimeout(r,ms));
const pad=n=>String(n).padStart(2,'0'),now='2026-11-01T09:00:00.000Z';
const H='22222222-0000-4000-8000-000000000071',BILLS='a7000000-0000-4000-8000-000000000001',INC='a7000000-0000-4000-8000-000000000002';
function mk({sd=26,actual}={}){const db=makeDb();let n=0;
  const E=(cat,kind,desc,amt,date,day,status='planned')=>({id:'b7000000-0000-4000-8000-0000000000'+pad(++n),scope_id:H,category_id:cat,owner_id:OWNER,client_id:'e'+n,kind,amount_minor:amt,entry_date:date,description:desc,notes:'',allocation_status:status,due_day:day,recurring_monthly:true,show_on_today:false,today_lead_days:0,debt_id:null,saving_id:null,created_at:now,updated_at:now,deleted_at:null,cloud_version:1});
  const scope={id:H,owner_id:OWNER,scope_type:'household',household_id:HOUSEHOLD,name:'Household Budget',currency:'GBP',client_id:'h',created_at:now,updated_at:now,deleted_at:null,cloud_version:1,month_start_day:sd};
  if(actual)scope.actual_paydays=actual;
  db.tables.planly_budget_scopes=[scope];
  const C=(id,name,kind,i)=>({id,scope_id:H,owner_id:OWNER,client_id:'c'+i,kind,name,icon_key:'🧾',color_key:'violet',archived:false,sort_order:i,created_at:now,updated_at:now,deleted_at:null,cloud_version:1});
  db.tables.planly_budget_categories=[C(BILLS,'Bills','expense',1),C(INC,'Income','income',2)];db.tables.planly_budget_targets=[];
  db.tables.planly_budget_entries=[
    // November (26 Nov – 24 Dec): the pay that came in late November, its bills, food shop, music
    E(INC,'income','Pay',250000,'2026-12-01',null),
    E(BILLS,'expense','Card',7500,'2026-11-28',28,'paid'),E(BILLS,'expense','Rent',90000,'2026-11-30',31,'paid'),
    E(BILLS,'expense','Food shop',30000,'2026-12-01',1),E(BILLS,'expense','Music',999,'2026-12-19',19),
    // December's big bills are already there, without the pay
    E(BILLS,'expense','Card',7500,'2026-12-28',28),E(BILLS,'expense','Rent',90000,'2026-12-31',31)];
  db.tables.planly_budget_debts=[];db.tables.planly_budget_savings=[];
  return db}
const phone=async (db,user,when)=>{const p=await newPhone(browser,db,user);await p.context.addInitScript(u=>{try{localStorage.setItem('planly-budget-active-scope-v1:'+u,'"household"');const k='sb-dtniwcwjucepsjzoojuc-auth-token',s=JSON.parse(localStorage.getItem(k)||'null');if(s){s.expires_at=Math.floor(Date.parse('2027-06-01')/1000);localStorage.setItem(k,JSON.stringify(s))}}catch{}},user);
  const page=await openApp(p.context,p.errors);await page.clock.setFixedTime(new Date(when));await page.reload();await W(3000);
  const dialogs=[];page.on('dialog',x=>{dialogs.push(x.message());x.accept()});return {...p,page,dialogs}};
const budget=async page=>{await page.evaluate(()=>document.querySelector('.nav button[data-tab="budget"]').click());await W(2600)};
const view=page=>page.evaluate(()=>{const v=document.getElementById('view'),hero=v.querySelector('.budgetHero');return {label:v.querySelector('.budgetMonthLabel')?.innerText.replace(/\s+/g,' ').trim()||'',start:v.querySelector('[data-month-start-next]')?.textContent.trim()||null,carry:!!v.querySelector('[data-month-carry]'),left:hero?.querySelector('.budgetHeroBalance')?.innerText.trim()||'',income:hero?.querySelector('.budgetHeroIncome')?.innerText.trim()||''}});
const go=async (page,d)=>{await page.evaluate(d=>document.querySelector(d<0?'[data-month-prev]':'[data-month-next]').click(),d);await W(1500)};
const tapStart=async page=>{await page.evaluate(()=>document.querySelector('[data-month-start-next]')?.click());await W(2500)};
const undoText=page=>page.evaluate(()=>document.querySelector('.budgetUndo span')?.innerText.trim()||null);
const dates=(db,desc)=>db.tables.planly_budget_entries.filter(x=>x.description===desc&&!x.deleted_at).map(x=>x.entry_date).sort();
const patches=db=>db.log.filter(l=>l.table==='planly_budget_scopes'&&l.method==='PATCH');
const clean=(r,label)=>{check(label+': no page errors',r.errors.length===0,r.errors.slice(0,3).join(' | '));check(label+': no alerts',r.dialogs.length===0,JSON.stringify(r.dialogs))};

// Musti, Tuesday 22 Dec: paid today, three days before the worked-out payday
{const db=mk();const r=await phone(db,OWNER,'2026-12-22T12:00:00'),{page}=r;await budget(page);
 let v=await view(page);
 check('opens on November, 26 Nov – 24 Dec (December would start on Fri 25 Dec)',v.label==='November 2026 26 Nov – 24 Dec',v.label);
 check('the owner is offered "Paid? Start December"',v.start==='Paid? Start December',JSON.stringify(v.start));
 await tapStart(page);v=await view(page);
 const p=patches(db),scope=db.tables.planly_budget_scopes[0];
 check('the tap keeps 22 Dec as a payday on the budget, sent with the version this phone loaded',p.length===1&&/cloud_version=eq\.1/.test(decodeURIComponent(p[0].query))&&JSON.stringify(scope.actual_paydays)==='["2026-12-22"]'&&scope.cloud_version===2,JSON.stringify({q:p.map(x=>decodeURIComponent(x.query)),a:scope.actual_paydays,v:scope.cloud_version}));
 check('…and opens December, 22 Dec – 25 Jan',v.label==='December 2026 22 Dec – 25 Jan',v.label);
 check('…the pay comes into December on 22 Dec',JSON.stringify(dates(db,'Pay'))==='["2026-12-01","2026-12-22"]',JSON.stringify(dates(db,'Pay')));
 check('…food shop on 1 Jan and music on 19 Jan',JSON.stringify(dates(db,'Food shop'))==='["2026-12-01","2027-01-01"]'&&JSON.stringify(dates(db,'Music'))==='["2026-12-19","2027-01-19"]',JSON.stringify({g:dates(db,'Food shop'),s:dates(db,'Music')}));
 check('…the bills already in December (card 28 Dec, rent 31 Dec) are not added twice',JSON.stringify(dates(db,'Card'))==='["2026-11-28","2026-12-28"]'&&JSON.stringify(dates(db,'Rent'))==='["2026-11-30","2026-12-31"]',JSON.stringify({a:dates(db,'Card'),r:dates(db,'Rent')}));
 check('…so December has its pay: £1,215.01 left of £2,500.00 coming in',v.left==='£1,215.01'&&v.income==='of £2,500.00 coming in',JSON.stringify(v));
 check('…nothing is left to carry forward, and the button is gone',!v.carry&&v.start===null,JSON.stringify(v));
 check('…with an Undo bar',(await undoText(page))==='December started',await undoText(page));
 await go(page,-1);v=await view(page);
 check('November now ends on 21 Dec and keeps its pay',v.label==='November 2026 26 Nov – 21 Dec'&&v.income==='of £2,500.00 coming in',JSON.stringify(v));
 await page.reload();await W(3000);await budget(page);v=await view(page);
 check('reopening the app opens December, 22 Dec – 25 Jan',v.label==='December 2026 22 Dec – 25 Jan',v.label);
 db.log.length=0;await page.evaluate(()=>window.PlanlyHouseholdDashboard.open());await W(3000);
 const q=db.log.filter(l=>l.table==='planly_budget_entries'&&l.method==='GET').map(l=>decodeURIComponent(l.query)).find(q=>/entry_date=gte\./.test(q))||'',card=await page.evaluate(()=>[...document.querySelectorAll('.planlyHouseholdDash .phdCard')].map(c=>c.innerText.replace(/\s+/g,' ').trim()).find(t=>/Household Budget/i.test(t))||'');
 check("the Household screen's budget card counts December from 22 Dec to 25 Jan, with its pay",/entry_date=gte\.2026-12-22/.test(q)&&/entry_date=lt\.2027-01-26/.test(q)&&/Income £2,500 /.test(card),JSON.stringify({q,card}));
 clean(r,'start');await r.context.close()}

// Undo straight after the tap
{const db=mk();const r=await phone(db,OWNER,'2026-12-22T12:00:00'),{page}=r;await budget(page);
 await tapStart(page);
 await page.evaluate(()=>document.querySelector('.budgetUndo button')?.click());await W(3000);
 const v=await view(page),scope=db.tables.planly_budget_scopes[0];
 check('Undo puts the payday back',JSON.stringify(scope.actual_paydays)==='[]'&&patches(db).length===2,JSON.stringify({a:scope.actual_paydays,n:patches(db).length}));
 check('…takes the carried pay, food shop and music out again',JSON.stringify(dates(db,'Pay'))==='["2026-12-01"]'&&JSON.stringify(dates(db,'Food shop'))==='["2026-12-01"]'&&JSON.stringify(dates(db,'Music'))==='["2026-12-19"]',JSON.stringify({p:dates(db,'Pay'),g:dates(db,'Food shop'),s:dates(db,'Music')}));
 check('…leaves the bills that were already in December',JSON.stringify(dates(db,'Card'))==='["2026-11-28","2026-12-28"]'&&JSON.stringify(dates(db,'Rent'))==='["2026-11-30","2026-12-31"]',JSON.stringify({a:dates(db,'Card'),r:dates(db,'Rent')}));
 check('…and the budget is back on November, 26 Nov – 24 Dec, with the button',v.label==='November 2026 26 Nov – 24 Dec'&&v.start==='Paid? Start December',JSON.stringify(v));
 clean(r,'undo');await r.context.close()}

// Laki: no button; once December has started she sees its dates
{const db=mk();const r=await phone(db,PARTNER,'2026-12-22T12:00:00'),{page}=r;await budget(page);const v=await view(page);
 check('Laki is not offered the button',v.label==='November 2026 26 Nov – 24 Dec'&&v.start===null,JSON.stringify(v));
 clean(r,'Laki before');await r.context.close()}
{const db=mk({actual:['2026-12-22']});const r=await phone(db,PARTNER,'2026-12-22T18:00:00'),{page}=r;await budget(page);const v=await view(page);
 check('after Musti starts December, Laki sees December, 22 Dec – 25 Jan',v.label==='December 2026 22 Dec – 25 Jan'&&v.start===null,JSON.stringify(v));
 clean(r,'Laki after');await r.context.close()}

// Only in the 10 days before payday, and only with pay months
{const db=mk();const r=await phone(db,OWNER,'2026-12-14T12:00:00'),{page}=r;await budget(page);const v=await view(page);
 check('11 days before payday (14 Dec): no button',v.label==='November 2026 26 Nov – 24 Dec'&&v.start===null,JSON.stringify(v));
 clean(r,'14 Dec');await r.context.close()}
{const db=mk();const r=await phone(db,OWNER,'2026-12-15T12:00:00'),{page}=r;await budget(page);let v=await view(page);
 check('10 days before payday (15 Dec): the button',v.start==='Paid? Start December',JSON.stringify(v));
 await go(page,1);v=await view(page);
 check('…only on the month you are in, not when looking at December',v.label==='December 2026 25 Dec – 25 Jan'&&v.start===null,JSON.stringify(v));
 clean(r,'15 Dec');await r.context.close()}
{const db=mk({sd:1});const r=await phone(db,OWNER,'2026-12-28T12:00:00'),{page}=r;await budget(page);const v=await view(page);
 check('calendar months (payday the 1st): no button',v.label==='December 2026'&&v.start===null,JSON.stringify(v));
 clean(r,'calendar');await r.context.close()}

// Nothing changes when the tap can't be saved
{const db=mk();db.fail=({table,method})=>table==='planly_budget_scopes'&&method==='PATCH'?[400,{code:'PGRST204',message:"Could not find the 'actual_paydays' column of 'planly_budget_scopes' in the schema cache"}]:null;
 const r=await phone(db,OWNER,'2026-12-22T12:00:00'),{page}=r,before=db.tables.planly_budget_entries.length;await budget(page);
 await tapStart(page);const v=await view(page);
 check('a server without 070: it says so',JSON.stringify(r.dialogs)==='["This isn’t available yet. Nothing was changed."]',JSON.stringify(r.dialogs));
 check('…nothing is added and the budget stays on November',db.tables.planly_budget_entries.length===before&&v.label==='November 2026 26 Nov – 24 Dec'&&v.start==='Paid? Start December',JSON.stringify({n:db.tables.planly_budget_entries.length,v}));
 check('no page errors (server without 070)',r.errors.length===0,r.errors.slice(0,3).join(' | '));await r.context.close()}
{const db=mk();const r=await phone(db,OWNER,'2026-12-22T12:00:00'),{page}=r,before=db.tables.planly_budget_entries.length;await budget(page);
 await r.context.setOffline(true);await tapStart(page);const v=await view(page);
 check('offline: it says nothing was changed',JSON.stringify(r.dialogs)==='["You are offline. Nothing was changed."]',JSON.stringify(r.dialogs));
 check('…no payday is sent and nothing is added',patches(db).length===0&&db.tables.planly_budget_entries.length===before&&v.label==='November 2026 26 Nov – 24 Dec',JSON.stringify({p:patches(db).length,n:db.tables.planly_budget_entries.length,l:v.label}));
 await r.context.setOffline(false);check('no page errors (offline)',r.errors.length===0,r.errors.slice(0,3).join(' | '));await r.context.close()}
{const db=mk();const r=await phone(db,OWNER,'2026-12-22T12:00:00'),{page}=r,before=db.tables.planly_budget_entries.length;await budget(page);
 Object.assign(db.tables.planly_budget_scopes[0],{actual_paydays:['2026-12-21'],cloud_version:2});
 await tapStart(page);
 check('a budget changed on another phone: it says so',JSON.stringify(r.dialogs)==='["Payday was changed on another phone. Nothing was changed here."]',JSON.stringify(r.dialogs));
 check('…the other phone’s payday is kept and nothing is added',JSON.stringify(db.tables.planly_budget_scopes[0].actual_paydays)==='["2026-12-21"]'&&db.tables.planly_budget_entries.length===before,JSON.stringify({a:db.tables.planly_budget_scopes[0].actual_paydays,n:db.tables.planly_budget_entries.length}));
 check('no page errors (stale budget)',r.errors.length===0,r.errors.slice(0,3).join(' | '));await r.context.close()}

console.log(`${pass} passed, ${fail} failed`);await browser.close();server.close();process.exit(fail?1:0);
