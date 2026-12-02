// build.js — app.html (source, <script type="text/babel">) -> dist.html
const fs=require('fs'),babel=require('@babel/core');
const STAMP_OVERRIDE=process.env.STAMP; // for round-trip verification only
function dublinStamp(){
  const d=new Date();
  const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Dublin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,timeZoneName:'short'}).formatToParts(d);
  const g=t=>f.find(p=>p.type===t).value;
  let tz=g('timeZoneName'); if(tz==='GMT+1')tz='IST';
  return `${g('year')}-${g('month')}-${g('day')} ${g('hour')}:${g('minute')} ${tz}`;
}
const src=fs.readFileSync(process.argv[2]||'app.html','utf8');
const OPEN='<script type="text/babel">';
const o=src.indexOf(OPEN); if(o<0)throw new Error('no text/babel block');
const c=src.indexOf('</script>',o+OPEN.length);
const head=src.slice(0,o), tail=src.slice(c+9);
let jsx=src.slice(o+OPEN.length,c).replace(/^\n/,'').replace(/\n$/,'');
const n=(jsx.match(/__BUILD_STAMP__/g)||[]).length;
if(n!==1)throw new Error('__BUILD_STAMP__ count '+n+' (expected 1)');
const stamp=STAMP_OVERRIDE||dublinStamp();
const compiled=babel.transformSync(jsx.replace('__BUILD_STAMP__',stamp),{presets:[['@babel/preset-react',{runtime:'classic',development:false}]],babelrc:false,configFile:false,compact:false}).code;
const react=fs.readFileSync('vendor/react.production.min.js','utf8');
const rdom=fs.readFileSync('vendor/react-dom.production.min.js','utf8');
const esc=s=>s.replace(/<\/script>/g,'<\\/script>');
const out=head+'<script>'+react+'</script>\n<script>'+rdom+'</script>\n<script type="text/plain" id="jsx-source">'+esc(jsx)+'</script>\n<script>'+esc(compiled)+'</script>'+tail;
// parse-check every script block (sequential scan)
let i=0,k=0;
while(true){const so=out.indexOf('<script',i);if(so<0)break;const se=out.indexOf('>',so);const sc=out.indexOf('</script>',se);const tag=out.slice(so,se+1);const body=out.slice(se+1,sc);
  if(!/text\/plain/.test(tag)){try{babel.parseSync(body,{babelrc:false,configFile:false,sourceType:'script'})}catch(e){throw new Error('script block '+k+' fails to parse: '+e.message)}}
  k++;i=sc+9;}
if(k!==4)throw new Error('expected 4 script blocks, got '+k);
fs.writeFileSync('dist.html',out);
console.log('dist.html written',out.length,'bytes, stamp',stamp,', blocks',k);
