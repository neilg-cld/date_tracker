// Home list: "Last contact" means real contact in the past, never a booked date.
const {boot,check,done}=require('./harness');
(async()=>{const u=boot([]);await u.wait(300);const w=u.w;const T=w.eval('TODAY()');
 check(w.pastDayLabel(T)==='today'&&w.pastDayLabel(w.shiftDate(T,-1))==='yesterday'&&/^[A-Z]/.test(w.pastDayLabel(w.shiftDate(T,-3)))&&/\d/.test(w.pastDayLabel(w.shiftDate(T,-10))),'past labels: today, yesterday, a capitalised weekday, then a date');
 const v=boot([{id:'a',name:'A',stage:'Dating',dateMet:w.shiftDate(T,-20),dates:[{id:'d',date:w.shiftDate(T,3),status:'Upcoming'}],conversationDays:[{date:w.shiftDate(T,-1),summary:'x',points:[]}]},{id:'c',name:'C',stage:'New match',dateMet:T,dates:[],conversationDays:[]}]);await v.wait(400);
 const t=v.root().textContent;
 check(/Last contact yesterday/.test(t),'a date booked in 3 days is not shown as activity; last contact is yesterday');
 check(!/Active today|Active [a-z]/.test(t)&&(t.match(/Last contact/g)||[]).length===1,'a brand-new match with no contact shows no activity line');
 done()})().catch(e=>{console.error(e);process.exit(1)});
