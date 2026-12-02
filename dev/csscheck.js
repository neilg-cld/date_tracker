// csscheck.js — every class used in className (and *Class/*ClassName props/vars) must exist in <style id="tw">
const fs=require('fs'),babel=require('@babel/core'),traverse=require('@babel/traverse').default;
const src=fs.readFileSync(process.argv[2]||'app.html','utf8');
const css=src.match(/<style id="tw">([\s\S]*?)<\/style>/)[1];
const defined=new Set();
for(const m of css.matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)/g))defined.add(m[1].replace(/\\(.)/g,'$1'));
const O='<script type="text/babel">';const o=src.indexOf(O);const jsx=src.slice(o+O.length,src.indexOf('</script>',o+O.length));
const ast=babel.parseSync(jsx,{presets:[['@babel/preset-react',{runtime:'classic'}]],babelrc:false,configFile:false});
const used=new Map();
const isClassKey=n=>n&&(/^className$/.test(n)||/(Class|ClassName|Cls|cls)$/.test(n)||/^(box|dot|badge|pill|chip)$/.test(n));
function collect(node){ if(!node)return;
  traverse(node,{noScope:true,
    StringLiteral(p){add(p.node.value,p.node.loc)},
    TemplateElement(p){add(p.node.value.cooked,p.node.loc)},
    // skip keys of object lookups and comparisons
    BinaryExpression(p){p.skip()},CallExpression(p){if(!/^(clsx|cx|cn|join)$/.test(p.node.callee.name||(p.node.callee.property&&p.node.callee.property.name)))p.skip()},
    MemberExpression(p){p.skip()},
  });
  if(node.type==='StringLiteral')add(node.value,node.loc);
}
function add(s,loc){if(add.skipKey)return;for(const t of (s||'').split(/\s+/)){if(!t||/[${}]/.test(t))continue;if(!used.has(t))used.set(t,loc&&loc.start.line)}}
traverse(ast,{
  JSXAttribute(p){if(isClassKey(p.node.name.name)){const v=p.node.value;if(!v)return;if(v.type==='StringLiteral')add(v.value,v.loc);else{ const e=v.expression; if(e.type==='StringLiteral')add(e.value,e.loc); else p.get('value.expression').traverse({StringLiteral(q){if(!q.parentPath.isBinaryExpression()&&!q.parentPath.isMemberExpression({property:q.node}))add(q.node.value,q.node.loc)},TemplateElement(q){add(q.node.value.cooked,q.node.loc)}});}}},
  VariableDeclarator(p){if(p.node.id.type==='Identifier'&&isClassKey(p.node.id.name)&&p.node.init)p.get('init').traverse({StringLiteral(q){if(!q.parentPath.isBinaryExpression()&&!(q.parentPath.isObjectProperty()&&q.parentPath.node.key===q.node))add(q.node.value,q.node.loc)},TemplateElement(q){add(q.node.value.cooked,q.node.loc)}}),(p.node.init.type==='StringLiteral'&&add(p.node.init.value,p.node.init.loc))},
  ObjectProperty(p){const k=p.node.key.name||p.node.key.value;if(isClassKey(k)){const v=p.node.value;if(v.type==='StringLiteral')add(v.value,v.loc);else p.get('value').traverse({StringLiteral(q){if(!q.parentPath.isBinaryExpression()&&!(q.parentPath.isObjectProperty()&&q.parentPath.node.key===q.node))add(q.node.value,q.node.loc)},TemplateElement(q){add(q.node.value.cooked,q.node.loc)}})}},
});
const missing=[...used].filter(([t])=>!defined.has(t));
if(missing.length){missing.forEach(([t,l])=>console.error('MISSING CSS:',t,'line',l));process.exit(1)}
console.log('csscheck OK —',used.size,'classes used, all present in stylesheet ('+defined.size+' rules)');
