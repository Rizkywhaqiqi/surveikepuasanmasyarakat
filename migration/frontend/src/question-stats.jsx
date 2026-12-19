import React from 'react';
import {questionStats} from '@/lib/question-stats';
import './monitor.css';
export default function QuestionStats({data}){
 const rows=questionStats(data.questions,data.distribution,data.version);
 return <article className="skm-panel question-stats"><h2>Analisis per pertanyaan</h2>
 <p>{rows.length} pertanyaan berskala · {data.questions.length-rows.length} isian teks. Persentase dihitung dari jawaban valid tiap pertanyaan. Indeks hanya memakai respons dengan seluruh nilai kepuasan valid.</p>
 {Array.from(new Set(rows.map(q=>q.category))).map(category=><section key={category}><h3>{category}{category==='Kepuasan'?'':' · di luar indeks'}</h3>
 {rows.filter(q=>q.category===category).map(q=><details key={q.code}><summary>{q.column} · {q.text}<strong>{q.mean==null?'Belum ada nilai':q.mean.toFixed(2).replace('.',',')+' / '+q.scale} · {q.answered} jawaban valid{q.answered<data.total?' · '+(data.total-q.answered)+' kosong atau tidak valid':''}</strong></summary>
 {q.counts.map((n,i)=><div key={i} className="answer-line"><span>Nilai {i+1}</span><progress max={q.answered||1} value={n}/><span>{n} · {q.answered?(n*100/q.answered).toLocaleString('id-ID',{maximumFractionDigits:1})+'%':'—'}</span></div>)}</details>)}</section>)}
 <a href={'/admin/feedback?'+new URLSearchParams({...Object.fromEntries(new URLSearchParams(location.search)),version:data.version,tab:'feedback',page:'1',q:''})}>Baca masukan tertulis ({data.comments})</a></article>
}
