import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { GET } from './route'

const root = '/cybertruck'
const sharedIcons = new Set(['/wawen_logo.png', '/favicon.ico', '/favicon.svg', '/apple-touch-icon.png'])
const asset = (path: string) => readFileSync(join(process.cwd(), 'public', path))
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html')
const privateText = /\p{Script=Han}|\/Users\/|\/private\/tmp\//u

describe('Cybertruck portfolio', () => {
  it('serves a standalone page with two loops and a single model download', async () => {
    const response = await GET()
    expect(response.headers.get('content-type')).toContain('text/html')
    const doc = parse(await response.text())
    expect(Array.from(doc.querySelectorAll('main > section'), (section) => section.id)).toEqual([
      'cabin',
      'motion',
      'parts',
      'files',
    ])
    expect(doc.querySelectorAll('a[download]')).toHaveLength(1)
    expect(doc.querySelector('a[download]')?.getAttribute('href')).toMatch(/\.3mf$/)
    expect(doc.querySelectorAll('.plate')).toHaveLength(6)
    expect(doc.querySelectorAll('.dial input[value="1.5"]')).toHaveLength(2)
  })

  it('uses the blog avatar alone in the portfolio and bench headers', async () => {
    for (const html of [await (await GET()).text(), asset(root + '/bench.html').toString()]) {
      const header = parse(html).querySelector('header')!
      expect(header.querySelector('a[href="/"] img')?.getAttribute('src')).toBe('/wawen_logo.png')
      expect(header.textContent).not.toContain('Wayne Wen')
    }
  })

  it('keeps the English pages unlisted and resolves all local links and anchors', async () => {
    const pages = new Map([
      [root, parse(await (await GET()).text())],
      [root + '/bench.html', parse(asset(root + '/bench.html').toString())],
      [root + '/model/index.html', parse(asset(root + '/model/index.html').toString())],
    ])
    for (const [path, doc] of pages) {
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

  it('includes the viewer modules and both compressed models', () => {
    for (const name of ['orbit.js', 'text.js', 'three.min.js', 'geometry.json.gz', 'reference.json.gz']) {
      const file = asset(root + '/model/' + name)
      const text = name.endsWith('.gz') ? gunzipSync(file).toString() : file.toString()
      expect(text.length).toBeGreaterThan(0)
      expect(text, name).not.toMatch(privateText)
    }
  })
})
