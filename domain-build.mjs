// Builds only the public hub and its guides for the custom domain.
// GitHub Pages remains the canonical application host and storage origin.
// Use: node domain-build.mjs; output: domain-dist/
import { readdir, readFile, mkdir, writeFile, rm } from 'node:fs/promises';
const H = 'https://mbraun-creator.github.io/chinuch-intelligence/';
const OUT = new URL('./domain-dist/', import.meta.url);
const SRC = new URL('./', import.meta.url);
const files = (await readdir(SRC)).filter(f => f === 'index.html' || /^[a-z0-9-]+-help\.html$/.test(f));
if (!files.includes('index.html')) throw new Error('Missing canonical homepage');
const oldGuard = "location.hostname === 'mbraun-creator.github.io' &&\n    /^\\/chinuch-intelligence\\/(?:index\\.html)?$/.test(location.pathname)";
const newGuard = "((location.hostname === 'mbraun-creator.github.io' && /^\\/chinuch-intelligence\\/(?:index\\.html)?$/.test(location.pathname)) || (['chinuchintelligence.com','www.chinuchintelligence.com'].includes(location.hostname) && /^\\/(?:index\\.html)?$/.test(location.pathname)))";
await rm(OUT,{recursive:true,force:true});
await mkdir(OUT,{recursive:true});
for (const file of files) {
  let html = await readFile(new URL(file,SRC),'utf8');
  // Keep internal homepage/help links and anchors; redirect all app/assets to the original origin.
  html = html.replace(/\b(href|src)=(["'])([^"']+)\2/g,(all,attr,q,value) => {
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/\/)/i.test(value)) return all;
    const path = value.replace(/^\.\//,'');
    if (value === './' || value === '/' || files.includes(path)) return all;
    return attr+'='+q+new URL(value,H).href+q;
  });
  if (file === 'index.html') {
    if (!html.includes(oldGuard)) throw new Error('Homepage analytics guard changed; review domain compatibility');
    html = html.replace(oldGuard,newGuard)
      .replace("fetch('biur-tefilah-mastery/index.html'", "fetch('"+H+"biur-tefilah-mastery/index.html'");
    if (!html.includes(H+'biur-tefilah-mastery/index.html')) throw new Error('Missing domain-safe Biur offline download');
  }
  await writeFile(new URL(file,OUT),html);
}
await writeFile(new URL('_redirects',OUT),'/chinuch-intelligence/ / 302\n/chinuch-intelligence/index.html / 302\n/biur-tefilah-mastery/* '+H+'biur-tefilah-mastery/:splat 302\n/biur-tefilah-mastery '+H+'biur-tefilah-mastery/ 302\n');
console.log('Domain build generated: '+files.join(', '));
