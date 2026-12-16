// Shared display model. Counts are already grouped by the active report filters.
export type CountPoint = {label:string; total:number};
export const unitColors = ['#176b46','#2b618b','#c77517','#6746a3','#047c80','#75857e'] as const;
export const trendColor = '#176b46';
export const monthsShort = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
export const trendNote = 'Maksimal 12 bulan yang memiliki respons, sesuai filter.';
export const unitNote = 'Proporsi responden per unit. Jika lebih dari lima unit, sisanya digabung.';
export function monthlySeries(rows:CountPoint[]) {
 return rows.filter(r=>/^\d{4}-(0[1-9]|1[0-2])$/.test(r.label)&&r.total>0)
  .sort((a,b)=>a.label.localeCompare(b.label)).slice(-12);
}
export function monthLabel(key:string) {
 return monthsShort[Number(key.slice(5))-1]+' '+key.slice(0,4);
}
export function unitSeries(rows:CountPoint[]) {
 const sorted=rows.filter(r=>r.total>0).sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'id'));
 const total=sorted.reduce((n,r)=>n+r.total,0);
 const visible=sorted.slice(0,5);
 const remaining=sorted.slice(5);
 if(remaining.length)visible.push({label:'Gabungan '+remaining.length+' unit lainnya',total:remaining.reduce((n,r)=>n+r.total,0)});
 return visible.map((r,i)=>({...r,share:r.total/total,color:unitColors[i]}));
}
export const shareLabel = (share:number) => new Intl.NumberFormat('id-ID',{style:'percent',maximumFractionDigits:1}).format(share);
export const archivePeriod = (period:string) => ({
 tahunan:'year',bulanan:'month',triwulan1:'q1',triwulan2:'q2',triwulan3:'q3',triwulan4:'q4',semester1:'s1',semester2:'s2',
} as Record<string,string>)[period]??period;
