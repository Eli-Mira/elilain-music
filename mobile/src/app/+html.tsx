import { ScrollViewStyleReset, useServerDocumentContext } from 'expo-router/html';
import type { PropsWithChildren } from 'react';

import { getPalette } from '@/theme/palette';

const dark = getPalette('dark');
const light = getPalette('light');

// Paint the app background before any JavaScript runs so the PWA does not
// flash white on launch (and matches the status bar / splash colour).
const responsiveBackground = `
html, body, #root { background-color: ${dark.background}; color-scheme: dark; }
@media (prefers-color-scheme: light) {
  html, body, #root { background-color: ${light.background}; color-scheme: light; }
}`;

// Registered only for the exported build: the dev server must not be
// controlled by a service worker that could serve stale bundles.
const registerServiceWorker =
  process.env.NODE_ENV === 'production'
    ? `
if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}`
    : '';

/**
 * HTML shell for the exported web app (expo-router static rendering).
 * Carries the PWA manifest, iOS home-screen meta tags and the versioned
 * service worker registration.
 *
 * `headNodes`/`bodyNodes` come from the server document context and contain
 * the generated bundle scripts, styles and font preloads - a custom document
 * must render them or the exported page never boots.
 */
export default function Root({ children }: PropsWithChildren) {
  const { bodyAttributes, bodyNodes, htmlAttributes, headNodes } = useServerDocumentContext();

  return (
    <html lang="en" {...htmlAttributes}>
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, shrink-to-fit=no, viewport-fit=cover"
        />
        <title>EliLain</title>
        <meta name="application-name" content="EliLain" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="EliLain" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content={dark.background} media="(prefers-color-scheme: dark)" />
        <meta name="theme-color" content={light.background} media="(prefers-color-scheme: light)" />
        <link rel="manifest" href="manifest.webmanifest" />
        <link rel="apple-touch-icon" href="icons/apple-touch-icon.png" />
        <ScrollViewStyleReset />
        <style dangerouslySetInnerHTML={{ __html: responsiveBackground }} />
        {headNodes}
      </head>
      <body {...bodyAttributes}>
        {children}
        {bodyNodes}
        {registerServiceWorker === '' ? null : (
          <script dangerouslySetInnerHTML={{ __html: registerServiceWorker }} />
        )}
      </body>
    </html>
  );
}
