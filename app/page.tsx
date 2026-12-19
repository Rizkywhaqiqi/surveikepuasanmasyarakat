import {ArrowRight} from 'lucide-react';
export default function Home(){
 return <main className="welcome">
   <img src="/survey-hero.svg" alt=""/>
   <section>
     <div className="brand"><img src="/logo-kayong-utara.webp" width="50" alt=""/>RSUD Sultan Muhammad Jamaludin I</div>
     <h1>Survei Kepuasan Masyarakat</h1>
     <p>Suara Anda membantu kami memperbaiki pelayanan.</p>
     <a className="go" href="/survei?start=1">Mulai Survei <ArrowRight/></a>
   </section>
 </main>
}
