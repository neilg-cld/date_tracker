// The person page: what is pending first, then the timeline, then the reads,
// then reference material folded away. Date history lives in the timeline.
const {boot,check,done}=require('./harness');
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return iso(d)};

const chatDay=(date,headline,followUp,extra={})=>({date,headline,highlights:[],followUp,condensed:'model',summary:headline,points:[{id:date+'p',from:'she',point:'x',date}],...extra});
const person=()=>({id:'p1',name:'Test Contact',stage:'Dating',dateMet:day(-24),
  origin:{how:'app',app:'Hinge',firstMove:'her',source:'profile'},meetingChannel:'Hinge',
  stageHistory:[{stage:'New match',date:day(-24)},{stage:'Dating',date:day(-10)}],
  dates:[
    {id:'d1',date:day(-10),time:'19:30',location:'Kaph',venues:'Kaph, then a walk',status:'Completed',chemistry:4,notes:'Easy conversation, two hours.'},
    {id:'d2',date:day(-2),location:'Bewleys',status:'Upcoming'},
    {id:'d3',date:day(3),time:'20:00',location:'The Library Bar',status:'Upcoming'},
  ],
  conversationDays:[
    chatDay(day(-40),'Old day.','Something from long ago'),
    chatDay(day(-8),'She asked when you are free.','Lock in a second date'),
    chatDay(day(-3),'Short replies, then she apologised.','Ask how the week ended'),
    chatDay(day(-1),'She confirmed Friday.',null,{followUp:'Already handled',followUpDone:true}),
  ],
  profile:{age:'34',location:'Dublin'},photos:[]});

(async()=>{
  const u=boot([person()]);await u.wait(400);
  await u.click(u.byText('button',/Test Contact/));await u.wait(300);
  const order=[...u.root().querySelectorAll('h2,h3,[data-fold] > button > span:first-child')].map(h=>h.textContent.trim());
  check(JSON.stringify(order)===JSON.stringify(['Test Contact','Next up','Timeline',"Coach's read",'Ask the coaches','Your side','Relationship timeline','Profile','Photos']),
    'section order: Next up, Timeline, Coach\'s read, Ask, Your side, stages, Profile, Photos — got '+order.join(' > '));
  check(!/Date history/.test(u.root().textContent),'the separate Date history list is gone');

  // ----- header -----
  const head=u.root().querySelector('h2').closest('div.bg-white')||u.root();
  check(/Matched on Hinge, \d{1,2} \w{3} \d{4} · she liked you first/.test(u.root().textContent),'one origin line with the date: "Matched on Hinge, 11 Nov 2026 · she liked you first"');
  check(!/\d{4}-\d{2}-\d{2}/.test(u.root().textContent.replace(/data-[\s\S]*/,'')),'no raw YYYY-MM-DD dates anywhere on the page');
  check((u.root().textContent.match(/One date/gi)||[]).length===0&&(u.root().textContent.match(/\b1 date\b/gi)||[]).length===1,'the date count appears once ("1 date"), not also as "One date"');

  // ----- Next up -----
  const nu=u.doc.querySelector('[data-next-up]');
  check(/2nd date · .* at 20:00/.test(nu.querySelector('[data-next-date]').textContent)&&/The Library Bar/.test(nu.textContent),'next date shown as the 2nd date (the unconfirmed past one does not take a number)');
  check(/Did your date on .* at Bewleys happen\?/.test(nu.textContent),'the past date still marked booked is asked about in Next up');
  check(!nu.querySelector('[data-follow-ups]')&&!/Ask how the week ended|Lock in a second date/.test(nu.textContent),'no follow-ups from the chat record in Next up — advice comes only from the coaches');
  check(/From the coaches/.test(nu.textContent)&&/No read yet, so no advice/.test(nu.textContent),'with no coach read, Next up says there is no advice yet');

  // ----- timeline holds the dates -----
  const tl=[...u.root().querySelectorAll('h3')].find(h=>h.textContent.trim()==='Timeline').parentElement;
  check(/1st date/i.test(tl.textContent)&&/Kaph, then a walk/.test(tl.textContent)&&/Easy conversation, two hours\./.test(tl.textContent),'the timeline date card shows the 1st-date label, the venues and your written account');
  check(/did it happen\?/.test(tl.textContent),'the unconfirmed past date reads "did it happen?" in the timeline, not "booked"');
  check(tl.querySelectorAll('[data-timeline-actions] button').length===3&&/Chat\s*Date\s*Write up/.test(tl.querySelector('[data-timeline-actions]').textContent),'Chat, Date and Write up sit in one row');
  await u.click([...tl.querySelectorAll('[data-timeline-actions] button')].find(b=>b.getAttribute('aria-label')==='Add date'));await u.wait(150);
  check(/Location \*/.test(u.doc.body.textContent),'Add date in the timeline opens the date form');
  await u.click(u.byText('button',/^\s*Cancel\s*$/));await u.wait(100);
  const del=[...tl.querySelectorAll('button[aria-label="Delete date"]')];
  check(del.length===2,'each past date in the timeline can be deleted from its card');
  await u.click(del[0]);await u.wait(100);
  check(/Delete this date\?/.test(u.doc.body.textContent),'deleting asks first');
  await u.click(u.byText('button',/^\s*Delete date\s*$/));await u.wait(200);
  s=u.stored()[0];
  check(s.dates.length===2&&!s.dates.some(d=>d.id==='d1'),'confirmed delete removes it');

  // ----- folds -----
  check(!/Dublin/.test([...u.root().querySelectorAll('[data-fold="profile"]')][0].textContent)&&/2 details/.test(u.root().textContent),'Profile is folded, with a count ("2 details")');
  await u.click(u.doc.querySelector('[data-fold="profile"] > button'));
  check(/Dublin/.test(u.doc.querySelector('[data-fold="profile"]').textContent),'and opens on tap');

  // ----- nothing pending -----
  const v=boot([{id:'p2',name:'Quiet One',stage:'Talking Stage',dates:[],conversationDays:[chatDay(day(-9),'Last chat.',null)]}]);await v.wait(400);
  await v.click(v.byText('button',/Quiet One/));await v.wait(200);
  const nu2=v.doc.querySelector('[data-next-up]');
  check(/No date booked\. Last contact/.test(nu2.textContent)&&!!v.byText('[data-next-up] button',/Add a date/),'with no date booked: when you last spoke, and "Add a date"');

  check(![u,v].some(x=>x.errs.length),'no runtime errors '+JSON.stringify([...u.errs,...v.errs].slice(0,2)));
  done();
})().catch(e=>{console.error(e);process.exit(1)});
