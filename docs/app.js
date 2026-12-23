/* Registro allenamenti, versione autonoma: tutto resta nel browser di questo telefono (localStorage).
   Scheda, archivio e sedute NON stanno nel sito: entrano da un file "Backup completo" al primo avvio. */
{
const $=i=>document.getElementById(i);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const oggi=()=>iso(new Date());
const MES=['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
const dataBreve=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');return m?(+m[3])+' '+MES[+m[2]-1]:'senza data'};
const giorniFa=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(s||'');if(!m)return null;const n=new Date();return Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(+m[1],m[2]-1,+m[3]))/864e5)};
const num=s=>{const m=/\d+(?:[.,]\d+)?/.exec(String(s??''));return m?parseFloat(m[0].replace(',','.')):null};
const intero=s=>/^\d+$/.test(S(s))?+S(s):null;
const it=n=>String(n).replace('.',',');
const nid=()=>(crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2));
const S=v=>String(v??'').trim();
const kx=e=>e.chiave||('n:'+S(e.nome).toLowerCase());
const pl=(n,a,b)=>n+' '+(n===1?a:b);

/* nome della versione: elenco e descrizioni in VERSIONI.md */
const VERSIONE='13 · Backup su GitHub';
const LS='allenamenti-v1',LB='allenamenti-bozza-v1',LT='allenamenti-timer-v1',LK='allenamenti-backup-v1',LU='allenamenti-suono-v1',LP='allenamenti-palestra-v1',LSC='allenamenti-scheda-v1',LST='allenamenti-storico-v1',LX='allenamenti-da-copiare-v1',LC='allenamenti-copia-v1',LI='allenamenti-impostazioni-v1',LG='allenamenti-github-v1';
const CFG0={giro:'1',inizio:null,mesociclo:1,inizioBlocco:null,fase:2,fasi:[],abituati:{}};
const normCfg=x=>({...CFG0,...x,giro:String(x?.giro??'1'),mesociclo:+x?.mesociclo||1,fase:[2,3,4].includes(+x?.fase)?+x.fase:2,fasi:Array.isArray(x?.fasi)?x.fasi:[],abituati:x?.abituati||{}});
let scheda=null,storico={sedute:[]},sedute=[],cfg=normCfg({});
let pronta=false,nuovaVersione=false,installa=null;
let sel=null,sub='sedute',bozza={sel:null,per:{}};
let confNext=null,confDel=null,confFase=null,confSalva=false,salvo=false,aperti=new Set(),cardSt={},fb=null,undo=null,importo=null,tt,ttConf,T=null,tick=null,primo=true,cicloAperto=false;
let panEs={},unApri=null,regApri=null;
let statGiro=null,statEs=null,statW='S2',statP=null,rifai=null;

/* ---------- bozza: resta nel telefono finché non salvi ---------- */
const leggiLS=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}};
const scriviLS=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let gh=(x=>x&&x.repo&&x.chiave?x:null)(leggiLS(LG)),ghForm=null,ghT=null,ghVolo=false,ghMod=0;
function persisti(){Object.values(bozza.per).forEach(p=>{if(!bozzaPiena(p)){delete p.t0;delete p.t1;delete p.pal}});if(scheda)Object.values(bozza.per).forEach(p=>{if(!p.pal&&bozzaPiena(p))p.pal=palBase()});scriviLS(LB,Object.keys(bozza.per).length?bozza:null);if(imp.schermo)sveglio()}
function leggiBozza(d){
  let b=leggiLS(LB);const caldo=!!(d&&d.per&&typeof d.per==='object');if(caldo)b=d;
  if(!b||!b.per)return;
  bozza={sel:b.sel||null,per:b.per,v:b.v};
  if(b.data)Object.values(bozza.per).forEach(p=>{if(bozzaPiena(p)&&!p.data)p.data=b.data});
  /* all'avvio le bozze senza dati ripartono da oggi e dalla palestra di adesso */
  if(!caldo)Object.values(bozza.per).forEach(p=>{if(!bozzaPiena(p)){delete p.data;delete p.pal;delete p.t0;delete p.t1}});
}
const perSed=sid=>{const p=bozza.per[sid]||(bozza.per[sid]={});p.ex=p.ex||{};p.fine=p.fine||{};p.extra=p.extra||{};return p};
const riga=t=>({peso:'',rep:'',rir:'',...(t?{tipo:t}:{})});
const isAvv=r=>r.tipo==='avvicinamento';
const allen=e=>(e.serie||[]).filter(x=>!isAvv(x));
const piena=r=>S(r.peso)||S(r.rep)||S(r.rir);
const bozzaPiena=p=>!!p&&(!!p.edit||Object.values(p.ex||{}).some(l=>(l||[]).some(x=>x&&(piena(x)||x.ok)))||Object.values(p.fine||{}).some(v=>v!==''&&v!=null)||Object.values(p.extra||{}).some(x=>x&&Object.entries(x).some(([k,v])=>k!=='unita'&&k!=='rec'&&S(v))));
/* una serie conta se ha la ✓ o se le ripetizioni le hai scritte tu: quelle copiate aspettano la ✓ */
const fattaR=r=>!!r.ok||(!!S(r.rep)&&!r.cop);
function righe(es){
  /* numero di serie fissato dalla scheda; in correzione, da quella salvata con la seduta. Una riga già compilata non si butta mai. */
  const p=perSed(sel),prima=p.edit?.esercizi?.find(q=>q.esId===es.id),n=+prima?.prescritto?.serie||serieDi(es);
  const l=(p.ex[es.id]||[]).filter(r=>!isAvv(r)||piena(r)||r.ok);
  while(l.filter(r=>!isAvv(r)).length<n)l.push(riga());
  while(l.filter(r=>!isAvv(r)).length>n&&!piena(l.at(-1))&&!l.at(-1).ok)l.pop();
  return p.ex[es.id]=l;
}

/* ---------- salvataggio: prima si scrive nel telefono, poi si aggiorna lo schermo. Se la scrittura fallisce, chi chiama lo dice. ---------- */
/* copia fuori dal telefono: quando={ultima copia consegnata}, scaricato={file solo scaricato, da mettere al sicuro}. Ogni modifica alle sedute rende vecchio il file scaricato. */
const copiaBk=()=>leggiLS(LC)||{};
const daCopiare=()=>{scriviLS(LX,1);const c=copiaBk();if(c.scaricato){delete c.scaricato;scriviLS(LC,c)}ghSegna()};
const scriviForte=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
async function scriviSeduta(s){
  const l=sedute.some(x=>x.id===s.id)?sedute.map(x=>x.id===s.id?s:x):[...sedute,s];
  scriviForte(LS,{sedute:l,cfg});sedute=l;daCopiare();
}
async function cancellaSeduta(id){
  const l=sedute.filter(x=>x.id!==id);
  scriviForte(LS,{sedute:l,cfg});sedute=l;daCopiare();
}
async function scriviCfg(patch){
  const c=normCfg({...cfg,...patch});
  scriviForte(LS,{sedute,cfg:c});cfg=c;ghSegna();
}
/* la scheda arriva da un file: si controlla prima di usarla */
const schedaOk=s=>{const L=Array.isArray;try{return !!(s&&S(s.versione)&&['rirProgressione','avvertenze','sedute','gruppi','approfondimenti','daChiarire'].every(k=>L(s[k]))&&s.rirProgressione.length&&s.sedute.length&&s.palestre&&Object.keys(s.palestre).length
  &&s.approfondimenti.every(a=>L(a.punti))&&s.sedute.every(w=>S(w.id)&&S(w.etichetta)&&L(w.esercizi)&&w.esercizi.every(e=>S(e.id)&&S(e.nome)&&S(e.rirTarget)&&+e.serie>0&&+e.recuperoSec>0&&+e.recuperoMax>0)))}catch(e){return false}};
function cambiaScheda(s,st){
  const prima=[scheda,storico],usa=(a,b)=>{scheda=a;storico=b;viste={}};
  usa(s,Array.isArray(st?.sedute)&&st.sedute.length>=(storico.sedute||[]).length?st:storico);
  try{render();scriviForte(LSC,scheda);scriviForte(LST,storico);ghSegna()}catch(e){usa(...prima);scriviLS(LSC,scheda);scriviLS(LST,storico);throw e}
}

/* ---------- regole della scheda ---------- */
const giri=()=>scheda.rirProgressione.map(r=>String(r.giro));
const nGiri=()=>giri().filter(g=>g!=='Deload').length;
/* oltre l'ultimo giro della scheda si può proseguire: valgono i RIR di quell'ultimo giro */
const oltre=g=>/^\d+$/.test(g)&&+g>nGiri();
const rigaRir=g=>scheda.rirProgressione.find(r=>String(r.giro)===(oltre(g)?String(nGiri()):String(g)));
const nomeGiro=g=>String(g)==='Deload'?'Deload':'Giro '+g;
const meso=s=>+s.mesociclo||1;
const delGiro=(m,g)=>sedute.filter(s=>meso(s)===+m&&String(s.giro)===String(g));
const fatta=sid=>delGiro(cfg.mesociclo,cfg.giro).some(s=>s.seduta===sid);
const serieDi=(es,f=cfg.fase)=>es.categoria==='legext'?f:+es.serie;
const ARTI_INF=new Set(['leg-extension','leg-curl-seduto','leg-curl-steso','calf-raise']);
const nuovoAttivo=es=>!!es.nuovo&&!cfg.abituati[kx(es)];
function rirDi(es,giro=cfg.giro){
  giro=String(giro);
  if(giro!=='Deload'&&nuovoAttivo(es))return scheda.rirNuovi;
  if(giro==='1')return es.rirTarget;
  let v=rigaRir(giro)?.[es.categoria]??es.rirTarget;
  return ARTI_INF.has(kx(es))?v.replace(/^0–/,'').replace('*',''):v;
}
const minimo=t=>num(String(t??''));
const massimo=t=>{const n=String(t??'').match(/\d+/g);return n?Math.max(...n.map(Number)):null};
/* due palestre, stesso programma: ogni palestra ha le sue macchine (scheda.palestre), i suoi pesi e il suo storico */
let pal=leggiLS(LP),viste={};
const PAL=()=>Object.keys(scheda.palestre);
const pOf=s=>PAL().includes(s?.palestra)?s.palestra:PAL()[0];
const palBase=()=>PAL().includes(pal)?pal:pOf(recenti()[0]);
/* un workout iniziato resta legato alla palestra in cui lo stai facendo */
const palDi=sid=>bozza.per[sid]?.pal||palBase();
const vista=g=>viste[g]||(viste[g]=scheda.sedute.map(w=>({...w,esercizi:w.esercizi.map(e=>({...e,...scheda.palestre[g]?.[e.id]}))})));
const sedScheda=(id,g)=>scheda?vista(g||palDi(id)).find(s=>s.id===id):undefined;
const lab=id=>sedScheda(id)?.etichetta||id||'–';
const volume=f=>scheda.sedute.reduce((a,w)=>a+w.esercizi.reduce((b,e)=>b+serieDi(e,f),0),0);
const ordine=(a,b)=>(a.data||'')<(b.data||'')?1:(a.data||'')>(b.data||'')?-1:String(b.salvatoIl||'').localeCompare(String(a.salvatoIl||''));
const recenti=()=>[...sedute].sort(ordine);
function prossima(){
  const l=scheda.sedute,u=recenti().find(s=>sedScheda(s.seduta));
  const da=u?(l.findIndex(x=>x.id===u.seduta)+1)%l.length:0;
  for(let i=0;i<l.length;i++){const x=l[(da+i)%l.length];if(!fatta(x.id))return x.id}
  return l[da].id;
}

/* ---------- pesi: numero e unità restano separati, nessuna conversione ---------- */
const UN={kg:'kg',lato:'kg per lato',manubrio:'kg a manubrio',macchina:'scala macchina'};
const ETI={kg:'Kg',lato:'Kg × L',manubrio:'Kg/man.'};
const unitaRiga=(x,e)=>/x\s*L/i.test(S(x.peso))?'lato':(x.unita||e?.unita||'kg');
const virgola=t=>t.replace(/(\d)\.(\d)/g,'$1,$2');
const mostraPeso=(x,e)=>{const p=virgola(S(x.peso));if(!p)return '–';const u=unitaRiga(x,e);if(u==='lato'&&!/x\s*L/i.test(p))return p+'xL';return u==='manubrio'?p+'/man.':p};
const LATO=/x\s*L/i;
const soloNum=t=>S(t).replace(/\s*x\s*L\b\.?/i,'');
/* unità dell'esercizio: quella scelta oggi, altrimenti l'ultima salvata nell'app, altrimenti quella nota dalla scheda */
function unitaDi(es,H=storia(perSed(sel).edit?.id)){
  const x=perSed(sel).extra[es.id];if(ETI[x?.unita])return x.unita;
  for(const h of H)if(h.src==='db'){const e=h.esercizi.find(q=>kx(q)===kx(es)),r=e&&allen(e).find(q=>S(q.peso));if(r){const u=unitaRiga(r,e);if(ETI[u])return u}}
  return ETI[es.unita]?es.unita:'kg';
}
const extraDi=es=>{const p=perSed(sel);return p.extra[es.id]||(p.extra[es.id]={})};
const fissaUnita=es=>{const x=extraDi(es);if(!x.unita)x.unita=unitaDi(es)};
/* ultima serie corrispondente, solo se è nella stessa unità: nessuna conversione */
const pesoProposto=(r,e,un)=>{const n=num(r?.peso);return n==null||unitaRiga(r,e)!==un?'':it(n)};
/* suggerimento grigio per riga: se nella serie prima oggi hai scritto un peso diverso dal suo storico (o qui lo storico manca), vale quello */
function proposte(rows,u,un){
  const us=u?allen(u.e):[];let prima=null,k=0;
  return rows.map(r=>{if(isAvv(r))return '';const base=us[k]?pesoProposto(us[k],u.e,un):'',n=num(prima?.r.peso);
    const ph=n!=null&&unitaRiga(prima.r,{unita:un})===un&&(!base||n!==num(prima.base))?it(n):base;
    prima={r,base};k++;return ph});
}
function aggProposte(card,es){
  const ph=proposte(righe(es),ultima(storia(perSed(sel).edit?.id),sel,kx(es)),unitaDi(es));
  card.querySelectorAll('input[data-c=peso]').forEach(i=>{i.placeholder=ph[+i.dataset.i]||''});
}
/* se tutti i pesi scritti hanno la stessa unità, la unità passa alla colonna e nel campo resta il numero */
function unitaInColonna(rows,un){
  const v=rows.filter(r=>S(r.peso));if(!v.length)return null;
  const u=v.map(r=>LATO.test(S(r.peso))?'lato':un);
  if(!u.every(k=>k===u[0]))return un;
  v.forEach(r=>{r.peso=soloNum(r.peso)});return u[0];
}
/* regolazioni: valgono per quel workout, finché non le cambi. La scheda resta com'è. */
const regSalvata=(es,H,sid)=>{for(const h of H)if(h.src==='db'&&(!sid||h.seduta===sid)){const e=h.esercizi.find(x=>kx(x)===kx(es)&&S(x.regolazioni));if(e)return{t:S(e.regolazioni),da:h.seduta}}return null};
function regDi(es,H){
  const p=perSed(sel),mia=S(p.extra[es.id]?.reg);
  if(mia)return{t:mia,mia:true};
  if(p.edit)return{t:S(pOf(p.edit)===palDi(sel)?p.edit.esercizi?.find(q=>q.esId===es.id)?.prescritto?.regolazioni:es.regolazioni)};
  const q=regSalvata(es,H,sel);if(q)return{t:q.t,mia:true};
  if(S(es.regolazioni))return{t:S(es.regolazioni)};
  return regSalvata(es,H)||{t:''};
}

/* solo le sedute della stessa palestra: i carichi non si confrontano */
function storia(tranne,g=palDi(sel)){
  const out=[];
  sedute.forEach(s=>{if(s.id!==tranne&&pOf(s)===g)out.push({data:s.data||'',seduta:s.seduta,deload:String(s.giro)==='Deload',esercizi:s.esercizi||[],src:'db',ord:s.salvatoIl||''})});
  (storico.sedute||[]).forEach((s,i)=>{if(pOf(s)===g)out.push({data:s.data||'',seduta:s.seduta,deload:!!s.deload,esercizi:s.esercizi||[],src:'st',ord:pad(i)})});
  return out.sort((a,b)=>a.data<b.data?1:a.data>b.data?-1:a.src!==b.src?(a.src==='db'?-1:1):a.ord<b.ord?1:-1);
}
const conDati=e=>allen(e).some(piena);
function ultima(H,sid,key){
  const cerca=f=>{for(const h of H){if(!f(h))continue;const e=h.esercizi.find(x=>kx(x)===key&&conDati(x));if(e)return{h,e}}return null};
  return cerca(h=>h.src==='db'&&h.seduta===sid)||cerca(h=>h.src==='st'&&h.seduta===sid)||cerca(()=>true);
}
/* nota scritta l'ultima volta per questo esercizio, anche se quel giorno l'hai saltato */
function notaPrima(H,key){for(const h of H){if(h.src!=='db')continue;const e=h.esercizi.find(x=>kx(x)===key&&(conDati(x)||S(x.nota)));if(e)return S(e.nota)?{d:h.data,t:S(e.nota)}:null}return null}
function maxPeso(H,key,u){
  let m=null;H.forEach(h=>h.esercizi.forEach(e=>{if(kx(e)===key)allen(e).forEach(x=>{const n=num(x.peso);if(n!=null&&unitaRiga(x,e)===u&&(m==null||n>m))m=n})}));return m;
}
/* suggerimento dalla doppia progressione: solo sulle sedute registrate qui, mai sullo storico vecchio */
function consiglio(es,s,H){
  if(ARTI_INF.has(kx(es))||String(cfg.giro)==='Deload')return null;
  const l=H.filter(h=>h.src==='db'&&h.seduta===s.id&&!h.deload).map(h=>h.esercizi.find(x=>kx(x)===kx(es)&&conDati(x))).filter(Boolean);
  if(!l.length)return null;
  const mn=minimo(es.rep),mx=massimo(es.rep),v=allen(l[0]);
  const sotto=e=>{const a=allen(e).filter(x=>num(x.rep)!=null);return a.length>0&&a.filter(x=>num(x.rep)<mn).length>a.length/2};
  if(l.length>1&&sotto(l[0])&&sotto(l[1]))return{s:'↓',t:'Due volte di fila sotto il minimo del range: valuta un salto più piccolo o il carico precedente.'};
  if(v.length<serieDi(es)||!v.every(x=>num(x.rep)!=null&&num(x.rep)>=mx))return null;
  if(es.massimo&&v.some(x=>num(x.peso)>=es.massimo))return null;
  const tg=minimo(l[0].prescritto?.rir??es.rirTarget),r=v.map(x=>num(x.rir));
  if(r.some(x=>x!=null&&tg!=null&&x<tg))return null;
  return{s:'↑',t:'Ultima volta hai chiuso il range'+(r.some(x=>x==null)?', ma il RIR non è scritto tutto: sali solo se avevi margine.':' con il RIR previsto: valuta di salire di peso.')};
}
function compatta(e){
  const l=allen(e).filter(piena);if(!l.length)return e.saltato?'saltato ('+e.saltato+')':'–';
  const r=l.map(x=>S(x.rir)),ps=l.map(x=>mostraPeso(x,e));
  let t=ps.every(p=>p===ps[0])?ps[0]+' × '+l.map(x=>S(x.rep)||'–').join(' '):l.map((x,i)=>ps[i]+' × '+(S(x.rep)||'–')).join(' · ');
  if(r.some(Boolean))t+=' (RIR\u00a0'+(r.every(v=>v===r[0])?r[0]:r.map(v=>v||'–').join(' '))+')';
  return t;
}

/* ---------- testata ---------- */
function renderBand(){
  $('hNome').textContent='Mesociclo '+cfg.mesociclo+' · fatti '+scheda.sedute.filter(s=>fatta(s.id)).length+' su '+scheda.sedute.length;
  $('hGiro').textContent=nomeGiro(cfg.giro)+(String(cfg.giro)==='Deload'||oltre(cfg.giro)?'':' di '+nGiri());
  $('btnCiclo').setAttribute('aria-expanded',String(cicloAperto));$('panCiclo').hidden=!cicloAperto;
  $('btnScheda').setAttribute('aria-pressed',String(sel==='scheda'));
  if(!cicloAperto)return;
  const g=String(cfg.giro),ul=String(nGiri()),manca=scheda.sedute.filter(s=>!fatta(s.id)).map(s=>s.etichetta.replace('Workout ',''));
  const op=g==='Deload'?[['meso','Nuovo mesociclo']]:g===ul||oltre(g)?[[String(+g+1),'Prosegui con il giro '+(+g+1)],['Deload','Fai il deload'],['meso','Nuovo mesociclo senza deload']]:[[String(+g+1),'Passa al giro '+(+g+1)]];
  const r=rigaRir(g),max=Math.max(nGiri(),oltre(g)?+g:0,...sedute.filter(s=>meso(s)===cfg.mesociclo&&oltre(String(s.giro))).map(s=>+s.giro));
  $('panCiclo').innerHTML=`<p><b>RIR di questo giro:</b> multiarticolari ${esc(r.multi)}, RDL ${esc(r.rdl)}, isolamenti ${esc(r.iso)}, leg extension ${esc(r.legext)}${oltre(g)?' (come il giro '+ul+')':''}</p>
   <p><b>Volume:</b> ${volume(cfg.fase)} serie · <b>Pesi:</b> 50–60 min · <b>Cardio:</b> 20 min a workout</p>
   <label class="inl">Inizio mesociclo <input type="date" id="inBlocco" value="${esc(cfg.inizioBlocco||'')}"></label>
   <p>${manca.length?'In questo giro mancano: '+esc(manca.join(', '))+'. Il giro si chiude con tutti e quattro, anche oltre 7 giorni.':'Giro completo: puoi passare al prossimo.'}</p>
   ${op.length>2?`<p>Dopo il giro ${ul} scegli tu, in base a fatica, recupero e prestazioni. Se prosegui, serie e RIR restano quelli del giro ${ul}.</p>`:''}
   <div class="acts">${op.map(([v,t])=>`<button type="button" class="btn next" data-next="${v}">${confNext===v?'Conferma'+(manca.length?' (giro incompleto)':'')+': '+t.toLowerCase():t}</button>`).join('')}</div>
   <details><summary>Correggi il giro a mano</summary><div class="giri" role="group" aria-label="Scegli il giro">${[...giri().filter(x=>x!=='Deload'),...Array.from({length:max-nGiri()},(_,i)=>String(nGiri()+1+i)),'Deload'].map(x=>`<button type="button" class="btn" data-g="${esc(x)}" aria-pressed="${x===g}">${esc(x)}</button>`).join('')}</div></details>`;
}
function renderTabs(){
  $('tabs').innerHTML=scheda.sedute.map(s=>{const f=fatta(s.id);
    return `<button type="button" role="tab" class="tab c-${esc(s.colore)}" data-t="${esc(s.id)}" aria-selected="${sel===s.id}" aria-label="${esc(s.etichetta+' '+s.nome+(f?', fatto in questo giro':''))}"><b>${esc(s.etichetta.replace('Workout ',''))}${f?' <span aria-hidden="true">✓</span>':''}</b><small>${esc(s.breve||s.nome)}</small></button>`}).join('')
   +`<button type="button" role="tab" class="tab storico" data-t="storico" aria-selected="${sel==='storico'}"><b>${sedute.length}</b><small>Storico</small></button>`;
}

/* ---------- workout ---------- */
const svg=d=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO={chiuso:svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),aperto:svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.6-1.7"/>'),matita:svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/>'),
  suono:svg('<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>'),muto:svg('<path d="M4 10v4h3l5 4V6L7 10z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>')};
const btn=(a,t,c='',x='')=>`<button type="button" class="btn ${c}" data-a="${a}" ${x}>${t}</button>`;
/* pesi precedenti: record nella stessa unità e ultime sedute. Il segno * indica l'archivio del vecchio programma */
function precedenti(H,key,u){
  const v=H.map(h=>({h,e:h.esercizi.find(x=>kx(x)===key&&conDati(x))})).filter(x=>x.e);
  if(!v.length)return '<p>Ancora niente da mostrare.</p>';
  const m=maxPeso(H,key,u),q=m==null?null:v.find(({e})=>allen(e).some(x=>unitaRiga(x,e)===u&&num(x.peso)===m)),l=v.slice(0,6);
  return (q?`<p class="rcd">Record <b>${esc(mostraPeso({peso:it(m),unita:u}))}${u==='kg'?' kg':''}</b> <span>${esc(dataBreve(q.h.data))}</span></p>`:'')
   +`<table><thead><tr><th>Data</th><th>Peso × ripetizioni</th></tr></thead><tbody>${l.map(({h,e})=>`<tr><td>${esc(dataBreve(h.data))} · ${esc(lab(h.seduta).replace('Workout ',''))}${h.src==='st'?' *':''}</td><td>${esc(compatta(e))}</td></tr>`).join('')}</tbody></table>${l.some(x=>x.h.src==='st')?'<p class="reg">* vecchio programma</p>':''}`;
}
const completa=es=>{const l=righe(es).filter(r=>!isAvv(r));return l.length>0&&l.every(r=>r.ok)};
/* un solo esercizio aperto: cardSt segna 'a' su quello aperto */
const chiusa=es=>cardSt[es.id]!=='a';
/* riga chiusa: previsto e le serie fatte ora; se non ce ne sono, il peso dell'ultima volta */
function riassEs(es){
  const testa=serieDi(es)+' × '+es.rep+' · RIR '+rirDi(es),fatte=righe(es).filter(r=>!isAvv(r)&&fattaR(r));
  if(fatte.length)return testa+' · '+compatta({unita:unitaDi(es),serie:fatte.map(r=>({...r,rir:''}))});
  const u=ultima(storia(perSed(sel).edit?.id),sel,kx(es)),l=u?allen(u.e).filter(r=>S(r.peso)):[],p=[...new Set(l.map(r=>mostraPeso(r,u.e)))].join(' / ');
  return testa+(p?' · ultima '+p+(unitaRiga(l[0],u.e)==='kg'?' kg':''):'');
}
function cardEs(es,s,H){
  const p=perSed(sel),x=p.extra[es.id]||{},rows=righe(es),key=kx(es),u=ultima(H,s.id,key),un=unitaDi(es,H);
  const np=notaPrima(H,key),c=consiglio(es,s,H),reg=regDi(es,H),us=u?allen(u.e):[],prop=proposte(rows,u,un);let n=0,a=0;
  const rr=rows.map((r,i)=>{const av=isAvv(r),k=av?-1:n++,nome=av?'avvicinamento '+(++a):'serie '+(k+1);
    const ph=prop[i];
    const f=(col,l,m)=>`<input id="i-${esc(es.id)}-${i}-${col}" data-i="${i}" data-c="${col}" inputmode="${m}" autocomplete="off"${(col==='rep'&&r.cop)||(col==='peso'&&r.sug)?' class="cop"':''} aria-label="${esc(es.nome)}, ${nome}, ${l}" ${col==='peso'?`placeholder="${esc(ph)}"`:''} value="${esc(r[col])}">`;
    return `<div class="serie${r.ok?' fatta':''}${av?' avv':''}"><i>${av?'a'+a:k+1}</i>${f('peso','peso in '+UN[un],'decimal')}${f('rep','ripetizioni','numeric')}${f('rir','RIR reale','decimal')}<button type="button" class="okb" data-a="ok" data-i="${i}" aria-pressed="${!!r.ok}" aria-label="${esc(es.nome)}, ${nome} fatta">✓</button></div>`}).join('');
  const pan=panEs[es.id];
  return `<article class="ex c-${esc(s.colore)}" data-es="${esc(es.id)}">
    <h3><button type="button" class="exh" data-a="apri" aria-expanded="true"><span>${esc(es.nome)}</span><small class="riass"></small><span class="stt"></span></button></h3>
    <div class="corpo">
    <p class="chips"><span class="lb">Previsto</span><span class="chip">${serieDi(es)} × ${esc(es.rep)}</span><span class="chip">RIR ${esc(rirDi(es))}</span></p>
    ${es.avvicinamento?`<p class="avvi"><b>Avvicinamento</b> ${esc(es.avvicinamento)}</p>`:''}
    ${regApri===es.id?`<div class="regm"><label for="x-${esc(es.id)}-reg">Regolazioni macchina</label><div><textarea id="x-${esc(es.id)}-reg" data-x="reg" rows="1" placeholder="es. sedile 3" autocomplete="off" enterkeyhint="done">${esc(reg.t)}</textarea>${btn('regOk','Fatto','primary')}</div>${es.regolazioni?`<p class="reg">Nella scheda: ${esc(es.regolazioni)}</p>`:''}</div>`
     :`<button type="button" class="regb" data-a="reg"><span>${reg.t?esc(reg.t)+(reg.da?' ('+esc(lab(reg.da))+')':'')+(reg.mia&&es.regolazioni&&reg.t!==es.regolazioni?` <small>scheda: ${esc(es.regolazioni)}</small>`:''):'Aggiungi regolazioni'}</span>${ICO.matita}</button>`}
    <div class="ultr"><p class="ult">${u?`<b>${esc(dataBreve(u.h.data))}${u.h.seduta!==s.id?' ('+esc(lab(u.h.seduta))+')':''}${u.h.deload?', deload':''}${u.h.src==='st'?', vecchio programma':''}</b> ${esc(compatta(u.e))}`:'Nessun dato precedente'}</p>${c?btn('hint',c.s,'hbtn','aria-label="Suggerimento sul carico"'):''}</div>
    ${np?`<p class="notap"><b>Nota del ${esc(dataBreve(np.d))}:</b> ${esc(np.t)}</p>`:''}
    <div class="serie head"><span></span><button type="button" class="unb" data-a="unita" aria-expanded="${unApri===es.id}" aria-label="Unità del peso: ${UN[un]}. Tocca per cambiarla">${unApri===es.id?ICO.aperto:ICO.chiuso}${ETI[un]}</button><span>Rip.</span><span>RIR</span><span>Fatta</span></div>
    ${unApri===es.id?`<div class="uns" role="group" aria-label="Unità del peso">${Object.keys(ETI).map(k=>`<button type="button" class="btn" data-a="unSet" data-u="${k}" aria-pressed="${k===un}">${ETI[k]}<small>${{kg:'totali',lato:'per lato',manubrio:'a manubrio'}[k]}</small></button>`).join('')}</div>`:''}
    ${rr}
    <button type="button" class="btn primary pross" data-a="pross" hidden></button>
    ${btn('rec','Timer recupero <span>'+esc(es.recupero)+'</span>','rec')}
    <div class="pans" role="group" aria-label="${esc(es.nome)}, altre sezioni">${[['alt','Altro'+(S(x.salto)||S(x.nota)?' •':'')],['tec','Tecnica'],['pes','Pesi precedenti']].map(([v,n])=>`<button type="button" class="btn" data-a="pan" data-p="${v}" aria-expanded="${pan===v}">${n}</button>`).join('')}</div>
    ${pan==='alt'?`<div class="pan">${us.length?`<div class="due">${btn('copia','Copia pesi')}${btn('copiaRip','Copia ripetizioni')}</div>`:''}
      <label>Nota<input id="x-${esc(es.id)}-nota" data-x="nota" value="${esc(x.nota)}" autocomplete="off"></label>
      <label>Saltato, motivo<input id="x-${esc(es.id)}-salto" data-x="salto" value="${esc(x.salto)}" placeholder="es. macchina occupata" autocomplete="off"></label></div>`
     :pan==='tec'?`<div class="pan"><p>${esc(es.tecnica)}</p></div>`
     :pan==='pes'?`<div class="pan">${precedenti(H,key,un)}</div>`:''}
    </div></article>`;
}
/* il campo regolazioni cresce con il testo */
function cresci(t){t.style.height='auto';if(t.scrollHeight)t.style.height=t.scrollHeight+t.offsetHeight-t.clientHeight+'px'}
/* il primo esercizio ancora da fare dopo questo, poi si riparte dall'inizio */
function prossimoEs(es){const l=sedScheda(sel).esercizi,i=l.findIndex(x=>x.id===es.id);return [...l.slice(i+1),...l.slice(0,i)].find(e=>!completa(e)&&!S(perSed(sel).extra[e.id]?.salto))}
function aggCard(card,es){
  const l=righe(es).filter(r=>!isAvv(r)),ok=l.filter(r=>r.ok).length,salto=S(perSed(sel).extra[es.id]?.salto),ch=chiusa(es);
  card.classList.toggle('compl',ok===l.length&&!salto);card.classList.toggle('chiusa',ch);
  const ta=card.querySelector('textarea');if(ta)cresci(ta);
  card.querySelector('.exh').setAttribute('aria-expanded',String(!ch));
  card.querySelector('.stt').textContent=salto?'saltato':ok===l.length?'✓ fatto':ok+'/'+l.length;
  if(ch)card.querySelector('.riass').textContent=riassEs(es);
  const b=card.querySelector('.pross'),n=(ok===l.length||salto)&&!perSed(sel).edit?prossimoEs(es):null;b.hidden=!n;b.textContent=n?'Prossimo: '+n.nome:'';
}
/* l'esercizio aperto resta nella bozza: non conta come dato e non entra nella seduta */
const ricorda=id=>{const p=perSed(sel);if(p.ap!==id){p.ap=id;persisti()}};
/* apre la scheda toccata, chiude le altre e la porta subito sotto le linguette */
function apriSola(card){
  const l=sedScheda(sel).esercizi;
  document.querySelectorAll('#view [data-es]').forEach(k=>{const es=l.find(x=>x.id===k.dataset.es);cardSt[es.id]=k===card?'a':'c';aggCard(k,es)});
  ricorda(card.dataset.es);
  window.scrollBy(0,card.getBoundingClientRect().top-$('tabs').getBoundingClientRect().height-6);
}
const scala=(k,v,l)=>`<select id="f-${k}" data-fine="${k}" aria-label="${l}"><option value="">–</option>${Array.from({length:11},(_,i)=>`<option${S(v)===String(i)?' selected':''}>${i}</option>`).join('')}</select>`;
const siNo=(k,v,l)=>`<select id="f-${k}" data-fine="${k}" aria-label="${l}"><option value="">–</option><option${v==='No'?' selected':''}>No</option><option${v==='Sì'?' selected':''}>Sì</option></select>`;
const FASI=[['prima','Prima'],['durante','Durante'],['dopo','Dopo']];
const segnali=f=>f.gonfioreD==='Sì'||f.gonfioreS==='Sì'||['durante','dopo'].some(k=>+f[k+'D']>0||+f[k+'S']>0);
function boxGinocchia(f){
  const r=FASI.map(([k,t])=>`<span>${t}</span>${scala(k+'D',f[k+'D'],'Ginocchio destro, '+t)}${scala(k+'S',f[k+'S'],'Ginocchio sinistro, '+t)}`).join('');
  return `<details class="box" data-k="gin"${aperti.has('gin')?' open':''}><summary>Ginocchia<span class="sub" id="ginR">${riassGin(f)}</span></summary>
   <div class="gin"><span class="lb">Dolore 0–10</span><span class="lb">Destro</span><span class="lb">Sinistro</span>${r}<span>Gonfiore o fastidio</span>${siNo('gonfioreD',f.gonfioreD,'Gonfiore destro')}${siNo('gonfioreS',f.gonfioreS,'Gonfiore sinistro')}</div>
   <label>Esercizio, regolazioni o ROM, note<input id="f-ginNote" data-fine="ginNote" value="${esc(f.ginNote??f.ginocchia??'')}" autocomplete="off"></label></details>
   <p class="allerta" id="ginAv"${segnali(f)?'':' hidden'}>Dolore articolare, gonfiore o peggioramento: sospendi l’esercizio interessato e chiedi rivalutazione.</p>`;
}
const riassGin=f=>FASI.filter(([k])=>S(f[k+'D'])||S(f[k+'S'])).map(([k,t])=>t.toLowerCase()+' '+(S(f[k+'D'])||'–')+'/'+(S(f[k+'S'])||'–')).join(', ')||'da compilare';
/* cosa c'è dentro «Tapis roulant» quando è chiuso */
const riassFine=f=>[S(f.cardioMin)&&S(f.cardioMin)+' min',S(f.pendenza)&&S(f.pendenza).replace(/\s*%$/,'')+'%',S(f.velocita)&&S(f.velocita)+' km/h',S(f.kcal)&&S(f.kcal)+' kcal',S(f.fatica)&&'nota ✓'].filter(Boolean).join(' · ')||'da compilare';
function conta(){
  const s=sedScheda(sel);let prev=0,fatte=0,noRep=0,noRir=0,saltati=[],soloPeso=0,noPeso=0;
  s.esercizi.forEach(e=>{const l=righe(e).filter(r=>!isAvv(r)),v=l.filter(fattaR);
    prev+=serieDi(e);fatte+=v.length;noRep+=v.filter(r=>!S(r.rep)).length;noRir+=v.filter(r=>!S(r.rir)).length;
    if(v.some(r=>S(r.peso)))noPeso+=v.filter(r=>!S(r.peso)).length;
    soloPeso+=l.filter(r=>!fattaR(r)&&(S(r.peso)||S(r.rep))).length;if(v.length<serieDi(e))saltati.push(e.nome+' '+v.length+'/'+serieDi(e))});
  const p=perSed(sel);
  return{prev,fatte,noRep,noRir,noPeso,saltati,soloPeso,noCardio:!p.edit&&!!S(s.cardio)&&!S(p.fine.cardioMin),vecchia:dataVecchia(p)};
}
const durata=p=>{const m=p.t0&&p.t1?Math.round((p.t1-p.t0)/6e4):0;return m>=5&&m<=240?m:null};
const dataSed=p=>p.data||(p.t0?iso(new Date(p.t0)):oggi());
/* workout lasciato a metà un altro giorno: prima di salvare si chiede la data. Non se l'hai scelta tu, né se hai solo passato la mezzanotte. */
const dataVecchia=p=>!p.edit&&!p.data&&p.t0&&dataSed(p)!==oggi()&&Date.now()-p.t0>216e5?dataSed(p):null;
const nelGiro=d=>meso(d)===cfg.mesociclo&&String(d.giro)===String(cfg.giro);
/* dopo una correzione si torna dove la seduta si vede: nel workout se è di questo giro, altrimenti nello storico */
const torna=d=>nelGiro(d)?d.seduta:'storico';
const scegliPal=g=>PAL().length<2?'':`<div class="seg pal" role="group" aria-label="Palestra">${PAL().map(k=>`<button type="button" class="btn" data-a="pal" data-g="${esc(k)}" aria-pressed="${k===g}">${esc(k)}</button>`).join('')}</div>`;
const dettFine=s=>{const g=s.ginocchia||{},ds=x=>(g[x]?.d??'–')+'/'+(g[x]?.s??'–');
  return `<p>${s.durataMin?'Pesi '+esc(s.durataMin)+' min (dalla prima all’ultima ✓) · ':''}Tapis roulant ${esc(S(s.cardioMin)||'–')} min, pendenza ${esc(S(s.pendenza)||'–')}, velocità ${esc(S(s.velocita)||'–')}, kcal ${esc(S(s.kcal)||'–')}</p>
    <p>Ginocchia D/S: ${typeof s.ginocchia==='string'?esc(s.ginocchia):`prima ${esc(ds('prima'))}, durante ${esc(ds('durante'))}, dopo ${esc(ds('dopo'))}`}</p>
    ${S(s.fatica)?`<p>Fatica: ${esc(s.fatica)}</p>`:''}${S(s.motivo)?`<p>Incompleta: ${esc(s.motivo)}</p>`:''}`};
/* la conferma di salvataggio va vista per intero, sopra la barra del timer */
function mostraConferma(){
  const a=$('view').querySelector('[data-a=salvaOk]')?.closest('.acts');if(!a)return;
  if($('toastUndo').hidden)$('toast').classList.remove('on'); /* un avviso non deve coprire i due pulsanti */
  const fondo=document.body.classList.contains('timer')?$('timer').getBoundingClientRect().top:innerHeight,d=a.getBoundingClientRect().bottom+8-fondo;
  if(d>0)window.scrollBy(0,d);
}
function pulsanteSalva(){
  $('view').querySelectorAll('[data-a=salva],[data-a=salvaOk]').forEach(b=>{b.dataset.t=b.dataset.t||b.textContent;b.disabled=salvo===sel;b.textContent=b.disabled?'Salvo…':b.dataset.t});
}
const ginDaFare=f=>['durante','dopo'].some(k=>!S(f[k+'D'])||!S(f[k+'S']));
/* workout già fatto in questo giro: resta compilato, in sola lettura, finché non passi al giro nuovo */
function renderFatto(d,s){
  const nx=scheda.sedute.some(w=>!fatta(w.id))?prossima():null;
  const card=e=>{const l=allen(e),n=+e.prescritto?.serie||l.length,ok=l.length>=n&&l.length>0,un=e.unita==='lato'||l.some(r=>LATO.test(S(r.peso)))?'lato':ETI[e.unita]?e.unita:'kg';
    return `<article class="ex letto c-${esc(s.colore)}${ok?' compl':''}"><h3 class="exh fissa"><span>${esc(e.nome)}</span><span class="stt">${ok?'✓ fatto':l.length?l.length+'/'+n:'saltato'}</span></h3><div class="corpo">
     ${e.prescritto?.rep?`<p class="chips"><span class="lb">Previsto</span><span class="chip">${esc(e.prescritto.serie)} × ${esc(e.prescritto.rep)}</span><span class="chip">RIR ${esc(e.prescritto.rir)}</span></p>`:''}
     ${l.length?`<div class="serie head letta"><span></span><span>${ETI[un]}</span><span>Rip.</span><span>RIR</span></div>${l.map((r,i)=>`<div class="serie letta"><i>${i+1}</i><b>${esc(virgola(soloNum(r.peso))||'–')}</b><b>${esc(S(r.rep)||'–')}</b><b>${esc(S(r.rir)||'–')}</b></div>`).join('')}`:`<p class="ult">${esc(e.saltato||'non eseguito')}</p>`}
     ${S(e.regolazioni)?`<p class="reg">Regolazioni: ${esc(e.regolazioni)}</p>`:''}${S(e.nota)?`<p class="reg">Nota: ${esc(e.nota)}</p>`:''}</div></article>`};
  $('view').innerHTML=`<section>
    <div class="th"><h2>${esc(s.etichetta)}<span class="sub">${esc(s.nome)}</span></h2></div>
    <div class="box fattobox"><p><b>✓ Fatto il ${esc(dataBreve(d.data))} a ${esc(pOf(d))}</b><br>${nSerie(d)}${nPrev(d)?' serie su '+nPrev(d):' serie'}. I dati sono salvati anche nello Storico.</p>
     <div class="acts">${nx?btn('vai','Vai al '+esc(lab(nx)),'primary',`data-w="${esc(nx)}"`):''}${btn('modifica','Correggi','',`data-id="${esc(d.id)}"`)}</div>${nx?'':'<p>Giro completo: passa al prossimo da «Ciclo».</p>'}</div>
    <div class="exs letti">${(d.esercizi||[]).map(card).join('')}</div>
    <div class="fine"><h2>Riepilogo</h2>${dettFine(d)}
     <div class="acts">${btn('obs','Copia per Obsidian','',`data-id="${esc(d.id)}"`)}${btn('rifai','Rifallo in questo giro')}</div></div></section>`;
}
function renderSeduta(){
  const s=sedScheda(sel),p=perSed(sel),f=p.fine;
  const gia=recenti().find(d=>d.seduta===sel&&nelGiro(d));
  if(gia&&!bozzaPiena(p)&&rifai!==sel)return renderFatto(gia,s);
  const H=storia(p.edit?.id);
  const fld=(k,l,m)=>`<label>${l}<input id="f-${k}" data-fine="${k}" inputmode="${m}" value="${esc(f[k])}" autocomplete="off"></label>`;
  const u=recenti().find(x=>x.id!==p.edit?.id),dueInt=s.cardioIntenso&&u&&sedScheda(u.seduta)?.cardioIntenso&&num(u.cardioMin)>0;
  const c=confSalva?conta():null;
  $('view').innerHTML=`<section>${p.edit?`<div class="box mattino"><p><b>Stai correggendo</b> ${esc(s.etichetta)} del ${esc(dataBreve(p.edit.data))} (${esc(nomeGiro(p.edit.giro).toLowerCase())}).</p>${btn('annullaEdit','Annulla la correzione')}</div>`:''}
    <div class="dove">${scegliPal(palDi(sel))}<input id="dataSed" type="date" aria-label="Data della seduta" value="${esc(dataSed(p))}"></div>
    <div class="intg"><div class="th"><h2>${esc(s.etichetta)}<span class="sub">${esc(s.nome)}</span></h2></div>${boxGinocchia(f)}</div>
    <div class="exs">${s.esercizi.map(e=>cardEs(e,s,H)).join('')}</div>
    <div class="fine"><details class="box" data-k="fine"${aperti.has('fine')?' open':''}><summary>Tapis roulant<span class="sub" id="fineR">${esc(riassFine(f))}</span></summary>
        <p class="reg">Previsto: ${esc(s.cardio)}</p>
        <div class="fgrid">${fld('cardioMin','Minuti','numeric')}${fld('pendenza','Pendenza %','decimal')}${fld('velocita','km/h','decimal')}${fld('kcal','kcal (stima)','numeric')}</div>
        <label>Note fatica<input id="f-fatica" data-fine="fatica" value="${esc(f.fatica)}" autocomplete="off"></label></details>
      ${dueInt?'<p class="allerta">Anche l’ultimo cardio era di quelli più impegnativi: niente due intensi di fila, oggi tienilo leggero.</p>':''}
      <button type="button" class="btn" id="ginB" data-a="gin"${ginDaFare(f)?'':' hidden'}>Ginocchia: da compilare</button>
      ${c?`<div class="box mattino"><p><b>${c.fatte} serie su ${c.prev}.</b> ${c.saltati.length?'Incompleti: '+esc(c.saltati.join(', '))+'. ':''}${c.noRep?pl(c.noRep,'serie','serie')+' senza ripetizioni. ':''}${c.noRir?pl(c.noRir,'serie','serie')+' senza RIR. ':''}${c.noPeso?pl(c.noPeso,'serie','serie')+' senza peso. ':''}${c.soloPeso?pl(c.soloPeso,'serie ha','serie hanno')+' dati senza ✓, fuori dal conteggio. ':''}</p>${c.noCardio?'<p><b>Minuti di tapis roulant non scritti.</b> Se non l’hai fatto, scrivi 0.</p>':''}
        ${c.saltati.length?`<label>Motivo, se vuoi<input id="f-motivo" data-fine="motivo" value="${esc(f.motivo)}" autocomplete="off"></label>`:''}${c.vecchia?`<p><b>Questo workout è iniziato il ${esc(dataBreve(c.vecchia))}.</b> Con quale data lo salvo?</p>`:''}<div class="acts">${c.vecchia?btn('salvaOk','Oggi, '+esc(dataBreve(oggi())),'primary',`data-d="${oggi()}"`)+btn('salvaOk',esc(dataBreve(c.vecchia)),'primary',`data-d="${esc(c.vecchia)}"`):btn('salvaOk','Salva così','primary')}${btn('salvaNo','Torno a completare')}</div></div>`
      :btn('salva',p.edit?'Salva la correzione':'Salva seduta','primary')}
    </div></section>`;
  /* all'ingresso si riapre l'esercizio su cui eri, altrimenti il primo da fare ('' = tutti chiusi) */
  if(!s.esercizi.some(e=>cardSt[e.id])){const ap=bozzaPiena(p)?p.ap:null,e=ap===''?null:s.esercizi.find(e=>e.id===ap)||s.esercizi.find(e=>!completa(e)&&!S(p.extra[e.id]?.salto));if(e){cardSt[e.id]='a';ricorda(e.id)}}
  document.querySelectorAll('#view [data-es]').forEach(k=>aggCard(k,s.esercizi.find(x=>x.id===k.dataset.es)));
  pulsanteSalva();
}

/* ---------- storico ---------- */
function blocco(s){
  const sc=sedScheda(s.seduta),cl=t=>S(t).replace(/\|/g,'/').replace(/\s*\n\s*/g,' ')||'–',g=s.ginocchia||{};
  const r=(s.esercizi||[]).map(e=>{const p=e.prescritto||{},l=allen(e),ps=l.map(x=>mostraPeso(x,e)),j=k=>l.map(x=>cl(x[k])).join(' ');
    return `| ${cl(e.nome)}${S(e.regolazioni)?' ('+cl(e.regolazioni)+')':''} | ${p.serie?cl(p.serie+' × '+p.rep):'–'} | ${cl(p.rir)} | ${cl(p.recupero)} | ${l.length?cl(ps.every(x=>x===ps[0])?ps[0]:ps.join(' / ')):'–'} | ${l.length?j('rep'):e.saltato?'saltato: '+cl(e.saltato):'–'} | ${l.length?j('rir'):'–'} |`});
  const ds=k=>(g[k]?.d??'–')+'/'+(g[k]?.s??'–');
  const note=(s.esercizi||[]).filter(e=>S(e.nota)).map(e=>cl(e.nome)+': '+cl(e.nota)).join(' · ');
  return [`### ${lab(s.seduta)}${sc?' — '+sc.nome:''} — ${pOf(s)} — ${s.data} (${nomeGiro(s.giro).toLowerCase()})`,'',
   '| Esercizio | Serie × rep | RIR target | Rec. | Peso | Rep fatte | RIR<br>reale |','|---|---|---|---|---|---|---|',...r,'',
   ...(note?['**Note esercizi:** '+note,'']:[]),
   `**Pesi:** ${s.durataMin??'–'} min · **Cardio:** ${cl(s.cardioMin)} min · **pendenza / velocità / kcal:** ${cl(s.pendenza)} / ${cl(s.velocita)} / ${cl(s.kcal)}`,'',
   `**Note fatica:** ${cl(s.fatica)}`,'',
   typeof s.ginocchia==='string'?`**Ginocchia:** ${cl(s.ginocchia)}`:`**Ginocchia D/S (0–10):** prima ${ds('prima')} · durante ${ds('durante')} · dopo ${ds('dopo')} · gonfiore ${cl(g.gonfiore?.d)}/${cl(g.gonfiore?.s)}${S(g.note)?' · '+cl(g.note):''}`,
   ...(S(s.motivo)?['',`**Seduta incompleta:** ${cl(s.motivo)}`]:[]),''].join('\n');
}
const nSerie=s=>(s.esercizi||[]).reduce((n,e)=>n+allen(e).length,0);
const nPrev=s=>(s.esercizi||[]).reduce((n,e)=>n+(+e.prescritto?.serie||0),0);
function vSedute(){
  const st=storico.sedute||[],l=recenti();
  return (l.length?l.map(s=>{const k='s-'+s.id,np=nPrev(s);
    return `<details class="sedH c-${esc(sedScheda(s.seduta)?.colore||'blu')}" data-k="${esc(k)}"${aperti.has(k)?' open':''}>
    <summary><b>${esc(lab(s.seduta))} <span class="sub">${esc(sedScheda(s.seduta)?.nome)}</span></b><span class="sub">${esc(dataBreve(s.data))} · ${esc(pOf(s))} · ${esc(nomeGiro(s.giro).toLowerCase())} · ${nSerie(s)}${np?'/'+np:''} serie</span></summary>
    <ul>${(s.esercizi||[]).map(e=>`<li><b>${esc(e.nome)}</b><br>${esc(compatta(e))}${S(e.nota)?' · '+esc(e.nota):''}</li>`).join('')}</ul>
    ${dettFine(s)}
    <div class="acts">${btn('modifica','Correggi','',`data-id="${esc(s.id)}"`)}${btn('obs','Copia per Obsidian','',`data-id="${esc(s.id)}"`)}${btn('del',confDel===s.id?'Conferma eliminazione':'Elimina','danger',`data-id="${esc(s.id)}"`)}</div></details>`}).join('')
   :'<p class="empty">Ancora nessuna seduta salvata qui. Compila un workout e premi «Salva seduta».</p>')
  +`<details class="box" data-k="old"${aperti.has('old')?' open':''}><summary>Archivio agosto–dicembre 2026<span class="sub">${st.length} sedute</span></summary><p class="reg">Memoria del vecchio programma, in sola lettura. Non sono prescrizioni: comprende esercizi oggi esclusi.</p>${[...st].reverse().sort((a,b)=>a.data===b.data||(!a.data&&!b.data)?0:!a.data?1:!b.data?-1:a.data<b.data?1:-1).map(x=>`<p><b>${esc(dataBreve(x.data))}, ${esc(pOf(x))}, ${esc(lab(x.seduta))}</b><br>${(x.esercizi||[]).map(e=>esc(e.nome)+': '+esc(compatta(e))).join('<br>')}</p>`).join('')}</details>`;
}

/* ---------- statistiche ---------- */
function vStat(){
  const chiavi=[...new Set([cfg.mesociclo+'|'+cfg.giro,...recenti().map(s=>meso(s)+'|'+s.giro)])];
  if(!chiavi.includes(statGiro))statGiro=chiavi[0];
  const [m,g]=statGiro.split('|'),l=delGiro(m,g);
  const prev={},eff={},grp={};scheda.gruppi.forEach(x=>{prev[x]=0;eff[x]=0});
  PAL().forEach(q=>vista(q).forEach(w=>w.esercizi.forEach(e=>{grp[kx(e)]=e.gruppo})));
  /* ogni seduta fatta conta le sue previste; un workout non ancora fatto conta una volta */
  let volte=0;scheda.sedute.forEach(w=>{const d=l.filter(s=>s.seduta===w.id);(d.length?d:[null]).forEach(s=>{volte++;w.esercizi.forEach(e=>{
    prev[e.gruppo]+=+s?.esercizi?.find(x=>x.esId?x.esId===e.id:kx(x)===kx(e))?.prescritto?.serie||serieDi(e)})})});
  let sotto=0,dentro=0,conRir=0;
  l.forEach(s=>(s.esercizi||[]).forEach(e=>{if(grp[kx(e)])eff[grp[kx(e)]]+=allen(e).length;
    const t=minimo(e.prescritto?.rir);allen(e).forEach(x=>{const r=num(x.rir);if(r!=null&&t!=null){conRir++;r<t?sotto++:dentro++}})}));
  const som=o=>Object.values(o).reduce((a,b)=>a+b,0),cm=l.reduce((a,s)=>a+(num(s.cardioMin)||0),0),dur=l.map(s=>s.durataMin).filter(Boolean);
  if(!PAL().includes(statP))statP=palBase();
  const nomi=new Map(),nm=e=>kx(e)==='tricipiti-overhead-corda'?e.nome+' (corda)':e.nome,cn=new Set(storia(null,statP).flatMap(h=>h.esercizi.map(kx)));
  vista(statP).forEach(w=>w.esercizi.forEach(e=>nomi.set(kx(e),nm(e))));
  /* esercizi con dati in questa palestra, anche se oggi lì usi un'altra macchina */
  scheda.sedute.forEach(w=>w.esercizi.forEach(e=>{if(!nomi.has(kx(e))&&cn.has(kx(e)))nomi.set(kx(e),nm(e))}));
  if(!nomi.has(statEs))statEs='chest-press-orizzontale';
  return `<label>Giro<select id="stGiro">${chiavi.map(k=>{const[a,b]=k.split('|');return `<option value="${esc(k)}"${k===statGiro?' selected':''}>Mesociclo ${esc(a)}, ${esc(nomeGiro(b).toLowerCase())}</option>`}).join('')}</select></label>
   <div class="kpi"><div><b>${som(eff)}<small> / ${som(prev)}</small></b>serie fatte</div><div><b>${cm}<small> / ${20*volte}</small></b>min di cardio</div><div><b>${dur.length?Math.round(dur.reduce((a,b)=>a+b)/dur.length):'–'}</b>min di pesi in media</div><div><b>${conRir?sotto:'–'}<small>${conRir?' / '+conRir:''}</small></b>serie sotto il RIR previsto</div></div>
   <h3>Serie per gruppo, fatte su previste</h3>
   ${scheda.gruppi.map(x=>`<div class="bar lar"><span>${esc(x)}</span><div><i style="width:${prev[x]?Math.min(100,eff[x]/prev[x]*100):0}%"></i></div><span>${eff[x]}/${prev[x]}</span></div>`).join('')}
   <p class="reg">Ogni serie conta una volta sola, nel gruppo principale. I glutei ricevono anche le serie di RDL. L’avvicinamento non conta.</p>
   <h3>Carichi per esercizio</h3>
   <div class="fgrid sel"><label>Palestra<select id="stPal">${PAL().map(k=>`<option${k===statP?' selected':''}>${esc(k)}</option>`).join('')}</select></label><label>Esercizio<select id="stEs">${[...nomi].map(([k,n])=>`<option value="${esc(k)}"${k===statEs?' selected':''}>${esc(n)}</option>`).join('')}</select></label>
   <label>Workout<select id="stW"><option value="">Tutti</option>${scheda.sedute.map(w=>`<option value="${w.id}"${w.id===statW?' selected':''}>${esc(w.etichetta)}</option>`).join('')}</select></label></div>
   <div id="stCarichi">${vCarichi()}</div>
   <h3>Ginocchia, dolore 0–10 (destro/sinistro)</h3>${vGin()}`;
}
let punti=[];
function vCarichi(){
  const H=storia(null,statP).filter(h=>(!statW||h.seduta===statW)).map(h=>({h,e:h.esercizi.find(x=>kx(x)===statEs&&conDati(x))})).filter(x=>x.e);
  if(!H.length)return '<p class="empty">Nessuna serie registrata per questo esercizio.</p>';
  const un=unitaRiga(allen(H[0].e)[0],H[0].e);
  punti=H.filter(x=>x.h.data).map(({h,e})=>{const v=allen(e).filter(x=>unitaRiga(x,e)===un&&num(x.peso)!=null);if(!v.length)return null;
    const p=Math.max(...v.map(x=>num(x.peso)));return{d:h.data,p,t:dataBreve(h.data)+', '+lab(h.seduta)+': '+compatta(e)}}).filter(Boolean).reverse();
  return (punti.length>1?`<p class="reg">Peso massimo per seduta (${UN[un]}). Tocca un punto per il dettaglio.</p><svg id="graf" role="img" aria-label="Andamento del peso massimo per seduta; i valori sono nella tabella sotto"></svg><p id="grafT" class="ult">${esc(punti.at(-1).t)}</p>`:'')
   +`<table><thead><tr><th>Data</th><th>Workout</th><th>Serie</th></tr></thead><tbody>${H.map(({h,e})=>`<tr><td>${esc(dataBreve(h.data))}</td><td>${esc(lab(h.seduta).replace('Workout ',''))}${h.src==='st'?' *':''}</td><td>${esc(compatta(e))}${S(e.regolazioni)?`<br><span class="sub">${esc(e.regolazioni)}</span>`:''}</td></tr>`).join('')}</tbody></table>
   <p class="reg">* archivio del vecchio programma, con altri RIR e altre regolazioni: il confronto è solo indicativo. Un carico più alto non dimostra da solo un aumento di massa.</p>`;
}
function disegna(){
  const g=$('graf');if(!g||punti.length<2)return;
  const w=g.clientWidth,h=170,tm=punti.map(x=>+new Date(x.d+'T12:00')),v=punti.map(x=>x.p),a=Math.min(...v),b=Math.max(...v),sp=(b-a)||Math.max(1,b*.1);
  const X=i=>40+(tm[i]-tm[0])/((tm.at(-1)-tm[0])||1)*(w-56),Y=p=>140-(p-a)/sp*(a===b?0:115)-(a===b?55:0);
  g.setAttribute('viewBox',`0 0 ${w} ${h}`);g.setAttribute('height',h);
  g.innerHTML=(a===b?[a]:[a,b]).map(p=>`<line x1="40" x2="${w-10}" y1="${Y(p)}" y2="${Y(p)}" stroke="var(--line)"/><text x="34" y="${Y(p)+4}" text-anchor="end">${it(p)}</text>`).join('')
   +`<polyline points="${punti.map((x,i)=>X(i)+','+Y(x.p)).join(' ')}" fill="none" stroke="var(--accent)" stroke-width="2"/>`
   +punti.map((x,i)=>`<circle cx="${X(i)}" cy="${Y(x.p)}" r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2"/>`).join('')
   +`<text x="40" y="164">${esc(dataBreve(punti[0].d))}</text><text x="${w-10}" y="164" text-anchor="end">${esc(dataBreve(punti.at(-1).d))}</text>`;
  const c=[...g.querySelectorAll('circle')];
  g.onpointermove=g.onpointerdown=e=>{const x=e.clientX-g.getBoundingClientRect().left;let k=0;punti.forEach((_,i)=>{if(Math.abs(X(i)-x)<Math.abs(X(k)-x))k=i});c.forEach((q,i)=>q.setAttribute('r',i===k?8:5));$('grafT').textContent=punti[k].t};
}
function vGin(){
  const l=recenti().filter(s=>s.ginocchia&&typeof s.ginocchia==='object'&&FASI.some(([k])=>s.ginocchia[k]?.d!=null||s.ginocchia[k]?.s!=null)).slice(0,24);
  if(!l.length)return '<p class="empty">Ancora nessuna annotazione.</p>';
  const c=(s,k)=>(s.ginocchia[k]?.d??'–')+'/'+(s.ginocchia[k]?.s??'–');
  return `<table class="cen"><thead><tr><th>Seduta</th><th>Prima</th><th>Dur.</th><th>Dopo</th></tr></thead><tbody>${l.map(s=>`<tr><td>${esc(dataBreve(s.data))} ${esc(lab(s.seduta).replace('Workout ',''))}</td>${FASI.map(([k])=>`<td>${esc(c(s,k))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}

/* ---------- backup ed esportazione ---------- */
function vBackup(){
  const u=leggiLS(LK);
  return `<p>I dati stanno solo su questo dispositivo. Se lo perdi, lo cambi o svuoti i dati del browser, li recuperi soltanto da un backup: tienine una copia fuori dal telefono, per esempio su Drive.</p>
   <p class="reg">Ultimo backup: ${u?esc(dataBreve(u)):'mai'}.</p>
   ${gh?`<p class="reg">Copia automatica su GitHub: <span data-ghs>${ghRiga()}</span></p>`:''}
   ${copiaBk().scaricato?`<div class="box mattino"><p>Hai scaricato un backup, ma è ancora su questo telefono. Copialo altrove, per esempio su Drive.</p><div class="acts">${btn('bkOk','È al sicuro','primary')}</div></div>`:''}
   <div class="acts">${condivisibile()?btn('exShare','Backup su Drive o altrove','primary')+btn('exJson','Scarica il backup'):btn('exJson','Scarica il backup','primary')}${btn('exCsv','Tabella serie (CSV)')}${btn('exMd','Per Obsidian (Markdown)')}</div>
   ${fb?`<p class="note err">${esc(fb.msg)}</p><textarea class="fb" readonly aria-label="Testo da copiare">${esc(fb.txt)}</textarea>${btn('fbCopia','Copia il testo')}`:''}
   <h3>Ripristina da un backup</h3><p class="reg">Aggiunge solo le sedute che mancano. Non cancella e non sovrascrive niente.</p>
   <input type="file" id="impFile" accept=".json,.txt,application/json,text/plain" aria-label="File di backup">
   ${importo?`<div class="box mattino"><p>Backup del ${esc(dataBreve(importo.data))}: ${pl(importo.nuove.length,'seduta da aggiungere','sedute da aggiungere')}, ${importo.gia} già presenti${importo.scarti?', '+importo.scarti+' non leggibili':''}.</p>${importo.cfg?`<label class="chk"><input type="checkbox" id="impCfg"> Ripristina anche mesociclo, giro e impostazioni (mesociclo ${esc(importo.cfg.mesociclo)}, ${esc(nomeGiro(importo.cfg.giro).toLowerCase())}, leg extension ${importo.cfg.fase} serie)</label>`:''}${importo.scheda?`<label class="chk"><input type="checkbox" id="impSch"> Usa la scheda di questo file (versione ${esc(importo.scheda.versione)}) al posto di quella di adesso (${esc(scheda.versione)}). Le sedute non cambiano.</label>`:''}<div class="acts">${btn('impOk','Ripristina','primary')}${btn('impNo','Annulla')}</div></div>`:''}`;
}
function salvaFile(nome,txt){
  try{const a=document.createElement('a'),u=URL.createObjectURL(new Blob([txt],{type:'application/octet-stream'}));a.href=u;a.download=nome;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4);return true}
  catch(e){fb={txt,msg:'Qui non riesco a creare il file: copia il testo e salvalo tu.'};renderStorico();return false}
}
const testoBackup=()=>JSON.stringify({formato:'registro-allenamenti',versione:2,esportatoIl:new Date().toISOString(),cfg,sedute:recenti(),bozza,scheda,storico},null,1);
/* alcuni telefoni condividono solo file di testo: stesso contenuto, nome .txt; il ripristino legge entrambi */
/* si condivide come .txt: Chrome su Android rifiuta i .json, ma solo dopo il tocco (canShare dice comunque di sì). Il contenuto è lo stesso e «Ripristina» legge entrambi. */
const fileBackup=txt=>new File([txt],'registro-allenamenti-'+oggi()+'.txt',{type:'text/plain'});
const condivisibile=()=>{try{return !!navigator.canShare?.({files:[fileBackup('{}')]})}catch(e){return false}};
function backupFatto(quando=new Date().toISOString()){scriviLS(LK,iso(new Date(quando)));scriviLS(LC,{quando});scriviLS(LX,null);if(sel==='storico')renderStorico();aggAvviso()}
/* un file scaricato sta ancora sul telefono: il promemoria resta finché non dici che è al sicuro */
function backupScaricato(){scriviLS(LC,{...copiaBk(),scaricato:new Date().toISOString()});scriviLS(LX,1);if(sel==='storico')renderStorico();aggAvviso()}
const alSicuro=()=>{const c=copiaBk();if(c.scaricato)backupFatto(c.scaricato)};
function testoAvviso(){
  const c=copiaBk(),u=c.quando||leggiLS(LK),n=sedute.filter(s=>!u||S(s.correttoIl||s.salvatoIl)>u).length,g=u?giorniFa(iso(new Date(u))):null;
  if(c.scaricato)return 'Backup scaricato: ora copialo fuori dal telefono.';
  return (n?pl(n,'seduta','sedute')+' senza backup':'Ci sono modifiche senza backup')+(u?', ultimo '+(g<1?'oggi':g===1?'ieri':g+' giorni fa'):', mai fatto')+'.';
}
function scarica(){if(salvaFile('registro-allenamenti-'+oggi()+'.json',testoBackup())){backupScaricato();toast('Backup nella cartella Download. Mettine una copia fuori dal telefono, poi tocca «È al sicuro».')}}
async function condividi(){
  try{await navigator.share({files:[fileBackup(testoBackup())]});backupFatto();toast('Backup consegnato all’app che hai scelto.',null,3500)}
  catch(e){if(e?.name==='AbortError')toast('Backup non salvato.');else scarica()} /* se il telefono rifiuta, il file si scarica: un backup esce comunque */
}
/* ---------- backup automatico su un deposito GitHub privato: facoltativo e spento finché non lo attivi ----------
   gh={repo,chiave,ultimo,sporco:{da quando ci sono modifiche non copiate},errore:{t:testo,grave}}. La chiave resta su questo telefono: mai nel backup, mai a schermo.
   Prima di ogni invio si controlla che il deposito sia privato: se è diventato pubblico non parte niente. */
function ghScrivi(p){gh=gh&&{...gh,...p};scriviLS(LG,gh)}
const ghBusta=t=>{const b=new TextEncoder().encode(t);let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s)};
const ghErr=(t,grave)=>Object.assign(new Error(t),{t,grave});
async function ghChiama(c,via,corpo){
  let r;try{r=await fetch('https://api.github.com/repos/'+c.repo+via,{method:corpo?'PUT':'GET',cache:'no-store',credentials:'omit',signal:AbortSignal.timeout?.(3e4),headers:{Authorization:'Bearer '+c.chiave,Accept:'application/vnd.github+json'},...(corpo?{body:JSON.stringify(corpo)}:{})})}
  catch(e){throw ghErr('Rete assente o lenta: riprovo da solo.')}
  if(r.status===401)throw ghErr('La chiave è scaduta o sbagliata.',true);
  if(r.status===429||r.status>=500||(r.status===403&&r.headers.get('x-ratelimit-remaining')==='0'))throw ghErr('GitHub non risponde bene: riprovo da solo.');
  if(r.status===403)throw ghErr('La chiave non può scrivere: serve il permesso «Contents: Read and write».',true);
  return r;
}
async function ghInvia(c,txt){
  const d=await ghChiama(c,'');
  if(!d.ok)throw ghErr('Deposito non trovato: controlla il nome e che la chiave valga per quello.',true);
  if((await d.json()).private!==true)throw ghErr('Questo deposito è pubblico: chiunque leggerebbe i tuoi dati. Non ho inviato niente.',true);
  /* un file al giorno; nello stesso giorno si aggiorna, e GitHub conserva comunque le copie di prima */
  const via='/contents/registro-allenamenti-'+oggi()+'.json';
  for(let giro=0;;giro++){
    const v=await ghChiama(c,via),sha=v.ok?(await v.json()).sha:undefined;
    const r=await ghChiama(c,via,{message:'Backup '+oggi(),content:ghBusta(txt),...(sha?{sha}:{})});
    if(r.ok)return;
    if(r.status===404)throw ghErr('La chiave non può scrivere: serve il permesso «Contents: Read and write».',true);
    if(giro||![409,422].includes(r.status))throw ghErr('GitHub non ha accettato il file: riprovo da solo.');
  }
}
/* dopo una modifica aspetta qualche secondo, così un «Annulla» non fa partire due invii */
function ghSegna(){ghMod++;if(!gh)return;if(!gh.sporco)ghScrivi({sporco:new Date().toISOString()});clearTimeout(ghT);ghT=setTimeout(ghVai,8e3)}
async function ghVai(){
  if(!gh?.sporco||ghVolo||!pronta||navigator.onLine===false)return;
  ghVolo=true;const c=gh,m=ghMod,quando=new Date().toISOString();let e=null;
  try{await ghInvia(c,testoBackup())}catch(x){e=x}
  ghVolo=false;
  if(!gh||gh.chiave!==c.chiave||gh.repo!==c.repo)return; /* spento o cambiato nel frattempo */
  if(e)ghScrivi({errore:{t:e.t||'Invio non riuscito: riprovo da solo.',grave:!!e.grave}});
  else{ghScrivi({ultimo:quando,errore:null,sporco:ghMod===m?null:new Date().toISOString()});ghFatto(quando,ghMod===m)}
  /* modifiche arrivate durante l'invio, oppure un intoppo passeggero: si riprova. Se serve il tuo intervento no. */
  if(e?!e.grave:ghMod!==m){clearTimeout(ghT);ghT=setTimeout(ghVai,e?12e4:8e3)}
  ghMostra();
}
function ghFatto(quando,tutto){scriviLS(LK,iso(new Date(quando)));scriviLS(LC,{quando});if(tutto)scriviLS(LX,null)}
const ghStato=()=>gh.errore?gh.errore.t:gh.sporco?'In attesa: parte appena c’è rete.':'Tutto copiato.';
/* ridisegna solo le righe di stato: non deve disturbare quello che stai scrivendo */
function ghMostra(){document.querySelectorAll('[data-ghs]').forEach(x=>{x.innerHTML=ghRiga()});aggAvviso()}
const ghRiga=()=>gh?`${gh.errore?.grave?'<b>Fermo.</b> ':''}${esc(ghStato())}${gh.ultimo?' Ultima copia: '+esc(dataBreve(iso(new Date(gh.ultimo))))+' alle '+esc(new Date(gh.ultimo).toLocaleTimeString('it-IT',{hour:'2-digit',minute:'2-digit'}))+'.':''}`:'';
function vGitHub(){
  const t='<h3>Backup automatico su GitHub</h3>';
  if(!ghForm)return t+(gh?`<p>Deposito privato <b>${esc(gh.repo)}</b>.<br><span data-ghs>${ghRiga()}</span></p><div class="acts">${btn('ghOra','Copia adesso')}${btn('ghApri','Cambia chiave')}${btn('ghSpegni','Spegni')}</div>`
    :`<p>Spento. Se lo attivi, dopo ogni modifica l’app copia scheda e sedute in un tuo deposito GitHub <b>privato</b>.</p><div class="acts">${btn('ghApri','Attiva')}</div>`);
  const link=(u,x)=>`<a href="${u}" target="_blank" rel="noopener noreferrer">${x}</a>`;
  return t+`<ol class="passi"><li>${link('https://github.com/new?name=allenamenti-backup&amp;visibility=private','Crea un deposito')} e controlla che sia segnato <b>Private</b>.</li>
     <li>${link('https://github.com/settings/personal-access-tokens/new?name=Allenamenti&amp;contents=write&amp;expires_in=366','Crea la chiave')}. In «Repository access» scegli <b>Only select repositories</b> e solo quel deposito. Poi «Generate token» e copiala.</li><li>Incolla qui sotto.</li></ol>
    <label>Deposito (nome utente/nome)<input data-gh="repo" value="${esc(ghForm.repo)}" placeholder="utente/allenamenti-backup" autocomplete="off" autocapitalize="none" spellcheck="false"></label>
    <label>Chiave<input type="password" data-gh="chiave" value="${esc(ghForm.chiave)}" placeholder="github_pat_…" autocomplete="off"></label>
    <p class="reg">La chiave resta su questo telefono e non entra nei backup. Non darla a nessuno.</p>
    ${ghForm.err?`<p class="note err">${esc(ghForm.err)}</p>`:''}
    <div class="acts">${btn('ghAttiva',ghForm.prova?'Provo…':'Prova e attiva','primary',ghForm.prova?'disabled':'')}${btn('ghChiudi','Annulla')}</div>`;
}
const ghPulisci=r=>S(r).replace(/^(https?:\/\/)?(www\.)?github\.com\//i,'').replace(/[?#].*$/,'').replace(/\/+$/,'').replace(/\.git$/i,'');
/* si attiva solo se la prima copia arriva davvero */
async function ghAttiva(){
  const f=ghForm;if(!f||f.prova)return;
  const c={repo:ghPulisci(f.repo),chiave:S(f.chiave).replace(/\s/g,'')},no=t=>{f.err=t;f.prova=false;if(ghForm===f)tieni()};
  if(!/^[\w-]+\/[\w.-]+$/.test(c.repo))return no('Scrivi il deposito così: utente/allenamenti-backup');
  if(!/^github_pat_\w{20,}$/.test(c.chiave))return no('Questa non sembra la chiave giusta: deve iniziare con github_pat_. Le chiavi «classic» aprono tutti i tuoi depositi, quindi qui non le accetto.');
  f.err='';f.prova=true;tieni();
  const m=ghMod,quando=new Date().toISOString();
  try{await ghInvia(c,testoBackup())}catch(e){return no(e.grave?e.t:'Non riesco a raggiungere GitHub. Controlla la rete e riprova.')}
  if(ghForm!==f)return;
  gh={...c,ultimo:quando,sporco:ghMod===m?null:quando,errore:null};scriviLS(LG,gh);ghForm=null;ghFatto(quando,ghMod===m);if(gh.sporco)ghSegna();
  tieni();toast('Backup automatico attivo: la prima copia è su GitHub.');
}
window.addEventListener('online',()=>ghVai());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')ghVai()});

/* riga in alto: aggiornamento pronto o sedute senza copia. Mai mentre c'è un workout in corso. */
function aggAvviso(){
  const a=$('avviso'),occupato=pronta&&sedScheda(sel)&&bozzaPiena(bozza.per[sel]),guasto=pronta&&!!gh?.errore?.grave,
    /* col backup automatico acceso il promemoria tace, a meno che non riesca a partire da due giorni */
    bk=pronta&&leggiLS(LX)&&!(sel==='storico'&&sub==='backup')&&(!gh||(gh.sporco&&Date.now()-Date.parse(gh.sporco)>1728e5));
  a.hidden=occupato||!(nuovaVersione||bk||guasto);if(a.hidden)return;
  a.innerHTML=nuovaVersione?'<span>C’è una versione nuova dell’app.</span><button type="button" class="btn" data-v="agg">Aggiorna</button>':guasto?'<span>Il backup su GitHub si è fermato.</span><button type="button" class="btn" data-v="gh">Sistema</button>':`<span>${esc(testoAvviso())}</span>${copiaBk().scaricato?'<button type="button" class="btn" data-v="ok">È al sicuro</button>':'<button type="button" class="btn" data-v="bk">Fai il backup</button>'}`;
}
$('avviso').addEventListener('click',e=>{const v=e.target.closest('[data-v]')?.dataset.v;if(v==='agg')location.reload();if(v==='ok')alSicuro();if(v==='gh'){aperti.add('m-imp');vaiA('scheda');$('view').querySelector('[data-ghs]')?.scrollIntoView({block:'center'})}if(v==='bk')condivisibile()?condividi():scarica()});
const csvTesto=()=>{
  const q=v=>{const t=S(v);return /[;"\n]/.test(t)?'"'+t.replace(/"/g,'""')+'"':t};
  const R=[['origine','mesociclo','giro','data','palestra','workout','esercizio','tipo','serie_n','peso_scritto','peso_num','unita','rep_fatte','rir_reale','serie_previste','rep_previste','rir_previsto','recupero_previsto','regolazioni','nota']];
  const f=(s,o)=>(s.esercizi||[]).forEach(e=>{const p=e.prescritto||{};let n=0,a=0;const base=t=>[p.serie,p.rep,p.rir,p.recupero,e.regolazioni,t];
    if(!(e.serie||[]).length)R.push([o,o==='app'?meso(s):'',s.giro,s.data,pOf(s),lab(s.seduta),e.nome,'saltato','','','','','','',...base(e.saltato||e.nota)]);
    (e.serie||[]).forEach(x=>{const av=isAvv(x);R.push([o,o==='app'?meso(s):'',s.giro,s.data,pOf(s),lab(s.seduta),e.nome,av?'avvicinamento':'allenante',av?++a:++n,x.peso,num(x.peso)==null?'':it(num(x.peso)),/x\s*L/i.test(S(x.peso))?'lato':e.unita||'',x.rep,x.rir,...base(e.nota)])})});
  recenti().reverse().forEach(s=>f(s,'app'));(storico.sedute||[]).forEach(s=>f(s,'archivio'));
  return '\ufeff'+R.map(r=>r.map(q).join(';')).join('\r\n');
};
function leggiBackup(t){
  const j=JSON.parse(t);if(!j||j.formato!=='registro-allenamenti'||!Array.isArray(j.sedute))throw new Error('formato');
  const buone=j.sedute.filter(s=>s&&/^[\w-]{1,80}$/.test(s.id||'')&&/^\d{4}-\d\d-\d\d$/.test(s.data||'')&&sedScheda(s.seduta)&&Array.isArray(s.esercizi)&&s.esercizi.every(e=>e&&Array.isArray(e.serie)));
  const nuove=buone.filter(s=>!sedute.some(x=>x.id===s.id));
  const c=j.cfg&&(giri().includes(String(j.cfg.giro))||oltre(String(j.cfg.giro)))?normCfg(j.cfg):null;
  importo={data:S(j.esportatoIl).slice(0,10),nuove,gia:buone.length-nuove.length,scarti:j.sedute.length-buone.length,cfg:c,scheda:schedaOk(j.scheda)&&JSON.stringify(j.scheda)!==JSON.stringify(scheda)?j.scheda:null,storico:j.storico};
}
function renderStorico(){
  const y=window.scrollY;
  $('view').innerHTML=`<section><div class="seg" role="group" aria-label="Sezione">${[['sedute','Sedute'],['stat','Statistiche'],['backup','Backup']].map(([k,t])=>`<button type="button" class="btn" data-sub="${k}" aria-pressed="${sub===k}">${t}</button>`).join('')}</div><div class="pag">${sub==='stat'?vStat():sub==='backup'?vBackup():vSedute()}</div></section>`;
  disegna();window.scrollTo(0,y);
}

/* ---------- scheda e metodo ---------- */
function renderScheda(){
  const box=(k,t,h,s='')=>`<details class="box" data-k="${k}"${aperti.has(k)?' open':''}><summary>${t}<span class="sub">${s}</span></summary>${h}</details>`,ul=l=>`<ul>${l.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
  /* macrocategoria: contiene altre voci chiudibili */
  const gruppo=(k,t,s,h)=>box(k,t,h,s).replace('class="box"','class="box gruppo"');
  const tec=new Map();scheda.sedute.forEach(w=>w.esercizi.forEach(e=>tec.has(e.tecnica)||tec.set(e.tecnica,e.nome)));
  const v=(g,f)=>scheda.sedute.flatMap(w=>w.esercizi).filter(e=>!g||e.gruppo===g).reduce((a,e)=>a+serieDi(e,f),0);
  const ff=cfg.fase,le=recenti().filter(s=>s.seduta==='S1'||s.seduta==='S3').slice(0,3),g=(s,k)=>(s.ginocchia?.[k]?.d??'–')+'/'+(s.ginocchia?.[k]?.s??'–');
  const nuovi=[...new Map(scheda.sedute.flatMap(w=>w.esercizi).filter(e=>e.nuovo).map(e=>[kx(e),e])).values()];
  $('view').innerHTML=`<section class="pag"><h2>Scheda e metodo</h2><p class="reg">${esc(scheda.nome)}. Versione ${esc(scheda.versione)}.</p>
   ${gruppo('g-reg','Regole e tecnica','come allenarsi',`
   ${box('m-reg','Regole essenziali',ul(scheda.avvertenze))}
   ${box('m-tec','Tecnica per esercizio',[...tec].map(([t,n])=>`<p><b>${esc(n)}.</b> ${esc(t)}</p>`).join(''))}`)}
   ${gruppo('g-pro','Serie e RIR','quanto e quanto forte',`
   ${box('m-rir','RIR per giro',`<table class="cen"><thead><tr><th>Giro</th><th>Multi</th><th>RDL</th><th>Isol.</th><th>Leg ext.</th></tr></thead><tbody>${scheda.rirProgressione.map(r=>`<tr${r===rigaRir(cfg.giro)?' class="ora"':''}><td>${esc(r.giro)}${String(r.giro)===String(nGiri())?' e oltre':''}</td><td>${esc(r.multi)}</td><td>${esc(r.rdl)}</td><td>${esc(r.iso)}</td><td>${esc(r.legext)}</td></tr>`).join('')}</tbody></table><p>${esc(scheda.rirNota)}</p>`)}
   ${box('m-vol','Volume per gruppo',`<table class="cen"><thead><tr><th>Serie per giro</th><th>Inizio</th><th>Interm.</th><th>Obiett.</th></tr></thead><tbody>${scheda.gruppi.map(x=>`<tr><td>${esc(x)}</td>${[2,3,4].map(f=>`<td>${v(x,f)}</td>`).join('')}</tr>`).join('')}<tr class="ora"><td>Totale</td>${[2,3,4].map(f=>`<td>${v(null,f)}</td>`).join('')}</tr></tbody></table><p>Intermedia e obiettivo dipendono solo dalla Leg Extension e sono facoltative.</p>`,volume(ff)+' serie')}
   ${box('m-nuovi','Esercizi nuovi: RIR '+esc(scheda.rirNuovi),`<p>Tieni questo margine nelle prime esposizioni. Quando ti senti sicuro togli la spunta: da lì vale il RIR del giro.</p>${nuovi.map(e=>`<label class="chk"><input type="checkbox" data-nuovo="${esc(kx(e))}"${nuovoAttivo(e)?' checked':''}> ${esc(e.nome)}</label>`).join('')}`)}
   ${box('m-leg','Leg Extension: volume',`<p>Oggi 2 workout da <b>${ff} serie</b>, ${ff*2} per giro. Si può passare da 2 a 3 e poi a 4 serie solo se le ginocchia hanno risposto bene e le indicazioni cliniche lo consentono, senza alzare insieme il carico.</p>
     ${le.length?`<p><b>Ultime risposte (dolore dopo, destro/sinistro)</b><br>${le.map(s=>esc(dataBreve(s.data))+': '+esc(g(s,'dopo'))).join('<br>')}</p>`:'<p>Non ci sono ancora sedute registrate con Leg Extension: nessuna base per decidere un aumento.</p>'}
     <label>Tolleranza osservata o conferma ricevuta<input id="faseNota" autocomplete="off" value="${esc(confFase?.nota)}"></label>
     <div class="acts">${ff<4?btn('fase',confFase?.f===ff+1?`Conferma: ${ff+1} serie in A e C`:`Passa a ${ff+1} serie`,'',`data-f="${ff+1}"`):''}${ff>2?btn('fase',confFase?.f===ff-1?`Conferma: ${ff-1} serie in A e C`:`Torna a ${ff-1} serie`,'',`data-f="${ff-1}"`):''}</div>
     ${cfg.fasi.length?`<p class="reg">${cfg.fasi.map(x=>esc(dataBreve(x.data))+': '+esc(x.fase)+' serie. '+esc(x.nota)).join('<br>')}</p>`:''}`,ff+' serie')}`)}
   ${gruppo('g-app','Approfondimenti','da leggere con calma',`
   ${scheda.approfondimenti.map((a,i)=>box('m-a'+i,esc(a.titolo),ul(a.punti))).join('')}
   ${box('m-dub','Da chiarire',ul(scheda.daChiarire),scheda.daChiarire.length+' punti')}`)}
   ${box('m-imp','Impostazioni',vImpostazioni(),'timer, schermo, backup')}</section>`;
}

function vImpostazioni(){
  const riga=(k,puo,nome,si,no)=>`<label class="chk imp"><input type="checkbox" data-imp="${k}"${imp[k]&&puo?' checked':''}${puo?'':' disabled'}><span>${nome}<small>${puo?si:no}</small></span></label>`;
  return `<p><b>Suoneria del timer</b><br>Tocca un nome per sceglierla e sentirla: prima il recupero minimo, poi la fine.</p>
    <div class="seg" role="group" aria-label="Suoneria del timer">${Object.entries(SUONI).map(([k,s])=>`<button type="button" class="btn" data-a="suoneria" data-s="${k}" aria-pressed="${imp.suoneria===k}">${s.nome}</button>`).join('')}</div>
    <div class="volu"><b>Volume</b><div class="seg" role="group" aria-label="Volume della suoneria">${[['basso','Basso'],['normale','Normale']].map(([k,n])=>`<button type="button" class="btn" data-a="volume" data-s="${k}" aria-pressed="${imp.volume===k}">${n}</button>`).join('')}</div></div>
    ${suono?'':`<div class="box mattino"><p>Il suono del timer è spento.</p><div class="acts">${btn('suonoSi','Riaccendi il suono','primary')}</div></div>`}
    ${riga('vibra','vibrate' in navigator,'Vibrazione','Al recupero minimo e alla fine.','Questo telefono non permette all’app di vibrare.')}
    ${riga('schermo','wakeLock' in navigator,'Schermo acceso per tutto l’allenamento','Dalla prima ✓ al salvataggio. Consuma più batteria. Se è spento, lo schermo resta acceso solo durante il recupero.','Questo telefono non lo permette.')}
    <p class="reg">A schermo bloccato o con un’altra app aperta il suono può non partire.</p>
    ${vGitHub()}
    <p class="reg"><b>Versione dell’app: ${esc(VERSIONE)}</b></p>`;
}
function aggiornaBozza(){
  if(bozza.v===4)return;
  if(bozza.v!==3)scheda.sedute.forEach(w=>{const p=bozza.per[w.id];if(p)w.esercizi.forEach(e=>{const u=p.extra?.[e.id]?.unita??e.unita;if(p.extra?.[e.id])delete p.extra[e.id].unita;
    if(u==='lato')(p.ex?.[e.id]||[]).forEach(r=>{if(S(r.peso)&&!LATO.test(r.peso))r.peso=S(r.peso)+'xL'})})});
  scheda.sedute.forEach(w=>{const p=bozza.per[w.id];if(p)w.esercizi.forEach(e=>{const un=unitaInColonna(p.ex?.[e.id]||[],e.unita==='manubrio'?'manubrio':'kg');if(un){p.extra=p.extra||{};(p.extra[e.id]||(p.extra[e.id]={})).unita=un}})});
  bozza.v=4;persisti();
}
function render(){
  if(!pronta)return;
  if(sel===null||(!sedScheda(sel)&&!['storico','scheda'].includes(sel)))sel=sedScheda(bozza.sel)&&bozzaPiena(bozza.per[bozza.sel])?bozza.sel:Object.keys(bozza.per).find(k=>sedScheda(k)&&bozzaPiena(bozza.per[k]))||prossima();
  renderBand();renderTabs();
  if(sel==='storico')renderStorico();else if(sel==='scheda')renderScheda();else renderSeduta();
  aggAvviso();
}
function tieni(){const y=window.scrollY;render();window.scrollTo(0,y)}
function stato(t,err){const s=$('stato');s.textContent=t||'';s.className='note'+(err?' err':'');s.hidden=!t}
function toast(msg,fn,ms){
  undo=fn||null;$('toastMsg').textContent=msg;$('toastUndo').hidden=!fn;
  $('toast').classList.add('on');clearTimeout(tt);tt=setTimeout(()=>$('toast').classList.remove('on'),ms||6000);
}
function vaiA(id){sel=id;rifai=null;unApri=regApri=null;panEs={};confSalva=false;cardSt={};fb=null;aperti.delete('gin');aperti.delete('fine');if(sedScheda(id))bozza.sel=id;persisti();render();window.scrollTo(0,0)}

/* ---------- recupero: prima il minimo, poi il massimo ---------- */
const mmss=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return Math.floor(s/60)+':'+pad(s%60)};
const vibra=p=>{try{if(imp.vibra)navigator.vibrate&&navigator.vibrate(p)}catch(e){}};
/* suono: programmato nell'orologio audio, così parte puntuale anche se la pagina rallenta. Un tono al minimo, più toni alla fine. */
/* ogni suono: [frequenza, inizio, durata] in secondi. Niente file: li genera il telefono. */
const SUONI={
  classica:{nome:'Classica',onda:'triangle',picco:.9,min:[[880,0,.25]],fine:[[1047,0,.2],[1047,.28,.2],[1397,.56,.5]]},
  squillo:{nome:'Squillo',onda:'triangle',picco:.9,min:[[1319,0,.2]],fine:[[2093,0,.12],[1568,.14,.12],[2093,.28,.12],[1568,.42,.12],[2093,.56,.4]]},
  sveglia:{nome:'Sveglia',onda:'square',picco:.45,min:[[1568,0,.15]],fine:[[2093,0,.12],[2093,.18,.12],[2093,.36,.12],[2093,.72,.12],[2093,.9,.12],[2093,1.08,.12]]},
  /* questi tre si spengono piano, come uno strumento. arm: [multiplo, forza] dei suoni che si sommano alla nota */
  campanelle:{nome:'Campanelle',onda:'sine',picco:.6,arm:[[1,1],[2.76,.3]],min:[[1568,0,.9]],fine:[[2093,0,.9],[1568,.3,.9],[1319,.6,.9],[2093,.9,1.3]]},
  marimba:{nome:'Marimba',onda:'sine',picco:.75,arm:[[1,1],[4,.18]],min:[[1047,0,.4],[1319,.14,.4]],fine:[[1047,0,.4],[1319,.14,.4],[1568,.28,.4],[2093,.42,.5],[1568,.7,.4],[2093,.84,.7]]},
  carillon:{nome:'Carillon',onda:'triangle',picco:.55,arm:[[1,1],[2,.35]],min:[[1568,0,.7]],fine:[[1319,0,.7],[1568,.22,.7],[2093,.44,.7],[1976,.66,.7],[1568,.88,.7],[2093,1.1,1.3]]}};
/* impostazioni di questo telefono: non entrano nel backup. Un valore mancante o sconosciuto torna a quello normale. */
const imp=(x=>({suoneria:Object.hasOwn(SUONI,x?.suoneria)?x.suoneria:'classica',vibra:x?.vibra!==false,schermo:x?.schermo===true,volume:x?.volume==='basso'?'basso':'normale'}))(leggiLS(LI));
const salvaImp=()=>scriviLS(LI,imp);
let AC=null,note=[],prove=[],giroProva=0,veglia=null,inVolo=false,suono=leggiLS(LU)!==0;
function audio(){
  if(!suono)return null;
  try{if(!AC){const K=window.AudioContext||window.webkitAudioContext;if(!K)return null;try{if(navigator.audioSession)navigator.audioSession.type='transient'}catch(e){}AC=new K();AC.onstatechange=()=>{if(AC.state==='running')pianifica()}}
    if(AC.state!=='running')AC.resume().catch(()=>{})}catch(e){return null}
  return AC;
}
function suona(t,note,s,lista){
  const forza=s.picco*(imp.volume==='basso'?.25:1);
  note.forEach(([hz,da,dur])=>(s.arm||[[1,1]]).forEach(([m,v])=>{const o=AC.createOscillator(),g=AC.createGain(),q=t+da,f=forza*v;o.type=s.onda;o.frequency.value=hz*m;
    g.gain.setValueAtTime(0,q);g.gain.linearRampToValueAtTime(f,q+(s.arm?.005:.015));
    if(s.arm)g.gain.exponentialRampToValueAtTime(f/100,q+dur);else{g.gain.setValueAtTime(f,q+dur-.05);g.gain.linearRampToValueAtTime(0,q+dur)}
    o.connect(g).connect(AC.destination);o.start(q);o.stop(q+dur+.02);lista.push(o)}));
}
const spegni=l=>l.forEach(o=>{try{o.stop();o.disconnect()}catch(e){}});
const zitto=()=>{spegni(note);note=[]};
/* prova dalle impostazioni: note a parte, così non tocca il recupero in corso */
function provaSuono(){
  const mio=++giroProva;spegni(prove);prove=[];if(!audio())return;
  AC.resume().then(()=>{if(mio!==giroProva||!suono)return;const s=SUONI[imp.suoneria],t=AC.currentTime+.05;suona(t,s.min,s,prove);suona(t+1.1,s.fine,s,prove)}).catch(()=>{});
}
function pianifica(){
  zitto();if(!T||!suono||AC?.state!=='running')return;
  const o=Date.now(),a=(T.min-o)/1000,b=(T.max-o)/1000;
  const s=SUONI[imp.suoneria];
  if(a>0&&T.max>T.min)suona(AC.currentTime+a,s.min,s,note);
  if(b>0)suona(AC.currentTime+b,s.fine,s,note);
}
function iconaSuono(){const b=$('tSuono');b.innerHTML=suono?ICO.suono:ICO.muto;b.setAttribute('aria-pressed',String(suono));b.setAttribute('aria-label',suono?'Suono acceso: tocca per spegnerlo':'Suono spento: tocca per accenderlo')}
/* schermo acceso durante il recupero e, se lo chiedi nelle impostazioni, per tutto l'allenamento: dalla prima ✓ al salvataggio.
   Dopo 45 minuti senza toccare niente si lascia spegnere, così un workout dimenticato non scarica la batteria. */
let tocco=0;
const allenando=()=>{const o=Date.now();return Object.values(bozza.per).some(p=>!p.edit&&p.t1&&bozzaPiena(p)&&o-p.t1<108e5&&o-Math.max(p.t1,tocco)<27e5)};
const vaSveglio=()=>!!T||(imp.schermo&&allenando());
async function sveglio(){
  try{
    if(!vaSveglio()){const v=veglia;veglia=null;await v?.release();return}
    if(veglia||inVolo||!navigator.wakeLock||document.visibilityState!=='visible')return;
    let v;inVolo=true;try{v=await navigator.wakeLock.request('screen')}finally{inVolo=false}
    if(!vaSveglio())return v.release();
    veglia=v;v.addEventListener('release',()=>{if(veglia===v)veglia=null});
  }catch(e){}
}
setInterval(()=>{if(imp.schermo)sveglio()},6e4);
document.addEventListener('pointerdown',()=>{tocco=Date.now();if(imp.schermo&&!veglia)sveglio()},true);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='visible')return;if(T){audio();pianifica()}sveglio()});
document.addEventListener('click',()=>{if(T&&suono&&AC?.state!=='running')audio()},true);
function aggTimer(){
  if(!T)return;const o=Date.now(),a=T.min-o,b=T.max-o;
  const f=a>0?0:b>0?1:2;
  $('tT').textContent=f===0?mmss(a):f===1?mmss(b):'+'+mmss(-b);
  $('tN').textContent=T.nome+': '+(f===0?(T.max>T.min?'recupero minimo':'recupero'):f===1?'puoi partire, oppure arriva al massimo':'recupero finito');
  if(f!==T.f){const era=T.f;T.f=f;$('timer').className='on f'+f;if(era!=null&&f)vibra(f===1?[200]:[300,150,300,150,300])}
  if(o-T.max>6e5)fermaTimer();
}
function accendi(){document.body.classList.add('timer');$('timer').className='on';clearInterval(tick);tick=setInterval(aggTimer,250);iconaSuono();audio();pianifica();sveglio();aggTimer()}
function avviaTimer(es){const o=Date.now();T={min:o+es.recuperoSec*1000,max:o+es.recuperoMax*1000,nome:es.nome,f:null};scriviLS(LT,T);accendi()}
function fermaTimer(){T=null;zitto();sveglio();scriviLS(LT,null);clearInterval(tick);$('timer').className='';document.body.classList.remove('timer')}
/* toast e fondo pagina seguono l'altezza vera della barra */
new ResizeObserver(()=>{const h=$('timer').offsetHeight;if(h)document.body.style.setProperty('--th',h+'px')}).observe($('timer'));
$('tStop').addEventListener('click',fermaTimer);
$('tPiu').addEventListener('click',()=>{if(!T)return;const o=Date.now();if(T.max<o)T.min=T.max=o;else if(T.min<o)T.min=o;T.min+=15000;T.max=Math.max(T.max+15000,T.min);scriviLS(LT,T);pianifica();aggTimer()});
$('tMeno').addEventListener('click',()=>{if(!T)return;const o=Date.now();if(T.max<=o)return;T.min=Math.max(o,T.min-15000);T.max=Math.max(o,T.max-15000);scriviLS(LT,T);pianifica();aggTimer()});
function accendiSuono(si){suono=si;scriviLS(LU,suono?null:0);iconaSuono();if(suono){audio();pianifica()}else{zitto();spegni(prove);prove=[]}if(sel==='scheda')tieni()}
$('tSuono').addEventListener('click',()=>{accendiSuono(!suono);toast(suono?'Suono acceso: un tono al recupero minimo, più toni alla fine.':'Suono spento.',null,suono?3500:2000)});

/* ---------- salva la seduta: solo serie con ✓ o con le ripetizioni ---------- */
async function salvaSeduta(){
  if(salvo)return;
  const s=sedScheda(sel),p=perSed(sel),f=p.fine,old=p.edit,chi=sel,g=palDi(sel),H=storia(old?.id);
  const esercizi=s.esercizi.map(e=>{
    const x=p.extra[e.id]||{},un=unitaDi(e),rq=old?null:regDi(e,H),prima=old?.esercizi?.find(q=>q.esId===e.id);
    const serie=righe(e).filter(fattaR).map(r=>({tipo:isAvv(r)?'avvicinamento':'allenante',peso:S(r.peso)||null,pesoNum:num(r.peso),rep:intero(r.rep)??(S(r.rep)||null),rir:intero(r.rir)??(S(r.rir)||null)}));
    return{esId:e.id,chiave:e.chiave,nome:e.nome,regolazioni:S(x.reg)||(rq?.mia?rq.t:null),unita:un,prescritto:prima?.prescritto?(pOf(old)===g?prima.prescritto:{...prima.prescritto,regolazioni:e.regolazioni||null}):{serie:serieDi(e),rep:e.rep,rir:rirDi(e),recupero:e.recupero,regolazioni:e.regolazioni||null},serie,saltato:serie.some(q=>q.tipo==='allenante')?null:S(x.salto)||'non eseguito',nota:S(x.nota)||null}});
  const gi=k=>({d:intero(f[k+'D']),s:intero(f[k+'S'])});
  const doc={id:old?.id||p.id||(p.id=nid()),versione:2,schedaVersione:old?.schedaVersione||scheda.versione,palestra:g,data:dataSed(p),seduta:chi,giro:old?String(old.giro):String(cfg.giro),mesociclo:old?meso(old):cfg.mesociclo,inizioGiro:old?old.inizioGiro??null:cfg.inizio,faseLegExt:old?old.faseLegExt??null:cfg.fase,
    esercizi,cardioMin:S(f.cardioMin)||null,pendenza:S(f.pendenza)||null,velocita:S(f.velocita)||null,kcal:S(f.kcal)||null,fatica:S(f.fatica)||null,motivo:S(f.motivo)||null,
    ginocchia:{prima:gi('prima'),durante:gi('durante'),dopo:gi('dopo'),mattino:gi('mattino'),gonfiore:{d:f.gonfioreD||null,s:f.gonfioreS||null},note:S(f.ginNote??f.ginocchia)||null},
    durataMin:old?old.durataMin??null:durata(p),salvatoIl:old?.salvatoIl||new Date().toISOString(),...(old?{correttoIl:new Date().toISOString()}:{})};
  persisti();salvo=chi;pulsanteSalva();
  try{await scriviSeduta(doc)}catch(e){toast('Non sono riuscito a salvare. I dati restano sul telefono: riprova tra poco.');return}finally{salvo=false;pulsanteSalva()}
  const copia=p;delete bozza.per[chi];confSalva=false;aperti.delete('fine');cardSt={};rifai=null;panEs={};fermaTimer();
  sel=torna(doc);sub='sedute';bozza.sel=sel;persisti();render();window.scrollTo(0,0);
  const chiuso=!old&&scheda.sedute.every(x=>fatta(x.id));
  toast(old?'Correzione salvata':chiuso?'Seduta salvata. Giro completo: passa al prossimo da «Ciclo».':'Seduta salvata',async()=>{
    try{if(old)await scriviSeduta(old);else await cancellaSeduta(doc.id)}catch(e){toast('Annullamento non riuscito.');return}
    delete copia.ap;bozza.per[chi]=copia;sel=chi;bozza.sel=chi;cardSt={};persisti();render()});
}
function correggi(d){
  if(bozzaPiena(bozza.per[d.seduta])){toast('Hai '+lab(d.seduta)+' in corso: salvalo o svuota i campi prima di correggere questa seduta.');return}
  const g=d.ginocchia&&typeof d.ginocchia==='object'?d.ginocchia:{},f={cardioMin:S(d.cardioMin),pendenza:S(d.pendenza),velocita:S(d.velocita),kcal:S(d.kcal),fatica:S(d.fatica),motivo:S(d.motivo),ginNote:typeof d.ginocchia==='string'?d.ginocchia:S(g.note),gonfioreD:g.gonfiore?.d||'',gonfioreS:g.gonfiore?.s||''};
  /* 'mattino' non si chiede più, ma se una seduta vecchia ce l'ha non va perso */
  [...FASI,['mattino']].forEach(([k])=>{f[k+'D']=S(g[k]?.d);f[k+'S']=S(g[k]?.s)});
  const p={ex:{},extra:{},fine:f,data:d.data,pal:pOf(d),edit:JSON.parse(JSON.stringify(d))};
  sedScheda(d.seduta,p.pal).esercizi.forEach(e=>{const x=(d.esercizi||[]).find(q=>q.esId?q.esId===e.id:kx(q)===kx(e));if(!x)return;
    p.ex[e.id]=(x.serie||[]).map(r=>({...riga(isAvv(r)?'avvicinamento':''),peso:S(r.peso),rep:S(r.rep),rir:S(r.rir),ok:true}));
    const un=unitaInColonna(p.ex[e.id],ETI[x.unita]?x.unita:'kg');
    p.extra[e.id]={...(un?{unita:un}:{}),reg:S(x.regolazioni),nota:S(x.nota),salto:x.saltato==='non eseguito'?'':S(x.saltato)}});
  bozza.per[d.seduta]=p;vaiA(d.seduta);
}

/* ---------- eventi ---------- */
const esDi=t=>{const c=t.closest('[data-es]');return c?[c,sedScheda(sel)?.esercizi.find(x=>x.id===c.dataset.es)]:[null,null]};
$('view').addEventListener('input',e=>{
  const t=e.target,d=t.dataset;
  if(t.id==='dataSed'){perSed(sel).data=t.value||null;persisti();return}
  if(t.id==='faseNota'){if(confFase)confFase.nota=t.value;return}
  if(d.gh){if(ghForm)ghForm[d.gh]=t.value;return}
  if(d.fine){const f=perSed(sel).fine;f[d.fine]=t.value;persisti();if($('ginR')){$('ginR').textContent=riassGin(f);$('ginAv').hidden=!segnali(f)}if($('ginB'))$('ginB').hidden=!ginDaFare(f);if($('fineR'))$('fineR').textContent=riassFine(f);return}
  const [card,es]=esDi(t);if(!es)return;
  if(d.c){const r=righe(es)[+d.i];if(r){r[d.c]=t.value;if(d.c==='peso'){togliSug(t,r);fissaUnita(es);aggProposte(card,es)}if(d.c==='rep'&&r.cop){delete r.cop;t.classList.remove('cop')}persisti()}}
  else if(d.x){if(d.x==='reg'){if(/[\r\n]/.test(t.value))t.value=t.value.replace(/[\r\n]+/g,' ');cresci(t)}const p=perSed(sel);(p.extra[es.id]||(p.extra[es.id]={}))[d.x]=t.value;persisti();
    if(d.x==='salto'){cardSt[es.id]='a';aggCard(card,es)}}
});
/* peso suggerito accettato con la ✓: resta in corsivo finché non tocchi il campo */
const togliSug=(t,r)=>{if(r?.sug){delete r.sug;t.classList.remove('cop')}};
$('view').addEventListener('focusin',e=>{const t=e.target;if(t.dataset.c!=='peso')return;const [,es]=esDi(t),r=es&&righe(es)[+t.dataset.i];if(r?.sug){togliSug(t,r);persisti()}});
$('view').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset.x==='reg'){e.preventDefault();regApri=null;tieni()}});
/* alcune tastiere non mandano il tasto Invio: l'a capo vale come conferma */
$('view').addEventListener('beforeinput',e=>{if(e.inputType==='insertLineBreak'&&e.target.dataset.x==='reg'){e.preventDefault();regApri=null;tieni()}});
$('view').addEventListener('change',async e=>{
  const t=e.target;
  if(t.id==='stGiro'){statGiro=t.value;return renderStorico()}
  if(t.id==='stPal'){statP=t.value;return renderStorico()}
  if(t.id==='stEs'||t.id==='stW'){if(t.id==='stW')statW=t.value;else{statEs=t.value;statW=[...vista(statP),...scheda.sedute].find(w=>w.esercizi.some(x=>kx(x)===statEs))?.id||'';$('stW').value=statW}$('stCarichi').innerHTML=vCarichi();return disegna()}
  if(t.dataset.imp){imp[t.dataset.imp]=t.checked;salvaImp();if(t.dataset.imp==='vibra'&&t.checked)vibra([200]);return sveglio()}
  if(t.dataset.nuovo){const a={...cfg.abituati};if(t.checked)delete a[t.dataset.nuovo];else a[t.dataset.nuovo]=oggi();
    try{await scriviCfg({abituati:a})}catch(x){toast('Non sono riuscito a salvare.')}return tieni()}
  if(t.id==='impFile'&&t.files[0]){try{leggiBackup(await t.files[0].text())}catch(x){importo=null;toast('Questo file non è un backup di questa app.')}return renderStorico()}
});
$('view').addEventListener('toggle',e=>{const k=e.target.dataset?.k;if(k)e.target.open?aperti.add(k):aperti.delete(k)},true);
$('view').addEventListener('click',async e=>{
  const sb=e.target.closest('[data-sub]');if(sb){sub=sb.dataset.sub;fb=null;importo=null;renderStorico();aggAvviso();return}
  const b=e.target.closest('button[data-a]');if(!b)return;
  const a=b.dataset.a,[card,es]=esDi(b);
  if(es){
    const p=perSed(sel),l=righe(es),x=p.extra[es.id]||(p.extra[es.id]={});
    if(a==='unita'){unApri=unApri===es.id?null:es.id;return tieni()}
    if(a==='unSet'){x.unita=b.dataset.u;l.forEach(r=>{r.peso=soloNum(r.peso)});unApri=null;persisti();return tieni()}
    if(a==='reg'){regApri=es.id;tieni();const i=$('x-'+es.id+'-reg');i?.focus({preventScroll:true});i?.setSelectionRange(i.value.length,i.value.length);return}
    if(a==='regOk'){regApri=null;return tieni()}
    if(a==='pan'){const v=b.dataset.p;panEs[es.id]=panEs[es.id]===v?null:v;return tieni()}
    if(a==='apri'){if(chiusa(es))return apriSola(card);cardSt[es.id]='c';ricorda('');return aggCard(card,es)}
    if(a==='pross'){const n=prossimoEs(es),k=n&&[...document.querySelectorAll('#view [data-es]')].find(x=>x.dataset.es===n.id);if(k)apriSola(k);return}
    if(a==='ok'){
      const r=l[+b.dataset.i],row=b.closest('.serie');if(!r)return;r.ok=!r.ok;
      if(r.ok){const i=row.querySelector('[data-c=peso]');if(!S(r.peso)&&i.placeholder){r.peso=i.value=i.placeholder;r.sug=1;i.classList.add('cop')}
        fissaUnita(es);if(r.cop){delete r.cop;row.querySelector('[data-c=rep]').classList.remove('cop')}
        if(!p.edit){p.t0=p.t0||Date.now();p.t1=Date.now();if(!T||Date.now()>=T.max)avviaTimer(es)}
        const n=num(r.peso),mx=maxPeso(storia(),kx(es),unitaRiga(r,{unita:x.unita}));
        if(es.massimo&&x.unita==='kg'&&n>es.massimo)toast('Attenzione: il massimo della macchina è '+it(es.massimo)+' kg.');
        else if(!isAvv(r)&&!p.edit&&mx!=null&&n>mx&&!x.rec){x.rec=1;toast('Record: '+es.nome,null,2500)}}
      else if(r.sug){const i=row.querySelector('[data-c=peso]');r.peso=i.value='';delete r.sug;i.classList.remove('cop')} /* tolta la ✓, il suggerimento torna un suggerimento */
      row.classList.toggle('fatta',r.ok);b.setAttribute('aria-pressed',String(r.ok));
      persisti();aggProposte(card,es);aggCard(card,es);return;
    }
    if(a==='hint')return toast(consiglio(es,sedScheda(sel),storia())?.t||'',null,6000);
    if(a==='rec')return avviaTimer(es);
    if(a==='copia'||a==='copiaRip'){
      const q=ultima(storia(p.edit?.id),sel,kx(es)),u=allen(q.e),un=unitaDi(es),da=dataBreve(q.h.data)+(q.h.seduta!==sel?', '+lab(q.h.seduta):'');let n=0;
      l.filter(r=>!isAvv(r)).forEach((r,i)=>{if(!u[i]||r.ok)return;
        if(a==='copia'){const v=pesoProposto(u[i],q.e,un);if(v&&!S(r.peso)){r.peso=v;n++}}
        else if(S(u[i].rep)&&!S(r.rep)){r.rep=S(u[i].rep);r.cop=1;n++}});
      if(n&&a==='copia')fissaUnita(es);
      const vuote=l.some(r=>!isAvv(r)&&!r.ok&&!S(r[a==='copia'?'peso':'rep']));
      toast(n?(a==='copia'?'Pesi copiati':'Ripetizioni copiate')+' dal '+da+'. Conferma ogni serie con la ✓.':!vuote?'Niente da copiare: i campi sono già compilati.':a==='copia'&&u.some(r=>S(r.peso)&&unitaRiga(r,q.e)!==un)?'L’ultima volta il peso era in un’altra unità: non lo copio.':'Niente da copiare: l’ultima volta non c’è il dato.',null,4000)}
    persisti();return tieni();
  }
  const id=b.dataset.id,doc=sedute.find(x=>x.id===id);
  if(a==='gin'){const d=$('view').querySelector('[data-k=gin]');aperti.add('gin');d.open=true;return window.scrollBy(0,d.getBoundingClientRect().top-$('tabs').getBoundingClientRect().height-6)}
  if(a==='salva'){const c=conta();if(!c.fatte)return toast('Non salvo: nessuna serie con ✓ o con le ripetizioni.');
    if(c.saltati.length||c.noRep||c.noRir||c.noPeso||c.soloPeso||c.noCardio||c.vecchia){confSalva=true;tieni();return mostraConferma()}return salvaSeduta()}
  if(a==='salvaOk'){if(b.dataset.d){perSed(sel).data=b.dataset.d;persisti()}return salvaSeduta()}
  if(a==='vai')return vaiA(b.dataset.w);
  if(a==='rifai'){rifai=sel;render();return window.scrollTo(0,0)}
  if(a==='pal'){const g=b.dataset.g,p=perSed(sel);if(g===palDi(sel))return;
    if(!p.edit){pal=g;scriviLS(LP,g)}
    const piena=bozzaPiena(p);if(piena)p.pal=g;else delete p.pal;
    Object.entries(p.extra).forEach(([k,x])=>{if(!(p.ex[k]||[]).some(r=>S(r.peso)))delete x.unita});
    persisti();tieni();if(piena)toast(lab(sel)+' ora è a '+g+'. Quello che hai già scritto resta.',null,4000);return}
  if(a==='salvaNo'){const c=conta();const m=c.noCardio&&!c.saltati.length;confSalva=false;if(m)aperti.add('fine');tieni();if(m)$('f-cardioMin')?.focus();return}
  if(a==='annullaEdit'){const d=perSed(sel).edit;delete bozza.per[sel];return vaiA(torna(d))}
  if(a==='modifica'&&doc)return correggi(doc);
  if(a==='obs'&&doc)return copia(blocco(doc));
  if(a==='fbCopia')return copia(fb.txt);
  if(a==='del'&&doc){
    if(confDel!==id){confDel=id;clearTimeout(ttConf);ttConf=setTimeout(()=>{confDel=null;if(sel==='storico'&&sub==='sedute')renderStorico()},5000);return renderStorico()}
    confDel=null;try{await cancellaSeduta(id)}catch(x){return toast('Non sono riuscito a eliminarla. Riprova tra poco.')}
    render();return toast('Seduta eliminata',async()=>{try{await scriviSeduta(doc)}catch(x){toast('Annullamento non riuscito.')}render()});
  }
  if(a==='suoneria'||a==='volume'){imp[a]=b.dataset.s;salvaImp();pianifica();provaSuono();return tieni()}
  if(a==='suonoSi'){accendiSuono(true);return provaSuono()}
  if(a==='ghApri'){ghForm={repo:gh?.repo||'',chiave:'',err:''};return tieni()}
  if(a==='ghChiudi'){ghForm=null;return tieni()}
  if(a==='ghAttiva')return ghAttiva();
  if(a==='ghOra'){if(!gh.sporco)ghScrivi({sporco:new Date().toISOString()});b.disabled=true;await ghVai();if(b.isConnected)b.disabled=false;return toast(gh?ghStato():'Spento.',null,3500)}
  if(a==='ghSpegni'){const v=gh;gh=null;scriviLS(LG,null);tieni();aggAvviso();return toast('Backup automatico spento. La chiave non è più su questo telefono.',()=>{gh=v;scriviLS(LG,gh);tieni();ghVai()})}
  if(a==='exShare')return condividi();
  if(a==='exJson')return scarica();
  if(a==='bkOk')return alSicuro();
  if(a==='exCsv')return salvaFile('serie-'+oggi()+'.csv',csvTesto());
  if(a==='exMd')return sedute.length?salvaFile('storico-allenamenti-'+oggi()+'.md','# Storico allenamenti\n\n'+recenti().map(blocco).join('\n')):toast('Non ci sono ancora sedute salvate da esportare.');
  if(a==='impNo'){importo=null;return renderStorico()}
  if(a==='impOk'){const im=importo,c=$('impCfg')?.checked,sc=$('impSch')?.checked;b.disabled=true;let n=0;
    try{for(const s of im.nuove){await scriviSeduta(s);n++}if(c)await scriviCfg(im.cfg);if(sc)cambiaScheda(im.scheda,im.storico);importo=null;toast('Ripristino finito: '+pl(n,'seduta aggiunta','sedute aggiunte')+'.')}catch(x){importo=null;toast('Ripristino interrotto dopo '+n+' sedute. Ripeti con lo stesso file: riprende da lì.')}
    return render()}
  if(a==='fase'){const f=+b.dataset.f,nota=S($('faseNota').value);
    if(f>cfg.fase&&!nota)return toast('Prima scrivi la tolleranza osservata o la conferma ricevuta.');
    if(confFase?.f!==f){confFase={f,nota};return tieni()}
    confFase=null;try{await scriviCfg({fase:f,fasi:[...cfg.fasi,{data:oggi(),fase:f,nota}]});toast('Leg Extension: '+f+' serie in Workout A e C. Lo storico non cambia.')}catch(x){toast('Non sono riuscito a salvare.')}return tieni()}
});
async function copia(txt){
  try{await navigator.clipboard.writeText(txt);toast('Copiato')}
  catch(e){fb={txt,msg:'Copia non riuscita: seleziona il testo e copialo a mano.'};sub='backup';if(sel==='storico')return renderStorico();
    sel='storico';rifai=null;unApri=regApri=null;panEs={};confSalva=false;cardSt={};render();window.scrollTo(0,0)}
}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('[data-t]');if(b)vaiA(b.dataset.t)});
$('btnScheda').addEventListener('click',()=>vaiA(sel==='scheda'?null:'scheda'));
$('btnCiclo').addEventListener('click',()=>{cicloAperto=!cicloAperto;confNext=null;renderBand()});
$('panCiclo').addEventListener('change',async e=>{if(e.target.id==='inBlocco')try{await scriviCfg({inizioBlocco:e.target.value||null})}catch(x){toast('Non sono riuscito a salvare la data.')}});
$('panCiclo').addEventListener('click',async e=>{
  const g=e.target.closest('[data-g]'),n=e.target.closest('[data-next]')?.dataset.next;let p=null;
  if(g)p={giro:g.dataset.g};
  else if(n){if(confNext!==n){confNext=n;return renderBand()}
    confNext=null;p=n==='meso'?{giro:'1',mesociclo:cfg.mesociclo+1,inizio:oggi(),inizioBlocco:oggi()}:{giro:n,inizio:oggi()}}
  if(!p)return;
  try{await scriviCfg(p);toast('Ora sei in: '+nomeGiro(cfg.giro).toLowerCase())}catch(x){return toast('Non sono riuscito a salvare il giro.')}
  if(n)cicloAperto=false;
  if(n&&!Object.values(bozza.per).some(bozzaPiena))sel=null;render();
});
$('toastUndo').addEventListener('click',()=>{const f=undo;undo=null;$('toast').classList.remove('on');if(f)f()});
new ResizeObserver(()=>disegna()).observe($('view'));

/* ---------- avvio ---------- */
const daIcona=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
function benvenuto(msg){
  const b=$('benv');b.hidden=false;
  b.innerHTML=`<h2>Registro allenamenti</h2>${daIcona()?'':`<div class="box mattino"><p><b>Prima installa l’app.</b> ${installa?'Tocca il tasto qui sotto':'Dal menu del browser scegli «Aggiungi a schermata Home» o «Installa app»'}, poi aprila dalla sua icona e carica lì il file.</p>${installa?'<button type="button" class="btn primary" id="btnInst">Installa</button>':''}</div>`}
   <h3>Carica i tuoi dati</h3><p>Scegli il file «registro-allenamenti» con la tua scheda e le tue sedute. Resta su questo dispositivo: il sito non lo riceve.</p>
   <input type="file" id="primoFile" accept=".json,.txt,application/json,text/plain" aria-label="File con i tuoi dati">${msg?`<p class="note err">${esc(msg)}</p>`:''}`;
  $('primoFile').addEventListener('change',async e=>{const f=e.target.files[0];if(f)primoAvvio(await f.text().catch(()=>''))});
  $('btnInst')?.addEventListener('click',async()=>{const p=installa;installa=null;p.prompt();await p.userChoice.catch(()=>{});benvenuto()});
}
function primoAvvio(t){
  let j=null;try{j=JSON.parse(t)}catch(e){}
  if(j?.formato!=='registro-allenamenti'||!Array.isArray(j.sedute))return benvenuto('Questo file non è un backup di questa app.');
  if(!schedaOk(j.scheda))return benvenuto('In questo file la scheda manca o è incompleta: non carico niente.');
  const ids=new Set(sedute.map(s=>s.id)),l=[...sedute,...j.sedute.filter(s=>s&&S(s.id)&&Array.isArray(s.esercizi)&&!ids.has(s.id))],c=ids.size?cfg:normCfg(j.cfg||{});
  try{scriviForte(LST,j.storico||{sedute:[]});scriviForte(LS,{sedute:l,cfg:c});scriviForte(LSC,j.scheda);if(!leggiLS(LB)&&j.bozza?.per)scriviLS(LB,j.bozza);if(!ids.size&&!leggiLS(LC)&&!isNaN(Date.parse(j.esportatoIl)))scriviLS(LC,{quando:j.esportatoIl})}
  catch(e){return benvenuto('Il telefono non mi lascia salvare i dati: controlla lo spazio libero e che non sia una scheda privata.')}
  carica();toast('Dati caricati: '+pl(l.length,'seduta dell’app','sedute dell’app')+' e '+(storico.sedute||[]).length+' in archivio.');
}
function carica(){
  const d=leggiLS(LS)||{};sedute=Array.isArray(d.sedute)?d.sedute:[];cfg=normCfg(d.cfg||{});
  const s=leggiLS(LSC);if(!schedaOk(s))return benvenuto();
  scheda=s;viste={};storico=leggiLS(LST)||{sedute:[]};leggiBozza();pronta=true;aggiornaBozza();
  $('benv').hidden=true;$('app').hidden=false;$('testa').hidden=false;
  const t=leggiLS(LT);if(t&&Date.now()-t.max<6e5){T={...t,f:null};accendi()}
  render();ghVai();try{navigator.storage?.persist?.()}catch(e){}
}
/* app aperta due volte: quella dietro si riallinea, così non riscrive dati vecchi */
window.addEventListener('storage',e=>{if(!pronta||e.key!==LS)return;const d=leggiLS(LS);if(!d)return;sedute=d.sedute||[];cfg=normCfg(d.cfg||{});
  const a=document.activeElement;if(a?.closest?.('#view')&&/INPUT|TEXTAREA|SELECT/.test(a.tagName)){renderBand();renderTabs()}else tieni()});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installa=e;if(!pronta)benvenuto()});
carica();
/* uso senza rete e aggiornamenti: sw.js tiene una copia dei file e avvisa quando sul sito ce n'è una diversa */
if('serviceWorker' in navigator){
  let ultimo=0;const controlla=()=>{if(Date.now()-ultimo<6e5)return;ultimo=Date.now();navigator.serviceWorker.ready.then(r=>r.active?.postMessage('controlla'))};
  navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='nuova'){nuovaVersione=true;aggAvviso()}});
  navigator.serviceWorker.register('sw.js').then(controlla).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')controlla()});
}
}
