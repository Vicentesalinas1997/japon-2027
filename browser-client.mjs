const EMAIL_SCOPE = 'https://www.googleapis.com/auth/userinfo.email'
const scriptsEndpoint = 'https://script.googleapis.com/v1/scripts/'

// Load Google Identity Services separately before enabling the connect button.
// The caller invokes connect() directly from a click so Google can open its dialog.
export function createGoogleTranslator({oauth2, clientId, deploymentId}) {
  let session
  let connecting = false

  function connected() {
    if (!session) return false
    if (session.expiresAt <= Date.now()) session = undefined
    return Boolean(session)
  }

  function connect({chooseAccount = false} = {}) {
    if (connecting) return Promise.reject(new Error('connecting'))
    connecting = true

    return new Promise((resolve, reject) => {
      let finished = false
      const timer = setTimeout(() => complete('authorization-timeout'), 120000)
      function complete(error) {
        if (finished) return
        finished = true
        clearTimeout(timer)
        connecting = false
        if (error) reject(new Error(error))
        else resolve()
      }

      try {
        const client = oauth2.initTokenClient({
          client_id: clientId,
          scope: EMAIL_SCOPE,
          include_granted_scopes: false,
          callback(response) {
            if (finished) return
            if (response.error) return complete('authorization-failed')
            if (!oauth2.hasGrantedAllScopes(response, EMAIL_SCOPE)) return complete('permission-denied')
            const seconds = Number(response.expires_in)
            if (!response.access_token || !Number.isFinite(seconds) || seconds <= 0) {
              return complete('invalid-permission')
            }
            session = {
              token: response.access_token,
              expiresAt: Date.now() + Math.max(1, seconds - 15) * 1000,
            }
            complete()
          },
          error_callback() {
            complete('authorization-closed')
          },
        })
        client.requestAccessToken({prompt: chooseAccount ? 'select_account' : ''})
      } catch {
        complete('authorization-failed')
      }
    })
  }

  async function translate(text, source, signal) {
    if (!connected()) throw new Error('renew-authorization')
    const active = session
    const url = new URL(`./${encodeURIComponent(deploymentId)}:run`, scriptsEndpoint)
    const reply = await fetch(url, {
      method: 'POST',
      headers: {'Authorization': `Bearer ${active.token}`, 'Content-Type': 'application/json'},
      credentials: 'omit',
      cache: 'no-store',
      body: JSON.stringify({function: 'translateForGuide', parameters: [text, source]}),
      signal,
    })

    if (reply.status === 401) {
      if (session === active) session = undefined
      throw new Error('renew-authorization')
    }
    if (reply.status === 429) throw new Error('quota')
    if (!reply.ok) throw new Error('google-api-error')

    const outcome = await reply.json()
    const result = outcome.response?.result
    if (outcome.error || !result) throw new Error('google-execution-error')
    if (result.error) throw new Error(result.error)
    if (typeof result.text !== 'string' || !result.text.trim()) throw new Error('unavailable')
    return result.text
  }

  return {connect, connected, translate}
}
