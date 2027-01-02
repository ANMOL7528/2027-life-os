(()=>{const T=window.__TAURI__?.core,CK='lifeos-sync',LOCAL=['pin','fired','lastBackup','theme','seeded'];
let cfg={};try{cfg=JSON.parse(localStorage.getItem(CK))||{}}catch(e){}
const keep=()=>localStorage.setItem(CK,JSON.stringify(cfg));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),obj=v=>v&&typeof v=='object';
// three-way merge: a side that did not change never overwrites one that did
function merge(b,l,r){if(same(l,r)||same(r,b))return l;if(same(l,b))return r;
 if(Array.isArray(l)&&Array.isArray(r)){if([...l,...r].every(x=>x?.id)){const m=a=>Object.fromEntries((a||[]).map(x=>[x.id,x]));return Object.values(merge(m(b),m(l),m(r)))}return [...new Set([...l,...r])]}
 if(obj(l)&&obj(r)){const o={};for(const k of new Set([...Object.keys(l),...Object.keys(r)])){const v=merge(b?.[k],l[k],r[k]);if(v!==undefined)o[k]=v}return o}
 return l===undefined?r:l}
const enc=new TextEncoder(),b64=u=>{let s='';u.forEach(c=>s+=String.fromCharCode(c));return btoa(s)},un=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const key=async salt=>crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:250000,hash:'SHA-256'},await crypto.subtle.importKey('raw',enc.encode(cfg.pass),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
async function seal(o){const s=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));return JSON.stringify([s,iv,new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(s),enc.encode(JSON.stringify(o))))].map(b64))}
async function open_(t){const [s,iv,d]=JSON.parse(t).map(un);return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv},await key(s),d)))}
const gh=async(path,method='GET',body)=>{const r=await fetch('https://api.github.com/gists'+path,{method,cache:'no-store',headers:{Authorization:'Bearer '+cfg.token,Accept:'application/vnd.github+json'},body:body&&JSON.stringify(body)});if(!r.ok)throw Error('GitHub answered '+r.status);return r.json()};
const shared=()=>Object.fromEntries(Object.entries(S).filter(([k])=>!LOCAL.includes(k)));
let busy=false,status='Not synced yet.';
async function sync(){if(busy||!cfg.token||!cfg.pass||!navigator.onLine)return;busy=true;try{
 let remote=null;if(cfg.id){const f=(await gh('/'+cfg.id)).files['lifeos.enc'];remote=await open_(f.truncated?await (await fetch(f.raw_url)).text():f.content)}
 const before=shared(),out=remote?merge(cfg.base||blank(),before,remote):before;
 if(!same(out,before)){localStorage.setItem('lifeos-before-sync',JSON.stringify(S));Object.assign(S,out);keepSave();if(!document.activeElement?.matches('input,select'))render()}
 if(!remote||!same(out,remote)){const files={'lifeos.enc':{content:await seal(out)}};const g=await gh(cfg.id?'/'+cfg.id:'',cfg.id?'PATCH':'POST',{files,public:false});cfg.id=g.id}
 cfg.base=JSON.parse(JSON.stringify(out));keep();status='Synced at '+new Date().toLocaleTimeString()
}catch(e){status='Sync failed: '+(e.name=='OperationError'?'wrong passphrase.':e.message)}busy=false;const el=document.getElementById('syncstatus');if(el)el.textContent=status}
const keepSave=save;let timer;save=()=>{keepSave();T?.invoke('save_state',{data:JSON.stringify(S)}).catch(e=>say('Database save failed: '+e));clearTimeout(timer);timer=setTimeout(sync,3000)};
let chat=[],proposal=null;
window.X={Sync:()=>`<h2>Sync between devices</h2><p>Free, through a GitHub secret gist. Data is encrypted with your passphrase before it leaves this device. Token and passphrase are stored on this device.</p><p><input id="tok" type="password" placeholder="GitHub token (gist access only)" value="${esc(cfg.token||'')}"> <input id="pass" type="password" placeholder="Passphrase, 10+ characters" value="${esc(cfg.pass||'')}"> <input id="gid" placeholder="Sync ID (blank on first device)" value="${esc(cfg.id||'')}"></p>${btn('xsync','Save and sync')}<p id="syncstatus">${esc(status)}</p>`+(T?'<h2>Background reminders</h2><p>Closing the window keeps the app in the system tray.</p>'+btn('xauto','Start with Windows','1')+btn('xauto','Do not start with Windows','0'):''),
Assistant:()=>!T?'<h2>Assistant</h2><p>The chat assistant runs in the Windows desktop app with Ollama.</p>':`<h2>Assistant</h2><p>Runs on your laptop with Ollama. Free, and nothing is sent online.</p><label>Model <input id="model" value="${esc(cfg.model||'llama3.2')}"></label>`+chat.map(m=>`<div class="row"><span class="grow"><b>${m.role=='user'?'You':'Assistant'}:</b> ${esc(m.content)}</span></div>`).join('')+(proposal?'<h2>Proposed changes</h2>'+proposal.map(p=>`<p>${esc(p.text)} → ${esc(p.due)}${p.id?' (move)':' (new)'}</p>`).join('')+btn('xyes','Approve')+btn('xno','Reject'):'')+`<p><input id="ask" placeholder="Plan my evening" style="width:100%"></p>${btn('xask','Send')}`};
async function ask(){const q=document.getElementById('ask').value.trim();if(!q)return;cfg.model=document.getElementById('model').value.trim();keep();chat.push({role:'user',content:q},{role:'assistant',content:'Thinking…'});render();
 const d=iso(new Date()),data={today:d,exams:allExams(),studyToday:plan(d),tasks:S.tasks.filter(t=>!t.done),chapters:S.chapters.filter(c=>!c.done),goals:S.goals,habits:S.habits.map(h=>h.text)};
 const sys='You are a study and planning assistant. Use only this data and never invent progress. Reply as JSON {"reply":string,"changes":[{"id":existing task id if moving, else omit,"text":string,"due":"YYYY-MM-DD"}]}. Leave changes empty unless asked to plan or change. Data: '+JSON.stringify(data);
 let text;try{const a=JSON.parse(await T.invoke('ask',{body:JSON.stringify({model:cfg.model,stream:false,format:'json',messages:[{role:'system',content:sys},...chat.slice(-9,-1)]})}));const o=JSON.parse(a.message.content);text=String(o.reply);const c=(Array.isArray(o.changes)?o.changes:[]).filter(p=>p.text&&/^\d{4}-\d\d-\d\d$/.test(p.due));proposal=c.length?c:null}catch(e){text='I could not answer. Check that Ollama is running and the model is downloaded. '+e}
 chat[chat.length-1].content=text;render()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a^=x]');if(!b)return;const a=b.dataset.a;
 if(a=='xsync'){const v=i=>document.getElementById(i).value.trim();if(v('pass').length<10)return say('Use a passphrase of 10 or more characters.');if(v('gid')!==(cfg.id||''))cfg.base=null;Object.assign(cfg,{token:v('tok'),pass:v('pass'),id:v('gid')});keep();sync().then(()=>{if(tab=='Sync')render()})}
 if(a=='xauto')T.invoke('autostart',{on:b.dataset.id=='1'}).then(()=>say('Saved.'),e=>say(String(e)));
 if(a=='xask')ask();
 if(a=='xyes'){proposal.forEach((p,i)=>{const t=S.tasks.find(t=>t.id==p.id);if(t)t.due=p.due;else S.tasks.push({id:Date.now().toString(36)+i,text:String(p.text),due:p.due,high:0})});proposal=null;save();say('Changes applied.');render()}
 if(a=='xno'){proposal=null;render()}});
addEventListener('online',sync);setInterval(sync,120000);sync();
if(T){popup=body=>{if(body=='This is a test.')T.invoke('notify',{body});return 'Windows notifications are handled by the desktop app.'};
 const click=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(!this.download)return click.call(this);fetch(this.href).then(r=>r.text()).then(data=>T.invoke('export_file',{name:this.download,data})).then(p=>say('Saved to '+p),e=>say('Could not save: '+e))};
 if(sessionStorage.getItem('dbloaded'))save();else T.invoke('load_state').then(d=>{sessionStorage.setItem('dbloaded','1');if(d&&d!==localStorage.getItem(KEY)){localStorage.setItem(KEY,d);location.reload()}else if(!d)save()},e=>say('Database error: '+e))}
render()})();
