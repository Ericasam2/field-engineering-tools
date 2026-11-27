'use strict';
const $=id=>document.getElementById(id), KEY='rebound-field-log-v1', inputs=[...document.querySelectorAll('.reading')];
const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const makeGroup=n=>({id:uid(),name:'测区 '+String(n).padStart(2,'0'),date:today(),direction:'down',notes:'',values:Array(16).fill('')});
let state={version:1,active:'',next:2,groups:[makeGroup(1)]},readError=false;state.active=state.groups[0].id;
function normalize(g){if(!g||!Array.isArray(g.values)||g.values.length!==16)throw Error('每组必须有16个读数');return {id:String(g.id||uid()),name:String(g.name??'未命名').slice(0,120),date:/^\d{4}-\d{2}-\d{2}$/.test(g.date)?g.date:'',direction:['down','horizontal','up','other'].includes(g.direction)?g.direction:'other',notes:String(g.notes??'').slice(0,2000),values:g.values.map(v=>String(v??'').slice(0,20))}}
function parse(o){if(o.version!==1||!Array.isArray(o.groups)||!o.groups.length)throw Error('不支持的备份格式');const groups=o.groups.map(normalize);if(new Set(groups.map(g=>g.id)).size!==groups.length)throw Error('重复测区ID');return {version:1,groups,active:groups.some(g=>g.id===o.active)?o.active:groups[0].id,next:Math.max(groups.length+1,Number.isSafeInteger(o.next)?o.next:2)}}
function save(){try{if(readError)throw Error('旧缓存读取失败，未覆盖');localStorage.setItem(KEY,JSON.stringify(state));$('storage').textContent='● 已自动保存至本机'}catch(e){$('storage').textContent='⚠ 本地保存失败：'+e.message+'；请导出备份'}}
try{const raw=localStorage.getItem(KEY);if(raw)state=parse(JSON.parse(raw))}catch(e){readError=true}save();
const active=()=>state.groups.find(g=>g.id===state.active),valid=v=>/^\d{1,3}$/.test(String(v).trim())&&Number(v)>=10&&Number(v)<=100;
function calc(g){const a=g.values.map((v,i)=>({v:Number(v),i,ok:valid(v)})).filter(x=>x.ok).sort((x,y)=>x.v-y.v||x.i-y.i),n=a.length,ns=a.map(x=>x.v),avg=x=>x.reduce((s,v)=>s+v,0)/x.length,mean=n?avg(ns):null;return {n,mean,median:n?(ns[Math.floor((n-1)/2)]+ns[Math.floor(n/2)])/2:null,trimmed:n===16?avg(ns.slice(3,13)):null,sd:n>1?Math.sqrt(ns.reduce((s,x)=>s+(x-mean)**2,0)/(n-1)):null,min:n?ns[0]:null,max:n?ns[n-1]:null,span:n?ns[n-1]-ns[0]:null,invalid:g.values.filter(x=>x.trim()&&!valid(x)).length,trimIndices:n===16?[...a.slice(0,3),...a.slice(13)].map(x=>x.i):[]}}
const fmt=x=>x==null?'—':Number(x).toFixed(2),out=x=>x==null?'':Number(x).toFixed(2),msg=s=>$('message').textContent=s;
function renderGroups(){const el=$('groups');el.replaceChildren();for(const g of state.groups){const o=new Option((g.name||'未命名')+' · '+calc(g).n+'/16',g.id);el.add(o)}el.value=state.active}
function renderStats(){const g=active(),s=calc(g);$('count').textContent=s.n+' / 16';$('progress').value=s.n;for(const k of ['mean','median','trimmed','sd','span'])$(k).textContent=fmt(s[k]);$('range').textContent=s.n?s.min+' / '+s.max:'—';$('validation').textContent=s.invalid?s.invalid+' 个无效读数，不参与统计':s.n===16?'16 点完成':'还需 '+(16-s.n)+' 点（当前为临时统计）';$('validation').className=s.invalid?'warn':'muted';$('trimNote').textContent=s.n===16?'黄色为去极值均值中排除的6点，原始值保留。':'完整16点后自动计算去极值均值。';inputs.forEach((el,i)=>{el.parentElement.classList.toggle('trim',s.trimIndices.includes(i));el.parentElement.classList.toggle('bad',!!g.values[i].trim()&&!valid(g.values[i]))})}
function renderSummary(){const body=$('summary');body.replaceChildren();let complete=0;for(const g of state.groups){const s=calc(g);if(s.n===16)complete++;const tr=body.insertRow();for(const v of [g.name,s.n+'/16',fmt(s.mean),fmt(s.median),fmt(s.trimmed)])tr.insertCell().textContent=v;tr.onclick=()=>{state.active=g.id;save();render();window.scrollTo(0,0)}}$('summaryCount').textContent=complete+'/'+state.groups.length+' 组完整'}
function render(){const g=active();for(const k of ['name','date','direction','notes'])$(k).value=g[k];inputs.forEach((el,i)=>el.value=g.values[i]);renderGroups();renderStats();renderSummary()}
function changed(){save();renderStats();renderGroups();renderSummary()}
for(const k of ['name','date','direction','notes'])$(k).oninput=()=>{active()[k]=$(k).value;changed()};
inputs.forEach((el,i)=>{el.oninput=()=>{active().values[i]=el.value;changed()};el.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();if(i<15)inputs[i+1].focus();else el.blur()}};el.disabled=false});
$('groups').onchange=()=>{state.active=$('groups').value;save();render()};
$('add').onclick=()=>{const g=makeGroup(state.next++);state.groups.push(g);state.active=g.id;save();render();$('name').focus()};
$('clear').onclick=()=>{if(confirm('清空本组16个读数？')){active().values=Array(16).fill('');save();render()}};
$('delete').onclick=()=>{if(!confirm('删除本组全部记录？'))return;state.groups=state.groups.filter(g=>g.id!==state.active);if(!state.groups.length)state.groups.push(makeGroup(state.next++));state.active=state.groups[0].id;save();render()};
function modal(title,value,apply){$('modalTitle').textContent=title;$('modalText').value=value;$('modalText').readOnly=!apply;$('modalError').textContent='';$('modalApply').hidden=!apply;$('modalApply').onclick=apply||null;$('modal').showModal();$('modalText').focus();if(!apply)$('modalText').select()}
$('modalClose').onclick=()=>$('modal').close();
$('paste').onclick=()=>modal('批量录入：空格、逗号或换行分隔','',()=>{const a=$('modalText').value.trim().split(/[\s,，;；、]+/).filter(Boolean);if(a.length!==16||!a.every(valid)){$('modalError').textContent='需要恰好16个10–100整数；当前 '+a.length+' 个';return}if(active().values.some(Boolean)&&!confirm('覆盖本组已有数据？'))return;active().values=a.map(x=>String(Number(x)));save();render();$('modal').close()});
const dir=d=>({down:'垂直向下',horizontal:'水平',up:'垂直向上',other:'其他'})[d];
const headers=['测区','日期','弹击方向','备注',...Array.from({length:16},(_,i)=>'R'+String(i+1).padStart(2,'0')),'有效点数','无效点数','状态','均值_R','中位数_R','去极值均值_R','最小_R','最大_R','样本标准差_R','极差_R'];
function exportRow(g){const s=calc(g);return [g.name,g.date,dir(g.direction),g.notes,...g.values,s.n,s.invalid,s.n===16?'完整':'未完成',out(s.mean),out(s.median),out(s.trimmed),s.min??'',s.max??'',out(s.sd),s.span??'']}
const safeCell=x=>{let v=String(x??'');return /^\s*[=+@-]/.test(v)||/^[\t\r\n]/.test(v)?"'"+v:v};
const tsv=rows=>rows.map(r=>r.map(x=>safeCell(x).replace(/[\t\r\n]+/g,' ')).join('\t')).join('\n');
const csv=rows=>'\uFEFF'+rows.map(r=>r.map(x=>'"'+safeCell(x).replace(/"/g,'""')+'"').join(',')).join('\r\n');
async function copy(t){try{await navigator.clipboard.writeText(t);msg('已复制，可粘贴到 Excel');return}catch(e){modal('长按文本手动复制',t,null)}}
$('copyOne').onclick=()=>copy(tsv([headers,exportRow(active())]));$('copyAll').onclick=()=>copy(tsv([headers,...state.groups.map(exportRow)]));
function download(t,name,mime){const u=URL.createObjectURL(new Blob([t],{type:mime})),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);msg('已发起导出，请检查下载或分享菜单')}
$('csv').onclick=()=>download(csv([headers,...state.groups.map(exportRow)]),'rebound-'+today()+'.csv','text/csv;charset=utf-8');
$('backup').onclick=()=>download(JSON.stringify({...state,exportedAt:new Date().toISOString()},null,2),'rebound-backup-'+today()+'.json','application/json');
$('restore').onclick=()=>$('file').click();
$('file').onchange=async()=>{const f=$('file').files[0];$('file').value='';if(!f)return;try{const o=parse(JSON.parse(await f.text()));if(!confirm('合并 '+o.groups.length+' 个测区？相同记录跳过，冲突另存副本。'))return;for(const g of o.groups){const existing=state.groups.find(x=>x.id===g.id);if(existing&&JSON.stringify(existing)===JSON.stringify(g))continue;if(existing){g.id=uid();g.name=(g.name+'（导入副本）').slice(0,120)}state.groups.push(g)}state.next=Math.max(state.next,o.next,state.groups.length+1);save();render();msg('导入完成')}catch(e){alert('导入失败：'+e.message)}};
render();
if('serviceWorker'in navigator){$('offline').textContent='正在准备离线缓存…';navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='● 离线缓存已就绪'}).catch(()=>{$('offline').textContent='⚠ 离线缓存未就绪，请联网重试'})}else $('offline').textContent='⚠ 当前浏览器不支持离线缓存';