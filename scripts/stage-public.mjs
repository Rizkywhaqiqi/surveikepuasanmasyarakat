import {copyFileSync,mkdirSync,readFileSync,rmSync} from 'node:fs';
import {execSync} from 'node:child_process';
// Only these explicitly public, prerendered HTML pages may bypass the Worker.
const routes=[['/','index'],['/survei','survei'],['/admin/login','admin/login']];
for(const [,file] of routes)rmSync('public/'+file+'.html',{force:true});
execSync('npm run build',{stdio:'inherit'});
const manifest=JSON.parse(readFileSync('.next/prerender-manifest.json','utf8'));
for(const [route,file] of routes){
 if(!Object.hasOwn(manifest.routes,route))throw Error('Expected public static page: '+route);
 const source='.next/server/app/'+file+'.html', dest='public/'+file+'.html';
 mkdirSync(dest.slice(0,dest.lastIndexOf('/')),{recursive:true});copyFileSync(source,dest);
}
