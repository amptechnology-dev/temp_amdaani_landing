/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  allowedDevOrigins: ["192.168.1.18"],

  deploymentId: process.env.NEXT_DEPLOYMENT_ID || undefined,

  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "cdn.amptechnology.in",
      },
    ],
  },

  async headers() {
    return [
      {
        source: "/((?!_next/static|_next/image|favicon.ico).*)",
        headers: [{ key: "Cache-Control", value: "no-cache, must-revalidate" }],
      },
    ];
  },
};

export default nextConfig;
