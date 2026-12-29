'use strict';
// Écrit une note dans la boîte aux lettres privée. Le PC la relève, la range, puis répond dans la même fiche.
const BOITE='luffykays/carnet-poche',API='https://api.github.com/repos/'+BOITE+'/issues',K='carnet-poche:',MORCEAU=60000,LONG=19000;
const $=i=>document.getElementById(i);
const lis=(k,d)=>{try{return JSON.parse(localStorage.getItem(K+k))??d}catch{return d}},garde=(k,v)=>{try{localStorage.setItem(K+k,JSON.stringify(v));return true}catch{return false}};
let cle=lis('cle',''),image=null,notes=[];
const iphone=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,installee=navigator.standalone||matchMedia('(display-mode:standalone)').matches;

// ---------- Mémoire du téléphone : une case par note, pour que deux onglets ne s'effacent rien
let base;const ouvre=()=>base||=new Promise((ok,ko)=>{const r=indexedDB.open('carnet-poche',1);r.onupgradeneeded=()=>{r.result.createObjectStore('notes',{keyPath:'id'});r.result.createObjectStore('divers')};r.onsuccess=()=>{const b=r.result;b.onclose=()=>base=null;b.onversionchange=()=>{b.close();base=null};ok(b)};r.onerror=()=>{base=null;ko(r.error)}});
// Données du site effacées page ouverte : la base se rouvre toute seule, une fois.
async function range(ou,mode,fn,bis){const b=await ouvre();try{return await fais(b,ou,mode,fn)}catch(e){if(bis||e?.name!=='InvalidStateError'&&e?.name!=='NotFoundError')throw e;base=null;return range(ou,mode,fn,true)}}
const fais=(b,ou,mode,fn)=>new Promise((ok,ko)=>{const t=b.transaction(ou,mode);let v;const q=fn(t.objectStore(ou));if(q)q.onsuccess=()=>v=q.result;t.oncomplete=()=>ok(v);t.onabort=t.onerror=()=>ko(t.error||q?.error)});
const toutes=()=>range('notes','readonly',s=>s.getAll()),pose=n=>range('notes','readwrite',s=>s.put(n)),jette=id=>range('notes','readwrite',s=>s.delete(id));
const divers={lis:k=>range('divers','readonly',s=>s.get(k)),pose:(k,v)=>range('divers','readwrite',s=>v==null?s.delete(k):s.put(v,k))};
// Change seulement ce qui a bougé, sur la version la plus récente de la note.
const change=(id,p)=>range('notes','readwrite',s=>{const q=s.get(id);q.onsuccess=()=>{if(q.result)s.put({...q.result,...p})}});

// ---------- Parler à GitHub
async function appelle(u,o={},avec=cle){const c=new AbortController(),t=setTimeout(()=>c.abort(),o.body?.length>9000?60000:20000);let r;
  try{r=await fetch(u,{...o,signal:c.signal,cache:'no-store',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+avec,...(o.body?{'Content-Type':'application/json'}:{})}});
    if(r.ok)return r.status===204?null:await r.json();const dit=await r.text().catch(()=>'');
    const sorte=r.status===401?'refus':r.status===429||r.status===403&&(r.headers.get('retry-after')||r.headers.get('x-ratelimit-remaining')==='0'||/rate limit|abuse/i.test(dit))?'limite':r.status===403||r.status===404?'refus':r.status===422||r.status===413?'bloquee':r.status===410?'disparue':'file';throw Object.assign(Error(r.status),{sorte,status:r.status})}
  catch(e){throw e.sorte?e:Object.assign(Error('réseau'),{sorte:'file'})}finally{clearTimeout(t)}}

// ---------- Mes notes et leur sort
const SORT={file:'Partira dès que tu auras du réseau',limite:'GitHub demande d’attendre un peu, elle repartira seule',refus:'GitHub refuse la clé. Change-la en bas de page.',bloquee:'GitHub n’a pas voulu de cette note. Touche-la pour la reprendre.',photo:'La photo est en route',envoyee:'Attend ton PC',recue:'Ton PC la range…'};
const sort=n=>n.fiches?.length?(n.fiches.length>1?`${n.fiches.length} idées rangées`:n.fiches[0].vide?"N'est plus dans le carnet":n.fiches[0].th?'Rangée dans '+n.fiches[0].th:'Dans « À trier »'):SORT[n.etat]||'';
// Une note refusée reste en tête : c'est la seule qui attend un geste.
function dessine(){const l=[...notes.filter(n=>n.etat==='bloquee'),...notes.filter(n=>n.etat!=='bloquee')].slice(0,12);$('bloc-notes').hidden=!l.length;$('notes').replaceChildren(...l.map(n=>{const li=document.createElement('li'),b=document.createElement('b'),s=document.createElement('small');b.textContent=n.fiches?.length&&!n.fiches[0].vide?n.fiches.map(f=>f.t).join(', '):n.texte||'Photo';s.textContent=sort(n);if(n.fiches?.length)li.className='ok';li.append(b,s);
    if(n.etat==='bloquee'){li.tabIndex=0;li.setAttribute('role','button');li.onclick=()=>reprendre(n);li.onkeydown=e=>{if(e.key==='Enter')reprendre(n)}}return li}))}
async function relis(){notes=(await toutes()).sort((a,b)=>b.at-a.at);
  // On n'oublie que des notes déjà rangées, jamais une note qui attend.
  for(const n of notes.slice(40).filter(n=>n.fiches?.length))await jette(n.id);dessine()}
async function reprendre(n){if(n.photo&&image)return dit('Envoie d’abord la photo en cours, puis reprends cette note.',7000);ecris([$('t').value.trim(),n.texte].filter(Boolean).join('\n'));if(n.photo)montrePhoto(n.photo);await jette(n.id);await relis();$('t').focus()}
async function regarde(){if(!cle)return;const attend=(await toutes()).filter(n=>n.numero&&!n.fiches?.length);if(!attend.length)return;
  try{const l=new Map((await appelle(API+'?state=all&sort=updated&direction=desc&per_page=50')).map(x=>[x.number,x]));
    for(const n of attend.filter(n=>!l.has(n.numero)).slice(0,5))try{l.set(n.numero,await appelle(API+'/'+n.numero))}catch(e){if(e.sorte==='disparue')l.set(n.numero,{state:'closed',body:'<!--carnet {"fiches":[]}-->'});else if(e.sorte!=='refus')throw e}
    for(const n of attend){const x=l.get(n.numero);if(!x)continue;const p={},m=/<!--carnet (\{.*?\})-->/s.exec(x.body||'');if(m)try{const f=JSON.parse(m[1]).fiches;p.fiches=f.length?f:[{t:n.texte||'Photo',vide:1}]}catch{}if(!n.photo)p.etat=x.state==='closed'?'recue':'envoyee';if(p.fiches||p.etat&&p.etat!==n.etat)await change(n.id,p)}await relis()}catch{}}

// ---------- Envoyer, même hors ligne. Un seul envoi à la fois, tous onglets confondus.
let envoi=null,encore=false;const verrou=fn=>navigator.locks?navigator.locks.request('carnet-envoi',fn):fn();
const reste=n=>n.etat!=='bloquee'&&(!n.numero||n.photo);
function vide(){if(!cle)return Promise.resolve();if(envoi){encore=true;return envoi}return envoi=verrou(async()=>{do{encore=false;for(const{id}of(await toutes()).filter(reste).sort((a,b)=>a.at-b.at)){const n=(await toutes()).find(n=>n.id===id);if(!n||!reste(n))continue;
      try{await part(n)}catch(e){await change(id,e.sorte==='disparue'&&n.numero?{numero:null,essai:0,etat:'file'}:{etat:e.sorte||'file'});await relis();if(e.sorte==='bloquee'||e.sorte==='disparue')continue;return}await relis()}}while(encore||(await toutes()).some(n=>reste(n)&&!n.essai))}).catch(()=>{}).finally(()=>{envoi=null})}
async function part(n){const morceaux=n.photo?n.photo.match(new RegExp(`[\\s\\S]{1,${MORCEAU}}`,'g')):[];
  // La réponse a pu se perdre : on vérifie avant de renvoyer.
  if(!n.numero&&n.essai){const deja=(await appelle(API+'?state=all&per_page=50')).find(x=>(x.body||'').includes('<!--id '+n.id+'-->'));if(deja)n.numero=deja.number}
  if(!n.numero){await change(n.id,{essai:1});n.numero=(await appelle(API,{method:'POST',body:JSON.stringify({title:(n.texte||'Photo').split('\n')[0].slice(0,80),body:`${n.texte}\n\n<!--id ${n.id}-->${morceaux.length?`<!--photo ${morceaux.length}-->`:''}`})})).number}
  await change(n.id,{numero:n.numero,etat:morceaux.length?'photo':'envoyee'});if(!morceaux.length)return;await relis();
  // Photo coupée en route : on ne renvoie que les morceaux qui manquent.
  const la=new Set((await appelle(`${API}/${n.numero}/comments?per_page=100`)).map(c=>/^photo (\d+)\//.exec(c.body)?.[1]));
  for(let i=0;i<morceaux.length;i++)if(!la.has(String(i+1)))await appelle(`${API}/${n.numero}/comments`,{method:'POST',body:JSON.stringify({body:`photo ${i+1}/${morceaux.length}\n${morceaux[i]}`})});
  await change(n.id,{photo:null,etat:'envoyee'})}
const synchro=()=>vide().then(regarde);

// ---------- Écrire
const majBouton=()=>$('envoyer').disabled=!$('t').value.trim()&&!image;let te;const dit=(t,ms=4500)=>{clearTimeout(te);$('etat').textContent=t;if(ms)te=setTimeout(()=>$('etat').textContent='',ms)};
function ecris(t){$('t').value=t;garde('brouillon',t);majBouton()}
// Une très longue note part en plusieurs parties, coupée entre deux lignes.
function parties(t){const l=[];while(t.length>LONG){let k=t.lastIndexOf('\n',LONG);if(k<LONG/2)k=LONG;l.push(t.slice(0,k).trim());t=t.slice(k).trim()}return[...l,t]}
function envole(t){if(!t||matchMedia('(prefers-reduced-motion:reduce)').matches)return;const r=$('t').getBoundingClientRect(),e=document.createElement('div');e.className='envol';e.textContent=t.slice(0,200);e.style.cssText=`left:${r.left}px;top:${r.top}px;width:${r.width}px`;document.body.append(e);e.addEventListener('animationend',()=>e.remove())}
$('f').addEventListener('submit',async e=>{e.preventDefault();const texte=$('t').value.trim(),photo=image;if(!texte&&!photo)return;const at=Date.now(),l=parties(texte).map((t,k)=>({id:crypto.randomUUID?.()||at.toString(36)+Math.random().toString(36).slice(2),texte:t,photo:k?null:photo,etat:'file',at:at+k}));
  // Le champ se vide tout de suite : ce qu'on tape ensuite est déjà la note suivante.
  $('t').value='';retire(true);envole(texte);$('t').focus();
  try{for(const n of l)await pose(n);garde('brouillon',$('t').value);divers.pose('photo',image)}catch{ecris([texte,$('t').value].filter(Boolean).join('\n'));if(photo&&!image)montrePhoto(photo);dit(photo?'Plus assez de place sur ce téléphone. Retire la photo ou libère de la place.':'Plus assez de place sur ce téléphone.',9000);return}
  dit('Envoi…',0);await relis();await vide();const n=(await toutes()).find(n=>n.id===l.at(-1).id);dit(!n||n.numero&&!n.photo?'Envoyée':n.etat==='refus'?'Gardée. GitHub refuse la clé.':n.etat==='bloquee'?'GitHub n’en a pas voulu. Touche-la en bas pour la reprendre.':'Gardée, elle partira toute seule');setTimeout(regarde,6000)});
$('t').addEventListener('input',()=>{garde('brouillon',$('t').value);majBouton()});

// ---------- Photo : réduite sur le téléphone avant de partir
function montrePhoto(u){image=u;$('vue').src=u;$('photo').hidden=false;majBouton();divers.pose('photo',u).catch(()=>{})}
function retire(garder){image=null;$('photo').hidden=true;$('fichier').value='';majBouton();if(garder!==true)divers.pose('photo',null).catch(()=>{})}
$('sans').onclick=()=>retire();
async function reduis(f){const b=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,1400/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);let q=.8,u;do{u=c.toDataURL('image/jpeg',q);q-=.15}while(u.length>5e5&&q>.3);return u}
async function prends(f){if(!f)return;dit('Je prépare la photo…',0);try{montrePhoto(await reduis(f));dit('',0)}catch{dit("Cette image n'a pas pu être lue.")}}
$('fichier').addEventListener('change',e=>prends(e.target.files[0]));

// ---------- Relier : la clé arrive par le code scanné sur le PC, ou à la main
const PAT=/^github_pat_\w+$/;let relie=false;
const parLien=()=>{const m=/^#cle=(\w+)(?:&fin=(\d{4}-\d\d-\d\d))?$/.exec(location.hash);return m&&PAT.test(m[1])?{cle:m[1],fin:m[2]}:null};
const nettoie=()=>history.replaceState(null,'',location.pathname);
async function essaie(v,fin){await appelle(API+'?per_page=1',{},v);cle=v;garde('cle',v);garde('fin',fin||new Date(Date.now()+365*864e5).toISOString().slice(0,10));for(const n of await toutes())if(n.etat==='refus')await change(n.id,{etat:'file'});navigator.storage?.persist?.();dit('',0)}
const POURQUOI=x=>x.status===401?'GitHub ne reconnaît pas cette clé. Copie-la en entier.':x.sorte==='refus'?`La clé marche, mais elle n'ouvre pas « ${BOITE.split('/')[1]} ». Recrée-la en choisissant ce dépôt.`:x.sorte==='limite'?'GitHub demande d’attendre un peu. Réessaie dans quelques minutes.':'Pas de réseau. Réessaie dans un instant.';
$('g').addEventListener('submit',async e=>{e.preventDefault();const v=$('cle').value.trim();$('erreur').textContent='';if(!PAT.test(v)){$('erreur').textContent='Ce n’est pas une clé GitHub. Elle commence par « github_pat_ ».';return}$('relier').disabled=true;try{await essaie(v);$('cle').value='';montre()}catch(x){$('erreur').textContent=POURQUOI(x)}finally{$('relier').disabled=false}});
$('coller').onclick=async()=>{try{$('cle').value=(await navigator.clipboard.readText()).trim();$('g').requestSubmit()}catch{$('cle').focus()}};$('coller').hidden=!navigator.clipboard?.readText;
$('cle-oublier').onclick=()=>{if(confirm('Oublier la clé de ce téléphone ? Tes notes déjà parties ne bougent pas.')){cle='';for(const k of['cle','lien','fin'])localStorage.removeItem(K+k);montre()}};
$('copier').onclick=async()=>{try{await navigator.clipboard.writeText(parLien().cle);$('copier').textContent='Copiée'}catch{}};
// Android propose lui-même l'icône ; iPhone demande de passer par le bouton Partager.
let icone;addEventListener('beforeinstallprompt',e=>{e.preventDefault();icone=e;$('poser').hidden=!cle});$('poser').onclick=async()=>{const e=icone;icone=null;$('poser').hidden=true;e?.prompt()};addEventListener('appinstalled',()=>$('poser').hidden=true);

function ecran(n){for(const e of['ecrire','reglage','iphone'])$(e).hidden=e!==n}
async function montre(){if(!cle){ecran('reglage');return}ecran('ecrire');const fin=lis('fin',''),j=fin?Math.ceil((Date.parse(fin)-Date.now())/864e5):999;$('expire').hidden=j>21;$('expire').textContent=j>0?`Ta clé expire dans ${j} jour${j>1?'s':''}. Refais-la depuis les Réglages du carnet, sur ton PC.`:'Ta clé a expiré. Refais-la depuis les Réglages du carnet, sur ton PC.';
  // Partagé depuis une autre appli : s'ajoute à ce qui était commencé, sans rien écraser.
  const p=await divers.lis('partage').catch(()=>null);let t=lis('brouillon','');if(p){await divers.pose('partage',null);t=[t,p.texte].filter(Boolean).join('\n')}if(location.search)nettoie();if(!$('t').value)ecris(t);const ph=await divers.lis('photo').catch(()=>null);if(ph&&!image)montrePhoto(ph);if(p?.photo&&(!image||confirm('Tu avais déjà une photo prête à partir. La remplacer par celle que tu partages ?')))await prends(p.photo);
  await relis();$('t').focus();synchro()}
$('nom-boite').textContent=BOITE.split('/')[1];
$('lien-cle').href='https://github.com/settings/personal-access-tokens/new?'+new URLSearchParams({name:"Carnet d'idées, téléphone",description:"Écrire des notes dans la boîte aux lettres du carnet, rien d'autre.",target_name:BOITE.split('/')[0],expires_in:'366',issues:'write'});
addEventListener('online',synchro);document.addEventListener('visibilitychange',()=>{if(!document.hidden)synchro()});setInterval(()=>{if(!document.hidden)synchro()},20000);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
(async()=>{const l=parLien();if(l&&iphone&&!installee){
    // L'icône d'un iPhone a sa propre mémoire. Sans manifeste, elle garde l'adresse complète, donc la clé.
    document.querySelector('link[rel=manifest]')?.remove();ecran('iphone');$('sans-icone').onclick=async()=>{ecran('reglage');$('erreur').textContent='Je vérifie la clé…';try{await essaie(l.cle,l.fin);garde('lien',l.cle);nettoie();$('erreur').textContent='';await montre()}catch(x){$('erreur').textContent=POURQUOI(x);$('cle').value=l.cle}};return}
  if(l&&l.cle!==lis('lien','')){ecran('reglage');$('erreur').textContent='Je vérifie la clé…';try{await essaie(l.cle,l.fin);garde('lien',l.cle);$('erreur').textContent=''}catch(x){$('erreur').textContent=POURQUOI(x);$('cle').value=l.cle;if(!cle)return}}
  if(l&&!iphone)nettoie();await montre()})();
