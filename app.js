/* ═══════════════════════════════════════════════════════════
   记账本 app.js
   存储：accounting_records / accounting_accounts / accounting_groups
        / accounting_ui / accounting_cats
   ═══════════════════════════════════════════════════════════ */

/* ═══════════ 存储键 ═══════════ */
const KEY='accounting_records';
const KEY_ACC='accounting_accounts';
const KEY_GRP='accounting_groups';
const KEY_UI='accounting_ui';
const KEY_CAT='accounting_cats';
const KEY_BUDGET='accounting_budget';
const KEY_RECUR='accounting_recur';

const ADJ_CAT='余额调整';

/* ═══════════ 默认分类（首次运行写入 localStorage，之后完全由用户改） ═══════════ */
const DEFAULT_CATS={
  expense:[
    {name:'餐饮',icon:'🍚',subs:['早餐','午餐','晚餐','夜宵','外卖','买菜']},
    {name:'交通',icon:'🚕',subs:['公交地铁','打车','加油','停车','保养']},
    {name:'购物',icon:'🛍️',subs:['日用','服饰','数码','美妆']},
    {name:'居住',icon:'🏠',subs:['房租','水电','物业','维修']},
    {name:'娱乐',icon:'🎮',subs:['电影','游戏','聚会','KTV']},
    {name:'医疗',icon:'💊',subs:['门诊','买药','体检']},
    {name:'教育',icon:'📚',subs:['课程','书籍','培训']},
    {name:'人情',icon:'🎁',subs:['送礼','红包','请客']},
    {name:'通讯',icon:'📱',subs:['话费','宽带']},
    {name:'旅行',icon:'✈️',subs:['机票','酒店','门票']},
    {name:'宠物',icon:'🐱',subs:['粮食','医疗','用品']},
    {name:'其他',icon:'📝',subs:[]}
  ],
  income:[
    {name:'工资',icon:'💰',subs:[]},
    {name:'奖金',icon:'🏆',subs:[]},
    {name:'理财',icon:'📈',subs:['利息','分红','基金']},
    {name:'兼职',icon:'💼',subs:[]},
    {name:'报销',icon:'🧾',subs:[]},
    {name:'红包',icon:'🧧',subs:[]},
    {name:'其他',icon:'📝',subs:[]}
  ]
};

/* ═══════════ 默认账户与分组 ═══════════ */
const DEFAULT_GROUPS=[
  {id:'g_cash',name:'现金',sort:1,collapsed:false},
  {id:'g_wallet',name:'钱包',sort:2,collapsed:false},
  {id:'g_debit',name:'储蓄卡/借记卡',sort:3,collapsed:false},
  {id:'g_credit',name:'信用卡',sort:4,collapsed:false}
];
const DEFAULT_ACCOUNTS=[
  {id:'a_cash',name:'现金',groupId:'g_cash',icon:'💵',color:'#5AC8A8',initial:0},
  {id:'a_wechat',name:'微信钱包',groupId:'g_wallet',icon:'💚',color:'#3DBE7A',initial:0},
  {id:'a_alipay',name:'支付宝',groupId:'g_wallet',icon:'🔵',color:'#4A90D9',initial:0},
  {id:'a_cmb_debit',name:'招商银行储蓄卡',groupId:'g_debit',icon:'🏦',color:'#C0392B',initial:0},
  {id:'a_ccb_debit',name:'建设银行储蓄卡',groupId:'g_debit',icon:'🏦',color:'#2E6FD9',initial:0},
  {id:'a_cmb_credit',name:'招商银行信用卡',groupId:'g_credit',icon:'💳',color:'#C0392B',initial:0},
  {id:'a_ccb_credit',name:'建设银行信用卡',groupId:'g_credit',icon:'💳',color:'#2E6FD9',initial:0}
];

/* ═══════════ 状态 ═══════════ */
let records=JSON.parse(localStorage.getItem(KEY)||'[]');
let groups=JSON.parse(localStorage.getItem(KEY_GRP)||'null')||JSON.parse(JSON.stringify(DEFAULT_GROUPS));
let accounts=JSON.parse(localStorage.getItem(KEY_ACC)||'null')||JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS));
let ui=JSON.parse(localStorage.getItem(KEY_UI)||'{}');
let CATS=JSON.parse(localStorage.getItem(KEY_CAT)||'null')||JSON.parse(JSON.stringify(DEFAULT_CATS));
let budget=JSON.parse(localStorage.getItem(KEY_BUDGET)||'null')||{total:0,cats:{}};
let recurs=JSON.parse(localStorage.getItem(KEY_RECUR)||'null')||[];
/* 老数据或手改 localStorage 后结构可能残缺，兜底补齐，
   否则后面的 budget.cats[k] / recurs.length 会直接抛异常把整个页面搞白。 */
(function fixState(){
  if(!budget||typeof budget!=='object') budget={total:0,cats:{}};
  if(typeof budget.total!=='number') budget.total=Number(budget.total)||0;
  if(!budget.cats||typeof budget.cats!=='object'||Array.isArray(budget.cats)) budget.cats={};
  if(!Array.isArray(recurs)) recurs=[];
  recurs=recurs.filter(r=>r&&typeof r==='object');
})();

let type='expense',cat='',sub='',acctId='';
let manageMode=false;
let catTab='expense';
let editingId=null;

/* 旧数据迁移：老记录的 payment 字段映射到 accountId */
(function migrate(){
  let dirty=false;
  const byOldName={'微信':'a_wechat','支付宝':'a_alipay','现金':'a_cash',
    '银行卡':'a_cmb_debit','信用卡':'a_cmb_credit','其他':''};
  records.forEach(r=>{
    if(r.accountId===undefined){
      r.accountId=byOldName[r.payment]||'';
      if(r.payment!==undefined) delete r.payment;
      dirty=true;
    }
    if(r.subCategory===undefined){r.subCategory='';dirty=true}
  });
  if(dirty) persistRecords();
  // 分类结构兜底：老版本或损坏的数据补齐数组
  ['expense','income'].forEach(t=>{
    if(!Array.isArray(CATS[t])||!CATS[t].length) CATS[t]=JSON.parse(JSON.stringify(DEFAULT_CATS[t]));
    CATS[t].forEach(c=>{if(!Array.isArray(c.subs))c.subs=[]});
  });
})();

/* ═══════════ 基础工具 ═══════════ */
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),1800)}
/* 写 localStorage。返回 true 表示真的写进去了。
   容量满 / 隐私模式禁用时会抛异常，必须让用户知道，不能假装保存成功。 */
function safeWrite(key,value){
  try{localStorage.setItem(key,value);return true}
  catch(e){
    const full=(e&&(e.name==='QuotaExceededError'||e.code===22||e.name==='NS_ERROR_DOM_QUOTA_REACHED'));
    toast(full?'存储已满！请先导出备份再清理记录':'保存失败，浏览器拒绝了写入');
    return false;
  }
}
function persistRecords(){const ok=safeWrite(KEY,JSON.stringify(records));invalidateAcctBalCache();return ok}
function persistAccounts(){
  const a=safeWrite(KEY_ACC,JSON.stringify(accounts));
  const b=safeWrite(KEY_GRP,JSON.stringify(groups));
  invalidateAcctBalCache();return a&&b;
}
function persistUI(){try{localStorage.setItem(KEY_UI,JSON.stringify(ui))}catch(e){}}
function persistCats(){return safeWrite(KEY_CAT,JSON.stringify(CATS))}
function persistBudget(){return safeWrite(KEY_BUDGET,JSON.stringify(budget))}
function persistRecur(){return safeWrite(KEY_RECUR,JSON.stringify(recurs))}
function uid(p){return (p||'id')+'_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)}
function money(n){
  const v=Number(n)||0;
  const s=Math.abs(v).toFixed(2);
  const [int,dec]=s.split('.');
  return (v<0?'-':'')+int.replace(/\B(?=(\d{3})+(?!\d))/g,',')+'.'+dec;
}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function today(){return new Date().toLocaleDateString('sv-SE')}
/* 本地时区的日期工具。全部走年月日分量，不经 UTC，
   否则东八区晚上 8 点之后 today() 会退到昨天。 */
function p2(n){return String(n).padStart(2,'0')}
function s2d(s){const a=String(s).split('-').map(Number);return new Date(a[0]||1970,(a[1]||1)-1,a[2]||1)}
function d2s(d){return `${d.getFullYear()}-${p2(d.getMonth()+1)}-${p2(d.getDate())}`}
function daysInMonth(y,m){return new Date(y,m,0).getDate()}
function monthOf(dateStr){return String(dateStr||'').slice(0,7)}

/* ═══════════ 分类访问 ═══════════ */
function catList(t){return CATS[t==='income'?'income':'expense']||[]}
function catByName(t,name){return catList(t).find(c=>c.name===name)||null}
function subsOf(catName){
  for(const t of ['expense','income']){
    const f=catByName(t,catName);
    if(f) return f.subs||[];
  }
  return [];
}
function iconOf(catName){
  if(catName===ADJ_CAT) return '🧮';
  for(const t of ['expense','income']){
    const f=catByName(t,catName);
    if(f) return f.icon||'📝';
  }
  return '📝';
}
/* 分类名被改名/删除后，找一条记录该落到哪个分类 */
function ensureOtherCat(t){
  const found=catByName(t,'其他');
  if(found) return found;
  const made={name:'其他',icon:'📝',subs:[]};
  CATS[t].push(made);
  return made;
}

/* ═══════════ 账户余额（由初始值 + 流水动态计算） ═══════════ */
let _acctBalCache=null,_acctBalDirty=true;
function invalidateAcctBalCache(){_acctBalDirty=true}
function buildAcctBalCache(){
  const m={};
  accounts.forEach(a=>{m[a.id]=Number(a.initial)||0});
  records.forEach(r=>{
    if(r.accountId&&m[r.accountId]!==undefined){
      m[r.accountId]+=(r.type==='income'?1:-1)*Number(r.amount||0);
    }
  });
  _acctBalCache=m;_acctBalDirty=false;
}
function acctBalance(id){
  if(_acctBalDirty) buildAcctBalCache();
  return _acctBalCache[id]||0;
}
function acctById(id){return accounts.find(a=>a.id===id)||null}
function groupById(id){return groups.find(g=>g.id===id)||null}
function sortedGroups(){return groups.slice().sort((a,b)=>(a.sort||0)-(b.sort||0))}

/* ═══════════ 预算 ═══════════ */
/* 预算按「自然月」算，一套设置对每个月都生效（不做逐月历史，
   因为绝大多数人每个月的预算是一样的，逐月反而难维护）。
   余额调整属于纠错，不算消费，一律不计入预算。 */

function monthSpent(m,catName){
  let s=0;
  for(const r of records){
    if(r.type!=='expense'||r.isAdjust) continue;
    if(monthOf(r.date)!==m) continue;
    if(catName&&r.category!==catName) continue;
    s+=Number(r.amount)||0;
  }
  return s;
}
function ymOf(m){const a=String(m||'').split('-').map(Number);return{y:a[0]||0,mo:a[1]||0}}
/* 这个月已经过掉几天：过去整月、当月到今天、未来 0 天 */
function daysElapsed(m){
  const nowStr=today(),curM=monthOf(nowStr);
  const {y,mo}=ymOf(m);
  if(!y||!mo) return 1;
  if(m<curM) return daysInMonth(y,mo);
  if(m>curM) return 0;
  return Number(nowStr.slice(8,10));
}
/* 还剩几天（当月含今天） */
function daysRemain(m){
  const nowStr=today(),curM=monthOf(nowStr);
  const {y,mo}=ymOf(m);
  if(!y||!mo) return 0;
  if(m<curM) return 0;
  if(m>curM) return daysInMonth(y,mo);
  return daysInMonth(y,mo)-Number(nowStr.slice(8,10))+1;
}
function budgetSummary(m){
  const total=Number(budget.total)||0;
  const spent=monthSpent(m);
  const dr=daysRemain(m);
  const remain=total-spent;
  return {
    total,spent,remain,daysRemain:dr,
    has:total>0,
    over:total>0&&spent>total,
    pct:total>0?Math.min(spent/total*100,100):0,
    daily:total>0&&dr>0?(remain>0?remain/dr:0):0
  };
}
/* 当前生效的月份：明细页选了具体月份就跟它走，选「全部」则用本月 */
function activeMonth(){
  const sel=document.getElementById('monthSel');
  const v=sel?sel.value:'';
  return v||monthOf(today());
}

function renderBudgetStrip(){
  const el=document.getElementById('budgetStrip');
  if(!el) return;
  const m=activeMonth();
  const b=budgetSummary(m);
  if(!b.has){el.style.display='none';el.innerHTML='';return}
  el.style.display='block';
  const leftTxt=b.remain>=0?`还剩 ¥${money(b.remain)}`:`已超支 ¥${money(-b.remain)}`;
  el.className='bud-strip'+(b.over?' over':'');
  el.innerHTML=`
    <div class="bs-top">
      <span class="bs-l">${esc(m)} 预算</span>
      <span class="bs-r">¥${money(b.spent)} / ¥${money(b.total)}</span>
    </div>
    <div class="bs-track"><div class="bs-fill" style="width:${b.pct}%"></div></div>
    <div class="bs-foot">
      <span class="bs-left">${leftTxt}</span>
      <span class="bs-day">${b.daysRemain>0?(b.over?`本月还剩 ${b.daysRemain} 天`:`日均可用 ¥${money(b.daily)}`):'本月已结束'}</span>
    </div>`;
}

function openBudgetSheet(){
  document.getElementById('editTitle').textContent='月度预算';
  const cats=catList('expense').filter(c=>c.name!==ADJ_CAT);
  document.getElementById('editBody').innerHTML=`
    <div class="bud-form">
      <div class="bf-lbl">每月支出总预算</div>
      <input class="finput" id="budTotal" type="number" inputmode="decimal"
             placeholder="留空表示不设总预算" value="${budget.total?budget.total:''}">
      <div class="bf-lbl">分类预算<span class="bf-sub">（可选，留空表示不限）</span></div>
      ${cats.map((c,i)=>`
        <div class="bf-row">
          <span class="bf-i">${c.icon||'📝'}</span>
          <span class="bf-n">${esc(c.name)}</span>
          <input class="bf-in" id="budCat${i}" type="number" inputmode="decimal"
                 placeholder="不限" value="${budget.cats[c.name]||''}">
        </div>`).join('')}
      <div class="bf-note">预算每月自动重置。超支的分类会标红提醒。</div>
    </div>
    <div class="edit-bar">
      <button class="no" onclick="clearBudget()">清除预算</button>
      <button class="ok" onclick="saveBudget()">保存</button>
    </div>`;
  openEdit();
}
function saveBudget(){
  const total=Number(document.getElementById('budTotal').value)||0;
  if(total<0){toast('总预算不能是负数');return}
  if(total>99999999){toast('总预算太大了');return}
  const cats=catList('expense').filter(c=>c.name!==ADJ_CAT);
  const next={};
  cats.forEach((c,i)=>{
    const v=Number(document.getElementById('budCat'+i).value)||0;
    if(v>0) next[c.name]=v;
  });
  // 分类预算之和超过总预算时只提示、不拦，有些人就是按分类管、总预算只当参考
  const sum=Object.values(next).reduce((s,v)=>s+v,0);
  budget={total,cats:next};
  persistBudget();closeEdit();
  render();
  if(document.getElementById('p-stats').classList.contains('active')) renderStats();
  toast(sum>total&&total>0?'已保存（分类之和超过总预算）':'已保存 ✓');
}
function clearBudget(){
  if(!budget.total&&!Object.keys(budget.cats).length){closeEdit();toast('本来就没设预算');return}
  budget={total:0,cats:{}};
  persistBudget();closeEdit();render();
  if(document.getElementById('p-stats').classList.contains('active')) renderStats();
  toast('已清除');
}

/* ═══════════ 周期记账 ═══════════ */
/* 设计要点：
   1. 不预先生成未来的记录，只在「打开 App 时」补生成已经到期的那些。
      这样不会平白多出几十条假数据，也不会因时区/闰月错位。
   2. lastRun 记录上次入账到哪一天，补完就更新，天然幂等，重复打开不会重复记。
   3. 每条周期最多一次补 60 条，防止用户设了「每天」半年没开 App 时一次塞上千条。 */
const RECUR_MAX_CATCHUP=60;
const FREQ_LABEL={month:'每月',week:'每周',day:'每天'};

function freqStep(freq){
  if(freq==='day') return 1;
  if(freq==='week') return 7;
  return 0;   // 月按「同一天」推，跨月要单独算
}
/* 从 from 按 freq 推下一期。1 月 31 日的「每月」推到 2 月要落到月末，
   否则会被 JS 的 Date 自动滚到 3 月，越推越偏。 */
function nextDue(from,freq){
  const d=s2d(from);
  if(freq==='day'){d.setDate(d.getDate()+1);return d2s(d)}
  if(freq==='week'){d.setDate(d.getDate()+7);return d2s(d)}
  const y=d.getFullYear(),m=d.getMonth()+1,day=d.getDate();
  const ny=m===12?y+1:y,nm=m===12?1:m+1;
  const dim=daysInMonth(ny,nm||12);
  return `${ny}-${p2(nm)}-${p2(Math.min(day,dim))}`;
}

function runRecurs(){
  const td=today();
  let added=0,full=[];
  recurs.forEach(rc=>{
    if(!rc||rc.active===false) return;
    if(!Number.isFinite(Number(rc.amount))||Number(rc.amount)<=0) return;
    // 没跑过的，从今天开始计，不补历史（首次添加时不应该平白多出一堆旧账）
    if(!rc.lastRun){rc.lastRun=td;return}
    let due=nextDue(rc.lastRun,rc.freq||'month');
    let n=0;
    while(due<=td&&n<RECUR_MAX_CATCHUP){
      records.push({
        id:uid('r'),type:rc.type||'expense',amount:Math.round(Number(rc.amount)*100)/100,
        category:rc.category||'其他',subCategory:rc.subCategory||'',
        accountId:rc.accountId||'',date:due,note:rc.note||'',
        recurId:rc.id
      });
      added++;n++;
      rc.lastRun=due;
      due=nextDue(due,rc.freq||'month');
    }
    if(n>=RECUR_MAX_CATCHUP) full.push(rc.name||'周期账单');
  });
  if(added){
    persistRecords();persistRecur();
    setTimeout(()=>toast(`已自动记 ${added} 笔周期账单`),300);
  }else if(full.length){
    setTimeout(()=>toast(`${full[0]} 到期太多，只补了最近 ${RECUR_MAX_CATCHUP} 笔`),300);
  }
  return added;
}

function openRecurList(){
  document.getElementById('editTitle').textContent='周期记账';
  const rows=recurs.length?recurs.map((rc,i)=>{
    const step=FREQ_LABEL[rc.freq||'month']||'每月';
    const acc=acctById(rc.accountId);
    const pause=rc.active===false;
    return `<div class="rc-row">
      <div class="rc-i" style="opacity:${pause?.4:1}">${iconOf(rc.category)}</div>
      <div class="rc-n">
        <div class="t">${esc(rc.name||rc.category||'周期账单')}
          ${pause?'<span class="rc-pause">已暂停</span>':''}</div>
        <div class="s">${step} · ${esc(rc.category||'其他')}${acc?' · '+esc(acc.name):''}</div>
      </div>
      <div class="rc-a">¥${money(rc.amount)}</div>
      <div class="rc-btns">
        <div class="rc-b" onclick="openRecurForm('${rc.id}')">改</div>
        <div class="rc-b" onclick="toggleRecur('${rc.id}')">${pause?'启':'停'}</div>
        <div class="rc-b danger" onclick="deleteRecur('${rc.id}')">删</div>
      </div>
    </div>`;
  }).join(''):'<div class="empty" style="padding:28px 0">还没有周期账单。房租、话费、订阅这类固定开支加进来，到期自动记。</div>';
  document.getElementById('editBody').innerHTML=`
    <div class="rc-list">${rows}</div>
    <div class="rc-note">只在打开 App 时补记到期的账单，不会凭空生成未来记录。同一笔不会重复入账。</div>
    <div class="edit-bar">
      <button class="no" onclick="closeEdit()">关闭</button>
      <button class="ok" onclick="openRecurForm('')">＋ 新增</button>
    </div>`;
  openEdit();
}

function openRecurForm(id){
  const rc=id?recurs.find(x=>x.id===id):null;
  const cur=rc||{type:'expense',freq:'month',category:catList('expense')[0]?.name||'其他'};
  document.getElementById('editTitle').textContent=rc?'编辑周期账单':'新增周期账单';
  const catOpts=catList(cur.type||'expense').map(c=>`<option value="${esc(c.name)}"${c.name===cur.category?' selected':''}>${c.icon||'📝'} ${esc(c.name)}</option>`).join('');
  const accOpts='<option value="">不使用账户</option>'+accounts.map(a=>`<option value="${a.id}"${a.id===cur.accountId?' selected':''}>${esc(a.name)}</option>`).join('');
  document.getElementById('editBody').innerHTML=`
    <div style="padding:16px">
      <input class="finput" id="rcName" maxlength="20" value="${cur.name?esc(cur.name):''}" placeholder="名称，如：房租、话费">
      <div class="rf-lbl">金额</div>
      <input class="finput" id="rcAmount" type="number" inputmode="decimal" value="${cur.amount||''}" placeholder="每期金额">
      <div class="rf-lbl">收支类型</div>
      <select class="finput" id="rcType" onchange="onRecurTypeChange()">
        <option value="expense"${(cur.type||'expense')==='expense'?' selected':''}>支出</option>
        <option value="income"${cur.type==='income'?' selected':''}>收入</option>
      </select>
      <div class="rf-lbl">分类</div>
      <select class="finput" id="rcCat">${catOpts}</select>
      <div class="rf-lbl">账户</div>
      <select class="finput" id="rcAcct">${accOpts}</select>
      <div class="rf-lbl">重复</div>
      <select class="finput" id="rcFreq">
        <option value="month"${(cur.freq||'month')==='month'?' selected':''}>每月</option>
        <option value="week"${cur.freq==='week'?' selected':''}>每周</option>
        <option value="day"${cur.freq==='day'?' selected':''}>每天</option>
      </select>
      <div class="rf-lbl">备注</div>
      <input class="finput" id="rcNote" maxlength="40" value="${cur.note?esc(cur.note):''}" placeholder="可选">
    </div>
    <div class="edit-bar">
      <button class="no" onclick="openRecurList()">返回</button>
      <button class="ok" onclick="saveRecur('${id||''}')">保存</button>
    </div>`;
  openEdit();
}
function onRecurTypeChange(){
  const t=document.getElementById('rcType').value;
  const sel=document.getElementById('rcCat');
  sel.innerHTML=catList(t).map(c=>`<option value="${esc(c.name)}">${c.icon||'📝'} ${esc(c.name)}</option>`).join('');
}
function saveRecur(id){
  const name=document.getElementById('rcName').value.trim();
  const amount=Number(document.getElementById('rcAmount').value);
  if(!name){toast('给这条周期账单起个名字');return}
  if(name.length>20){toast('名称最多 20 个字');return}
  if(!Number.isFinite(amount)||amount<=0){toast('请输入有效金额');return}
  if(amount>99999999){toast('金额太大了');return}
  const data={
    name,amount:Math.round(amount*100)/100,
    type:document.getElementById('rcType').value,
    category:document.getElementById('rcCat').value,
    accountId:document.getElementById('rcAcct').value,
    freq:document.getElementById('rcFreq').value,
    note:document.getElementById('rcNote').value.trim()
  };
  if(id){
    const rc=recurs.find(x=>x.id===id);
    if(rc) Object.assign(rc,data);
  }else{
    recurs.push(Object.assign({id:uid('rc'),active:true,lastRun:today()},data));
  }
  persistRecur();
  toast('已保存 ✓');
  openRecurList();
}
function toggleRecur(id){
  const rc=recurs.find(x=>x.id===id);if(!rc)return;
  rc.active=rc.active===false;
  // 从暂停恢复时把 lastRun 重新对到今天，免得把暂停期间的一股脑补进来
  if(rc.active) rc.lastRun=today();
  persistRecur();openRecurList();
}
function deleteRecur(id){
  const rc=recurs.find(x=>x.id===id);if(!rc)return;
  if(!confirm(`删除周期账单「${rc.name||rc.category}」？已记下的账不会删。`))return;
  recurs=recurs.filter(x=>x.id!==id);
  persistRecur();openRecurList();
}

/* ═══════════ 信用卡 ═══════════ */
/* 信用卡不引入第二套账：欠款就是负余额。
   额度、账单日、还款日只是附加属性，用于算「已用/可用」和还款倒计时。
   初始值在界面上填的是「初始已用额度」（正数），存进去时取负，
   这样净资产 = 各账户余额之和 依然成立，不用特判。 */

function isCredit(a){return a&&a.kind==='credit'}
/* 已用额度：欠多少。余额为正（多还了）时算 0，不出现负的已用。 */
function cardUsed(a){
  const bal=acctBalance(a.id);
  return bal<0?-bal:0;
}
function cardAvail(a){
  const lim=Number(a.limit)||0;
  if(!lim) return null;
  return lim-cardUsed(a);
}

/* 最近一次已过的账单日（含今天） */
function lastStatementDate(day){
  const td=today(),d=s2d(td);
  const y=d.getFullYear(),m=d.getMonth(),cur=d.getDate();
  const dim=daysInMonth(y,m+1),t=Math.min(day,dim);
  if(cur>=t) return d2s(new Date(y,m,t));
  const py=m===0?y-1:y, pm=m===0?11:m-1;
  const dim2=daysInMonth(py,pm+1);
  return d2s(new Date(py,pm,Math.min(day,dim2)));
}
/* 距离下一个还款日还有几天（含今天为 0） */
function daysToDue(day){
  const td=today(),d=s2d(td);
  const y=d.getFullYear(),m=d.getMonth(),cur=d.getDate();
  const dim=daysInMonth(y,m+1),t=Math.min(day,dim);
  let target;
  if(cur<=t) target=new Date(y,m,t);
  else{
    const nm=m+1, ny=nm>11?y+1:y, nmn=nm%12;
    const dim2=daysInMonth(ny,nmn+1);
    target=new Date(ny,nmn,Math.min(day,dim2));
  }
  return Math.round((target-s2d(td))/86400000);
}
/* 本账单周期内该卡的消费：上个账单日之后 → 今天 */
function cardCycleSpent(a){
  if(!a.statementDay) return null;
  const since=lastStatementDate(a.statementDay);
  let s=0;
  for(const r of records){
    if(r.accountId!==a.id||r.type!=='expense'||r.isAdjust) continue;
    if(r.date>since) s+=Number(r.amount)||0;
  }
  return s;
}
function dayWord(n){
  if(n===0) return '今天到期';
  if(n===1) return '明天到期';
  return `${n} 天后到期`;
}
/* 账户行里信用卡那两行小字 */
function cardMetaHtml(a){
  const used=cardUsed(a),lim=Number(a.limit)||0;
  const parts=[];
  if(lim>0){
    const pct=Math.min(used/lim*100,100);
    parts.push(`<div class="cc-bar"><div class="cc-fill" style="width:${pct}%;background:${pct>=90?'var(--red)':'var(--blue)'}"></div></div>
      <div class="cc-txt">已用 ¥${money(used)} / ¥${money(lim)}　可用 ¥${money(lim-used)}</div>`);
  }else{
    parts.push(`<div class="cc-txt">已用 ¥${money(used)}（未设额度）</div>`);
  }
  const bits=[];
  if(a.statementDay) bits.push(`账单日 ${a.statementDay} 日`);
  if(a.dueDay){
    const n=daysToDue(a.dueDay);
    bits.push(`还款日 ${a.dueDay} 日<span class="cc-due${n<=3?' soon':''}">（${dayWord(n)}）</span>`);
  }
  if(bits.length) parts.push(`<div class="cc-txt">${bits.join(' · ')}</div>`);
  return parts.join('');
}

/* ═══════════ 页面切换 ═══════════ */
function go(p){
  document.querySelectorAll('.page').forEach(e=>e.classList.remove('active'));
  const page=document.getElementById('p-'+p);
  if(page) page.classList.add('active');
  document.querySelectorAll('.nav button').forEach(b=>b.classList.remove('on'));
  const btn=document.getElementById('n-'+p);
  if(btn) btn.classList.add('on');
  if(p==='stats') renderStats();
  if(p==='home') renderBudgetStrip();
  if(p==='acct') renderAcctPage();
  if(p==='cats') renderCatManager();
  if(p==='more') document.getElementById('totalCount').textContent=records.length;
  window.scrollTo(0,0);
}

/* ═══════════ 记一笔：类型切换 ═══════════ */
function setType(t){
  type=t;cat='';sub='';
  document.getElementById('tExp').className=t==='expense'?'on exp':'';
  document.getElementById('tInc').className=t==='income'?'on inc':'';
  renderCats();
}

/* ═══════════ 分类网格 + 二级 ═══════════ */
function renderCats(){
  const g=document.getElementById('catGrid');g.innerHTML='';
  const list=catList(type);
  if(!list.length){g.innerHTML='<div class="empty" style="grid-column:1/-1;padding:16px 0">还没有分类，去「更多 → 分类管理」加一个</div>';return}
  if(!cat||!catByName(type,cat)) cat=list[0].name;
  list.forEach(c=>{
    const d=document.createElement('div');
    const hasSub=(c.subs||[]).length>0;
    d.className='cat'+(c.name===cat?' on':'')+(hasSub?' has-sub':'');
    d.innerHTML=`<div class="ci">${c.icon||'📝'}</div>${esc(c.name)}${hasSub?'<span class="dot"></span>':''}`;
    d.onclick=()=>{
      if(cat===c.name && hasSub){ sub=''; }
      cat=c.name; if(!hasSub) sub='';
      renderCats();
    };
    g.appendChild(d);
  });
  renderSubs();
}

function renderSubs(){
  const wrap=document.getElementById('subWrap');
  const box=document.getElementById('subs');
  const subs=subsOf(cat);
  if(!subs.length){wrap.classList.remove('show');box.innerHTML='';return}
  wrap.classList.add('show');
  box.innerHTML='';
  subs.forEach(s=>{
    const b=document.createElement('div');
    b.className='sub'+(s===sub?' on':'');
    b.textContent=s;
    b.onclick=()=>{sub=(sub===s?'':s);renderSubs()};
    box.appendChild(b);
  });
  if(sub){
    const c=document.createElement('div');
    c.className='sub clear';c.textContent='不选';
    c.onclick=()=>{sub='';renderSubs()};
    box.appendChild(c);
  }
}

/* ═══════════ 金额：表达式求值 ═══════════ */
/* 手写递归下降，避免 eval。支持 + − × ÷ 与括号外的负数由运算产生。 */
function tokenizeAmt(s){
  const out=[];let i=0;
  while(i<s.length){
    const ch=s[i];
    if('0123456789.'.includes(ch)){
      let num='';
      while(i<s.length&&'0123456789.'.includes(s[i])){num+=s[i];i++}
      const v=Number(num);
      if(!Number.isFinite(v)) return null;
      out.push(v);
    }else if('+-*/'.includes(ch)){out.push(ch);i++}
    else return null;   // 出现过未知字符
  }
  return out;
}
function evalAmt(expr){
  const raw=expr.replace(/×/g,'*').replace(/÷/g,'/').replace(/−/g,'-');
  const tk=tokenizeAmt(raw);
  if(!tk||!tk.length) return null;
  // 递归下降：expr := term (('+'|'-') term)* ; term := num (('*'|'/') num)*
  let p=0;
  function num(){
    if(typeof tk[p]==='number'){const v=tk[p];p++;return v}
    return null;
  }
  function term(){
    let v=num();
    if(v===null) return null;
    while(tk[p]==='*'||tk[p]==='/'){
      const op=tk[p++];const r=num();
      if(r===null) return null;
      if(op==='*') v=v*r; else { if(r===0) return null; v=v/r; }
    }
    return v;
  }
  let acc=term();
  if(acc===null) return null;
  while(tk[p]==='+'||tk[p]==='-'){
    const op=tk[p++];const r=term();
    if(r===null) return null;
    acc = op==='+' ? acc+r : acc-r;
  }
  if(p!==tk.length) return null;
  return acc;
}
function fmtAmt(n){
  if(n===null||!Number.isFinite(n)) return '0';
  const r=Math.round(n*100)/100;
  return (r===Math.floor(r)?String(r):r.toFixed(2));
}

let amtBuf='';
function kbPress(k){
  if(k==='back'){ amtBuf=amtBuf.slice(0,-1); }
  else if(k==='='){
    const v=evalAmt(amtBuf);
    if(v!==null&&Number.isFinite(v)) amtBuf=fmtAmt(v);
    else toast('算式不完整');
  }
  else if('×÷+−'.includes(k)){
    if(!amtBuf) return;                                  // 不能以运算符开头
    if('×÷+−'.includes(amtBuf.slice(-1))) amtBuf=amtBuf.slice(0,-1)+k;  // 连按运算符就替换
    else amtBuf+=k;
  }
  else if(k==='.'){
    const seg=amtBuf.split(/[×÷+−]/).pop();
    if(seg.includes('.')) return;
    if(!seg) amtBuf+='0.';
    else amtBuf+='.';
  }
  else if(k==='00'){
    const seg=amtBuf.split(/[×÷+−]/).pop();
    if(!seg) amtBuf+='0';           // 开头按 00 只出一个 0
    else if(seg==='0') return;        // 已经有单独的 0，再按 00 不加
    else amtBuf+='00';
  }
  else{ // 数字
    const seg=amtBuf.split(/[×÷+−]/).pop();
    if(seg==='0') amtBuf=amtBuf.slice(0,-1)+k;   // 0 后面接数字就替掉那个 0
    else if(amtBuf.length>=14) return;            // 长度上限
    else amtBuf+=k;
  }
  paintAmt();
}
function paintAmt(){
  const main=document.getElementById('amtMain');
  const exprEl=document.getElementById('amtExpr');
  const numEl=document.getElementById('amtNum');
  const v=evalAmt(amtBuf);
  const hasOp=/[×÷+−]/.test(amtBuf);
  // 上行：只有在输入了算式时才显示原始表达式
  exprEl.textContent = hasOp ? amtBuf : '';
  if(amtBuf && v!==null) numEl.textContent = fmtAmt(v);
  else numEl.textContent = amtBuf || '0';
  main.className='amt-main'+(amtBuf?'':' void')+(v!==null&&v<0?' neg':'');
}
function loadAmt(v){
  amtBuf = (v===0||v===undefined||v===null||v==='')?'':fmtAmt(Number(v)||0);
  paintAmt();
}

/* ═══════════ 记账弹层 ═══════════ */
function openSheet(){
  editingId=null;
  document.getElementById('sheetTitle').textContent='记一笔';
  loadAmt('');
  document.getElementById('fNote').value='';
  document.getElementById('fDate').value=today();
  acctId=ui.lastAccountId||'';
  updateAcctLabel();
  setType('expense');
  document.getElementById('mask').classList.add('show');
  document.getElementById('sheet').classList.add('show');
}
function closeSheet(){
  document.getElementById('mask').classList.remove('show');
  document.getElementById('sheet').classList.remove('show');
}
function updateAcctLabel(){
  const a=acctById(acctId);
  document.getElementById('fAcctName').textContent=a?a.name:'不使用账户';
  document.getElementById('fAcctName').style.color=a?'#333':'#9aa0aa';
}

function save(again){
  const amount=evalAmt(amtBuf);
  if(amount===null||!Number.isFinite(amount)||amount<=0||amount>99999999){toast('请输入有效金额');return}
  let date=document.getElementById('fDate').value;
  if(!date){
    // 日期被清空时补今天，别让记录变成永远查不到的空日期
    date=today();
    document.getElementById('fDate').value=date;
    toast('已补为今天');
  }
  const list=catList(type);
  const rec={
    id:uid('r'),
    type,amount:Math.round(amount*100)/100,
    category:cat||(list[0]?list[0].name:'其他'),
    subCategory:sub||'',
    accountId:acctId||'',
    date,
    note:document.getElementById('fNote').value
  };
  const nextRecords=records.slice();
  if(editingId){
    const i=nextRecords.findIndex(r=>r.id===editingId);
    if(i<0){toast('这条记录已不存在，请刷新后重试');return}
    nextRecords[i]=Object.assign({},nextRecords[i],rec,{id:editingId});
  }else{
    nextRecords.push(rec);
  }
  // 先确认写入成功，再更新内存状态或提示保存成功。
  if(!safeWrite(KEY,JSON.stringify(nextRecords))) return;
  records=nextRecords;
  invalidateAcctBalCache();
  if(editingId){
    editingId=null;
    document.getElementById('sheetTitle').textContent='记一笔';
  }
  if(acctId){ui.lastAccountId=acctId;persistUI()}
  if(again){
    // 再记一笔：保留分类和账户，只清金额和备注
    loadAmt('');
    document.getElementById('fNote').value='';
    document.getElementById('fDate').value=today();
    toast('已保存，继续记 ✓');
    render();
  }else{
    closeSheet();toast('已保存 ✓');render();
  }
}

/* 编辑已有记录 */
function editRecord(id){
  const r=records.find(x=>x.id===id);if(!r)return;
  editingId=id;
  type=r.type;cat=r.category;sub=r.subCategory||'';acctId=r.accountId||'';
  document.getElementById('tExp').className=type==='expense'?'on exp':'';
  document.getElementById('tInc').className=type==='income'?'on inc':'';
  loadAmt(r.amount);
  document.getElementById('fDate').value=r.date;
  document.getElementById('fNote').value=r.note||'';
  updateAcctLabel();renderCats();
  document.getElementById('sheetTitle').textContent='编辑记录';
  document.getElementById('mask').classList.add('show');
  document.getElementById('sheet').classList.add('show');
}

/* ═══════════ 账户选择器 ═══════════ */
function openAcctPicker(){
  const body=document.getElementById('acctPickBody');
  let html=`<div class="pick-item" onclick="pickAcct('')"><div class="pn"><div class="t pick-none">不使用账户</div></div>${acctId===''?'<span class="cur">✓</span>':''}</div>`;
  sortedGroups().forEach(g=>{
    const listA=accounts.filter(a=>a.groupId===g.id);
    if(!listA.length) return;
    html+=`<div class="pick-sec">${esc(g.name)}</div>`;
    listA.forEach(a=>{
      const bal=acctBalance(a.id);
      html+=`<div class="pick-item" onclick="pickAcct('${a.id}')">
        <div class="pi" style="background:${a.color||'#4A90D9'}">${a.icon||'💳'}</div>
        <div class="pn"><div class="t">${esc(a.name)}</div><div class="s">余额 ¥${money(bal)}</div></div>
        ${acctId===a.id?'<span class="cur">✓</span>':''}
      </div>`;
    });
  });
  body.innerHTML=html;
  document.getElementById('mask').classList.add('show');
  document.getElementById('acctSheet').classList.add('show');
}
function closeAcctPicker(){
  document.getElementById('acctSheet').classList.remove('show');
  document.getElementById('mask').classList.remove('show');
}
function pickAcct(id){acctId=id;updateAcctLabel();closeAcctPicker()}

/* ═══════════ 明细渲染 ═══════════ */
function filtered(){
  const m=document.getElementById('monthSel').value;
  const kw=document.getElementById('kw').value.trim();
  let list=records;
  if(m)list=list.filter(r=>(r.date||'').startsWith(m));
  if(kw)list=list.filter(r=>{
    const hay=[r.note,r.category,r.subCategory,String(r.amount)].filter(Boolean).join(' ');
    return hay.includes(kw);
  });
  return list;
}
function render(){
  const list=filtered();
  const inc=list.filter(r=>r.type==='income').reduce((s,r)=>s+(Number(r.amount)||0),0);
  const exp=list.filter(r=>r.type==='expense').reduce((s,r)=>s+(Number(r.amount)||0),0);
  document.getElementById('balance').textContent='¥'+(inc-exp).toFixed(2);
  document.getElementById('sumIn').textContent='¥'+inc.toFixed(0);
  document.getElementById('sumOut').textContent='¥'+exp.toFixed(0);

  const months=[...new Set(records.map(r=>(r.date||'').slice(0,7)).filter(Boolean))].sort().reverse();
  const sel=document.getElementById('monthSel');const cur=sel.value;
  sel.innerHTML='<option value="">全部</option>'+months.map(m=>`<option value="${m}">${m}</option>`).join('');
  sel.value=months.includes(cur)?cur:'';

  renderBudgetStrip();
  const box=document.getElementById('list');
  if(!list.length){box.innerHTML='<div class="empty">暂无记录，点底部 ＋ 记一笔</div>';return}
  const byDate={};list.forEach(r=>{(byDate[r.date]=byDate[r.date]||[]).push(r)});
  box.innerHTML=Object.keys(byDate).sort().reverse().map(d=>{
    const arr=byDate[d];
    const din=arr.filter(r=>r.type==='income').reduce((s,r)=>s+(Number(r.amount)||0),0);
    const dout=arr.filter(r=>r.type==='expense').reduce((s,r)=>s+(Number(r.amount)||0),0);
    return `<div class="card"><div class="day-head"><span>${esc(d)}</span><span>收 ${din.toFixed(0)} · 支 ${dout.toFixed(0)}</span></div>`+
      arr.map(r=>{
        const a=acctById(r.accountId);
        const catLabel=r.subCategory?`${r.category} / ${r.subCategory}`:r.category;
        const meta=[a?a.name:'',r.note].filter(Boolean).join(' · ');
        const isAdj=(r.category===ADJ_CAT);
        return `<div class="rec" data-id="${r.id}" ontouchstart="ts(event,this)" ontouchend="te(event,this)" onmousedown="ts(event,this)" onmouseup="te(event,this)" onclick="onRecTap(event,'${r.id}')">
        <div class="ico">${iconOf(r.category)}</div>
        <div class="mid"><div class="t">${esc(catLabel)}</div><div class="s">${esc(meta||'—')}</div></div>
        <div class="amt ${isAdj?'adj':(r.type==='expense'?'e':'i')}">${r.type==='expense'?'-':'+'}${money(r.amount)}</div>
        <div class="del" onclick="event.stopPropagation();del('${r.id}')">删除</div>
      </div>`}).join('')+'</div>';
  }).join('');
}
let tx=0,ty=0,swipedEl=null,justSwiped=false;
function ts(e,el){
  tx=e.touches?e.touches[0].clientX:e.clientX;
  ty=e.touches?e.touches[0].clientY:(e.clientY||0);
  justSwiped=false;
}
function te(e,el){
  const x=e.changedTouches?e.changedTouches[0].clientX:e.clientX;
  const y2=e.changedTouches?e.changedTouches[0].clientY:(e.clientY||0);
  const dx=tx-x, dy=Math.abs(ty-y2);
  if(dy>Math.abs(dx)) return; // 竖滑不处理
  if(dx>45){
    if(swipedEl&&swipedEl!==el) swipedEl.classList.remove('swiped');
    el.classList.add('swiped'); swipedEl=el; justSwiped=true;
  }else if(dx<-30){
    el.classList.remove('swiped'); if(swipedEl===el) swipedEl=null;
  }
}
function closeSwipe(){
  if(swipedEl){swipedEl.classList.remove('swiped');swipedEl=null}
}
function onRecTap(e,id){
  if(justSwiped){justSwiped=false;return}
  if(e.target.closest('.del'))return;
  if(swipedEl){closeSwipe();return}
  editRecord(id);
}
function del(id){
  if(!confirm('删除这条记录？'))return;
  closeSwipe();
  records=records.filter(r=>r.id!==id);persistRecords();toast('已删除');render();
  if(document.getElementById('p-acct').classList.contains('active')) renderAcctPage();
}
document.addEventListener('click',e=>{
  if(swipedEl && !e.target.closest('.rec')) closeSwipe();
},true);

/* ═══════════ 统计 ═══════════ */
function renderStats(){
  renderBudgetStats();
  renderCcStats();
  const monthly={},cats={};
  records.forEach(r=>{
    const m=(r.date||'').slice(0,7);
    if(!monthly[m])monthly[m]={income:0,expense:0};
    monthly[m][r.type==='income'?'income':'expense']+=Number(r.amount)||0;
    if(r.type==='expense')cats[r.category]=(cats[r.category]||0)+(Number(r.amount)||0);
  });
  const max=Math.max(1,...Object.values(monthly).map(d=>Math.max(d.income,d.expense)));
  document.getElementById('monthlyStats').innerHTML=Object.keys(monthly).length
    ? Object.keys(monthly).sort().reverse().map(m=>{const d=monthly[m];return `<div class="stat-month"><div class="m">${m}</div>
       <div class="row"><span style="color:var(--green)">收入</span><b>¥${d.income.toFixed(2)}</b></div>
       <div class="bar-item" style="padding:6px 0"><div class="track"><div class="fill" style="background:var(--green);width:${d.income/max*100}%"></div></div></div>
       <div class="row"><span style="color:var(--red)">支出</span><b>¥${d.expense.toFixed(2)}</b></div>
       <div class="bar-item" style="padding:6px 0"><div class="track"><div class="fill" style="background:var(--red);width:${d.expense/max*100}%"></div></div></div>
      </div>`}).join('')
    : '<div class="empty">暂无数据</div>';
  const total=Object.values(cats).reduce((s,v)=>s+v,0)||1;
  document.getElementById('catStats').innerHTML=Object.keys(cats).length
    ? Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>
      `<div class="bar-item"><div class="l"><span>${iconOf(k)} ${esc(k)}</span><span>¥${v.toFixed(2)} · ${(v/total*100).toFixed(1)}%</span></div>
       <div class="track"><div class="fill" style="width:${v/total*100}%"></div></div></div>`).join('')
    : '<div class="empty">暂无数据</div>';
}
/* ═══════════ 统计页：预算执行 ═══════════ */
function renderBudgetStats(){
  const el=document.getElementById('budgetStats');
  if(!el) return;
  const m=activeMonth();
  const b=budgetSummary(m);
  const rows=[];
  if(b.has){
    rows.push(`<div class="bexec${b.over?' over':''}">
      <div class="be-top"><span>总预算</span><span>¥${money(b.spent)} / ¥${money(b.total)}</span></div>
      <div class="bs-track"><div class="bs-fill" style="width:${b.pct}%"></div></div>
      <div class="be-foot">
        <span>${b.over?`超支 ¥${money(-b.remain)}`:`还剩 ¥${money(b.remain)}`}</span>
        <span>${b.daysRemain>0?(b.over?`本月还剩 ${b.daysRemain} 天`:`还剩 ${b.daysRemain} 天 · 日均 ¥${money(b.daily)}`):'本月已结束'}</span>
      </div>
    </div>`);
  }
  // 分类预算
  const cats=Object.keys(budget.cats);
  if(cats.length){
    const list=cats.map(name=>{
      const cap=Number(budget.cats[name])||0;
      const used=monthSpent(m,name);
      return {name,cap,used};
    }).filter(x=>x.cap>0).sort((a,b2)=>(b2.used/b2.cap)-(a.used/a.cap));
    rows.push('<div class="be-cats">'+list.map(x=>{
      const pct=Math.min(x.used/x.cap*100,100),over=x.used>x.cap;
      return `<div class="bar-item">
        <div class="l"><span>${iconOf(x.name)} ${esc(x.name)}</span>
          <span style="color:${over?'var(--red)':'inherit'}">¥${money(x.used)} / ¥${money(x.cap)}</span></div>
        <div class="track"><div class="fill" style="width:${pct}%;background:${over?'var(--red)':'var(--blue)'}"></div></div>
      </div>`;
    }).join('')+'</div>');
  }
  if(!rows.length){
    el.innerHTML='<div class="empty">还没设预算<button class="btn ghost" onclick="openBudgetSheet()">去设置</button></div>';
    return;
  }
  el.innerHTML=rows.join('');
}

/* ═══════════ 统计页：信用卡 ═══════════ */
function renderCcStats(){
  const card=document.getElementById('ccStatCard');
  const el=document.getElementById('ccStats');
  if(!card||!el) return;
  const cards=accounts.filter(a=>isCredit(a)&&acctBalance(a.id)<0);
  if(!cards.length){card.style.display='none';return}
  card.style.display='block';
  el.innerHTML=cards.map(a=>{
    const used=cardUsed(a),lim=Number(a.limit)||0;
    const cycle=cardCycleSpent(a);
    const n=a.dueDay?daysToDue(a.dueDay):null;
    const bits=[];
    bits.push(`<div class="row"><span>${esc(a.name)}</span><b>待还 ¥${money(used)}</b></div>`);
    if(lim>0) bits.push(`<div class="bar-item" style="padding:6px 0"><div class="track"><div class="fill" style="width:${Math.min(used/lim*100,100)}%;background:${used/lim>=0.9?'var(--red)':'var(--blue)'}"></div></div></div><div class="row" style="font-size:11px;color:var(--muted)"><span>额度 ¥${money(lim)}</span><span>可用 ¥${money(lim-used)}</span></div>`);
    if(cycle!==null) bits.push(`<div class="row" style="font-size:12px;color:var(--muted)"><span>本周期消费</span><span>¥${money(cycle)}</span></div>`);
    if(n!==null) bits.push(`<div class="row" style="font-size:12px;color:${n<=3?'var(--red)':'var(--muted)'}"><span>还款日 ${a.dueDay} 日</span><span>${dayWord(n)}</span></div>`);
    return `<div class="cc-stat">${bits.join('')}</div>`;
  }).join('');
}


/* ═══════════ 账户页 ═══════════ */
function renderAcctPage(){
  const net=accounts.reduce((s,a)=>s+acctBalance(a.id),0);
  document.getElementById('netWorth').textContent='¥'+money(net);
  const ccEl=document.getElementById('ccSummary');
  if(ccEl){
    const cards=accounts.filter(isCredit);
    const debt=cards.reduce((s,a)=>s+cardUsed(a),0);
    ccEl.innerHTML=(cards.length&&debt>0)?`信用卡待还 <b>¥${money(debt)}</b>`:'';
    ccEl.style.display=(cards.length&&debt>0)?'block':'none';
  }
  document.getElementById('manageBtn').textContent=manageMode?'完成':'管理';
  document.getElementById('addAcctBtn').style.display=manageMode?'flex':'none';
  document.getElementById('addGroupBtn').style.display=manageMode?'flex':'none';

  const box=document.getElementById('acctList');
  const gs=sortedGroups();
  if(!gs.length){box.innerHTML='<div class="empty">还没有分组</div>';return}
  box.innerHTML=gs.map(g=>{
    const list=accounts.filter(a=>a.groupId===g.id);
    const sum=list.reduce((s,a)=>s+acctBalance(a.id),0);
    const rows=list.length?list.map(a=>{
      const bal=acctBalance(a.id);
      const cc=isCredit(a);
      const sub=cc?cardMetaHtml(a):(manageMode?'点击编辑':'余额');
      return `<div class="acct-row${cc?' cc':''}">
        <div class="ai" style="background:${a.color||'#4A90D9'}">${a.icon||'💳'}</div>
        <div class="an">
          <div class="t">${esc(a.name)}${cc?'<span class="cc-tag">信用卡</span>':''}</div>
          <div class="s">${sub}</div>
        </div>
        <div class="av" style="color:${bal<0?'var(--red)':'inherit'}">${money(bal)}</div>
        ${manageMode?`<div class="vedit" onclick="event.stopPropagation();openEditAcct('${a.id}')">✎</div>`:''}
      </div>`;
    }).join(''):'<div class="acct-empty">这个分组还没有账户</div>';
    return `<div class="acct-group${g.collapsed?' collapsed':''}" id="grp-${g.id}">
      <div class="acct-head" onclick="toggleGroup('${g.id}')">
        <span class="nm">${esc(g.name)}</span>
        <span class="cnt">${list.length?`(${list.length})`:''}</span>
        <span class="sum" style="color:${sum<0?'var(--red)':'inherit'}">${money(sum)}</span>
        ${manageMode?`<span class="vedit" onclick="event.stopPropagation();openEditGroup('${g.id}')">✎</span>`:''}
        <span class="arw">▾</span>
      </div>
      <div class="acct-body">${rows}</div>
    </div>`;
  }).join('');
}
function toggleGroup(id){
  const g=groupById(id);if(!g)return;
  g.collapsed=!g.collapsed;persistAccounts();renderAcctPage();
}
function toggleAcctManage(){manageMode=!manageMode;renderAcctPage()}

/* ═══════════ 编辑弹层 ═══════════ */
function openEdit(){
  document.getElementById('mask').classList.add('show');
  document.getElementById('editSheet').classList.add('show');
}
function closeEdit(){
  document.getElementById('editSheet').classList.remove('show');
  document.getElementById('mask').classList.remove('show');
}
function openAddGroup(){
  document.getElementById('editTitle').textContent='新建分组';
  document.getElementById('editBody').innerHTML=`
    <div style="padding:16px">
      <input class="finput" id="egName" placeholder="分组名称，如：信用卡">
      <div class="edit-bar" style="padding:0">
        <button class="no" onclick="closeEdit()">取消</button>
        <button class="ok" onclick="saveGroup()">保存</button>
      </div>
    </div>`;
  openEdit();
  setTimeout(()=>{const el=document.getElementById('egName');if(el)el.focus()},100);
}
function openEditGroup(id){
  const g=groupById(id);if(!g)return;
  document.getElementById('editTitle').textContent='编辑分组';
  document.getElementById('editBody').innerHTML=`
    <div style="padding:16px">
      <input class="finput" id="egName" value="${esc(g.name)}" placeholder="分组名称">
      <div class="edit-bar" style="padding:0">
        <button class="no" onclick="deleteGroup('${g.id}')" style="color:var(--red)">删除</button>
        <button class="ok" onclick="saveGroup('${g.id}')">保存</button>
      </div>
    </div>`;
  openEdit();
}
function saveGroup(id){
  const name=document.getElementById('egName').value.trim();
  if(!name){toast('请输入分组名称');return}
  if(id){const g=groupById(id);if(g)g.name=name}
  else{
    const maxSort=Math.max(0,...groups.map(g=>g.sort||0));
    groups.push({id:uid('g'),name,sort:maxSort+1,collapsed:false});
  }
  persistAccounts();closeEdit();renderAcctPage();toast('已保存');
}
function deleteGroup(id){
  const g=groupById(id);if(!g)return;
  const inside=accounts.filter(a=>a.groupId===id);
  if(inside.length){
    if(!confirm(`分组「${g.name}」里还有 ${inside.length} 个账户，一起删除吗？`))return;
    const dead=new Set(inside.map(a=>a.id));
    inside.forEach(a=>{
      records.forEach(r=>{if(r.accountId===a.id)r.accountId=''});
      dropRecurRefs(x=>x.accountId===a.id,{accountId:''});
    });
    accounts=accounts.filter(a=>a.groupId!==id);
  }else{
    if(!confirm(`删除分组「${g.name}」？`))return;
  }
  groups=groups.filter(x=>x.id!==id);
  persistRecords();persistAccounts();closeEdit();renderAcctPage();toast('已删除');
}

/* ═══════════ 账户编辑 ═══════════ */
const COLORS=['#4A90D9','#C0392B','#2E6FD9','#3DBE7A','#E67E22','#8E44AD','#16A085','#95A5A6'];
const ACCT_ICONS=['💳','🏦','💵','💚','🔵','🟠','🟣','⚫'];
function acctFormHtml(a,gsOpts){
  const cur=a||{};
  const CC_DAYS=Array.from({length:31},(_,i)=>i+1);
  const colorChips=COLORS.map(c=>`<div class="chip${c===cur.color?' on':''}" data-color="${c}" onclick="pickColor(this)" style="background:${c};width:34px;height:34px;padding:0;border-radius:50%"></div>`).join('');
  const iconChips=ACCT_ICONS.map(i=>`<div class="chip${i===cur.icon?' on':''}" data-icon="${i}" onclick="pickIcon(this)">${i}</div>`).join('');
  return `
    <div style="padding:16px">
      <input class="finput" id="eaName" maxlength="20" value="${cur.name?esc(cur.name):''}" placeholder="账户名称，如：招商银行信用卡">
      <div class="finput-lbl" id="eaInitLbl" style="margin-top:0">${cur.kind==='credit'?'初始已用额度':'初始余额'}</div>
      <input class="finput" id="eaInit" type="number" inputmode="decimal" value="${initDisplay(cur)}" placeholder="${cur.kind==='credit'?'已经欠了多少，填正数（可选）':'初始余额（可选，默认 0）'}">
      <select class="finput" id="eaGroup">${gsOpts}</select>
      <div style="font-size:12px;color:#9aa0aa;margin:4px 0 8px">图标</div>
      <div class="chipwrap" style="padding:0 0 10px">${iconChips}</div>
      <div style="font-size:12px;color:#9aa0aa;margin:4px 0 8px">颜色</div>
      <div class="chipwrap" style="padding:0 0 14px">${colorChips}</div>
      <div class="cc-sec">
        <label class="cc-chk">
          <input type="checkbox" id="eaKind"${cur.kind==='credit'?' checked':''} onchange="toggleCcFields()">
          <span>这是信用卡</span>
        </label>
        <div id="ccFields" style="display:${cur.kind==='credit'?'block':'none'}">
          <div class="finput-lbl">额度</div>
          <input class="finput" id="eaLimit" type="number" inputmode="decimal"
                 value="${cur.limit||''}" placeholder="如 20000">
          <div class="finput-lbl">账单日 / 还款日</div>
          <div class="cc-days">
            <select class="finput" id="eaStmt">
              <option value="">账单日</option>
              ${CC_DAYS.map(d=>`<option value="${d}"${d===cur.statementDay?' selected':''}>${d} 日</option>`).join('')}
            </select>
            <select class="finput" id="eaDue">
              <option value="">还款日</option>
              ${CC_DAYS.map(d=>`<option value="${d}"${d===cur.dueDay?' selected':''}>${d} 日</option>`).join('')}
            </select>
          </div>
          <div class="cc-hint">最上面那个「初始已用额度」填你现在欠了多少（正数），存进去会自动算成待还。</div>
        </div>
      </div>
    </div>`;
}
/* 初始值在存储里是余额（信用卡为负），但界面上「初始已用额度」填的是正数。
   不做这个换算，编辑信用卡时会看到一个 -1500，跟旁边的提示自相矛盾。 */
function initDisplay(a){
  const v=Number(a&&a.initial)||0;
  return (a&&a.kind==='credit')?Math.abs(v):v;
}
/* 勾上「这是信用卡」后，最上面那个数值框的含义变成「已用额度」（填正数），
   标签和占位符要跟着变，否则用户不知道该框填欠款还是填余额。 */
function toggleCcFields(){
  const on=document.getElementById('eaKind').checked;
  document.getElementById('ccFields').style.display=on?'block':'none';
  const lbl=document.getElementById('eaInitLbl');
  const inp=document.getElementById('eaInit');
  if(lbl) lbl.textContent=on?'初始已用额度':'初始余额';
  if(inp) inp.placeholder=on?'已经欠了多少，填正数（可选）':'初始余额（可选，默认 0）';
}
function openAddAcct(groupId){
  document.getElementById('editTitle').textContent='新建账户';
  const gsOpts=sortedGroups().map(g=>`<option value="${g.id}"${g.id===groupId?' selected':''}>${esc(g.name)}</option>`).join('');
  document.getElementById('editBody').innerHTML=acctFormHtml(null,gsOpts)+`
      <div class="edit-bar">
        <button class="no" onclick="closeEdit()">取消</button>
        <button class="ok" onclick="saveAcct()">保存</button>
      </div>`;
  openEdit();
}
function openEditAcct(id){
  const a=acctById(id);if(!a)return;
  document.getElementById('editTitle').textContent='编辑账户';
  const gsOpts=sortedGroups().map(g=>`<option value="${g.id}"${g.id===a.groupId?' selected':''}>${esc(g.name)}</option>`).join('');
  document.getElementById('editBody').innerHTML=acctFormHtml(a,gsOpts)+`
      <div class="edit-bar">
        <button class="no" onclick="openBalanceAdjust('${a.id}')" style="background:#eef5fd;color:var(--blue)">校正余额</button>
        <button class="no" onclick="deleteAcct('${a.id}')" style="color:var(--red)">删除</button>
        <button class="ok" onclick="saveAcct('${a.id}')">保存</button>
      </div>`;
  openEdit();
}
function pickColor(el){
  el.parentNode.querySelectorAll('.chip[data-color]').forEach(x=>x.classList.remove('on'));
  el.classList.add('on');
}
function pickIcon(el){
  el.parentNode.querySelectorAll('.chip[data-icon]').forEach(x=>x.classList.remove('on'));
  el.classList.add('on');
}
function saveAcct(id){
  const name=document.getElementById('eaName').value.trim();
  if(!name){toast('请输入账户名称');return}
  const initial=Number(document.getElementById('eaInit').value)||0;
  const groupId=document.getElementById('eaGroup').value;
  const colorEl=document.querySelector('#editBody .chip[data-color].on');
  const iconEl=document.querySelector('#editBody .chip[data-icon].on');
  if(name.length>20){toast('账户名称最多 20 个字');return}
  const color=colorEl?colorEl.dataset.color:COLORS[0];
  const icon=iconEl?iconEl.dataset.icon:'💳';
  const kindEl=document.getElementById('eaKind');
  const kind=kindEl&&kindEl.checked?'credit':'';
  const limit=Number((document.getElementById('eaLimit')||{}).value)||0;
  const stmtEl=document.getElementById('eaStmt');
  const dueEl=document.getElementById('eaDue');
  const statementDay=stmtEl?(Number(stmtEl.value)||0):0;
  const dueDay=dueEl?(Number(dueEl.value)||0):0;
  // 信用卡余额是负的（欠款）。界面上填正数「已用额度」，这里取负转成余额。
  const initBal=kind?-(Math.abs(initial)):initial;
  if(kind&&limit>0&&Math.abs(initial)>limit){
    toast('已用额度比总额度还大，请检查');return;
  }
  if(id){
    const a=acctById(id);
    if(a){
      a.name=name;a.initial=initBal;a.groupId=groupId;a.color=color;a.icon=icon;
      if(kind){a.kind='credit';a.limit=limit;a.statementDay=statementDay;a.dueDay=dueDay}
      else{delete a.kind;delete a.limit;delete a.statementDay;delete a.dueDay}
    }
  }else{
    const na={id:uid('a'),name,groupId,icon,color,initial:initBal};
    if(kind){na.kind='credit';na.limit=limit;na.statementDay=statementDay;na.dueDay=dueDay}
    accounts.push(na);
  }
  persistAccounts();closeEdit();renderAcctPage();toast('已保存');
}
/* 删除账户/分类时，周期账单里会残留指向它们的旧值。
   不处理的话，下一期自动入账就会写出一笔找不到分类、或挂在已删账户上的记录。
   patch 是「把命中的字段改成什么」，只改 patch 里点名的字段。 */
function dropRecurRefs(match,patch){
  if(!Array.isArray(recurs)||!recurs.length) return 0;
  let n=0;
  recurs.forEach(rc=>{
    if(!rc||!match(rc)) return;
    Object.assign(rc,patch);
    if(patch.category!==undefined){rc.subCategory=''}
    n++;
  });
  if(n) persistRecur();
  return n;
}
function deleteAcct(id){
  const a=acctById(id);if(!a)return;
  const n=records.filter(r=>r.accountId===id).length;
  const msg=n?`账户「${a.name}」有 ${n} 条记录引用它，删除后这些记录会变成"不使用账户"。继续？`:`删除账户「${a.name}」？`;
  if(!confirm(msg))return;
  records.forEach(r=>{if(r.accountId===id)r.accountId=''});
  dropRecurRefs(a=>a.accountId===id,{accountId:''});
  accounts=accounts.filter(x=>x.id!==id);
  persistRecords();persistAccounts();persistRecur();closeEdit();renderAcctPage();toast('已删除');
}

/* ═══════════ 余额校正 ═══════════ */
/* 记账 App 的刚需：账户实际余额和流水算出来的对不上时，
   输入实际余额 → 自动生成一笔差额记录，把账做平。
   这样 acctBalance() 依然是「初始值 + 流水」，不引入第二套真相。 */
function openBalanceAdjust(id){
  const a=acctById(id);if(!a)return;
  const cur=acctBalance(id);
  document.getElementById('editTitle').textContent='校正余额';
  document.getElementById('editBody').innerHTML=`
    <div class="bal-card">
      <div class="lbl">按流水算出来的余额</div>
      <div class="val">¥${money(cur)}</div>
    </div>
    <div style="padding:0 16px 8px">
      <div style="font-size:12px;color:#9aa0aa;margin:0 0 6px">账户里实际有多少钱</div>
      <input class="finput" id="baActual" type="number" inputmode="decimal" placeholder="输入实际余额，可以是负数" style="font-size:22px;font-weight:600;text-align:center">
      <div style="font-size:11px;color:var(--muted);line-height:1.6">差额会自动记成一笔「${ADJ_CAT}」，备注写「余额调整产生的差额」。以后按流水算的余额就和实际一致了。</div>
    </div>
    <div class="edit-bar">
      <button class="no" onclick="closeEdit()">取消</button>
      <button class="ok" onclick="doBalanceAdjust('${id}')">确认校正</button>
    </div>`;
  openEdit();
  setTimeout(()=>{const el=document.getElementById('baActual');if(el)el.focus()},120);
}
function doBalanceAdjust(id){
  const a=acctById(id);if(!a)return;
  const el=document.getElementById('baActual');
  const raw=el.value.trim();
  const actual=Number(raw);
  if(raw===''||!Number.isFinite(actual)){toast('请输入实际余额');return}
  const cur=acctBalance(id);
  const diff=Math.round((actual-cur)*100)/100;
  if(Math.abs(diff)<0.005){toast('余额一致，不用校正');closeEdit();return}
  records.push({
    id:uid('r'),
    type:diff>0?'income':'expense',
    amount:Math.abs(diff),
    category:ADJ_CAT,
    subCategory:'',
    accountId:id,
    date:today(),
    note:'余额调整产生的差额',
    isAdjust:true
  });
  persistRecords();
  closeEdit();
  renderAcctPage();
  render();
  toast('已校正，差额 '+money(diff));
}

/* ═══════════ 分类管理 ═══════════ */
function renderCatManager(){
  document.getElementById('cs-expense').className=catTab==='expense'?'on':'';
  document.getElementById('cs-income').className=catTab==='income'?'on':'';
  const list=catList(catTab);
  const box=document.getElementById('catMgList');
  if(!list.length){box.innerHTML='<div class="empty">还没有分类，点下面的按钮加一个</div>';return}
  box.innerHTML=list.map((c,i)=>{
    const used=records.filter(r=>r.category===c.name&&r.type===catTab).length;
    return `<div class="mg-row">
      <div class="mi">${c.icon||'📝'}</div>
      <div class="mn"><div class="t">${esc(c.name)}</div>
        <div class="s">${(c.subs||[]).length?`${(c.subs||[]).length} 个二级：${esc((c.subs||[]).join('、'))}`:'无二级分类'}${used?` · 已用 ${used} 笔`:''}</div></div>
      <div class="mbtn${i===0?' off':''}" onclick="moveCat(${i},-1)">↑</div>
      <div class="mbtn${i===list.length-1?' off':''}" onclick="moveCat(${i},1)">↓</div>
      <div class="mbtn" onclick="openEditCat(${i})">改</div>
      <div class="mbtn danger${list.length<=1?' off':''}" onclick="deleteCat(${i})">删</div>
    </div>`;
  }).join('');
}
function moveCat(i,dir){
  const list=catList(catTab);
  const j=i+dir;
  if(j<0||j>=list.length)return;
  const tmp=list[i];list[i]=list[j];list[j]=tmp;
  persistCats();
  renderCatManager();
  toast('已调整顺序');
}
function openAddCat(){
  document.getElementById('editTitle').textContent='添加分类';
  document.getElementById('editBody').innerHTML=`
    <div style="padding:16px">
      <input class="finput" id="ecName" placeholder="分类名称，如：加油">
      <input class="finput" id="ecIcon" placeholder="图标（一个 emoji，可留空）" maxlength="4">
      <input class="finput" id="ecSubs" placeholder="二级分类，用顿号或逗号分隔，可留空">
      <div style="font-size:11px;color:var(--muted);margin-bottom:12px">例：92号、95号、充电</div>
      <div class="edit-bar" style="padding:0">
        <button class="no" onclick="closeEdit()">取消</button>
        <button class="ok" onclick="saveNewCat()">保存</button>
      </div>
    </div>`;
  openEdit();
  setTimeout(()=>{const el=document.getElementById('ecName');if(el)el.focus()},100);
}
function splitSubs(s){
  return String(s||'').split(/[、,，\s]+/).map(x=>x.trim()).filter(Boolean);
}
function saveNewCat(){
  const name=document.getElementById('ecName').value.trim();
  if(!name){toast('请输入分类名称');return}
  const icon=document.getElementById('ecIcon').value.trim()||'📝';
  const subs=splitSubs(document.getElementById('ecSubs').value);
  const list=catList(catTab);
  if(list.some(c=>c.name===name)){toast('已经有同名分类了');return}
  list.push({name,icon,subs});
  persistCats();
  closeEdit();renderCatManager();renderCats();
  toast('已添加');
}
function openEditCat(i){
  const c=catList(catTab)[i];if(!c)return;
  document.getElementById('editTitle').textContent='编辑分类';
  document.getElementById('editBody').innerHTML=`
    <div style="padding:16px">
      <input class="finput" id="ecName" value="${esc(c.name)}" placeholder="分类名称">
      <input class="finput" id="ecIcon" value="${esc(c.icon||'')}" placeholder="图标（一个 emoji）" maxlength="4">
      <input class="finput" id="ecSubs" value="${esc((c.subs||[]).join('、'))}" placeholder="二级分类，用顿号或逗号分隔">
      <div style="font-size:11px;color:var(--muted);margin-bottom:12px">改名后，已有记录里的分类会一起改过来。</div>
      <div class="edit-bar" style="padding:0">
        <button class="no" onclick="closeEdit()">取消</button>
        <button class="ok" onclick="saveEditCat(${i})">保存</button>
      </div>
    </div>`;
  openEdit();
}
function saveEditCat(i){
  const list=catList(catTab);
  const c=list[i];if(!c)return;
  const name=document.getElementById('ecName').value.trim();
  if(!name){toast('请输入分类名称');return}
  const icon=document.getElementById('ecIcon').value.trim()||'📝';
  const subs=splitSubs(document.getElementById('ecSubs').value);
  const old=c.name;
  if(name!==old&&list.some(x=>x.name===name)){toast('已经有同名分类了');return}
  c.name=name;c.icon=icon;c.subs=subs;
  // 改名：把已有记录同步过去，否则老记录会掉到一个不存在的分类上
  if(name!==old){
    records.forEach(r=>{
      if(r.category===old&&r.type===catTab){
        r.category=name;
        if(r.subCategory&&!subs.includes(r.subCategory)) r.subCategory='';
      }
    });
    persistRecords();
  }
  persistCats();
  closeEdit();renderCatManager();renderCats();render();
  toast('已保存');
}
function deleteCat(i){
  const list=catList(catTab);
  const c=list[i];if(!c)return;
  if(list.length<=1){toast('至少留一个分类');return}
  const used=records.filter(r=>r.category===c.name&&r.type===catTab).length;
  const msg=used
    ? `「${c.name}」下面还有 ${used} 笔记录，删除后这些记录会归到「其他」。继续？`
    : `删除分类「${c.name}」？`;
  if(!confirm(msg))return;
  list.splice(i,1);
  const gone=c.name;
  if(used){
    ensureOtherCat(catTab);
    records.forEach(r=>{
      if(r.category===gone&&r.type===catTab){r.category='其他';r.subCategory=''}
    });
    persistRecords();
  }
  // 周期账单同样会引用这个分类，不搬走的话下次生成会写出一个不存在的分类
  dropRecurRefs(x=>x.category===gone&&(x.type||'expense')===catTab,
                {category:ensureOtherCat(catTab).name,subCategory:''});
  // 预算里针对该分类设的额度也要撤掉，否则统计页会挂一个空分类的进度条
  if(budget.cats&&budget.cats[gone]!==undefined){
    delete budget.cats[gone];persistBudget();
  }
  persistCats();
  if(cat===c.name) cat='';
  if(sub&&!subsOf(cat).includes(sub)) sub='';
  renderCatManager();renderCats();render();
  toast('已删除');
}

/* ═══════════ 导入导出 ═══════════ */
function exportJSON(){
  const data={records,groups,accounts,cats:CATS,budget,recurs,exportedAt:new Date().toISOString()};
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=`记账本_${new Date().toISOString().slice(0,10)}.json`;a.click();
}
function exportCSV(){
  let csv='日期,类型,分类,二级分类,账户,金额,备注\n';
  const cell=v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"';
  records.forEach(r=>{
    const a=acctById(r.accountId);
    csv+=[r.date,r.type==='expense'?'支出':'收入',r.category,r.subCategory||'',a?a.name:'',r.amount,r.note||''].map(cell).join(',')+'\r\n';
  });
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}));
  a.download='记账本.csv';a.click();
}
function parseDate(s){
  s=String(s).trim();
  const m=s.match(/(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if(!m)return '';
  const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]);
  const check=new Date(Date.UTC(y,mo-1,d));
  if(check.getUTCFullYear()!==y||check.getUTCMonth()!==mo-1||check.getUTCDate()!==d)return '';
  return `${m[1]}-${String(mo).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
}
function parseCSV(text){
  const rows=[];let row=[],cell='',quoted=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++}else if(ch==='"')quoted=false;else cell+=ch}
    else if(ch==='"'&&cell==='')quoted=true;
    else if(ch===','){row.push(cell);cell=''}
    else if(ch==='\n'){row.push(cell.replace(/\r$/,''));rows.push(row);row=[];cell=''}
    else cell+=ch;
  }
  if(cell!==''||row.length){row.push(cell.replace(/\r$/,''));rows.push(row)}
  return rows;
}
function importData(){
  const f=document.getElementById('importFile').files[0];if(!f){toast('请先选择文件');return}
  const reader=new FileReader();
  reader.onload=e=>{
    const text=e.target.result;let added=0;
    const beforeCount=records.length;
    if(f.name.toLowerCase().endsWith('.json')){
      try{
        const data=JSON.parse(text);
        if(data&&Array.isArray(data.records)){
          if(Array.isArray(data.groups)&&data.groups.length){groups=data.groups}
          if(Array.isArray(data.accounts)&&data.accounts.length){accounts=data.accounts}
          if(data.cats&&Array.isArray(data.cats.expense)&&Array.isArray(data.cats.income)){
            CATS=data.cats;persistCats();
          }
          if(data.budget&&typeof data.budget==='object'){
            budget={total:Number(data.budget.total)||0,
                    cats:(data.budget.cats&&typeof data.budget.cats==='object'&&!Array.isArray(data.budget.cats))?data.budget.cats:{}};
            persistBudget();
          }
          if(Array.isArray(data.recurs)){
            recurs=data.recurs.filter(r=>r&&typeof r==='object');
            persistRecur();
          }
          data.records.forEach(r=>{
            const amount=Number(r?.amount),date=parseDate(r?.date);
            if(date&&Number.isFinite(amount)&&amount>0&&(r.type==='income'||r.type==='expense')){
              records.push({id:uid('r'),type:r.type,amount:Math.round(amount*100)/100,category:String(r.category||'其他'),
                subCategory:String(r.subCategory||''),accountId:String(r.accountId||''),
                date,note:String(r.note||''),...(r.isAdjust?{isAdjust:true}:{})});
              added++;
            }
          });
        }else if(Array.isArray(data)){
          data.forEach(r=>{
            const amount=Number(r?.amount),date=parseDate(r?.date);
            if(date&&Number.isFinite(amount)&&amount>0&&(r.type==='income'||r.type==='expense')){
              records.push({id:uid('r'),type:r.type,amount:Math.round(amount*100)/100,category:String(r.category||'其他'),
                subCategory:String(r.subCategory||''),accountId:String(r.accountId||''),
                date,note:String(r.note||''),...(r.isAdjust?{isAdjust:true}:{})});
              added++;
            }
          });
        }
      }catch(err){toast('JSON解析失败');return}
    }else{
      const rows=parseCSV(text.replace(/^\ufeff/,''));
      let start=0,header=[];
      for(let i=0;i<Math.min(10,rows.length);i++){
        const cells=rows[i].map(x=>x.trim());
        if((cells.join('').includes('日期')||cells.join('').includes('时间'))&&(cells.join('').includes('金额'))){
          start=i+1;header=cells;break;
        }
      }
      const col=(...kws)=>{for(let i=0;i<header.length;i++)for(const k of kws)if(header[i].includes(k))return i;return null};
      const iDate=col('日期','时间'),iType=col('收支','类型'),iAmt=col('金额'),
            iCat=col('分类'),iSub=col('二级'),iAcct=col('账户','付款','支付'),iNote=col('备注','说明');
      for(let i=start;i<rows.length;i++){
        const cells=rows[i].map(x=>x.trim());if(cells.length<2)continue;
        const get=idx=>idx!==null&&cells[idx]!==undefined?cells[idx]:'';
        const amt=Number(get(iAmt).replace(/[¥￥,]/g,'')),date=parseDate(get(iDate)||cells[0]);
        if(!Number.isFinite(amt)||amt<=0||!date)continue;
        const t=get(iType).includes('收入')?'income':'expense';
        // 按账户名匹配已有账户。
        // 注意：includes('') 恒为真，空账户名会匹配到第一个账户，
        // 所以这里必须先判空，且只做「完全相等」或「双向包含且长度够」的匹配。
        const acctName=get(iAcct).trim();
        let matched=null;
        if(acctName){
          matched=accounts.find(a=>a.name===acctName)||null;
          if(!matched && acctName.length>=3){
            const hits=accounts.filter(a=>a.name.includes(acctName));
            if(hits.length===1) matched=hits[0];
          }
          if(!matched && acctName.length>=4){
            const hits=accounts.filter(a=>acctName.includes(a.name));
            if(hits.length===1) matched=hits[0];
          }
        }
        records.push({id:uid('r'),type:t,amount:Math.round(amt*100)/100,category:get(iCat)||'其他',
          subCategory:get(iSub)||'',accountId:matched?matched.id:'',
          date,note:get(iNote)});
        added++;
      }
    }
    // 去重：只在新导入的这一批里比，绝不删用户已有的记录。
    // 同一批文件里重复的行才合并；已有记录里同一天两笔一样的午饭是合法的，必须留着。
    const startIdx=beforeCount;
    const seen=new Set();
    let dupInFile=0;
    records=records.filter((r,i)=>{
      if(i<startIdx) return true;
      const key=r.date+'|'+r.amount+'|'+r.category+'|'+(r.note||'');
      if(seen.has(key)){dupInFile++;return false}
      seen.add(key);return true;
    });
    persistRecords();persistAccounts();render();
    toast(dupInFile?('导入 '+(added-dupInFile)+' 条，文件内重复 '+dupInFile+' 条'):('导入 '+added+' 条'));
    document.getElementById('importFile').value='';
  };
  reader.readAsText(f,'UTF-8');
}
function clearAll(){
  if(!confirm('确定清空所有记录？建议先导出备份。'))return;
  if(!confirm('再次确认：真的要全部删除吗？'))return;
  records=[];persistRecords();render();toast('已清空');
}

/* ═══════════ 初始化 ═══════════ */
if(/iPad|iPhone|iPod/.test(navigator.userAgent)&&!window.matchMedia('(display-mode: standalone)').matches){
  const h=document.createElement('div');h.className='hint';
  h.innerHTML='💡 点 Safari 底部分享按钮 → <b>添加到主屏幕</b>，就能像 APP 一样使用';
  document.getElementById('p-home').insertBefore(h,document.getElementById('list'));
}
renderCats();
runRecurs();
render();
