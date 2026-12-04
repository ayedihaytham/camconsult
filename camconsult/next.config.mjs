const CLIENT_PORTAL_URL =
  process.env.NEXT_PUBLIC_CLIENT_PORTAL_URL ?? 'https://cabinet.camconsult.com.tn/login'
const SITE_ORIGIN = new URL(process.env.SITE_URL || 'https://camconsult.com.tn').origin

// En-têtes de sécurité (posés par l'application, jamais par nginx : voir deploy/nginx-camconsult.conf).
// Next.js injecte de petits scripts et styles en ligne : 'unsafe-inline' reste nécessaire tant que les nonces ne sont pas en place ;
// tout le reste est fermé (pas d'objet, pas d'encadrement par un autre site, formulaires vers le site seulement).
const isDev = process.env.NODE_ENV !== 'production'
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const SECURITY_HEADERS = [
  { key: 'Content-Security-Policy', value: CSP },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  async headers() {
    return [{ source: '/:path*', headers: SECURITY_HEADERS }]
  },
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.camconsult.com.tn' }],
        destination: `${SITE_ORIGIN}/:path*`,
        permanent: true,
      },
      {
        source: '/espace-client',
        destination: CLIENT_PORTAL_URL,
        permanent: false,
      },
    ]
  },
}

export default nextConfig
