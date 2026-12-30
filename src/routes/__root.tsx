import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRouteWithContext,
} from '@tanstack/react-router'
import * as React from 'react'
import type { QueryClient } from '@tanstack/react-query'
import appCss from '~/styles/app.css?url'
import { NotFound } from '~/components/NotFound'

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1, viewport-fit=cover',
      },
      { title: 'Sillage' },
      {
        name: 'description',
        content: "One fragrance from your collection, picked for today's weather.",
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: 'https://sillage-flax-kappa.vercel.app/' },
      { property: 'og:site_name', content: 'Sillage' },
      { property: 'og:title', content: 'Sillage - One Fragrance For Today' },
      {
        property: 'og:description',
        content: "One fragrance from your collection, picked for today's weather.",
      },
      {
        property: 'og:image',
        content: 'https://sillage-flax-kappa.vercel.app/og-image.png',
      },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      {
        property: 'og:image:alt',
        content: 'Sillage - one fragrance for today, picked for the weather',
      },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: 'Sillage - One Fragrance For Today' },
      {
        name: 'twitter:description',
        content: "One fragrance from your collection, picked for today's weather.",
      },
      {
        name: 'twitter:image',
        content: 'https://sillage-flax-kappa.vercel.app/og-image.png',
      },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { name: 'apple-mobile-web-app-title', content: 'Sillage' },
      { name: 'theme-color', content: '#78350f' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'canonical', href: 'https://sillage-flax-kappa.vercel.app/' },
      { rel: 'manifest', href: '/site.webmanifest' },
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/apple-touch-icon.png' },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', href: '/favicon.ico?v=2' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32x32.png?v=1' },
      { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/favicon-16x16.png?v=1' },
    ],
  }),
  notFoundComponent: NotFound,
  shellComponent: RootDocument,
  component: RootComponent,
})

function RootComponent() {
  return <Outlet />
}

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
