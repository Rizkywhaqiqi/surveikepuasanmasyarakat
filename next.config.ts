import type { NextConfig } from 'next';
const security=[
 {key:'X-Content-Type-Options',value:'nosniff'},
 {key:'X-Frame-Options',value:'DENY'},
 {key:'Referrer-Policy',value:'no-referrer'},
 {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'},
 {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"},
];
const config: NextConfig = {poweredByHeader:false,serverExternalPackages: ['pg', 'pg-cloudflare'],async headers(){return process.env.NODE_ENV==='production'?[{source:'/:path*',headers:security},{source:'/admin/:path*',headers:[{key:'Cache-Control',value:'private, no-store'}]}]:[]}};
export default config;
