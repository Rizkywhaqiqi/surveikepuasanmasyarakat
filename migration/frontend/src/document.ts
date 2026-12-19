import JSZip from 'jszip'
type Data={period:string,version:number,method:string,summary:unknown[][],elements:unknown[][],units:unknown[][],services?:unknown[][],demographics:unknown[][],dictionary:unknown[][],heat:{unit:string,elements:(number|null)[]}[],m:{elements:{name:string}[]}}
const escape=(v:unknown)=>String(v==null?'—':typeof v==='number'?v.toLocaleString('id-ID',{maximumFractionDigits:2}):v).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const p=(s:unknown,heading=false,keep=heading)=>`<w:p><w:pPr>${keep?'<w:keepNext/>':''}<w:spacing w:after="120" w:before="${heading?240:0}"/></w:pPr><w:r><w:rPr>${heading?'<w:b/><w:color w:val="244F46"/><w:sz w:val="30"/>':'<w:sz w:val="20"/>'}</w:rPr><w:t>${escape(s)}</w:t></w:r></w:p>`
function table(rows:unknown[][],heat=false){
 if(!rows.length)return ''
 const width=Math.floor(9500/rows[0].length)
 return '<w:tbl><w:tblPr><w:tblW w:w="9500" w:type="dxa"/></w:tblPr><w:tblGrid>'+rows[0].map(()=>'<w:gridCol w:w="'+width+'"/>').join('')+'</w:tblGrid>'+rows.map((r,i)=>'<w:tr><w:trPr>'+(i?'':'<w:tblHeader/>')+'</w:trPr>'+r.map((v,j)=>{
 const color=!i?'B8D5B5':heat&&j&&typeof v==='number'?(v>=3.5?'CCE5CF':v>=3?'F3E7BC':'F3CEBF'):i%2?'FFFFFF':'EFF4EF'
 return '<w:tc><w:tcPr><w:tcW w:w="'+width+'" w:type="dxa"/><w:shd w:fill="'+color+'"/></w:tcPr>'+p(v)+'</w:tc>'
 }).join('')+'</w:tr>').join('')+'</w:tbl>'
}
export async function word(d:Data){
 const z=new JSZip()
 z.file('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>')
 z.file('_rels/.rels','<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>')
 let body=p('PEMERINTAH KABUPATEN KAYONG UTARA')+p('RSUD Sultan Muhammad Jamaludin I',true)+p('Laporan Survei Kepuasan Masyarakat',true)+p(d.period)+p('SKM v.'+d.version)+p('Metode penilaian',true)+p(d.method)
 for(const [name,rows] of Object.entries({'Ringkasan':d.summary,'Unsur pelayanan':d.elements,'Instalasi':d.units,'Jenis layanan':d.services,'Profil responden':d.demographics,'Kamus pertanyaan':d.dictionary})){
 if(rows?.length)body+=p(name,true)+table(rows)
 }
 for(let j=0;j<d.m.elements.length;j+=5){
 body+=p('Peta nilai unsur per instalasi · skala 1–4',true)+table([['Instalasi',...d.m.elements.slice(j,j+5).map(e=>e.name)],...(d.heat||[]).map(r=>[r.unit,...r.elements.slice(j,j+5)])],true)
 }
 body+=p('Kesimpulan dan rekomendasi',true)+p('Lengkapi hasil evaluasi sebelum pengesahan.')+p('Pengesahan',true)+p('Direktur RSUD',false,true)+p('',false,true)+p('',false,true)+p('Nama dan NIP')
 z.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+body+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:bottom="1200" w:left="1200" w:right="1200"/></w:sectPr></w:body></w:document>')
 return z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
}
