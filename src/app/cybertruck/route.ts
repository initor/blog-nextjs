import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

export const dynamic = 'force-static'

// Serve the portfolio as a complete document, outside the blog layout.
export async function GET() {
  const html = await readFile(join(process.cwd(), 'src/app/cybertruck/portfolio.html'), 'utf8')
  return new Response(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
