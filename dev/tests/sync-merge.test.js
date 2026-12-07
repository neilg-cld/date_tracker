// Two devices, one synced store. An upload combines with what is already in
// sync instead of overwriting it. This is the Rachael bug: a copy left open on
// a second device saved over a record added on the first.
const {boot,check,done}=require('./harness');
// A request left hanging lets node exit quietly mid-test: that must count as a failure.
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});

function makeGitHub(){
  const gists=new Map();const clone=o=>JSON.parse(JSON.stringify(o));
  const view=g=>({id:g.id,description:g.description,files:Object.fromEntries(Object.entries(g.files).map(([k,v])=>[k,{filename:k,content:v,truncated:false}]))});
  const res=(status,body)=>({ok:status>=200&&status<300,status,json:async()=>clone(body),text:async()=>JSON.stringify(body)});
  let hang=false;
  async function fetch(w,url,init={}){
    const u=new URL(url);const method=(init.method||'GET').toUpperCase();const path=u.pathname;const body=init.body?JSON.parse(init.body):null;
    if(hang)return new Promise((ok,fail)=>{if(init.signal)init.signal.addEventListener('abort',()=>{const e=new Error('aborted');e.name='AbortError';fail(e)})});
    if(path==='/user')return res(200,{login:'tester'});
    const m=path.match(/^\/gists\/([^/]+)(?:\/(commits|[^/]+))?$/);if(!m)return res(404,{});
    const g=gists.get(m[1]);if(!g)return res(404,{});
    if(m[2]==='commits')return res(200,[...g.history].reverse().map(h=>({version:h.version,committed_at:h.at,change_status:{additions:1,deletions:1}})));
    if(m[2]){const h=g.history.find(x=>x.version===m[2]);return h?res(200,view({...g,files:h.files})):res(404,{});}
    if(method==='GET')return res(200,view(g));
    if(method==='PATCH'){Object.entries(body.files).forEach(([k,v])=>{g.files[k]=v.content});g.history.push({version:'v'+(g.history.length+1),at:new Date(Date.now()+g.history.length*1000).toISOString(),files:clone(g.files)});return res(200,view(g));}
    return res(405,{});
  }
  return {fetch,gists,setHang:v=>{hang=v}};
}
const FILE='relationship-tracker-data.json';
const person=(id,name,extra={})=>({id,name,stage:'Talking Stage',dateMet:'2026-10-01',dates:[],conversationDays:[],notes:'',...extra});
const local={'rt:gh-token':'tok','rt:gist-id':'g1'};
const stored=gh=>JSON.parse(gh.gists.get('g1').files[FILE]);
const names=list=>list.map(p=>p.name).sort().join(',');

async function addByHand(u,name){
  await u.click(u.byText('button',/^\s*Add\s*$/));await u.wait(100);
  u.type(u.doc.querySelector('input[autocomplete="off"]'),name);
  await u.click(u.doc.querySelector('[data-rating=physical] button[aria-label="3 stars"]'));
  await u.click(u.doc.querySelector('[data-rating=profile] button[aria-label="3 stars"]'));
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  await u.click(u.byText('button',/All people/));await u.wait(100);
}
async function editNotes(u,name,text){
  await u.click(u.byText('button',new RegExp(name)));await u.wait(150);
  await u.click([...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')));await u.wait(100);
  u.type(u.doc.querySelector('textarea'),text);
  await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(150);
  await u.click(u.byText('button',/All people/));await u.wait(100);
}
const settle=u=>u.wait(3200);   // the upload goes 2.5s after the last change

(async()=>{
  const gh=makeGitHub();
  gh.gists.set('g1',{id:'g1',description:'store',files:{[FILE]:JSON.stringify({updatedAt:'2026-12-01T10:00:00.000Z',people:[person('a','Aoife',{notes:'Original A'}),person('b','Bríd',{notes:'Original B'})]})},history:[]});

  console.log('the Rachael case');
  const A=boot([],{fetch:gh.fetch,local});const B=boot([],{fetch:gh.fetch,local});
  await A.wait(600);await B.wait(600);
  check(names(A.stored())==='Aoife,Bríd'&&names(B.stored())==='Aoife,Bríd','both devices start from the synced copy');
  await addByHand(A,'Rachael');await settle(A);
  check(names(stored(gh).people)==='Aoife,Bríd,Rachael','phone adds Rachael; she is in sync');
  // B was opened before and never looked again — it edits someone else.
  await editNotes(B,'Aoife','Met her sister');await settle(B);
  const after=stored(gh).people;
  check(names(after)==='Aoife,Bríd,Rachael','the other device saves: Rachael is still in sync');
  check(after.find(p=>p.name==='Aoife').notes==='Met her sister','and its own edit is in too');
  check(names(B.stored())==='Aoife,Bríd,Rachael'&&/added from your other device/.test(B.root().textContent),'the other device now has Rachael as well, and says so');

  console.log('edits to the same person');
  await editNotes(A,'Bríd','Phone edit');await settle(A);
  // B's copy of Bríd is older; B edits Aoife again.
  await editNotes(B,'Aoife','Second edit');await settle(B);
  const s2=stored(gh).people;
  check(s2.find(p=>p.name==='Bríd').notes==='Phone edit','an older copy of her on the other device does not undo a newer edit');

  console.log('deleting');
  await A.click(A.byText('button',/Bríd/));await A.wait(150);
  await A.click(A.root().querySelector('button.hover\\:text-red-700')||[...A.root().querySelectorAll('button')].find(b=>b.className.includes('hover:text-red-700')));await A.wait(100);
  await A.click(A.byText('button',/Delete her record/));await A.wait(150);await settle(A);
  check(!stored(gh).people.some(p=>p.name==='Bríd')&&stored(gh).deleted&&stored(gh).deleted.b,'a deletion syncs, with a record of it');
  await editNotes(B,'Aoife','Third edit');await settle(B);
  check(!stored(gh).people.some(p=>p.name==='Bríd'),'the other device, which still had her, does not bring her back');
  check(!B.stored().some(p=>p.name==='Bríd'),'and drops her itself');

  console.log('restoring from history');
  await B.click(B.doc.querySelector('[aria-label="Settings"]'));await B.wait(150);
  await B.click(B.byText('button',/Show sync history/));await B.wait(300);
  const versions=[...B.doc.querySelectorAll('button')].filter(b=>/lines|revision/.test(b.textContent));
  await B.click(versions[versions.length-1]);await B.wait(300);
  check(/Bríd/.test(B.root().textContent),'an old version still holds her');
  await B.click(B.byText('button',/Merge this version in/));await B.wait(200);await settle(B);
  check(stored(gh).people.some(p=>p.name==='Bríd'),'merging it in brings her back, past the deletion record');
  check(stored(gh).people.find(p=>p.name==='Aoife').notes==='Third edit','and does not roll back anyone else');

  console.log('coming back to the app');
  await addByHand(A,'Ciara');await settle(A);
  check(!B.stored().some(p=>p.name==='Ciara'),'(the other device has not seen her yet)');
  B.doc.dispatchEvent(new B.w.Event('visibilitychange'));
  Object.defineProperty(B.doc,'hidden',{configurable:true,get:()=>true});B.doc.dispatchEvent(new B.w.Event('visibilitychange'));
  const realNow=B.w.Date.now;B.w.Date.now=()=>realNow()+120000;
  Object.defineProperty(B.doc,'hidden',{configurable:true,get:()=>false});B.doc.dispatchEvent(new B.w.Event('visibilitychange'));
  B.w.Date.now=realNow;
  await B.until(()=>B.stored().some(p=>p.name==='Ciara'),5000);
  check(B.stored().some(p=>p.name==='Ciara'),'back after a while: it catches up before anything is edited');

  console.log('GitHub not answering');
  const C=boot([person('a','Aoife')],{fetch:gh.fetch,local:{...local}});await C.wait(800);
  gh.setHang(true);
  let err=null;try{await C.w.eval('fetchWithTimeout')('https://api.github.com/gists/g1',{},80)}catch(e){err=e}
  gh.setHang(false);
  check(err&&/did not answer in time/.test(err.message),'a request GitHub never answers ends in an error to retry, not an endless "Syncing"');
  check(!A.errs.length&&!B.errs.length,'no runtime errors '+JSON.stringify([...A.errs,...B.errs].slice(0,2)));
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
