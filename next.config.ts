import type { NextConfig } from 'next';
const config: NextConfig = { serverExternalPackages: ['pg', 'pg-cloudflare'] };
export default config;
