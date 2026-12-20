# Personal Blog

A personal blog built with Next.js 15, React 19, and MDX.

**Live site**: [www.waynewen.com](https://www.waynewen.com)

## Tech Stack

- **Framework**: [Next.js 15](https://nextjs.org) (App Router)
- **Content**: [MDX](https://mdxjs.com) for blog posts
- **Styling**: [Tailwind CSS](https://tailwindcss.com)
- **Deployment**: [Vercel](https://vercel.com)

## Prerequisites

- Node.js 20+ (recommended: use [nvm](https://github.com/nvm-sh/nvm) to manage versions)
- npm (comes with Node.js)

## Getting Started

Install dependencies:

```bash
npm install
```

Run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the site.

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run design:check` | Check design pieces in Chrome and write their thumbnails |

## Project Structure

```
src/
├── app/           # Next.js App Router pages
├── components/    # React components
├── config/        # Site configuration
├── content/       # MDX content
│   ├── blog/      # Published blog posts
│   ├── preview/   # Draft posts (for previewing before publish)
│   └── archive/   # Archived posts (hidden from /blog, accessible via URL)
├── fonts/         # Custom fonts
└── lib/           # Utility functions
```

## Content Management

### Blog Posts (`/blog`)

Published posts visible on the main blog. Create a new `.mdx` file in `src/content/blog/`:

```mdx
---
title: "Your Post Title"
date: "2026-01-17"
description: "A brief description"
tags: ["tag1", "tag2"]
---

Your content here...
```

### Preview Posts (`/preview`)

Draft posts for previewing before publishing. Not linked from the main site but accessible via direct URL.

- Create posts in `src/content/preview/`
- Access at `/preview` or `/preview/[slug]`

### Archive Posts (`/archive`)

Posts you want to hide from the blog list but keep accessible via direct URL. Useful for:
- Outdated content you don't want to delete
- Posts you want to share privately
- Content you may want to republish later

**To archive a post:**
1. Move the `.mdx` file from `src/content/blog/` to `src/content/archive/`
2. The post disappears from `/blog` but remains accessible at `/archive/[slug]`
3. View all archived posts at `/archive`

### Standalone portfolio

The StarGlass portfolio at `/starglass` is public by direct URL. A permanent redirect in `next.config.ts` sends `/cybertruck` and all its subpaths to the same locations under `/starglass`. Keep it out of navigation, the sitemap and the feed. The static route serves `src/app/starglass/portfolio.html` with local assets in `public/starglass/`. The standalone documents use the blog avatar and local copies of the blog fonts listed in `public/starglass/fonts.css`. Keep the notes and illustrations in English.

StarGlass Park (Ball17) keeps its removable battery and 5 m cable inside the mount. Its CAD illustrations, three films, assembly guide and 3D assets are in `public/starglass/ease/`. The opening loop uses four views in `art/hero.svg`. The six-angle assembly film advances every four seconds. The shared player reads the 11 mm plug travel from the page. It pauses offscreen. Click an animation or press Space while focused to pause or resume. Reduced motion and disabled JavaScript show the closed mount on arrival.

The joints lead to `/starglass/model/index.html`. The 16-step guide and the [fit checks](/public/starglass/bench.html) use the same four Ball17 corners. The [PLA trial STEP](/public/starglass/ease/StarGlass-PLA.step) contains 21 Jade White PLA parts, including four spring pads for the existing frame. Tool-free assembly is a design goal. Verify both hooks and spring return on the bench. The viewer adds unmeasured cup references. Keep the CAD limits visible. The plug catches in the model and the cup fit still needs a physical check. Only the archived versions link to their original 3MF files.

The seven plate layouts at `/starglass#plates` link to pages 3–6 and 9–11 of the [bench drawings](/public/starglass/ease/StarGlass-PLA.pdf). The [parts list](/public/starglass/ease/StarGlass-PLA.csv) separates the three trial pieces on plate 05 from the 21 assembly parts. Keep the sheet links, illustrated layouts and CSV in sync when revising the CAD. Material and time estimates include supports. Keep the previous P2 downloads available at their original URLs. Its [plate 04](/public/starglass/ease/StarGlass-Park.pdf#page=6) requires TPU and uses different geometry. Keep printer projects and toolpaths private until physical checks are complete.

Previous versions remain unlisted at `/starglass/screwless/index.html` (42 parts), `/starglass/folio/index.html` and `/starglass/v1.html`. Keep their matching guides, models and original download URLs. Run `npm test -- src/app/starglass/route.test.ts` to check the current page and archives.

### Design Pieces (`/design`)

Self-contained HTML pieces, each shown unchanged in a frame on its own page. A piece is a folder plus a note:

- `public/design/<slug>/index.html`: the piece, copied byte for byte. Never edit it here.
- `public/design/<slug>/thumb-light.png` and `thumb-dark.png`: written by `npm run design:check`.
- `src/content/design/<slug>.mdx`: the note.

```mdx
---
title: "Rolling Update"
date: "2026-10-05"
description: "Optional. Used for link previews only."
layout: document
---

Optional note, shown under the piece.
```

`layout` is `document` (the frame grows to fit and the page scrolls) or `screen` (the frame fills the rest of the first screen and the piece scrolls inside it).

**To add a piece:**

1. Copy the HTML file to `public/design/<slug>/index.html`.
2. Write the note.
3. Run `npm run design:check`. It writes the thumbnails, builds the site, checks every piece in Chrome at desktop and phone widths, and says when `layout` should change. It needs Google Chrome installed.
4. Commit the folder and the note together. A note without its files, or a folder without a note, fails the build.

## Deployment

This site auto-deploys to Vercel on push to the main branch via GitHub integration.
