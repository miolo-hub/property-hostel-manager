import { escapeHtml as escape } from './properties.mjs'

export function renderAccountForm({ signup, username = '', message = '', signedOut = false }) {
  const title = signup ? 'Create an account' : 'Sign in'
  const path = signup ? '/sign-up' : '/sign-in'
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>${title} · Property &amp; Hostel Manager</title>
    <link rel="stylesheet" href="/app.css"></head><body>
    <main class="auth-page">
      <p class="auth-brand">Property &amp; Hostel Manager</p>
      <section class="empty auth-card">
        <h1>${title}</h1>
        ${signup ? '<p>Your account starts with a private workspace for your hostels, tenants and payments.</p>' : ''}
        ${signedOut ? '<p role="status">Signed out.</p>' : ''}
        ${message ? '<p role="alert">' + escape(message) + '</p>' : ''}
        <form method="post" action="${path}">
          <label>Username <input name="username" required autocomplete="username" autocapitalize="none" spellcheck="false"
            maxlength="${signup ? 40 : 80}" value="${escape(username)}"></label>
          <label>Password <input name="password" type="password" required maxlength="128" autocomplete="${signup ? 'new-password' : 'current-password'}"
            ${signup ? 'minlength="12" aria-describedby="password-length"' : ''}></label>
          ${signup ? '<small id="password-length">Use at least 12 characters.</small>' : ''}
          <button class="primary">${title}</button>
        </form>
        <p class="auth-switch">${signup ? 'Already have an account? <a href="/sign-in">Sign in</a>' : 'New here? <a href="/sign-up">Create an account</a>'}</p>
      </section>
    </main></body></html>`
}

export function renderAccountControls(session) {
  if (!session) return ''
  return `<section class="empty account-controls"><h2>Account</h2><p>Signed in as ${escape(session.username)}</p>
    <form method="post" action="/sign-out"><button class="secondary">Sign out</button></form></section>`
}
