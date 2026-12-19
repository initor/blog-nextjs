import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { GET } from './route'

const root = '/cybertruck'
const folio = root + '/folio'
const study = root + '/screwless'
const sharedIcons = new Set(['/wawen_logo.png', '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'])
const asset = (path: string) => readFileSync(join(process.cwd(), 'public', path))
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const privateText = /\p{Script=Han}|\/Users\/|\/private\/tmp\//u

describe('Cybertruck portfolio', () => {
  it('shows the screwless design, four fit studies and the complete assembly', async () => {
    const response = await GET()
    expect(response.headers.get('content-type')).toContain('text/html')
    const doc = parse(await response.text())
    expect(Array.from(doc.querySelectorAll('main > section'), (section) => section.id)).toEqual([
      'cabin',
      'motion',
      'parts',
      'files',
    ])
    const downloads = Array.from(doc.querySelectorAll('a[download]'), link => link.getAttribute('href'))
    const files = ['Cup-fit', 'Frame-fit', 'Hinge-fit', 'Latch-fit', 'Folio-Screwless-H2C']
    expect(downloads).toEqual([...files.map(name => study + '/' + name + '.3mf'), study + '/Folio-Screwless.step'])
    for (const name of files) {
      const data = asset(study + '/' + name + '.3mf')
      expect(data.subarray(0, 4).toString('hex')).toBe('504b0304')
      expect(data.includes(Buffer.from('3D/3dmodel.model'))).toBe(true)
      expect(data.includes(Buffer.from('.gcode'))).toBe(false)
    }
    const step = asset(study + '/Folio-Screwless.step').toString()
    expect(step.match(/MANIFOLD_SOLID_BREP\(/g)).toHaveLength(42)
    expect(step).not.toMatch(privateText)
    expect(Array.from(doc.querySelectorAll('#parts .joints a'), a => a.getAttribute('href')))
      .toEqual(['cup', 'frame', 'hinge', 'latch', 'plug', 'release'].map(id => root + '/model/index.html#' + id))
    for (const el of doc.querySelectorAll('img:not(header img), video')) {
      expect(el.getAttribute('src')).toMatch(/^\/cybertruck\/screwless\//)
    }
    expect(doc.querySelector('.dial')).toBeNull()
    expect(doc.querySelectorAll('video[muted][loop][playsinline]')).toHaveLength(2)
    expect(doc.querySelector('nav .external')?.getAttribute('href')).toBe(root + '/model/index.html')
    expect(doc.querySelector('#files')?.textContent).toContain('Hold printing')
  })

  it('provides a closed mount and four matching SVG layers for the assembly loop', async () => {
    const doc = parse(await (await GET()).text())
    const assembly = doc.querySelector('button.assembly[disabled]')
    const src = study + '/art/hero.svg'
    expect(assembly?.querySelector('.portrait')?.getAttribute('src')).toBe(src)
    const svg = new DOMParser().parseFromString(asset(src).toString(), 'image/svg+xml')
    const views = Array.from(svg.querySelectorAll('view'), view => view.id)
    expect(views).toEqual(['base', 'cable', 'battery', 'shell'])
    expect(Array.from(assembly!.querySelectorAll('img[alt=""]'), layer => layer.getAttribute('src')))
      .toEqual(views.map(id => src + '#' + id))
    expect(svg.querySelector('script')).toBeNull()
  })

  it('uses the blog avatar alone in the portfolio and guide headers', async () => {
    for (const html of [
      await (await GET()).text(),
      asset(root + '/bench.html').toString(),
      asset(study + '/hands.html').toString(),
      asset(study + '/assembly.html').toString(),
      asset(study + '/plates.html').toString(),
      asset(folio + '/hands.html').toString(),
      asset(folio + '/assembly.html').toString(),
      asset(folio + '/plates.html').toString(),
    ]) {
      const header = parse(html).querySelector('header')!
      expect(header.querySelector('a[href="/"] img')?.getAttribute('src')).toBe('/wawen_logo.png')
      expect(header.textContent).not.toContain('Wayne Wen')
    }
  })

  it('keeps the English pages unlisted and resolves all local links and anchors', async () => {
    const pages = new Map([
      [root, parse(await (await GET()).text())],
      ...[
        '/bench.html',
        '/model/index.html',
        '/screwless/hands.html',
        '/screwless/assembly.html',
        '/screwless/plates.html',
        '/folio/index.html',
        '/folio/model/index.html',
        '/folio/bench.html',
        '/folio/hands.html',
        '/folio/assembly.html',
        '/folio/plates.html',
        '/v1.html',
        '/bench-v1.html',
        '/model/v1.html',
      ].map((slug) => [root + slug, parse(asset(root + slug).toString())] as const),
    ])
    for (const [path, doc] of pages) {
      if (!path.endsWith('v1.html')) {
        expect(doc.title).toContain('Folio II')
        expect(doc.querySelector('a[href*="v1.html"]')).toBeNull()
        expect(doc.body.textContent).not.toMatch(/R06|Horizon II/)
      }
      expect(doc.documentElement.lang).toBe('en')
      expect(doc.querySelector('link[rel=stylesheet][href="/cybertruck/fonts.css"]')).not.toBeNull()
      expect(doc.querySelector('link[rel=icon][href="/favicon.svg"]')).not.toBeNull()
      expect(doc.querySelector('meta[name=robots]')?.getAttribute('content')).toContain('noindex')
      expect(doc.documentElement.outerHTML).not.toMatch(privateText)
      for (const el of doc.querySelectorAll('[src], [poster], [href]')) {
        if (el.matches('link[rel=canonical]')) continue
        for (const key of ['src', 'poster', 'href']) {
          const ref = el.getAttribute(key)
          if (!ref || (ref === '/' && el.matches('a'))) continue
          const url = new URL(ref, 'https://www.waynewen.com' + path)
          expect(url.origin).toBe('https://www.waynewen.com')
          if (el.matches('a')) expect(ref).not.toMatch(/\.(pdf|svg|zip|csv|md)\b/i)
          const page = pages.get(url.pathname)
          if (page) {
            if (url.hash) expect(page.getElementById(url.hash.slice(1)), ref).not.toBeNull()
          } else {
            if (!sharedIcons.has(url.pathname)) expect(url.pathname).toMatch(/^\/cybertruck\//)
            const bytes = asset(url.pathname)
            expect(bytes.length).toBeGreaterThan(0)
            if (/\.(js|svg)$/.test(url.pathname)) expect(bytes.toString(), ref).not.toMatch(privateText)
          }
        }
      }
    }
  })

  it('ships all self-hosted fonts used by the standalone pages', () => {
    const css = asset(root + '/fonts.css').toString()
    const urls = Array.from(css.matchAll(/url\("([^"]+)"\)/g), (match) => match[1])
    expect(urls.length).toBeGreaterThan(0)
    for (const url of urls) {
      expect(asset(root + '/' + url).subarray(0, 4).toString()).toMatch(/^wOF[F2]$/)
    }
  })

  it('keeps the earlier Folio II drawings and downloads with their own guides and viewer', () => {
    const overview = parse(asset(folio + '/index.html').toString())
    expect(overview.querySelectorAll('.plate')).toHaveLength(6)
    expect(Array.from(overview.querySelectorAll('a[download]'), a => a.getAttribute('href')))
      .toEqual([folio + '/folio-ii.3mf', folio + '/folio-latch.3mf'])
    for (const file of ['index', 'assembly', 'hands', 'plates', 'bench', 'model/index']) {
      const page = parse(asset(folio + '/' + file + '.html').toString())
      for (const a of page.querySelectorAll('a[href^="/cybertruck"]')) {
        expect(a.getAttribute('href'), file).toMatch(/^\/cybertruck\/folio\//)
      }
    }
  })

  it.each([study, folio])('can load four poses from one mesh file in %s', (folder) => {
    const base = folder + '/model/'
    const manifest = asset(base + 'geometry.json').toString()
    expect(manifest).not.toMatch(privateText)
    const { poses, sizes, joints } = JSON.parse(manifest)
    expect(Object.keys(poses).sort()).toEqual(['empty', 'loaded', 'park', 'release'])
    if (folder === study) {
      expect(Object.keys(joints).sort()).toEqual(['cup', 'frame', 'hinge', 'latch', 'plug'])
      for (const pose of Object.keys(poses)) {
        const custom = poses[pose].filter((part: { ref: boolean }) => !part.ref)
        expect(custom).toHaveLength(42)
        expect(custom.filter((part: { mat: string }) => part.mat === 'rubber')).toHaveLength(6)
      }
    }
    // Each vertex carries a position and normal, each triangle three 32-bit indices.
    const bytes = sizes.reduce((sum: number, [vertices, triangles]: number[]) =>
      sum + vertices * 24 + triangles * 12, 0)
    expect(gunzipSync(asset(base + 'geometry.bin.gz')).length).toBe(bytes)
    expect(asset(base + 'three.min.js').length).toBeGreaterThan(0)
  })

  it('includes the archived viewer modules and both compressed models', () => {
    for (const name of ['orbit.js', 'text.js', 'three.min.js', 'geometry.json.gz', 'reference.json.gz']) {
      const file = asset(root + '/model/' + name)
      const text = name.endsWith('.gz') ? gunzipSync(file).toString() : file.toString()
      expect(text.length).toBeGreaterThan(0)
      expect(text, name).not.toMatch(privateText)
    }
  })
})
