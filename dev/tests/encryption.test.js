// Encrypted sync, end to end: two devices (and later a third) share one
// simulated GitHub that keeps every Gist revision, exactly as GitHub does.
const {boot,check,done}=require('./harness');

// ---------- a fake GitHub with real revision history ----------
function makeGitHub(){
  const gists=new Map();let n=0;const log=[];
  const clone=o=>JSON.parse(JSON.stringify(o));
  const view=g=>({id:g.id,description:g.description,files:Object.fromEntries(Object.entries(g.files).map(([k,v])=>[k,{filename:k,content:v,truncated:false}]))});
  const res=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>clone(body),text:async()=>JSON.stringify(body)});
  let tamperNextRead=null;
  async function fetch(w,url,init={}){
    const u=new URL(url);if(u.hostname!=='api.github.com')return res(404,{});
    const method=(init.method||'GET').toUpperCase();const path=u.pathname;const body=init.body?JSON.parse(init.body):null;
    log.push({method,path,body:init.body||''});
    if(path==='/user')return res(200,{login:'tester'});
    if(path==='/gists'&&method==='GET')return res(200,[...gists.values()].filter(g=>!g.deleted).map(view));
    if(path==='/gists'&&method==='POST'){const id='g'+(++n);const files=Object.fromEntries(Object.entries(body.files).map(([k,v])=>[k,v.content]));
      gists.set(id,{id,description:body.description,files,history:[{version:'v'+id+'-1',at:new Date().toISOString(),files:clone(files)}]});return res(201,view(gists.get(id)));}
    const m=path.match(/^\/gists\/([^/]+)(?:\/(commits|[^/]+))?$/);if(!m)return res(404,{});
    const g=gists.get(m[1]);if(!g||g.deleted)return res(404,{message:'Not Found'});
    if(m[2]==='commits')return res(200,[...g.history].reverse().map(h=>({version:h.version,committed_at:h.at,change_status:{additions:1,deletions:1}})));
    if(m[2]){const h=g.history.find(x=>x.version===m[2]);return h?res(200,view({...g,files:h.files})):res(404,{});}
    if(method==='GET'){if(tamperNextRead===g.id){tamperNextRead=null;const v=view(g);const f=Object.keys(v.files)[0];const env=JSON.parse(v.files[f].content);env.data=env.data.slice(0,20)+(env.data[20]==='A'?'B':'A')+env.data.slice(21);v.files[f].content=JSON.stringify(env);return res(200,v);}return res(200,view(g));}
    if(method==='PATCH'){Object.entries(body.files).forEach(([k,v])=>{g.files[k]=v.content});g.history.push({version:'v'+g.id+'-'+(g.history.length+1),at:new Date(Date.now()+g.history.length*1000).toISOString(),files:clone(g.files)});return res(200,view(g));}
    if(method==='DELETE'){g.deleted=true;return {ok:true,status:204,json:async()=>null};}
    return res(405,{});
  }
  return {fetch,gists,log,tamper:id=>{tamperNextRead=id}};
}
const person=(id,name,extra={})=>({id,name,stage:'Talking Stage',dates:[],notes:'Private note about '+name,...extra});
const PASS='lighthouse orange piano seventeen';
const NAMES=/Aoife|Bríd|Caoimhe|Private note/;

async function openSettings(u){await u.click(u.doc.querySelector('button[aria-label="Settings"]'));await u.wait(150);}
function setupCard(u){return u.doc.querySelector('[data-encryption-setup]')}
async function typeInto(u,el,v){u.type(el,v);await u.wait(30)}

(async()=>{
  const gh=makeGitHub();
  // the readable store both devices use today
  const g1=(await (await gh.fetch(null,'https://api.github.com/gists',{method:'POST',body:JSON.stringify({description:'Spinning Plates: private data store (do not edit by hand)',public:false,files:{'relationship-tracker-data.json':{content:JSON.stringify({updatedAt:'2026-12-01T10:00:00.000Z',device:'Android phone',people:[person('p1','Aoife'),person('p2','Bríd')]})}}})})).json()).id;
  const local=(extra={})=>({'rt:gh-token':'ghp_test','rt:gist-id':g1,'rt:last-pull':'2026-12-01T10:00:00.000Z',...extra});

  // ===== Device A (phone): switch to encryption =====
  console.log('device A: setting up encryption');
  const A=boot([person('p1','Aoife'),person('p2','Bríd')],{fetch:gh.fetch,local:local()});await A.wait(600);
  await openSettings(A);
  check(/Your synced data is not encrypted/.test(A.root().textContent),'Settings says plainly that sync is not encrypted');
  await A.click(A.byText('button',/^\s*Set up encryption\s*$/));
  const [pa,pb]=[...A.doc.querySelectorAll('[data-encryption-setup] input[aria-label="Passphrase"], [data-encryption-setup] input[aria-label="Type it again"]')];
  await typeInto(A,pa,'too short');await typeInto(A,pb,'too short');
  await A.click(A.byText('button',/Encrypt my synced data/));
  check(/at least 12 characters/.test(setupCard(A).textContent),'a short passphrase is refused with the reason');
  await typeInto(A,pa,PASS);await typeInto(A,pb,PASS+'x');
  await A.click(A.byText('button',/Encrypt my synced data/));
  check(/do not match/.test(setupCard(A).textContent),'mismatched entries are refused');
  await typeInto(A,pb,PASS);
  await A.click(A.byText('button',/Encrypt my synced data/));
  check(/Tick the box/.test(setupCard(A).textContent)&&gh.gists.size===1,'nothing happens until he confirms the passphrase is written down');
  const box=setupCard(A).querySelector('input[type=checkbox]');box.click();await A.wait(30);
  const writesBefore=gh.log.length;
  await A.click(A.byText('button',/Encrypt my synced data/));
  try{await A.until(()=>A.doc.querySelector('[data-encrypted-status]')||/did not read back|could not/i.test(A.root().textContent),20000)}catch(e){console.log('CARD:',(setupCard(A)||{}).textContent,'\nERRS:',A.errs,'\nLOG:',gh.log.slice(-6).map(l=>l.method+' '+l.path).join(' | '));throw e}
  check(!!A.doc.querySelector('[data-encrypted-status]'),'encryption switched on: panel shows "Encryption is on"');
  const g2=[...gh.gists.keys()].find(k=>k!==g1);
  const encText=gh.gists.get(g2).files['spinning-plates-encrypted.json'];
  check(!!encText&&!NAMES.test(encText)&&JSON.parse(encText).format==='spinning-plates-encrypted','new Gist holds only the sealed copy — no names or notes readable');
  check(gh.gists.get(g2).description==='Spinning Plates: encrypted data store (do not edit by hand)','new Gist is labelled as the encrypted store');
  const oldNow=gh.gists.get(g1).files['relationship-tracker-data.json'];
  check(!NAMES.test(oldNow)&&JSON.parse(oldNow).movedTo===g2,'old Gist emptied: its latest version is just a pointer to the new one');
  check(NAMES.test(JSON.stringify(gh.gists.get(g1).history[0])),'(as expected) the old Gist\'s earlier versions still hold readable data — hence the delete step');
  check(gh.log.slice(writesBefore).filter(l=>l.method!=='GET'&&l.method!=='DELETE').every(l=>!NAMES.test(l.body)),'nothing readable was sent to GitHub during the switch');
  check(A.w.localStorage.getItem('rt:sync-encrypted')==='1'&&A.w.localStorage.getItem('rt:gist-id')===g2,'phone now points at the encrypted store');
  check(!!A.doc.querySelector('[data-old-copy]'),'the "delete the old unencrypted copy" step is offered');
  check(!A.w.localStorage.getItem('rt:passphrase')&&!JSON.stringify({...A.w.localStorage}).includes(PASS),'the passphrase itself is stored nowhere');

  // edits after the switch stay encrypted
  const k=await A.w.eval('SyncKeyStore').get();
  await A.w.ghPush([person('p1','Aoife'),person('p2','Bríd'),person('p3','Caoimhe')]);
  const after=gh.gists.get(g2).files['spinning-plates-encrypted.json'];
  check(!NAMES.test(after)&&(await A.w.openData(JSON.parse(after),k.key)).people.length===3,'a later change uploads encrypted and opens to 3 people');

  // ===== Device B (desktop): still on the old store, opens the app =====
  console.log('device B: following the move');
  const B=boot([person('p1','Aoife'),person('p2','Bríd')],{fetch:gh.fetch,local:local()});await B.wait(800);
  check(B.w.localStorage.getItem('rt:gist-id')===g2&&B.w.localStorage.getItem('rt:sync-encrypted')==='1','desktop followed the pointer to the encrypted store by itself');
  await openSettings(B);
  check(!!B.doc.querySelector('[data-sync-unlock]')&&/Locked/.test(B.root().textContent),'desktop shows "Enter your passphrase"');
  check(!/Show sync history/.test(B.root().textContent),'history is hidden while locked');
  const bin=B.doc.querySelector('[data-sync-unlock] input');
  await typeInto(B,bin,'lighthouse orange piano 17');await B.click(B.byText('button',/^\s*Unlock\s*$/));await B.wait(400);
  check(/does not unlock your data/.test(B.root().textContent),'wrong passphrase on the desktop: clear message, still locked');
  await typeInto(B,bin,PASS);await B.click(B.byText('button',/^\s*Unlock\s*$/));
  await B.until(()=>!B.doc.querySelector('[data-sync-unlock]'),20000);await B.wait(500);
  check(B.stored().length===3&&B.stored().some(p=>p.name==='Caoimhe'),'right passphrase: desktop unlocked and downloaded the 3 people');
  check(!!B.doc.querySelector('[data-encrypted-status]'),'desktop now shows "Encrypted"');
  check(!NAMES.test(gh.gists.get(g1).files['relationship-tracker-data.json']),'desktop never wrote readable data back to the old Gist');

  // ===== Device C: open before the switch, edits after it =====
  console.log('device C: mid-session edit after the switch');
  const gh2=makeGitHub();
  const h1=(await (await gh2.fetch(null,'https://api.github.com/gists',{method:'POST',body:JSON.stringify({description:'Spinning Plates: private data store (do not edit by hand)',public:false,files:{'relationship-tracker-data.json':{content:JSON.stringify({updatedAt:'2026-12-01T10:00:00.000Z',people:[person('p1','Aoife')]})}}})})).json()).id;
  const loc2={'rt:gh-token':'ghp_test','rt:gist-id':h1,'rt:last-pull':'2026-12-01T10:00:00.000Z'};
  const C=boot([person('p1','Aoife')],{fetch:gh2.fetch,local:{...loc2}});await C.wait(600);
  const D=boot([person('p1','Aoife')],{fetch:gh2.fetch,local:{...loc2}});await D.wait(600);
  await D.w.enableSyncEncryption(PASS,[person('p1','Aoife')]);
  // C, still unaware, saves a change
  let code='';try{await C.w.ghPush([person('p1','Aoife'),person('p9','Bríd')])}catch(e){code=e.code}
  check(code==='NEED_PASSPHRASE','a device that missed the switch refuses to upload readable data and asks for the passphrase');
  check(!NAMES.test(gh2.gists.get(h1).files['relationship-tracker-data.json']),'…and the emptied old Gist stays empty');

  // ===== Deleting the old copy =====
  console.log('delete old copy');
  const del=A.doc.querySelector('[data-old-copy] button');
  await A.click(del);check(/permanently delete/.test(A.doc.querySelector('[data-old-copy]').textContent),'delete needs a second, explicit confirmation');
  await A.click(A.doc.querySelector('[data-old-copy] button'));await A.wait(300);
  check(gh.gists.get(g1).deleted===true&&!gh.gists.get(g2).deleted,'old Gist deleted; the encrypted one untouched');
  check(/has been deleted/.test(A.root().textContent),'confirms the deletion');

  // ===== A brand-new device after the old copy is gone =====
  console.log('new device');
  const E=boot([],{fetch:gh.fetch});await E.wait(400);
  await openSettings(E);
  E.type(E.doc.querySelector('input[placeholder^="github_pat"]'),'ghp_test');await E.click(E.byText('button',/Turn on sync/));
  await E.until(()=>E.doc.querySelector('[data-sync-unlock]'),20000);
  check(E.w.localStorage.getItem('rt:gist-id')===g2,'a new device finds the encrypted store on its own');
  E.type(E.doc.querySelector('[data-sync-unlock] input'),PASS);await E.click(E.byText('button',/^\s*Unlock\s*$/));
  await E.until(()=>E.stored()&&E.stored().length===3,20000);
  check(E.stored().length===3,'and opens it with the passphrase');

  // ===== A device whose stored Gist was deleted =====
  const F=boot([person('p1','Aoife')],{fetch:gh.fetch,local:{'rt:gh-token':'ghp_test','rt:gist-id':g1,'rt:last-pull':'2026-12-01T10:00:00.000Z'}});await F.wait(800);
  check(F.w.localStorage.getItem('rt:gist-id')===g2,'a device still pointing at the deleted old Gist finds the new one instead of failing');

  // ===== Failure path: the new copy doesn't read back → nothing switched =====
  console.log('failure path');
  const gh3=makeGitHub();
  const j1=(await (await gh3.fetch(null,'https://api.github.com/gists',{method:'POST',body:JSON.stringify({description:'Spinning Plates: private data store (do not edit by hand)',public:false,files:{'relationship-tracker-data.json':{content:JSON.stringify({updatedAt:'2026-12-01T10:00:00.000Z',people:[person('p1','Aoife')]})}}})})).json()).id;
  const G=boot([person('p1','Aoife')],{fetch:gh3.fetch,local:{'rt:gh-token':'ghp_test','rt:gist-id':j1,'rt:last-pull':'2026-12-01T10:00:00.000Z'}});await G.wait(600);
  const origFetch=gh3.fetch;let created=null;
  // corrupt the read-back of whatever new gist gets created
  const wrapped=async(w,url,init={})=>{const r=await origFetch(w,url,init);if((init.method||'GET')==='POST'){const b=await r.json();created=b.id;gh3.tamper(created);return {ok:true,status:201,json:async()=>b}}return r};
  G.w.fetch=(...a)=>wrapped(G.w,...a);
  let err='';try{await G.w.enableSyncEncryption(PASS,[person('p1','Aoife')])}catch(e){err=e.code||e.message}
  check(!!err,'a corrupted read-back stops the switch ('+err+')');
  check(G.w.localStorage.getItem('rt:gist-id')===j1&&G.w.localStorage.getItem('rt:sync-encrypted')!=='1','…the device stays on its old store');
  check(NAMES.test(gh3.gists.get(j1).files['relationship-tracker-data.json']),'…and the old store was not emptied, so nothing is stranded');

  // ===== Backups =====
  console.log('backups');
  let saved='';
  A.w.showSaveFilePicker=async()=>({createWritable:async()=>({write:async b=>{saved=await new Promise(r=>{const fr=new A.w.FileReader();fr.onload=()=>r(fr.result);fr.readAsText(b)})},close:async()=>{}})});
  await A.click(A.byText('button',/^\s*Export backup\s*$/));await A.wait(400);
  check(!!saved&&!NAMES.test(saved)&&JSON.parse(saved).format==='spinning-plates-encrypted'&&JSON.parse(saved).kind==='backup','an exported backup is encrypted — no names readable in the file');
  check(/encrypted with your passphrase/.test((A.doc.querySelector('[data-export-outcome]')||{}).textContent||''),'export confirms it was encrypted');
  // import on a device that has never had the key
  const H=boot([],{});await H.wait(400);await openSettings(H);
  const inp=H.doc.querySelector('input[type=file][accept*="json"]');
  const f=new H.w.File([saved],'backup.json',{type:'application/json'});H.setFiles(inp,[f]);
  await H.until(()=>H.doc.querySelector('[data-locked-backup]'),10000);
  check(true,'importing an encrypted backup asks for the passphrase');
  H.type(H.doc.querySelector('[data-locked-backup] input'),'not the passphrase');await H.click(H.byText('button',/Open backup/));await H.wait(400);
  check(/does not open this backup/.test(H.root().textContent),'wrong passphrase: refused clearly');
  H.type(H.doc.querySelector('[data-locked-backup] input'),PASS);await H.click(H.byText('button',/Open backup/));
  await H.until(()=>!H.doc.querySelector('[data-locked-backup]'),10000);await H.wait(200);
  check(/Caoimhe|3 people|people/.test(H.root().textContent),'right passphrase: the backup opens to its preview');

  // ===== History restore still works on the encrypted store =====
  await A.click(A.byText('button',/Show sync history/));await A.until(()=>A.doc.querySelector('.max-h-64 button'),10000);
  await A.click(A.doc.querySelector('.max-h-64 button'));await A.until(()=>/Holds \d+/.test(A.root().textContent),10000);
  check(/Holds 3 people/.test(A.root().textContent)&&/Caoimhe/.test(A.root().textContent),'sync history opens encrypted versions');

  const all=[A,B,C,D,E,F,G,H].flatMap(x=>x.errs);
  check(!all.length,'no runtime errors '+JSON.stringify(all.slice(0,3)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
