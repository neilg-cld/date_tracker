const fs=require('fs');
const html=fs.readFileSync(process.argv[2],'utf8');
// sequential scan of <script ...> blocks
let i=0, blocks=[];
while(true){
  const o=html.indexOf('<script',i); if(o<0)break;
  const oe=html.indexOf('>',o);
  const c=html.indexOf('</script>',oe);
  blocks.push({open:html.slice(o,oe+1),start:o,bodyStart:oe+1,end:c,body:html.slice(oe+1,c)});
  i=c+9;
}
console.log('blocks:',blocks.map(b=>b.open.slice(0,60)+' len='+b.body.length).join('\n'));
const src=blocks.find(b=>/id="jsx-source"/.test(b.open));
const jsx=src.body.replace(/<\\\/script>/g,'</script>');
// head = everything up to first script block
const head=html.slice(0,blocks[0].start);
const tail=html.slice(blocks[blocks.length-1].end+9);
fs.writeFileSync('head.html',head);fs.writeFileSync('tail.html',tail);
fs.writeFileSync('app.jsx',jsx);
const app=head+'<script type="text/babel">\n'+jsx+'\n</script>'+tail;
fs.writeFileSync('app.html',app);
console.log('jsx len',jsx.length);
