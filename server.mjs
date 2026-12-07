import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const css = readFileSync(new URL('./app.css', import.meta.url))
const sections = [
  ['/', 'Home', 'Portfolio overview'],
  ['/properties', 'Properties', 'Buildings, godowns and paying guest hostels will appear here.'],
  ['/people', 'People', 'Tenant and guest records will appear here.'],
  ['/money', 'Money', 'Payments received and expenses paid will appear here.'],
  ['/reports', 'Reports', 'Monthly summaries will appear here.'],
]

function render(page) {
  const [path, label, description] = page
  const nav = sections.map(([href, name]) =>
    '<a href="' + href + '"' + (href === path ? ' aria-current="page"' : '') + '>' + name + '</a>'
  ).join('')
  const home = `<section class="overview" aria-label="Portfolio summary">
    <article><h2>Collected this month</h2><strong>₹0</strong></article>
    <article><h2>Still to collect</h2><strong>₹0</strong></article>
    <article><h2>Expenses this month</h2><strong>₹0</strong></article>
    <article><h2>Occupied / vacant units</h2><strong>0 / 0</strong></article>
  </section>
  <section class="empty"><h2>Add your first property</h2><p>Start with a rental building, godown or PG hostel.</p>
  <a class="primary" href="/properties">Go to Properties</a></section>
  <section class="activity"><h2>Recent activity</h2><p>Payments, expenses and check-ins will appear here.</p></section>`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${label} · Property &amp; Hostel Manager</title><link rel="stylesheet" href="/app.css"></head>
  <body><a class="skip" href="#main">Skip to content</a>
  <header><a href="/" class="brand">Property &amp; Hostel Manager</a></header>
  <main id="main"><h1>${path === '/' ? description : label}</h1>
    ${path === '/' ? home : '<section class="empty"><p>' + description + '</p></section>'}
  </main><nav aria-label="Main navigation">${nav}</nav></body></html>`
}

export function createApp() {
  return createServer((request, response) => {
    const method = request.method
    if (method !== 'GET' && method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end()
      return
    }
    const path = request.url.split('?')[0]
    const page = sections.find(([href]) => href === path)
    const stylesheet = path === '/app.css'
    const status = page || stylesheet ? 200 : 404
    const type = stylesheet ? 'text/css' : page ? 'text/html' : 'text/plain'
    response.writeHead(status, {
      'Content-Type': type + '; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
    }).end(method === 'HEAD' ? undefined : stylesheet ? css : page ? render(page) : 'Page not found')
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 3000)
  createApp().listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port))
}
