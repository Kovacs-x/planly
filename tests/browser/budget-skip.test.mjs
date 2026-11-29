// Skipping a bill for one month: a bill's › offers Skip this month (with Undo), a skipped bill sits in its own Skipped
// list with Unskip and counts nowhere that month (paid of, still to pay, overdue, category totals, Today); Category
// options › Skip all this month skips every bill still to pay in the category (paid ones stay paid) and Undo puts them
// all back; next month a skipped bill carries forward as a normal bill to pay.
// Run: node tests/browser/budget-skip.test.mjs (see tests/browser/README.md).
import {startServer,launchBrowser,makeDb,newPhone,openApp,OWNER} from './harness.mjs';
const server=await startServer();const browser=await launchBrowser();
let pass=0,fail=0;const check=(n,c,d='')=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' — '+d));c?pass++:fail++};
const W=ms=>new Promise(r=>setTimeout(r,ms));
const d=new Date(),pad=n=>String(n).padStart(2,'0'),today=`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`,ym=today.slice(0,7),now=d.toISOString(),firstDay=today.endsWith('-01');
const P='11111111-0000-4000-8000-000000000001',BILLS='a1000000-0000-4000-8000-000000000001',SAVE='a1000000-0000-4000-8000-000000000002',PAY='a1000000-0000-4000-8000-000000000003';
const id=n=>'b1000000-0000-4000-8000-0000000000'+pad(n);
const E=(n,cat,desc,amount,status,date,more={})=>({id:id(n),scope_id:P,category_id:cat,owner_id:OWNER,client_id:'e'+n,kind:cat===PAY?'income':'expense',amount_minor:amount,entry_date:date,description:desc,notes:'',allocation_status:status,due_day:Number(date.slice(8)),recurring_monthly:true,show_on_today:false,today_lead_days:0,debt_id:null,saving_id:null,created_at:now,updated_at:now,deleted_at:null,cloud_version:1,...more});
const db=makeDb();
db.tables.planly_budget_scopes=[{id:P,owner_id:OWNER,scope_type:'personal',household_id:null,name:'Me',currency:'GBP',month_start_day:1,created_at:now,updated_at:now,deleted_at:null,cloud_version:1}];
db.tables.planly_budget_categories=[[BILLS,'expense','Bills'],[SAVE,'expense','Savings'],[PAY,'income','Pay']].map(([cid,kind,name],i)=>({id:cid,scope_id:P,owner_id:OWNER,client_id:'c'+i,kind,name,icon_key:'wallet',color:null,archived:false,sort_order:i,created_at:now,updated_at:now,deleted_at:null,cloud_version:1}));
db.tables.planly_budget_targets=[];
db.tables.planly_budget_entries=[
  E(1,BILLS,'Rent',100000,'planned',today),
  E(2,BILLS,'Phone',2000,'planned',today),
  E(3,BILLS,'Water',3000,'planned',today,{show_on_today:true}),
  E(4,BILLS,'Gym',5000,'paid',ym+'-01'),
  E(5,BILLS,'Old bill',1000,'planned',ym+'-01'),
  E(6,SAVE,'Pot A',20000,'planned',today),
  E(7,SAVE,'Pot B',30000,'planned',today),
  E(8,SAVE,'Pot C',10000,'paid',ym+'-01'),
  E(9,PAY,'Salary',300000,'paid',ym+'-01'),
];
const row=n=>db.tables.planly_budget_entries.find(r=>r.id===id(n));
const {context,errors}=await newPhone(browser,db,OWNER);const page=await openApp(context,errors);
const dialogs=[];page.on('dialog',x=>{dialogs.push(x.message());x.accept()});
const click=sel=>page.evaluate(sel=>{const e=document.querySelector(sel);e?.click();return !!e},sel);
const view=()=>page.evaluate(()=>(document.getElementById('view')?.innerText||'').replace(/\s+/g,' '));
const hero=()=>page.evaluate(()=>{const c=document.querySelector('#view .budgetHero');return c?{paid:c.querySelector('.budgetPaceRow span')?.innerText.trim(),status:c.querySelector('.budgetPaceRow strong, .budgetPaceStatus')?.innerText.trim(),line:c.querySelector('.budgetGlanceLine')?.innerText.trim(),text:c.innerText.replace(/\s+/g,' ')}:null});
const cat=cid=>page.evaluate(cid=>document.querySelector(`[data-cat="${cid}"] small`)?.innerText.trim()||'',cid);
const fold=name=>page.evaluate(name=>{const f=document.querySelector(`details[data-budget-section="${name}"]`);return f?{count:f.querySelector('.budgetMuted')?.textContent.trim(),text:f.textContent.replace(/\s+/g,' ')}:null},name);
const openRow=n=>page.evaluate(i=>{const r=document.querySelector(`details[data-budget-row="${i}"]`);if(r)r.open=true;return !!r},id(n));
const undo=()=>page.evaluate(()=>{const b=document.querySelector('.budgetUndo');return b?b.querySelector('span')?.innerText.trim():null});
const tapUndo=()=>page.evaluate(()=>document.querySelector('.budgetUndo button')?.click());
const todayIds=async()=>{await page.evaluate(()=>window.PlanlyBudget.refreshTodayBills({force:true}));return page.evaluate(()=>window.PlanlyBudget.getTodayBills().map(x=>x.id))};

await click('.nav button[data-section="budget"]');await W(2500);
let h=await hero();
check('before: paid of everything planned this month (£150 of £1,710)',h?.paid==='£150.00 of £1,710.00 paid',JSON.stringify(h));
check('…and Water is on Today',(await todayIds()).includes(id(3)));

// Skip one bill from its ›
await click(`[data-cat="${BILLS}"]`);await W(1200);
await openRow(2);
const rowActions=await page.evaluate(i=>[...document.querySelectorAll(`details[data-budget-row="${i}"] .budgetRowActions button`)].map(b=>b.textContent.trim()),id(2));
check("a bill's › offers Edit · Skip this month · Delete",JSON.stringify(rowActions)==='["Edit","Skip this month","Delete"]',JSON.stringify(rowActions));
const paidActions=await page.evaluate(i=>{const r=document.querySelector(`details[data-budget-row="${i}"]`);return r?[...r.querySelectorAll('.budgetRowActions button')].map(b=>b.textContent.trim()):null},id(4));
check('…a paid bill is not offered Skip',JSON.stringify(paidActions)==='["Edit","Delete"]',JSON.stringify(paidActions));
await click(`[data-budget-skip-entry="${id(2)}"]`);await W(1500);
check('Skip this month saves the bill as skipped',row(2).allocation_status==='skipped'&&row(2).cloud_version===2,JSON.stringify({s:row(2).allocation_status,v:row(2).cloud_version}));
let toPay=await fold('topay'),skipped=await fold('skipped');
check('…it leaves To pay',toPay?.count==='3'&&!/Phone/.test(toPay.text),JSON.stringify(toPay));
check('…and shows under Skipped with Unskip',skipped?.count==='1'&&/Phone/.test(skipped.text)&&!!(await page.evaluate(i=>document.querySelector(`[data-budget-unskip="${i}"]`)?.textContent.trim(),id(2)))?.match(/^Unskip$/),JSON.stringify(skipped));
check('…the Skipped list starts closed',await page.evaluate(()=>document.querySelector('details[data-budget-section="skipped"]')?.open===false));
check('…with an Undo bar',(await undo())==='Skipped this month',await undo());
await tapUndo();await W(1500);
check('Undo puts it back to pay',row(2).allocation_status==='planned'&&!(await fold('skipped')),JSON.stringify({s:row(2).allocation_status}));

// Skip three: Phone, Water (on Today) and the overdue Old bill
for(const n of [2,3,5]){await openRow(n);await click(`[data-budget-skip-entry="${id(n)}"]`);await W(1400)}
check('three bills skipped',[2,3,5].every(n=>row(n).allocation_status==='skipped'),JSON.stringify([2,3,5].map(n=>row(n).allocation_status)));
check('…Skipped lists all three',(await fold('skipped'))?.count==='3',JSON.stringify(await fold('skipped')));
check('…a skipped bill is off Today',!(await todayIds()).includes(id(3)));
await click('[data-act="back"]');await W(1200);
h=await hero();
check('the month total leaves skipped bills out (£150 of £1,650)',h?.paid==='£150.00 of £1,650.00 paid',JSON.stringify(h));
check('…still to pay leaves them out (£1,500)',/£1,500 still to pay/.test(h?.line||''),h?.line);
if(!firstDay)check('…and the skipped overdue bill is not overdue',!/overdue/i.test(h?.text||''),h?.text);
check("the category's line leaves them out and says how many are skipped",(await cat(BILLS))==='£50.00 of £1,050.00 paid · 2 bills · 3 skipped',await cat(BILLS));

// Unskip
await click(`[data-cat="${BILLS}"]`);await W(1200);
await click(`[data-budget-unskip="${id(2)}"]`);await W(1500);
check('Unskip puts the bill back to pay',row(2).allocation_status==='planned'&&/Phone/.test((await fold('topay'))?.text||''),row(2).allocation_status);
check('…with an Undo bar',(await undo())==='Moved to To pay',await undo());
await click('[data-act="back"]');await W(1200);

// Skip all this month
await click(`[data-cat="${SAVE}"]`);await W(1200);
await page.evaluate(()=>{const o=document.querySelector('details.budgetCategoryOptions');if(o)o.open=true});
const opt=await page.evaluate(()=>[...document.querySelectorAll('.budgetCategoryOptions button')].map(b=>b.innerText.trim()));
check('Category options offers Skip all this month',opt.includes('Skip all this month'),JSON.stringify(opt));
await click(`[data-budget-skip-all="${SAVE}"]`);await W(2500);
check('Skip all this month skips every bill still to pay',row(6).allocation_status==='skipped'&&row(7).allocation_status==='skipped',JSON.stringify([row(6).allocation_status,row(7).allocation_status]));
check('…and leaves a paid one paid',row(8).allocation_status==='paid');
check('…To pay is empty and Skipped has both',/Nothing left to pay/.test((await fold('topay'))?.text||'')&&(await fold('skipped'))?.count==='2',JSON.stringify([await fold('topay'),await fold('skipped')]));
check('…with one Undo bar for both',(await undo())==='Skipped 2 bills this month',await undo());
check('…and no Skip all once nothing is left to pay',!(await page.evaluate(()=>!!document.querySelector('[data-budget-skip-all]'))));
await tapUndo();await W(2500);
check('Undo puts them all back to pay',row(6).allocation_status==='planned'&&row(7).allocation_status==='planned',JSON.stringify([row(6).allocation_status,row(7).allocation_status]));
await page.evaluate(()=>{const o=document.querySelector('details.budgetCategoryOptions');if(o)o.open=true});
await click(`[data-budget-skip-all="${SAVE}"]`);await W(2500);
await click('[data-act="back"]');await W(1200);
check("Savings' line: only the paid pot counts",(await cat(SAVE))==='£100.00 of £100.00 paid · 1 bill · 2 skipped',await cat(SAVE));

// Next month: skipped bills carry forward as bills to pay
await click('[data-month-next]');await W(1500);
let v=await view();
check('next month: every repeating item is ready to carry, skipped ones too',/\b9 recurring items ready/.test(v),v.slice(0,220));
await click('[data-month-carry]');await W(3500);
const next=db.tables.planly_budget_entries.filter(r=>r.entry_date>ym+'-31');
const nextOf=desc=>next.find(r=>r.description===desc)?.allocation_status;
check('…they arrive as bills to pay',['Phone','Water','Old bill','Pot A','Pot B'].every(x=>nextOf(x)==='planned'),JSON.stringify(next.map(r=>[r.description,r.allocation_status])));
check('…and nothing is carried as skipped',!next.some(r=>r.allocation_status==='skipped'));
await click('[data-month-prev]');await W(1500);
check('this month keeps its skipped bills',[3,5,6,7].every(n=>row(n).allocation_status==='skipped'));

check('no failed-save messages',dialogs.length===0,JSON.stringify(dialogs));
check('no page errors',errors.length===0,errors.slice(0,3).join(' | '));
console.log(`${pass} passed, ${fail} failed`);await browser.close();server.close();process.exit(fail?1:0);
