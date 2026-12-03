<div align="center">
  <img src="public/icons/icon-512.png" alt="Sweet App Icon" width="128" style="border-radius: 28px;" />
  <h1>Sweet · Long-Distance Couple PWA</h1>
  <p><strong>A warm cream scrapbook-style private PWA for long-distance couples</strong></p>
  <p>
    <a href="README.md">简体中文</a> · <strong>English</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Version-v1.1.2-E07A5F?style=flat-square" alt="Version" />
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=white" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Hono-Dual--Mode-E36002?style=flat-square" alt="Hono" />
    <img src="https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20R2-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Cloudflare" />
    <img src="https://img.shields.io/badge/PWA-iOS%20%26%20Android-81B29A?style=flat-square" alt="PWA" />
  </p>
</div>

---

**Sweet** is a private, cozy Progressive Web App (PWA) crafted for long-distance couples. Installable directly onto **iOS (Safari Add to Home Screen)** and **Android** home screens with zero app-store fees or review friction—and equally comfortable on desktop browsers for large-screen scrapbook layout editing.

## Screenshots

> Captured on a mobile portrait viewport with fully anonymized demo data.

<table>
  <tr>
    <td align="center" width="25%">
      <img src="docs/screenshots/01-home.png" alt="Home Dashboard" width="100%" /><br />
      <sub><strong>1. Home</strong><br />Countdown · Dual-City GPS Weather · Poke</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/02-daily.png" alt="Daily Timeline" width="100%" /><br />
      <sub><strong>2. Daily Feed</strong><br />Multi-Photo · Voice Notes · Comments</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/03-reunion-view.png" alt="Scrapbook Reading Mode" width="100%" /><br />
      <sub><strong>3. Reunion Book (Read)</strong><br />Locked 3:4 Canvas · Swipeable Pages</sub>
    </td>
    <td align="center" width="25%">
      <img src="docs/screenshots/04-reunion-edit.png" alt="Scrapbook Edit Mode" width="100%" /><br />
      <sub><strong>4. Reunion Book (Edit)</strong><br />Drag / Scale / Rotate · Frames & Stickers</sub>
    </td>
  </tr>
</table>

## Key Features

- **Home Dashboard**: Tracks days together, dynamically switches between next-meetup countdown and days since last meetup, syncs real-time GPS distance & dual-city weather (with a `< 1 km` reunion celebration banner), live status pills, and "Miss You" pokes with Web Push notifications.
- **Daily Timeline**: Client-side two-tier photo compression (with HEIC fallback) for instant feed loading and full-res lightbox downloads, cross-platform voice notes (`audio/mp4` with 16kHz mono WAV fallback for 100% iOS/Android playback), emoji reactions, and comments.
- **Freeform Reunion Scrapbook**: Two-level meetup shelf + horizontal scroll-snap multi-page zine. Uses percentage-normalized coordinates on a locked `3:4` canvas so layouts stay pixel-consistent across Android, iPhone, and desktop. Includes reading/edit mode lock, Polaroid/stamp/rounded frames, borderless or note-styled custom text, washi tape & SVG stickers, 5 paper textures, and one-tap auto-tidy layout.
- **Shared Wishlist**: Minimalist lined-paper wishlist with a smooth progress bar, quick single-line entry, gentle check-off animation with completion dates, and full backup export.
- **Dual-Mode Portable Backend & Privacy**: Passcode-gated API (SHA-256), IndexedDB local-first caching, one-click full `.zip` backup export, and a unified Hono storage adapter supporting both **Node.js 24 built-in `node:sqlite`** (zero native compilation) and **Cloudflare Workers + D1 + R2** free-tier deployment.

## Quick Start

Requires Node.js `>= 22.5` (Node `24+` recommended).

```bash
npm install
npm run build
npm run start
```

Open `http://localhost:5200` (default initial passcode: `520`, changeable anytime in Settings).

## Documentation (Chinese)

- [Product Specification & Roadmap](docs/01-需求与产品策划案.md)
- [Changelog](docs/02-版本更新日志.md)
- [Usage & Deployment Manual](docs/03-使用与上线手册.md)
