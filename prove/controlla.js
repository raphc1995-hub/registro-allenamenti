/* node prove/controlla.js: controlli veloci prima di consegnare */
const fs=require('fs'),path=require('path'),{execFileSync}=require('child_process');
const R=path.join(__dirname,'..'),D=path.join(R,'docs'),errori=[];
for(const f of ['app.js','sw.js'])try{execFileSync(process.execPath,['--check',path.join(D,f)],{stdio:'pipe'})}catch(e){errori.push(f+': errore di sintassi\n'+e.stderr)}
const sw=fs.readFileSync(path.join(D,'sw.js'),'utf8'),elenco=JSON.parse(/const FILE=(\[[^\]]*\])/.exec(sw)[1].replace(/'/g,'"'));
const tutti=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(x=>x.isDirectory()?tutti(path.join(d,x.name)):[path.relative(D,path.join(d,x.name)).replace(/\\/g,'/')]);
const veri=tutti(D).filter(f=>!['sw.js','robots.txt','.nojekyll'].includes(f));
veri.filter(f=>!elenco.includes(f)).forEach(f=>errori.push('docs/'+f+' non è in FILE di sw.js: senza rete mancherebbe'));
elenco.filter(f=>!veri.includes(f)).forEach(f=>errori.push(f+' è in FILE di sw.js ma non esiste: l’app non si installerebbe'));
const css=/href="(https:\/\/fonts\.googleapis\.com\/css2[^"]+)"/.exec(fs.readFileSync(path.join(D,'index.html'),'utf8'))[1].replace(/&amp;/g,'&');
if(!sw.includes("'"+css+"'"))errori.push('i caratteri di index.html e sw.js non coincidono');
let git=[];try{git=execFileSync('git',['ls-files'],{cwd:R,encoding:'utf8'}).trim().split('\n')}catch(e){}
git.filter(f=>/\.json$/.test(f)&&f!=='prove/dati-finti.json').forEach(f=>errori.push(f+': un JSON in un deposito pubblico, sono dati veri?'));
JSON.parse(fs.readFileSync(path.join(R,'prove/dati-finti.json'),'utf8'));
console.log(errori.length?'DA CORREGGERE\n- '+errori.join('\n- '):'Tutto a posto: '+elenco.length+' file.');process.exit(errori.length?1:0);
