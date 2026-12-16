import {fmt} from '@/lib/history';
import {monthlySeries,monthLabel,unitSeries,shareLabel,trendNote,unitNote,type CountPoint} from '@/lib/report-charts';

export default function ReportCharts({months,units}:{months:CountPoint[];units:CountPoint[]}) {
 const trend=monthlySeries(months);
 const max=Math.max(1,...trend.map(r=>r.total));
 const mix=unitSeries(units);
 return <section id="trend" className="skm-middle" aria-label="Grafik survei">
  <article className="skm-panel">
   <h2>Tren responden bulanan</h2><p>{trendNote}</p>
   {trend.length?<ul className="skm-month-chart" aria-label="Jumlah responden per bulan">
    {trend.map(r=><li key={r.label}>
     <strong>{fmt(r.total)}</strong><div className="skm-month-track" aria-hidden="true"><i style={{height:r.total/max*100+'%'}}/></div><span>{monthLabel(r.label)}</span>
    </li>)}
   </ul>:<p>Belum ada data pada filter ini.</p>}
  </article>
  <article className="skm-panel">
   <h2>Distribusi unit pelayanan</h2><p>{unitNote}</p>
   {mix.length?<><div className="skm-unit-stack" aria-hidden="true">
    {mix.map((r,i)=><span key={i} style={{width:r.share*100+'%',backgroundColor:r.color}}/>)}
   </div><ul className="skm-unit-legend" aria-label="Jumlah dan persentase responden per unit">
    {mix.map((r,i)=><li key={i}><span className="skm-chart-swatch" style={{backgroundColor:r.color}} aria-hidden="true"/><span>{r.label}</span><strong>{fmt(r.total)} · {shareLabel(r.share)}</strong></li>)}
   </ul></>:<p>Belum ada data pada filter ini.</p>}
  </article>
 </section>;
}
