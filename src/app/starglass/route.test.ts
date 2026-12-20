import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { getRedirectUrl, unstable_getResponseFromNextConfig } from 'next/experimental/testing/server'
import nextConfig from '../../../next.config'
import { GET } from './route'

const root = '/starglass'
const origin = 'https://www.waynewen.com'
const folio = root + '/folio'
const study = root + '/screwless'
const park = root + '/ease'
const drawings = park + '/StarGlass-PLA.pdf'
const inventory = park + '/StarGlass-PLA.csv'
const sharedIcons = new Set(['/wawen_logo.png', '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'])
const asset = (path: string) => readFileSync(join(process.cwd(), 'public', path))
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const privateText = /\p{Script=Han}|\/Users\/|\/private\/tmp\//u

describe('StarGlass portfolio', () => {
  it.each(['', '/model/index.html?view=loaded', '/screwless/Folio-Screwless-H2C.3mf', '/folio/index.html'])(
    'permanently redirects /cybertruck%s to the same resource under StarGlass',
    async suffix => {
      const response = await unstable_getResponseFromNextConfig({ url: origin + '/cybertruck' + suffix, nextConfig })
      expect(response.status).toBe(308)
      expect(getRedirectUrl(response)).toBe(origin + root + suffix)
    },
  )

  it('uses the StarGlass name and URL for the current mount and share preview', async () => {
    const doc = parse(await (await GET()).text())
    expect(doc.querySelector('h1')?.textContent).toBe('StarGlass')
    expect(doc.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(origin + root)
    expect(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(origin + root)
    expect(doc.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(doc.title)
    expect(doc.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(origin + park + '/roof.jpg')
  })

  it('shows the self-contained mount with automatic views and matching downloads', async () => {
    const doc = parse(await (await GET()).text())
    const intro = doc.querySelector('.hero')!.textContent!
    expect(intro).toContain('self-contained')
    expect(intro).toContain('One material. No screws. No tools.')
    expect(intro).toContain('Assembly goal')
    expect(intro).toContain('removable battery')
    expect(intro).toContain('5 m')
    expect(Array.from(doc.querySelectorAll('main > section'), node => node.id))
      .toEqual(['cabin', 'motion', 'assembly', 'parts', 'plates', 'files'])
    expect(doc.querySelector('select, .dial')).toBeNull()
    expect(doc.querySelector('#motion .detail')?.getAttribute('data-plug-travel')).toBe('11 mm')
    expect(Array.from(doc.querySelectorAll('video[muted][loop][playsinline]'), node => node.getAttribute('src')))
      .toEqual(['cabin', 'motion', 'angles'].map(name => park + '/' + name + '.mp4'))
    expect(doc.querySelector('nav .external')?.getAttribute('href')).toBe(root + '/model/index.html')
    expect(Array.from(doc.querySelectorAll('#parts .joints a'), a => a.getAttribute('href')))
      .toEqual(['cup', 'frame', 'hinge', 'latch', 'plug', 'release'].map(id => root + '/model/index.html#' + id))
    expect(doc.querySelector('#files')?.textContent).toContain('CAD only')
    expect(Array.from(doc.querySelectorAll('a[download]'), link => link.getAttribute('href')))
      .toEqual([drawings, inventory, park + '/StarGlass-PLA.step'])
    expect(doc.querySelector('#parts')?.textContent).toContain('Ball17')
    const guide = parse(asset(park + '/assembly.html').toString())
    const bench = parse(asset(root + '/bench.html').toString())
    expect(guide.querySelector('#frame')?.textContent).toContain('both hooks')
    expect(bench.querySelector('#pads')?.textContent).toContain('one hook')
    expect(doc.querySelector('#spring-pads')?.textContent).toContain('0.98 g')
    expect(doc.querySelector('#spring-pads')?.textContent).toContain('14 min')
    expect(doc.querySelector('#files .previous a')?.getAttribute('href')).toBe(park + '/StarGlass-Park.pdf#page=6')
    expect(guide.querySelector('#cup')?.textContent).toContain('B08MQ4MG9D')
    expect(guide.querySelector('#corners')?.textContent).toContain('ball')
    expect(bench.querySelector('#cup')?.textContent).toContain('17 mm')
    for (const page of [doc, guide, bench]) {
      expect(page.body.textContent).not.toMatch(/CONBOLA|cup axle|axle ends|four plates/i)
      expect(page.querySelector('a[href$=".3mf"]')).toBeNull()
    }
    const step = asset(park + '/StarGlass-PLA.step').toString()
    expect(step.match(/MANIFOLD_SOLID_BREP\(/g)).toHaveLength(21)
    expect(step).not.toMatch(privateText)
  })

  it('matches the seven plate illustrations to their drawing sheets and parts list', async () => {
    const doc = parse(await (await GET()).text())
    const groups = Array.from(doc.querySelectorAll('#plates .batch'))
    expect(groups.map(group => group.querySelectorAll('a').length)).toEqual([3, 1, 3])
    const links = Array.from(doc.querySelectorAll('#plates a'))
    const rows = asset(inventory).toString().trim().split(/\r?\n/).slice(1)
    expect(rows).toHaveLength(24)
    const pdf = asset(drawings).toString('latin1')
    expect(pdf.startsWith('%PDF-')).toBe(true)
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(23)
    expect(pdf).not.toMatch(/\/URI\b|\/EmbeddedFile\b|\/JavaScript\b/)
    expect(rows.join('\n')).not.toMatch(privateText)
    const sheets = [3, 4, 5, 6, 9, 10, 11]
    const counts = [1, 1, 7, 4, 3, 4, 4]
    for (const [index, link] of links.entries()) {
      const number = String(index + 1).padStart(2, '0')
      const role = number === '05' ? 'trial' : 'assembly'
      expect(link.getAttribute('href')).toBe(drawings + '#page=' + sheets[index])
      expect(link.querySelector('img')?.getAttribute('src')).toBe(park + '/art/plate-' + number + '.svg')
      const parts = rows.filter(row => row.startsWith(number + ',' + role + ','))
      expect(parts).toHaveLength(counts[index])
      for (const part of parts) expect(part.split(',')[4]).toBe('Bambu PLA Basic Jade White')
      expect(link.querySelector('small')?.textContent).toMatch(/^PLA · /)
      if (number === '04') expect(parts.map(row => row.split(',')[3]).sort())
        .toEqual(['Pad_LA', 'Pad_LB', 'Pad_RA', 'Pad_RB'])
    }
  })

  it('loads the same 21 custom components in the closed and parked assemblies', () => {
    const model = park + '/model/'
    const { models, sizes } = JSON.parse(asset(model + 'geometry.json').toString())
    const pieces = (pose: string) => models[pose].filter((p: { ref: boolean }) => !p.ref)
      .map((p: { name: string }) => p.name).sort()
    expect(new Set(pieces('scene')).size).toBe(21)
    expect(pieces('parked')).toEqual(pieces('scene'))
    expect(pieces('scene').filter((n: string) => n.startsWith('Saddle_')))
      .toEqual(['Saddle_LA', 'Saddle_LB', 'Saddle_RA', 'Saddle_RB'])
    for (const state of ['scene', 'parked']) {
      expect(models[state].filter((part: { group: string }) => part.group === 'cup'))
        .toEqual([expect.objectContaining({ name: 'Cups_Metal', ref: true })])
    }
    expect(models.detail).toContainEqual(expect.objectContaining({ name: 'Cup_Ball', ref: true }))
    const length = sizes.reduce((sum: number, [v, t]: number[]) => sum + v * 24 + t * 12, 0)
    expect(gunzipSync(asset(model + 'geometry.bin.gz')).length).toBe(length)
  })

  it('archives the previous screwless design, four fit studies and the complete assembly', async () => {
    const response = await GET()
    expect(response.headers.get('content-type')).toContain('text/html')
    const doc = parse(asset(study + '/index.html').toString())
    expect(Array.from(doc.querySelectorAll('main > section'), (section) => section.id)).toEqual([
      'cabin',
      'motion',
      'parts',
      'files',
    ])
    const downloads = Array.from(doc.querySelectorAll('a[download]'), link => link.getAttribute('href'))
    const files = ['Cup-fit', 'Frame-fit', 'Hinge-fit', 'Latch-fit', 'Folio-Screwless-H2C']
    expect(downloads).toEqual([...files.map(name => study + '/' + name + '.3mf'), study + '/Folio-Screwless.step'])
    expect(Array.from(doc.querySelectorAll('a[download^="StarGlass"]'), link => link.getAttribute('download')))
      .toEqual(['StarGlass-H2C.3mf', 'StarGlass.step'])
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
      .toEqual(['cup', 'frame', 'hinge', 'latch', 'plug', 'release'].map(id => study + '/model/index.html#' + id))
    for (const el of doc.querySelectorAll('img:not(header img), video')) {
      expect(el.getAttribute('src')?.startsWith(study + '/')).toBe(true)
    }
    expect(doc.querySelector('.dial')).toBeNull()
    expect(doc.querySelectorAll('video[muted][loop][playsinline]')).toHaveLength(2)
    expect(doc.querySelector('nav .external')?.getAttribute('href')).toBe(study + '/model/index.html')
    expect(doc.querySelector('#files')?.textContent).toContain('Hold printing')
  })

  it('provides a closed mount and four matching SVG layers for the assembly loop', async () => {
    const doc = parse(await (await GET()).text())
    const assembly = doc.querySelector('button.assembly[disabled]')
    const src = park + '/art/hero.svg'
    expect(assembly?.querySelector('.portrait')?.getAttribute('src')).toBe(src)
    const svg = new DOMParser().parseFromString(asset(src).toString(), 'image/svg+xml')
    expect(svg.querySelector('title')?.textContent).toContain('StarGlass')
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
      asset(root + '/model/index.html').toString(),
      asset(park + '/assembly.html').toString(),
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
        '/ease/assembly.html',
        '/screwless/index.html',
        '/screwless/model/index.html',
        '/screwless/bench.html',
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
        expect(doc.title).toContain(path.startsWith(folio + '/') ? 'Folio II' : 'StarGlass')
        expect(doc.querySelector('a[href*="v1.html"]')).toBeNull()
        expect(doc.body.textContent).not.toMatch(/R06|Horizon II/)
      }
      expect(doc.documentElement.lang).toBe('en')
      expect(doc.querySelector(`link[rel=stylesheet][href="${root}/fonts.css"]`)).not.toBeNull()
      expect(doc.querySelector('link[rel=icon][href="/favicon.svg"]')).not.toBeNull()
      expect(doc.querySelector('meta[name=robots]')?.getAttribute('content')).toContain('noindex')
      expect(doc.documentElement.outerHTML).not.toMatch(privateText)
      for (const el of doc.querySelectorAll('[src], [poster], [href]')) {
        if (el.matches('link[rel=canonical]')) continue
        for (const key of ['src', 'poster', 'href']) {
          const ref = el.getAttribute(key)
          if (!ref || (ref === '/' && el.matches('a'))) continue
          const url = new URL(ref, origin + path)
          expect(url.origin).toBe(origin)
          if (el.matches('a') && !(path === root && [drawings, inventory, park + '/StarGlass-Park.pdf'].includes(url.pathname))) {
            expect(ref).not.toMatch(/\.(pdf|svg|zip|csv|md)\b/i)
          }
          const page = pages.get(url.pathname)
          if (page) {
            if (url.hash) expect(page.getElementById(url.hash.slice(1)), ref).not.toBeNull()
          } else {
            if (!sharedIcons.has(url.pathname)) expect(url.pathname.startsWith(root + '/'), ref).toBe(true)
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
      for (const a of page.querySelectorAll(`a[href^="${root}"]`)) {
        expect(a.getAttribute('href')?.startsWith(folio + '/'), file).toBe(true)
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
