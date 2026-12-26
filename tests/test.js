const fs=require('fs'),vm=require('vm'),assert=require('assert');
const x={console,URL,setTimeout,clearTimeout,window:{location:{href:'http://x/',pathname:'/'},addEventListener(){}},navigator:{},localStorage:{getItem:()=>null,setItem(){}},
document:{getElementsByTagName:()=>[{src:'http://x/js/core.js'}],addEventListener(){},getElementById:()=>null,querySelectorAll:()=>[],querySelector:()=>null},
fetch:async u=>{const p=decodeURIComponent(new URL(u).pathname.slice(1));const ok=fs.existsSync(p);const t=ok?fs.readFileSync(p,'utf8'):'';return{ok,text:async()=>t,json:async()=>JSON.parse(t)}}};
vm.createContext(x);vm.runInContext(fs.readFileSync('js/core.js','utf8')+';this.N=NameAtlas',x);
(async()=>{await x.N.loadAllData();let fail=0;const s=q=>x.N.searchLarge(q);
const t=async(n,f)=>{try{await f();console.log('PASS',n)}catch(e){fail++;console.log('FAIL',n,e.message.slice(0,200))}};
for(const [q,w] of [['অনির্বাণ','anirban'],['প্রিয়া','priya'],['মায়া','maya'],['সৌরভ','sourav'],['আরভ','aarav']])
 await t(q+' -> '+w,async()=>{const r=(await s(q)).slice(0,10).map(h=>h.item.name.toLowerCase());assert(r.includes(w),r.join())});
await t('limit 30 filled, no logical duplicates',async()=>{const r=await s('an');assert.strictEqual(r.length,30);assert.strictEqual(new Set(r.map(h=>h.type+h.item.name.toLowerCase()+(h.type=='baby'?h.item.gender:''))).size,30)});
await t('substring reaches another shard',async()=>assert((await s('nirban')).some(h=>h.item.name==='Anirban')));
await t('Coco lists several animals',async()=>assert((await s('coco')).find(h=>h.type==='pet').item.animals.length>1));
await t('every JSON parses',()=>{for(const f of fs.readdirSync('.',{recursive:true}))if(/\.(json|webmanifest)$/.test(f))JSON.parse(fs.readFileSync(f))});
await t('rows == name+gender',()=>{const c=JSON.parse(fs.readFileSync('data/statistics/catalog-stats.json'));assert.strictEqual(c.baby_rows,c.name_gender)});
await t('escapeHtml(0)',()=>{x.document.createElement=()=>({set textContent(v){this.innerHTML=String(v)}});assert.strictEqual(x.N.escapeHtml(0),'0')});
await t('no name starts/ends with hyphen or space',()=>{const bad=fs.readFileSync('data/index/search-names.tsv','utf8').split('\n').filter(l=>/^[\s-]|[\s-]$/.test(l.split('\t')[0]));assert.strictEqual(bad.length,0,bad[0])});
await t('browse covers whole catalog',async()=>{await x.N.loadFullCatalog();const n=x.N.filterBabyNames({}).length,c=JSON.parse(fs.readFileSync('data/statistics/catalog-stats.json')).baby_rows;assert(n>=c,n+' < '+c)});
process.exit(fail?1:0)})();
