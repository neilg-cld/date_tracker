// 4.6: Highlights (swipe cards safe to show a friend), the backup folder,
// and the start date being the match/met date.
const {boot,check,done}=require('./harness');
let finished=false;process.on('exit',()=>{if(!finished){console.log('FAIL test ended early');process.exitCode=1}});
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};
const H=list=>list.map(([stage,n])=>({stage,date:day(n)}));
const chat=(n,from='she')=>({date:day(n),headline:'x',points:[{id:'c'+n+from,from,point:'hi',date:day(n)}]});
const done3=n=>Array.from({length:n},(_,k)=>({id:'d'+k,date:day(-60+k*5),status:'Completed'}));
const P=(id,name,start,extra={})=>({id,name,dateMet:day(start),stage:'New match',stageHistory:H([['New match',start]]),dates:[],conversationDays:[],
  profile:{age:'34',location:'Dublin',jobTitle:'Nurse',bio:'private'},notes:'secret note',...extra});

(async()=>{
  let u=boot([]);await u.wait(300);const L=p=>u.w.eval('highlightLine')(p);

  console.log('the line');
  check(L(P('a','A',-100,{stage:'Ended',endReason:'Ghosted',dates:done3(3),conversationDays:[chat(-90)]}))==='3 dates, then ghosted','3 dates, then ghosted');
  check(L(P('a','A',-100,{stage:'Ended',dates:done3(1),conversationDays:[chat(-90)]}))==='1 date, then it fizzled','1 date, then it fizzled');
  check(L(P('a','A',-100,{stage:'Ended',endReason:'They ended it',dates:done3(2)}))==='2 dates, then she ended it','2 dates, then she ended it');
  check(L(P('a','A',-100,{stage:'Ended',conversationDays:[chat(-95,'me')]}))==='No reply to opener','only your messages: no reply to opener');
  check(L(P('a','A',-100,{stage:'Ended',conversationDays:[chat(-95)]}))==='Fizzled before a date','chatted, never met: fizzled before a date');
  check(L(P('a','A',-100,{stage:'Ended'}))==='Never got going','nothing at all');
  check(L(P('a','A',-10))==='Just matched'&&L(P('a','A',-10,{conversationDays:[chat(-9,'me')]}))==='Waiting on a reply'&&L(P('a','A',-10,{conversationDays:[chat(-9)]}))==='Chatting away','live and early');
  check(L(P('a','A',-30,{stage:'Dating',dates:done3(2)}))==='2 dates so far'&&L(P('a','A',-30,{dates:[{date:day(4),status:'Upcoming'}]}))==='First date booked','dating');
  check(L(P('a','A',-300,{stage:'Relationship',stageHistory:H([['Dating',-300],['Relationship',-200]])}))==='Together 7 months','together N months');
  check(L(P('a','A',-900,{stage:'Ended',stageHistory:H([['Relationship',-900],['Ended',-600]]),endDate:day(-600),endDateSource:'manual'}))==='10 months together','an ended relationship');
  check(L(P('a','A',-4000,{stage:'Married',stageHistory:H([['Married',-3000]])}))==='Married since '+day(-3000).slice(0,4),'married since');
  check(L(P('a','A',-4000,{stage:'Divorced'}))==='Married, then divorced','divorced');
  check(L(P('a','A',-100,{sex:'male',stage:'Ended',endReason:'They ended it',dates:done3(1)}))==='1 date, then he ended it','pronouns follow');
  check(L(P('a','A',-100,{stage:'Ended',dates:done3(1),highlight:'1 date, no chemistry'}))==='1 date, no chemistry','your own line wins');
  const all=[P('a','A',-100,{stage:'Ended',endReason:'Ghosted',dates:done3(3)}),P('a','A',-30,{stage:'Dating',dates:done3(2)}),P('a','A',-10)].map(L);
  check(all.every(l=>l.split(/\s+/).length<=5),'five words or fewer: '+all.join(' / '));

  console.log('the page');
  const people=[P('old','Annette',-100,{stage:'Ended',endReason:'Ghosted',dates:done3(3),endDate:day(-50),endDateSource:'manual'}),
    P('new','Emily',-10,{conversationDays:[chat(-9,'me')]}),P('mid','Dominika',-40,{stage:'Dating',dates:done3(2)}),
    {id:'nod',name:'Undated',stage:'New match',dates:[]}];
  u=boot(people);await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.wait(100);
  await u.click(u.doc.querySelector('[data-open-highlights]'));await u.wait(200);
  const name=()=>u.doc.querySelector('[data-highlight-name]').textContent;
  check(!!u.doc.querySelector('[data-highlights]')&&name()==='Emily, 34','opens on the newest, with name and age');
  check(/Dublin/.test(u.doc.querySelector('[data-highlights]').textContent),'and where');
  const seen=[];for(let k=0;k<4;k++){seen.push(name());await u.click(u.doc.querySelector('[data-highlight-next]'));await u.wait(50);}
  check(seen.join('|')==='Emily, 34|Dominika, 34|Annette, 34|Undated','newest to oldest; no date at all goes last');
  check(u.doc.querySelector('[data-highlight-next]').disabled,'stops at the oldest');
  const txt=u.doc.querySelector('[data-highlights]').textContent;
  check(!/secret note|Nurse|private/.test(txt),'nothing else shown: no notes, job or bio');
  // swipe back
  const card=()=>u.doc.querySelector('[data-highlight-card]');
  const ev=(t,x)=>card().dispatchEvent(new u.w.MouseEvent(t,{bubbles:true,clientX:x}));
  ['pointerdown'].forEach(t=>{const e=new u.w.Event(t,{bubbles:true});e.clientX=300;card().dispatchEvent(e)});
  {const e=new u.w.Event('pointermove',{bubbles:true});e.clientX=400;card().dispatchEvent(e)}await u.wait(30);
  {const e=new u.w.Event('pointerup',{bubbles:true});e.clientX=400;card().dispatchEvent(e)}await u.wait(80);
  check(name()==='Annette, 34','swipe right: back to newer');
  check(/Sept? \d{4} – (Sept?|Oct|Nov|Dec|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug) \d{4}|\w+ \d{4} – \w+ \d{4}/.test(u.doc.querySelector('[data-highlight-range]').textContent),'active dates shown as months');
  check(u.doc.querySelector('[data-highlight-line]').textContent==='3 dates, then ghosted','her line');
  const badge=u.doc.querySelector('[data-highlight-status]');
  check(badge&&badge.textContent==='Ended'&&badge.style.color==='rgb(255, 255, 255)','status badge on the card: Ended, readable on dark grey');
  const BS=u.w.eval('statusBadgeStyle');
  check(BS('Married').background===u.w.eval('TL_COLOURS')['Married']&&BS('Talking Stage').color==='#1c1917'&&BS('Relationship').color==='#ffffff','badge takes the timeline colour; dark text on light colours, white on dark');
  await u.click(u.doc.querySelector('[aria-label="Close highlights"]'));await u.wait(100);
  check(!u.doc.querySelector('[data-highlights]'),'closes');

  console.log('your own line, and it stays current');
  await u.click(u.byText('button',/Dominika/));await u.wait(200);
  await u.click([...u.root().querySelectorAll('button')].find(b=>b.querySelector('svg')&&b.className.includes('p-1.5')));await u.wait(150);
  const inp=u.doc.querySelector('[data-highlight-input]');
  check(inp&&/2 dates so far/.test(inp.closest('label').textContent),'Edit shows the automatic line as the default');
  u.type(inp,'Slow burn');await u.click(u.byText('button',/^\s*Save\s*$/));await u.wait(200);
  check(u.stored().find(p=>p.id==='mid').highlight==='Slow burn','saved');
  check(!u.errs.length,'no runtime errors '+JSON.stringify(u.errs.slice(0,2)));

  console.log('location without distances');
  const CL=x=>u.w.eval('cleanLocation')(x);
  check(CL('Dublin · 3 km away')==='Dublin'&&CL('Malahide, 5 miles away')==='Malahide'&&CL('Lives 12 km away · Swords')==='Swords'&&CL('Less than a mile away')===''&&CL('Dublin 6')==='Dublin 6','distances taken out; the place, postal districts included, kept');
  u=boot([P('x','Xena',-5,{profile:{age:'30',location:'Howth · 8 km away'}})]);await u.wait(400);
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-highlights]'));await u.wait(200);
  check(/Howth/.test(u.doc.querySelector('[data-highlights]').textContent)&&!/km/.test(u.doc.querySelector('[data-highlights]').textContent),'shown without the distance');

  console.log('editing the line on the card');
  // no lock set up: cannot edit here
  await u.click(u.doc.querySelector('[data-highlight-line]'));await u.wait(100);
  check(/turn on App lock/.test(u.doc.querySelector('[data-highlight-note]').textContent)&&!u.doc.querySelector('[data-highlight-editor]'),'no app lock: explains, no editing');
  // with a lock and fingerprint
  u=boot([P('x','Xena',-5,{stage:'Ended',endDate:day(-1),endDateSource:'manual',dates:done3(1)})],{local:{'rt:lock-hash':'h','rt:lock-salt':'s','rt:lock-cred':'c'}});await u.wait(400);
  const LK=u.w.eval('Lock');
  let bio=true;LK.biometricAvailable=()=>true;LK.verifyBiometric=async()=>bio;LK.check=async c=>c==='1234';
  // the app opens locked: unlock with the passcode first
  if(u.doc.querySelector('input[type=password]')){u.type(u.doc.querySelector('input[type=password]'),'1234');await u.click(u.byText('button',/Unlock/));await u.wait(200);}
  await u.click(u.byText('button',/Insights/));await u.click(u.doc.querySelector('[data-open-highlights]'));await u.wait(200);
  bio=false;
  await u.click(u.doc.querySelector('[data-highlight-line]'));await u.wait(100);
  check(!!u.doc.querySelector('[data-highlight-editor] input[type=password]')&&!u.doc.querySelector('[data-highlight-edit-input]'),'fingerprint not given: asks for the passcode, no editing yet');
  u.type(u.doc.querySelector('[data-highlight-editor] input[type=password]'),'0000');await u.click(u.byText('[data-highlight-editor] button',/Unlock/));await u.wait(100);
  check(/not right/.test(u.doc.querySelector('[data-highlight-note]').textContent)&&!u.doc.querySelector('[data-highlight-edit-input]'),'wrong passcode: still no editing');
  await u.click(u.byText('[data-highlight-editor] button',/Cancel/));await u.wait(50);
  bio=true;
  await u.click(u.doc.querySelector('[data-highlight-line]'));await u.wait(100);
  const ed=u.doc.querySelector('[data-highlight-edit-input]');
  check(ed&&ed.value==='1 date, then it fizzled','fingerprint given: the line opens for editing');
  u.type(ed,'1 date, no chemistry');await u.click(u.doc.querySelector('[data-highlight-save]'));await u.wait(200);
  check(u.doc.querySelector('[data-highlight-line]').textContent==='1 date, no chemistry'&&u.stored()[0].highlight==='1 date, no chemistry','saved, and shown at once');
  bio=false;
  await u.click(u.doc.querySelector('[data-highlight-line]'));await u.wait(100);
  check(!!u.doc.querySelector('[data-highlight-edit-input]'),'once unlocked, stays unlocked until Highlights is closed');
  u.type(u.doc.querySelector('[data-highlight-edit-input]'),'');await u.click(u.doc.querySelector('[data-highlight-save]'));await u.wait(200);
  check(u.stored()[0].highlight===''&&u.doc.querySelector('[data-highlight-line]').textContent==='1 date, then it fizzled','cleared: back to the automatic line');

  console.log('start date');
  u=boot([P('ann','Annette',0,{dateMet:'2026-09-04',relStart:'2026-09',relStartSource:'manual',conversationDays:[chat(-200)]})]);await u.wait(400);
  check(u.stored()[0].relStart===''&&u.w.eval('relStartDate')(u.stored()[0])==='2026-09-04','Annette: starts 4 Sep (matched), not 1 Sep, even with an older chat logged');
  await u.click(u.byText('button',/Annette/));await u.wait(200);
  check(/4 Sept? 2026 –/.test(u.root().textContent),'her page header agrees with her card');

  console.log('backup folder');
  const writes={};
  const fakeDir={name:'Backups',queryPermission:async()=>'prompt',requestPermission:async()=>'granted',
    getFileHandle:async(n)=>({createWritable:async()=>({write:async b=>{writes[n]=await b.text()},close:async()=>{}})})};
  u=boot([P('a','A',-10)]);await u.wait(400);
  u.w.showDirectoryPicker=async()=>fakeDir;
  const BF=u.w.eval('BackupFolder');
  check(BF.supported(),'folder supported where the browser has it');
  check(await BF.write(fakeDir,'x.json','{}','application/json')==='saved'&&writes['x.json']==='{}','writes into the folder, asking for access if needed');
  check(await BF.write({...fakeDir,requestPermission:async()=>'denied'},'y.json','{}','application/json')==='denied','access refused: says so');
  BF.get=async()=>fakeDir;
  let picked=0;u.w.showSaveFilePicker=async()=>{picked++;throw Object.assign(new Error('x'),{name:'AbortError'})};
  await u.click(u.doc.querySelector('[aria-label="Settings"]'));await u.until(()=>u.doc.querySelector('[data-backup-folder]'));await u.wait(100);
  check(/Backups save to Backups/.test(u.doc.querySelector('[data-backup-folder]').textContent),'Settings shows the folder');
  await u.click(u.byText('button',/Export backup/));await u.until(()=>u.doc.querySelector('[data-export-outcome]'));
  const fname=Object.keys(writes).find(k=>k.startsWith('spinning-plates-backup'));
  check(fname==='spinning-plates-backup-'+u.w.eval('TODAY()')+'.json'&&JSON.parse(writes[fname]).people.length===1,'Export writes a dated backup straight into the folder');
  check(picked===0&&/saved to Backups/.test(u.doc.querySelector('[data-export-outcome]').textContent),'no "save where?" prompt, and it says where');
  // no support: says so
  u=boot([]);await u.wait(300);delete u.w.showDirectoryPicker;
  await u.click(u.doc.querySelector('[aria-label="Settings"]'));await u.until(()=>u.doc.querySelector('[data-backup-folder]'));
  check(/cannot keep a backup folder/.test(u.doc.querySelector('[data-backup-folder]').textContent),'a browser without folders: says so, asks each time');
  finished=true;
  done();
})().catch(e=>{console.error(e);process.exit(1)});
