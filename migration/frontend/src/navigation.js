// Client-side navigation is intentionally limited to protected UI pages.
// Login/logout, downloads, public pages and unknown URLs keep native navigation.
export const reportPaths = ['/admin/qr','/admin','/admin/analytics','/admin/respondents','/admin/feedback','/admin/history'];
export const managementPaths = ['/admin/units','/admin/forms','/admin/monitoring','/admin/backup'];
export const adminPaths = [...reportPaths,...managementPaths];
export const normalizePath = path => path.replace(/\/+$/, '') || '/';
export function currentRoute(){
 const {pathname,search}=window.location;
 return {path:normalizePath(pathname),search};
}
export function navigateAdmin(href){
 const url=new URL(href,window.location.href);
 if(url.origin!==window.location.origin||!adminPaths.includes(normalizePath(url.pathname))||url.hash)return false;
 if(url.href!==window.location.href)window.history.pushState(null,'',url);
 window.dispatchEvent(new Event('skm:navigate'));
 return true;
}
export function navigateFromClick(event){
 if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
 const link=event.target.closest?.('a[href]');
 if(!link||link.hasAttribute('download')||(link.target&&link.target!=='_self'))return;
 if(navigateAdmin(link.href))event.preventDefault();
}
export function navigateForm(event){
 if(event.defaultPrevented)return;
 const form=event.currentTarget;
 const url=new URL(form.getAttribute('action')||window.location.pathname,window.location.href);
 url.search=new URLSearchParams(new FormData(form)).toString();
 if(navigateAdmin(url))event.preventDefault();
}
// Never persist reports in browser storage or share them across a page reload.
// Exact URL + authenticated identity are implicit in the shell's cache lifetime.
const reports=new Map();
export function readReport(key){
 const entry=reports.get(key);
 if(!entry)return null;
 if(Date.now()-entry.time>20000){reports.delete(key);return null}
 return entry.data;
}
export function saveReport(key,data){
 reports.delete(key);
 reports.set(key,{data,time:Date.now()});
 while(reports.size>8)reports.delete(reports.keys().next().value);
}
export function clearReports(){reports.clear()}
export function expireSession(){clearReports();window.location.replace('/admin/login')}
