const integrity=['Diskriminasi Layanan','Kecurangan Pelayanan','Penerimaan Di Luar Ketentuan','Pungutan Liar','Percaloan'];
type Q={type:string;code:string;text:string;group:string};
export type Distribution=Record<string,{counts:number[];answered:number;mean:number|null}>;
export function questionStats(questions:Q[],distribution:Distribution={},version:number){
 return questions.filter(q=>q.type!=='text').map((q,i)=>{
  const scale=q.type==='rating10'?10:4;
  const category=scale===10?(version===1&&['2537227','2537228'].includes(q.code)?'Kepercayaan pemerintah':'Penilaian skala 10'):integrity.includes(q.group)?'Integritas':'Kepuasan';
  const d=distribution[q.code];
  return {...q,category,scale,column:'Q'+(i+1),counts:d?.counts??Array(scale).fill(0),answered:d?.answered??0,mean:d?.mean??null};
 });
}
