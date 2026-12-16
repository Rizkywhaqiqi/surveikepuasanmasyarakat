'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
const items=[['Beranda','/'],['Survei','/survei'],['Admin','/admin']] as const;
export default function PublicNav(){const pathname=usePathname();return <nav aria-label="Navigasi utama">{items.map(([name,href])=><Link key={href} href={href} prefetch={false} aria-current={(href==='/'?pathname==='/':pathname===href||pathname.startsWith(href+'/'))?'page':undefined}>{name}</Link>)}</nav>}
