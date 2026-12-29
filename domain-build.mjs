// Build the unified public site; source repositories and legacy Pages remain unchanged.
// Cloudflare Pages: node domain-build.mjs -> domain-dist/
import { readdir, readFile, mkdir, writeFile, rm, cp, stat, mkdtemp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
const SRC=fileURLToPath(new URL('./',import.meta.url)), OUT=join(SRC,'domain-dist');
const SITE='https://chinuchintelligence.com', OLD='https://mbraun-creator.github.io/';
const TMP=await mkdtemp(join(tmpdir(),'ci-release-'));
const hosts="['chinuchintelligence.com','www.chinuchintelligence.com'].includes(location.hostname)";
const canonical="<script>if(location.hostname==='www.chinuchintelligence.com'){location.replace('https://chinuchintelligence.com'+location.pathname+location.search+location.hash)}</script>";
function guard(html, old, next){if(!html.includes(old))throw Error('Analytics guard changed: review release before deploying');return html.replace(old,next)}
async function copy(from,to){await mkdir(resolve(to,'..'),{recursive:true});await cp(from,to,{recursive:true});}
async function repo(name,env){
 if(process.env[env])return resolve(process.env[env]);
 const dir=join(TMP,name);
 execFileSync('git',['clone','--depth','1','--branch','main','https://github.com/MBraun-creator/'+name+'.git',dir],{stdio:'inherit'});
 console.log(name,execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim());return dir;
}
const read=(path)=>readFile(path,'utf8');
function insertCanonical(html){return html.replace(/<head(?:\s[^>]*)?>/i,m=>m+canonical)}
try{
 await rm(OUT,{recursive:true,force:true});await mkdir(OUT,{recursive:true});
 const battle=await repo('battle-of-torah','CI_BATTLE_SOURCE'), roots=await repo('roots-of-knowledge','CI_ROOTS_SOURCE');
 const battleTarget=join(OUT,'battle-of-torah'), rootsTarget=join(OUT,'roots-of-knowledge'), tefTarget=join(OUT,'biur-tefilah-mastery');
 const battleHTML=await read(join(battle,'index.html'));
 const version=battleHTML.match(/const\s+GAME_VERSION\s*=\s*(\d+)\s*;/)?.[1];
 if(!version)throw Error('Unrecognized Battle stable version');
 const battleFile='Battle_of_Torah_V'+version+'.html';
 const offline=await read(join(battle,'downloads',battleFile));
 if(offline!==battleHTML)throw Error('Battle online/offline release mismatch');
 await copy(join(battle,'downloads',battleFile),join(battleTarget,'downloads',battleFile));
 for(const dir of ['Attack','Correct','Repair','Shield','Victory','Wrong']){
   for(const f of await readdir(join(battle,dir)))if(/\.(mp3|wav|m4a|ogg)$/i.test(f))await copy(join(battle,dir,f),join(battleTarget,dir,f));
 }
 const battleGuard="location.hostname==='mbraun-creator.github.io'&&['/battle-of-torah/','/battle-of-torah/index.html'].includes(location.pathname)";
 await writeFile(join(battleTarget,'index.html'),insertCanonical(guard(battleHTML,battleGuard,"("+hosts+")&&['/battle-of-torah/','/battle-of-torah/index.html'].includes(location.pathname)")));
 // Reassemble the release archive using the version and checksum declared by its canonical Pages workflow.
 const workflow=await read(join(roots,'.github/workflows/deploy.yml'));
 const rv=workflow.match(/archive = Path\('Shoresh_Mastery_V([\d.]+)\.zip'\)/)?.[1];
 const checksum=workflow.match(/hexdigest\(\) == '([a-f0-9]{64})'/)?.[1];
 if(!rv||!checksum)throw Error('Roots release packaging changed');
 const zipName='Shoresh_Mastery_V'+rv+'.zip', parts=(await readdir(join(roots,'release-parts'))).filter(n=>n.startsWith('v'+rv+'-')&&n.endsWith('.bin')).sort();
 if(!parts.length)throw Error('Missing Roots release parts');
 const zip=Buffer.concat(await Promise.all(parts.map(n=>readFile(join(roots,'release-parts',n)))));
 if(createHash('sha256').update(zip).digest('hex')!==checksum)throw Error('Roots archive checksum mismatch');
 await mkdir(rootsTarget,{recursive:true});await writeFile(join(rootsTarget,zipName),zip);
 execFileSync('python3',['-c', "import sys,zipfile,pathlib,re\nz=zipfile.ZipFile(sys.argv[1]); out=pathlib.Path(sys.argv[2]); prefix=sys.argv[3]+'/'\nassert z.testzip() is None\nfor n in z.namelist():\n assert n.startswith(prefix)\n p=n[len(prefix):]\n assert re.fullmatch(r'(?:Audio/[0-9]{3}_(?:he|en)\\.mp3|Graphics/(?:cherry|citron|palm|plum)\\.js|Rainforest/(?:canopy|teak|vines)\\.webp|Shoresh_Mastery_V[0-9.]+\\.html|Start_Here\\.txt|Version_History\\.txt|Students_Template\\.csv|Vocabulary_Template\\.csv)',p),p\n target=out/('index.html' if p.endswith('.html') else p); target.parent.mkdir(parents=True,exist_ok=True); target.write_bytes(z.read(n))",join(rootsTarget,zipName),rootsTarget,'Shoresh_Mastery_V'+rv],{stdio:'inherit'});
 const rootHTML=await read(join(rootsTarget,'index.html'));
 const rootGuard="loc.hostname==='mbraun-creator.github.io'&&['/roots-of-knowledge/','/roots-of-knowledge/index.html'].includes(loc.pathname)";
 await writeFile(join(rootsTarget,'index.html'),insertCanonical(guard(rootHTML,rootGuard,"(['chinuchintelligence.com','www.chinuchintelligence.com'].includes(loc.hostname))&&['/roots-of-knowledge/','/roots-of-knowledge/index.html'].includes(loc.pathname)")));
 // Tefilah source is maintained in the hub itself; unmodified download is separate.
 await copy(join(SRC,'biur-tefilah-mastery'),tefTarget);
 const tefHtml=await read(join(tefTarget,'index.html'));
 await writeFile(join(tefTarget,'offline.html'),tefHtml);
 const tefGuard="location.hostname==='mbraun-creator.github.io'&&/^\\/chinuch-intelligence\\/biur-tefilah-mastery\\/(?:index\\.html)?$/.test(location.pathname)";
 await writeFile(join(tefTarget,'index.html'),insertCanonical(guard(tefHtml,tefGuard,"("+hosts+")&&/^\\/biur-tefilah-mastery\\/(?:index\\.html)?$/.test(location.pathname)")));
 // Publish only public, approved hub assets and guides.
 for(const dir of ['tutorial-screens','quick-grid.css','quick-start.css'])await copy(join(SRC,dir),join(OUT,dir));
 const pages=(await readdir(SRC)).filter(f=>f==='index.html'||/^[a-z0-9-]+-help\.html$/.test(f));
 for(const page of pages){
  let html=await read(join(SRC,page));
  html=html.replaceAll(OLD+'battle-of-torah/','/battle-of-torah/').replaceAll(OLD+'roots-of-knowledge/','/roots-of-knowledge/').replaceAll(OLD+'chinuch-intelligence/biur-tefilah-mastery/','/biur-tefilah-mastery/').replaceAll(OLD+'chinuch-intelligence/','/');
  html=html.replace(/Shoresh_Mastery_V[\d.]+\.zip/g,zipName);
  if(page==='index.html'){
   const oldGuard="location.hostname === 'mbraun-creator.github.io' &&\n    /^\\/chinuch-intelligence\\/(?:index\\.html)?$/.test(location.pathname)";
   html=guard(html,oldGuard,"("+hosts+") && /^\\/(?:index\\.html)?$/.test(location.pathname)");
   html=html.replace("const gameUrl = '/battle-of-torah/';","const gameUrl = new URL('/battle-of-torah/',location.origin).href;").replace("fetch('biur-tefilah-mastery/index.html'","fetch('biur-tefilah-mastery/offline.html'");
   // Migration is voluntary: no cross-origin data access and no redirects from old applications.
   html=html.replace('</main>', '<details style="margin:1rem auto;max-width:1000px;color:inherit"><summary>Already using an app? Transfer your saved classroom data</summary><p>Open your previous app, export a backup, and restore it in the new version. Data stays in your browser; nothing is uploaded.</p><p><a href="'+OLD+'battle-of-torah/" target="_blank" rel="noopener">Previous Battle of Torah</a> · <a href="'+OLD+'roots-of-knowledge/" target="_blank" rel="noopener">Previous Roots of Knowledge</a> · <a href="'+OLD+'chinuch-intelligence/biur-tefilah-mastery/" target="_blank" rel="noopener">Previous Tefilah app</a></p></details></main>');
  }
  await writeFile(join(OUT,page),insertCanonical(html));
 }
 await writeFile(join(OUT,'_redirects'),'/chinuch-intelligence/ / 302\n/chinuch-intelligence/index.html / 302\n/ani-tefila /biur-tefilah-mastery/ 302\n/ani-tefila/ /biur-tefilah-mastery/ 302\n');
 await writeFile(join(OUT,'404.html'),'<!doctype html><html lang="en"><title>Page not found</title><h1>Page not found</h1><a href="/">Return to CHINUCH Intelligence</a></html>');
 console.log('Unified build complete: Battle V'+version+', Roots V'+rv+', Tefilah.');
} finally {await rm(TMP,{recursive:true,force:true})}
