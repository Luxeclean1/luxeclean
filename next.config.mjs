/** @type {import('next').NextConfig} */
const nextConfig = {
  output: process.env.STATIC_EXPORT ? 'export' : 'standalone',
  experimental: { instrumentationHook: true, serverComponentsExternalPackages: ['pg'] },
  reactStrictMode: true,
};
export default nextConfig;
