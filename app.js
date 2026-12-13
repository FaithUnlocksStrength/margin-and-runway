const $ = id => document.getElementById(id);
const money = n => {
  const sym = $('currency')?.value || '$';
  return `${n < 0 ? '-' : ''}${sym}${Math.abs(n).toLocaleString(undefined,{maximumFractionDigits:0})}`;
};
const num = el => { const n = parseFloat(el.value); return Number.isFinite(n) ? n : 0; };

// Product and forecast calculator
const products = [['Product A',12,30,60],['Product B',25,55,25]];
function addProduct(row=['',0,0,0]){
  const tr=document.createElement('tr');
  tr.innerHTML=`<td><input class="name-input" value="${String(row[0]).replace(/"/g,'&quot;')}" placeholder="Name" aria-label="Product name"></td>
    <td><input class="cost" type="number" min="0" step="any" value="${row[1]}" aria-label="Cost per unit"></td>
    <td><input class="price" type="number" min="0" step="any" value="${row[2]}" aria-label="Your price"></td>
    <td><input class="units" type="number" min="0" step="any" value="${row[3]}" aria-label="Units per month"></td>
    <td class="result margin">-</td><td class="result suggested"></td>
    <td><button class="btn remove" aria-label="Remove product">×</button></td>`;
  tr.querySelector('.remove').onclick=()=>{tr.remove();calculate()};
  $('productRows').appendChild(tr);
}
function svgBars(values, labels, width=560, height=220, redBelow=false){
  const w=width,h=height,left=46,bottom=24,top=10;
  const max=Math.max(0,...values), min=Math.min(0,...values), span=(max-min)||1;
  const y=v=>top+(h-top-bottom)*(1-(v-min)/span), barW=(w-left)/values.length;
  let s=`<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">`;
  [min,(min+max)/2,max].forEach(v=>{const yy=y(v);s+=`<line x1="${left}" x2="${w}" y1="${yy}" y2="${yy}" stroke="#dce4ef"/><text x="${left-6}" y="${yy+4}" text-anchor="end" font-size="10" fill="#53647a">${money(v)}</text>`});
  const zero=y(0);
  values.forEach((v,i)=>{const x=left+i*barW+barW*.14,bw=barW*.72,topY=Math.min(y(v),zero),bh=Math.max(Math.abs(y(v)-zero),2);
    s+=`<rect x="${x}" y="${topY}" width="${bw}" height="${bh}" rx="3" fill="${redBelow&&v<0?'#c43d2c':'#1d4ed8'}"><title>${labels[i]}: ${money(v)}</title></rect><text x="${x+bw/2}" y="${h-5}" text-anchor="middle" font-size="10" fill="#53647a">${labels[i]}</text>`});
  return s+'</svg>';
}
function calculate(){
  const target=num($('targetMargin'))/100, fee=num($('salesFee'))/100;
  const items=[];
  $('productRows').querySelectorAll('tr').forEach(tr=>{
    const cost=num(tr.querySelector('.cost')),price=num(tr.querySelector('.price')),units=num(tr.querySelector('.units'));
    const marginEl=tr.querySelector('.margin'), suggested=tr.querySelector('.suggested');
    if(price>0){
      const margin=(price-cost-price*fee)/price;
      marginEl.textContent=(margin*100).toFixed(0)+'%';
      marginEl.className='result margin '+(margin>=target?'good':margin>=0?'warn':'bad');
    }else marginEl.textContent='-';
    const den=1-target-fee;
    if(den>0){
      const sp=cost/den;suggested.innerHTML=money(sp)+(price<sp-.005?` <button class="btn remove use-price" style="color:var(--blue)">Use</button>`:'');
      suggested.querySelector('.use-price')?.addEventListener('click',()=>{tr.querySelector('.price').value=sp.toFixed(2);calculate()});
    }else suggested.textContent='Margin + fees too high';
    items.push({cost,price,units});
  });
  const priceChange=1+num($('priceChange'))/100,salesChange=1+num($('salesChange'))/100,growth=num($('salesGrowth'))/100;
  $('priceChangeValue').textContent=$('priceChange').value+'%';$('salesChangeValue').textContent=$('salesChange').value+'%';$('growthValue').textContent=$('salesGrowth').value+'%';
  const months=+$('months').value,fixed=num($('fixedCosts'));let cash=num($('cashOnHand'));
  const balances=[];let firstNegative=-1,monthRevenue=0,monthProfit=0;
  for(let m=0;m<months;m++){
    const volume=salesChange*Math.pow(1+growth,m);let revenue=0,cost=0;
    items.forEach(i=>{const units=i.units*volume;revenue+=i.price*priceChange*units;cost+=i.cost*units+i.price*priceChange*units*fee});
    const profit=revenue-cost-fixed;if(m===0){monthRevenue=revenue;monthProfit=profit}
    cash+=profit;balances.push(cash);if(cash<0&&firstNegative<0)firstNegative=m;
  }
  const verdict=$('verdict');
  if(firstNegative>=0){verdict.className='verdict no';verdict.textContent=`You would run out of cash in month ${firstNegative+1}. Try raising prices or cutting costs.`}
  else{verdict.className='verdict ok';verdict.textContent=`Your cash lasts the full ${months} months, ending at ${money(balances.at(-1))}.`}
  const margin=monthRevenue>0?(monthProfit+fixed)/monthRevenue*100:0;
  $('forecastStats').innerHTML=stat(monthProfit,monthProfit>=0?'good':'bad','Profit in month 1, after fixed costs')+stat(monthRevenue>0?`${margin.toFixed(0)}%`:'-','', 'Margin before fixed costs')+stat(monthRevenue,'','Sales in month 1')+stat(balances.at(-1),'',`Cash after ${months} months`);
  $('forecastChart').innerHTML=svgBars(balances,balances.map((_,i)=>String(i+1)),Math.max(560,months*48),220,true);
  $('heroChart').innerHTML=svgBars(balances,balances.map((_,i)=>String(i+1)),560,220,true);
  updateTools();
}
function stat(value,cls,label){return `<div class="stat"><b class="${cls}">${typeof value==='string'?value:money(value)}</b><span>${label}</span></div>`}
products.forEach(addProduct);
$('addProduct').onclick=()=>{addProduct();calculate()};
document.querySelectorAll('#calculator input,#calculator select,#cashOnHand,#fixedCosts,#months,#priceChange,#salesChange,#salesGrowth').forEach(el=>el.addEventListener('input',calculate));
$('currency').addEventListener('input',calculate);

// Daily check-in and local tools
const todayKey=(d=new Date())=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
let log={};
try{log=JSON.parse(localStorage.getItem('mr-log')||'{}')||{}}catch{}
let owed=[];try{owed=JSON.parse(localStorage.getItem('mr-owed')||'[]')||[]}catch{}
let goal=+localStorage.getItem('mr-goal')||0,tax=+(localStorage.getItem('mr-tax')??25);
$('salesGoal').value=goal||'';$('taxPct').value=tax;
const net=k=>(log[k]?.s||0)-(log[k]?.e||0);
function saveLocal(){localStorage.setItem('mr-log',JSON.stringify(log));localStorage.setItem('mr-owed',JSON.stringify(owed));localStorage.setItem('mr-goal',goal);localStorage.setItem('mr-tax',tax)}
function renderDaily(){
  const today=todayKey(),keys=Object.keys(log).sort(),month=today.slice(0,7),mkeys=keys.filter(k=>k.startsWith(month));
  const sales=mkeys.reduce((a,k)=>a+(log[k].s||0),0),spend=mkeys.reduce((a,k)=>a+(log[k].e||0),0);
  const cash=num($('cashOnHand'))+keys.reduce((a,k)=>a+net(k),0),last=keys.slice(-7),avg=last.length?last.reduce((a,k)=>a+net(k),0)/last.length:0;
  let streak=0,d=new Date();if(!log[today])d.setDate(d.getDate()-1);while(log[todayKey(d)]){streak++;d.setDate(d.getDate()-1)}
  const scoreBase=log[today]?'  / '+money(net(today)+''):'';
  $('dailyStatus').textContent=log[today]?'Today is logged. You can change it and save again.':'You haven’t logged today yet.';
  $('dailyStats').innerHTML=stat(cash,cash<0?'bad':'','Cash now')+stat(sales-spend,sales-spend<0?'bad':'good','Net this month')+stat(sales,'','Sales this month')+stat(last.length?avg:'-',avg<0?'bad':'','Avg daily net, last 7 days')+stat(streak,'','Logging streak')+stat(sales>spend&&sales>0?'Profitable':'-','', 'This month');
  const values=keys.slice(-14).map(k=>net(k));
  $('dailyChart').innerHTML=values.length?svgBars(values,keys.slice(-14).map(k=>k.slice(8)),Math.max(420,values.length*36),120,true):'<p class="tip">Your last 14 days will chart here once you log your first day.</p>';
  $('dailyLog').innerHTML=keys.slice(-7).reverse().map(k=>`<div class="row"><span>${k}</span><span>Sales ${money(log[k].s||0)} · Spent ${money(log[k].e||0)}</span><button data-del="${k}" aria-label="Delete ${k}">×</button></div>`).join('');
  $('dailyLog').querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{delete log[b.dataset.del];saveLocal();renderDaily();renderHealth();updateTools();});
  renderHealth();
}
$('saveDaily').onclick=()=>{log[todayKey()]={s:num($('dailySales')),e:num($('dailySpend'))};saveLocal();renderDaily();calculate()};
function renderHealth(){
  const keys=Object.keys(log).sort();if(!keys.length){$('health').innerHTML='<div class="health-copy"><b>Your money health score</b><span>Log your first day to see your score and a tip tailored to your numbers.</span></div>'; $('badges').innerHTML='';return}
  const today=todayKey(),month=today.slice(0,7),mkeys=keys.filter(k=>k.startsWith(month)),sales=mkeys.reduce((a,k)=>a+(log[k].s||0),0),spend=mkeys.reduce((a,k)=>a+(log[k].e||0),0);
  let streak=0,d=new Date();if(!log[today])d.setDate(d.getDate()-1);while(log[todayKey(d)]){streak++;d.setDate(d.getDate()-1)}
  const overdue=owed.filter(x=>x.d&&x.d<today).length;
  const margin=sales>0?(sales-spend)/sales:0;
  const score=Math.round(Math.min(30,margin/.3*30)+Math.min(30,30)+Math.min(15,15-overdue*5)+Math.min(15,streak/7*15)+(goal>0?Math.min(10,sales/(goal*(new Date().getDate()/new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate()))*10):5));
  const label=score>=80?'Strong':score>=60?'Healthy':score>=40?'Watch closely':'Needs attention';
  $('health').innerHTML=`<div class="score">${score}</div><div class="health-copy"><b>Money health: ${label}</b><span>${overdue?'Biggest opportunity: send a friendly reminder for overdue payments.':'Everything is on track. Keep logging daily.'}</span></div>`;
  const badges=[['First log',keys.length>=1],['3-day streak',streak>=3],['7-day streak',streak>=7],['Profitable month',sales>spend&&sales>0],['Goal reached',goal>0&&sales>=goal]];
  $('badges').innerHTML=badges.map(b=>`<span class="badge-pill ${b[1]?'on':''}">${b[1]?'✓ ':''}${b[0]}</span>`).join('');
}
function updateTools(){
  const today=todayKey(),month=today.slice(0,7),keys=Object.keys(log).filter(k=>k.startsWith(month));
  const sales=keys.reduce((a,k)=>a+(log[k].s||0),0),spend=keys.reduce((a,k)=>a+(log[k].e||0),0);
  if(goal>0){const pct=Math.min(100,sales/goal*100),dim=new Date(new Date().getFullYear(),new Date().getMonth()+1,0).getDate(),left=dim-new Date().getDate()+1,need=Math.max(0,goal-sales)/left;
    $('goalOutput').innerHTML=`<div class="progress" style="height:10px;background:var(--line);border-radius:6px;overflow:hidden;margin:12px 0 6px"><i style="display:block;height:100%;width:${pct}%;background:var(--blue)"></i></div><p class="tip">${money(sales)} of ${money(goal)} (${pct.toFixed(0)}%). ${sales>=goal?'Goal reached.':'You need about '+money(need)+' a day for the rest of the month.'}</p>`;
  }else $('goalOutput').innerHTML='<p class="tip">Set a goal to see your progress and daily pace.</p>';
  $('taxOutput').textContent=`Set aside about ${money(Math.max(0,sales-spend)*tax/100)} this month at ${tax}%. Rates vary, so ask your accountant.`;
  const inbound=owed.filter(x=>x.t==='in').reduce((a,x)=>a+x.a,0),out=owed.filter(x=>x.t==='out').reduce((a,x)=>a+x.a,0),overdue=owed.filter(x=>x.d&&x.d<today).length;
  $('owedSummary').innerHTML=stat(inbound,'good','Owed to you')+stat(out,'','You owe')+stat(inbound-out,inbound-out<0?'bad':'','Net')+stat(overdue,overdue?'bad':'','Overdue items');
  $('owedList').innerHTML=owed.sort((a,b)=>(a.d||'9').localeCompare(b.d||'9')).map(x=>`<div class="row"><span>${x.n||'Unnamed'}${x.d&&x.d<today?' <b class="bad">Overdue</b>':''}</span><span>${x.t==='in'?'Owes you ':'You owe '}${money(x.a)}${x.d?' · due '+x.d:''}</span><button data-owed="${x.id}">Paid</button></div>`).join('');
  $('owedList').querySelectorAll('[data-owed]').forEach(b=>b.onclick=()=>{owed=owed.filter(x=>String(x.id)!==b.dataset.owed);saveLocal();updateTools();renderHealth()});
}
$('saveDaily').addEventListener('click',()=>{const t=log[todayKey()] ;if(t){$('dailySales').value=t.s;$('dailySpend').value=t.e}});
$('dailySales').value=log[todayKey()]?.s||'';$('dailySpend').value=log[todayKey()]?.e||'';
$('salesGoal').oninput=()=>{goal=num($('salesGoal'));saveLocal();updateTools()};
$('taxPct').oninput=()=>{tax=num($('taxPct'));saveLocal();updateTools()};
$('addOwed').onclick=()=>{const a=num($('owedAmount'));if(!a)return;owed.push({id:Date.now(),n:$('owedName').value.trim(),a,d:$('owedDate').value,t:$('owedType').value});$('owedName').value='';$('owedAmount').value='';$('owedDate').value='';saveLocal();updateTools()};
$('cashOnHand').addEventListener('input',()=>{renderDaily();updateTools();calculate()});

// Billing display
function setBilling(yearly){
  document.querySelectorAll('.plan-price').forEach(e=>e.textContent=yearly?e.dataset.year:e.dataset.month);
  document.querySelectorAll('.plan-unit').forEach(e=>e.textContent=yearly?' / year':' / month');
  document.querySelectorAll('.plan-note').forEach(e=>e.textContent=yearly?e.dataset.year:e.dataset.month);
  $('yearlyPlan').classList.toggle('active',yearly);$('monthlyPlan').classList.toggle('active',!yearly);
}
$('monthlyPlan').onclick=()=>setBilling(false);$('yearlyPlan').onclick=()=>setBilling(true);
document.querySelectorAll('.join').forEach(a=>a.onclick=e=>{e.preventDefault();toast('Membership checkout opens soon.')});
$('getRef').onclick=()=>{const name=($('refName').value.replace(/[^a-z]/gi,'').toUpperCase()||'FRIEND').slice(0,6),code=name+'-'+Math.random().toString(36).slice(2,6).toUpperCase();$('refOutput').textContent=`Your code is ${code}. Referral enrollment opens with memberships.`};

// Chat
function toast(text){const el=$('toast');el.textContent=text;el.style.display='block';setTimeout(()=>el.style.display='none',2600)}
function openChat(open){$('chatWindow').classList.toggle('open',open);$('openChat').setAttribute('aria-expanded',open);if(open)$('chatInput').focus()}
$('openChat').onclick=()=>openChat(!$('chatWindow').classList.contains('open'));$('closeChat').onclick=()=>openChat(false);
function answer(q){
  q=q.toLowerCase();
  if(q.includes('plan')||q.includes('price')||q.includes('member'))return 'Free is $0. Pro is $12 a month, Growth is $16 and Business is $34. Yearly plans give you two months free.';
  if(q.includes('year')||q.includes('save'))return 'Yearly plans include two months free: Pro $120, Growth $160 and Business $340 per year.';
  if(q.includes('private')||q.includes('data')||q.includes('store'))return 'Your numbers stay in your browser and are not sent to a server.';
  if(q.includes('health')||q.includes('score'))return 'The score looks at margin, runway, overdue collections, consistency and goal pace.';
  if(q.includes('refer')||q.includes('code'))return 'Referral codes and membership payouts will open with memberships.';
  return 'I can help with pricing, the daily check-in, membership plans and how the forecast works.';
}
$('chatForm').onsubmit=e=>{e.preventDefault();const input=$('chatInput'),q=input.value.trim();if(!q)return;const messages=$('messages');messages.insertAdjacentHTML('beforeend',`<div class="message user"></div>`);messages.lastElementChild.textContent=q;input.value='';setTimeout(()=>{messages.insertAdjacentHTML('beforeend','<div class="message bot"></div>');messages.lastElementChild.textContent=answer(q);messages.scrollTop=messages.scrollHeight},250)};
$('chips').querySelectorAll('button').forEach(b=>b.onclick=()=>{ $('chatInput').value=b.textContent;$('chatForm').requestSubmit()});

calculate();renderDaily();updateTools();
