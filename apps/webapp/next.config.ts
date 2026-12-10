import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  trailingSlash: true,
  reactCompiler: true,
  compiler: {
    emotion: true,
  },

  ...(process.env.CI ? { allowedDevOrigins: ['127.0.0.1'] } : {}),

  async redirects() {
    return [
      { source: '/dashboard', destination: '/dashboard/insights/', permanent: false },
      {
        source: '/dashboard/engineering-health',
        destination: '/engineering-health/',
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
