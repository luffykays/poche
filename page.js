'use strict';
// Écrit une note dans la boîte aux lettres privée. Le PC la relève, la range, puis répond dans la même fiche.
const BOITE='luffykays/carnet-poche',API='https://api.github.com/repos/'+BOITE+'/issues',K='carnet-poche:';
const $=i=>document.getElementById(i);
const lis=(k,d)=>{try{return JSON.parse(localStorage.getItem(K+k))??d}catch{return d}},garde=(k,v)=>localStorage.setItem(K+k,JSON.stringify(v));
let cle=lis('cle',''),notes=lis('notes',[]),image=null,envoi=false;
const appelle=async(u,o={})=>{const r=await fetch(u,{...o,cache:'no-store',headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',Authorization:'Bearer '+cle,...(o.body?{'Content-Type':'application/json'}:{})}});if(!r.ok){const e=Error(r.status);e.status=r.status;throw e}return r.status===204?null:r.json()};

// ---------- Mes notes et leur sort
const SORT={file:'Partira dès que tu auras du réseau',refus:'GitHub refuse la clé. Change-la en bas de page.',envoyee:'Attend ton PC',recue:'Ton PC la range…'};
function dessine(){const l=notes.slice(0,12);$('bloc-notes').hidden=!l.length;$('notes').replaceChildren(...l.map(n=>{const li=document.createElement('li'),b=document.createElement('b'),s=document.createElement('small');b.textContent=n.fiches?.length?n.fiches.map(f=>f.t).join(', '):n.texte||'Photo';s.textContent=n.fiches?.length?(n.fiches.length>1?`${n.fiches.length} idées rangées`:n.fiches[0].vide?"N'est plus dans le carnet":n.fiches[0].th?'Rangée dans '+n.fiches[0].th:'Dans « À trier »'):SORT[n.etat]||'';if(n.fiches?.length)li.className='ok';li.append(b,s);return li}))}
const retiens=()=>{notes=notes.slice(0,40);garde('notes',notes);dessine()};
async function regarde(){if(!cle||!notes.some(n=>n.numero&&!n.fiches?.length))return;try{const l=await appelle(API+'?state=all&per_page=30');for(const x of l){const n=notes.find(n=>n.numero===x.number);if(!n)continue;const m=/<!--carnet (\{.*?\})-->/s.exec(x.body||'');if(m)try{{const f=JSON.parse(m[1]).fiches;n.fiches=f.length?f:[{t:n.texte||'Photo',vide:1}]}}catch{}n.etat=x.state==='closed'?'recue':'envoyee'}retiens()}catch(e){if(e.status===401)$('etat').textContent=SORT.refus}}

// ---------- Envoyer, même hors ligne
async function vide(){if(envoi||!cle)return;envoi=true;try{for(const n of notes.filter(n=>!n.numero).reverse()){
    try{if(n.essai){// La réponse a pu se perdre : on vérifie avant de renvoyer.
        const deja=(await appelle(API+'?state=all&per_page=30')).find(x=>(x.body||'').includes('<!--id '+n.id+'-->'));if(deja){n.numero=deja.number;n.etat='envoyee'}}
      if(!n.numero){n.essai=1;retiens();const p=lis('photo:'+n.id,null),morceaux=p?p.match(/[\s\S]{1,60000}/g):[];
        const x=await appelle(API,{method:'POST',body:JSON.stringify({title:(n.texte||'Photo').split('\n')[0].slice(0,80),body:`${n.texte}\n\n<!--id ${n.id}-->${morceaux.length?`<!--photo ${morceaux.length}-->`:''}`})});n.numero=x.number;n.etat='envoyee'}
      const p=lis('photo:'+n.id,null);if(p){const morceaux=p.match(/[\s\S]{1,60000}/g);const la=new Set((await appelle(`${API}/${n.numero}/comments?per_page=100`)).map(c=>/^photo (\d+)\//.exec(c.body)?.[1]));for(let i=0;i<morceaux.length;i++)if(!la.has(String(i+1)))await appelle(`${API}/${n.numero}/comments`,{method:'POST',body:JSON.stringify({body:`photo ${i+1}/${morceaux.length}\n${morceaux[i]}`})});localStorage.removeItem(K+'photo:'+n.id)}
    }catch(e){n.etat=e.status===401||e.status===403||e.status===404?'refus':'file';retiens();break}
    retiens()}}finally{envoi=false}}
const majBouton=()=>$('envoyer').disabled=!$('t').value.trim()&&!image;
$('f').addEventListener('submit',e=>{e.preventDefault();const texte=$('t').value.trim();if(!texte&&!image)return;const n={id:crypto.randomUUID(),texte,etat:'file',at:Date.now()};
  if(image)try{garde('photo:'+n.id,image)}catch{$('etat').textContent='Cette photo est trop lourde pour ce téléphone.';return}
  notes.unshift(n);retiens();$('f').classList.add('envol');setTimeout(()=>{$('f').classList.remove('envol');$('t').value='';garde('brouillon','');retire();$('t').focus()},matchMedia('(prefers-reduced-motion:reduce)').matches?0:480);
  $('etat').textContent=navigator.onLine?'Envoyée':'Gardée, elle partira toute seule';setTimeout(()=>$('etat').textContent='',4000);vide().then(()=>setTimeout(regarde,6000))});
$('t').addEventListener('input',()=>{garde('brouillon',$('t').value);majBouton()});

// ---------- Photo : réduite sur le téléphone avant de partir
function retire(){image=null;$('photo').hidden=true;$('fichier').value='';majBouton()}
$('sans').onclick=retire;
$('fichier').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;try{const b=await createImageBitmap(f,{imageOrientation:'from-image'}),k=Math.min(1,1400/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=Math.round(b.width*k);c.height=Math.round(b.height*k);c.getContext('2d').drawImage(b,0,0,c.width,c.height);let q=.8,u;do{u=c.toDataURL('image/jpeg',q);q-=.15}while(u.length>5e5&&q>.3);image=u;$('vue').src=u;$('photo').hidden=false;majBouton()}catch{$('etat').textContent="Cette image n'a pas pu être lue."}});

// ---------- Première fois
const iphone=/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,installee=navigator.standalone||matchMedia('(display-mode:standalone)').matches;
function montre(){const pret=!!cle;$('ecrire').hidden=!pret;$('reglage').hidden=pret;if(pret){const q=new URLSearchParams(location.search),recu=[q.get('title'),q.get('text'),q.get('url')].filter(Boolean).join('\n');if(recu)history.replaceState(null,'','./');$('t').value=recu||lis('brouillon','');majBouton();dessine();$('t').focus();vide().then(regarde)}}
$('nom-boite').textContent=BOITE.split('/')[1];
$('lien-cle').href='https://github.com/settings/personal-access-tokens/new?'+new URLSearchParams({name:"Carnet d'idées, téléphone",description:"Écrire des notes dans la boîte aux lettres du carnet, rien d'autre.",target_name:BOITE.split('/')[0],expires_in:'366',issues:'write'});
$('etape-ecran').hidden=installee;
$('comment').textContent=iphone?"Dans Safari : le bouton Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite Carnet depuis ton écran d'accueil et continue là-bas.":"Dans Chrome : le menu ⋮, puis « Ajouter à l'écran d'accueil ». Ouvre ensuite Carnet depuis ton écran d'accueil.";
$('g').addEventListener('submit',async e=>{e.preventDefault();const v=$('cle').value.trim();$('erreur').textContent='';if(!/^(github_pat_|ghp_)\w+$/.test(v)){$('erreur').textContent='Ce n’est pas une clé GitHub. Elle commence par « github_pat_ ».';return}$('relier').disabled=true;cle=v;
  try{await appelle(API+'?per_page=1');garde('cle',v);$('cle').value='';montre()}catch(x){cle='';$('erreur').textContent=x.status===401?'GitHub ne reconnaît pas cette clé. Copie-la en entier.':x.status?`La clé marche, mais elle n'ouvre pas « ${BOITE.split('/')[1]} ». Recrée-la en choisissant ce dépôt.`:'Pas de réseau. Réessaie dans un instant.'}finally{$('relier').disabled=false}});
$('cle-oublier').onclick=()=>{if(confirm('Oublier la clé de ce téléphone ? Tes notes déjà parties ne bougent pas.')){cle='';localStorage.removeItem(K+'cle');montre()}};
addEventListener('online',()=>vide().then(regarde));document.addEventListener('visibilitychange',()=>{if(!document.hidden)vide().then(regarde)});setInterval(()=>{if(!document.hidden)vide().then(regarde)},20000);
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
montre();
