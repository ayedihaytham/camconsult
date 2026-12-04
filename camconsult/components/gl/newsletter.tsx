'use client'

import { useState } from 'react'

export function NewsletterForm({ placeholder, cta, success, error, inputClass }: { placeholder: string; cta: string; success: string; error?: string; inputClass?: string }) {
  const [done, setDone] = useState(false)
  const [sending, setSending] = useState(false)
  const [failed, setFailed] = useState(false)
  if (done) return <p role="status" style={{ fontWeight: 600 }}>{success}</p>
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault()
        if (sending) return
        const body = new FormData(e.currentTarget)
        body.set('kind', 'newsletter')
        setSending(true)
        setFailed(false)
        try {
          const response = await fetch('/api/contact', { method: 'POST', body })
          if (!response.ok) throw new Error(String(response.status))
          setDone(true)
        } catch {
          // Jamais de faux succès : l'inscription n'est confirmée que si elle est réellement partie.
          setFailed(true)
        } finally {
          setSending(false)
        }
      }}
    >
      <input name="email" type="email" required placeholder={placeholder} aria-label={placeholder} className={inputClass} dir="ltr" />
      <input name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', opacity: 0 }} />
      <button type="submit" className="go" disabled={sending}>{cta}</button>
      {failed && error ? <p role="alert" style={{ fontWeight: 600, marginTop: 8 }}>{error}</p> : null}
    </form>
  )
}
