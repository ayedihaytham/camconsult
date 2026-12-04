import { mailConfigured, sendSiteMail } from '@/lib/contact-mail'

export const runtime = 'nodejs'

const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/
const MAX_CV_BYTES = 5 * 1024 * 1024
const CV_PATTERN = /\.(pdf|docx?)$/i

/** Anti-abus simple en mémoire : au plus N demandes par adresse et par fenêtre (un redémarrage remet à zéro). */
const WINDOW_MS = 10 * 60_000
const LIMITS: Record<string, number> = { contact: 5, candidature: 3, newsletter: 3 }
const hits = new Map<string, number[]>()

function tooMany(ip: string, kind: string): boolean {
  const now = Date.now()
  const key = `${kind}:${ip}`
  const recent = (hits.get(key) ?? []).filter((t) => now - t < WINDOW_MS)
  if (recent.length >= (LIMITS[kind] ?? 3)) { hits.set(key, recent); return true }
  recent.push(now)
  hits.set(key, recent)
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k)
  return false
}

/** Texte d'un champ : une seule ligne ou plusieurs, jamais de caractère de contrôle, longueur bornée. */
function field(form: FormData, name: string, max: number, multiline = false): string {
  const raw = form.get(name)
  if (typeof raw !== 'string') return ''
  const cleaned = raw.replace(multiline ? /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, ' ')
  return cleaned.trim().slice(0, max)
}

function startsWith(buf: Buffer, signature: number[]): boolean {
  return signature.every((b, i) => buf[i] === b)
}

/** Le contenu d'un CV doit correspondre à son extension : PDF (%PDF), DOCX (ZIP « PK »), DOC (OLE2). */
function cvContentOk(name: string, buf: Buffer): boolean {
  if (/\.pdf$/i.test(name)) return startsWith(buf, [0x25, 0x50, 0x44, 0x46])
  if (/\.docx$/i.test(name)) return startsWith(buf, [0x50, 0x4b, 0x03, 0x04])
  return startsWith(buf, [0xd0, 0xcf, 0x11, 0xe0])
}

const json = (status: number, body: Record<string, unknown>, headers?: Record<string, string>) => Response.json(body, { status, headers })

export async function POST(request: Request) {
  let form: FormData
  try { form = await request.formData() } catch { return json(400, { error: 'invalid' }) }

  const kind = field(form, 'kind', 20)
  if (!['contact', 'candidature', 'newsletter'].includes(kind)) return json(400, { error: 'invalid' })
  // Champ-piège invisible : un robot le remplit, une personne jamais. Réponse de succès pour ne rien lui apprendre.
  if (field(form, 'website', 200)) return json(200, { ok: true })

  const ip = (request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'inconnue').trim()
  // La limite ne compte que les envois réels : une saisie refusée (champ manquant, mauvais fichier) ne consomme rien.
  const limited = () => tooMany(ip, kind)
  const rateLimited = () => json(429, { error: 'rate' }, { 'Retry-After': '600' })

  const email = field(form, 'email', 254)
  if (!EMAIL.test(email)) return json(400, { error: 'invalid' })

  if (!mailConfigured()) {
    console.error('[contact] SMTP_* ou CONTACT_TO non configuré : demande non envoyée')
    return json(503, { error: 'unavailable' })
  }

  try {
    if (kind === 'newsletter') {
      if (limited()) return rateLimited()
      await sendSiteMail({ subject: 'Site — nouvelle inscription à la newsletter', text: `Adresse : ${email}`, replyTo: email })
      return json(200, { ok: true })
    }

    const name = field(form, 'name', 120)
    if (!name) return json(400, { error: 'invalid' })
    const phone = field(form, 'phone', 40)

    if (kind === 'contact') {
      const message = field(form, 'message', 4000, true)
      if (!message) return json(400, { error: 'invalid' })
      const type = field(form, 'requestType', 20)
      const lines = [
        `Type de demande : ${type || 'non précisé'}`,
        `Nom : ${name}`,
        `Email : ${email}`,
        `Téléphone : ${phone || '—'}`,
        `Entreprise : ${field(form, 'company', 160) || '—'}`,
        `Activité : ${field(form, 'activity', 160) || '—'}`,
        `Créneau : ${field(form, 'slot', 40) || '—'}`,
        `Jours souhaités : ${field(form, 'days', 120) || '—'}`,
        '',
        message,
      ]
      if (limited()) return rateLimited()
      await sendSiteMail({ subject: `Site — demande de contact de ${name}`, text: lines.join('\n'), replyTo: email })
      return json(200, { ok: true })
    }

    // candidature
    const position = field(form, 'position', 160)
    const message = field(form, 'message', 2000, true)
    const cv = form.get('cv')
    if (!position || !(cv instanceof File)) return json(400, { error: 'invalid' })
    if (!CV_PATTERN.test(cv.name) || cv.size === 0 || cv.size > MAX_CV_BYTES) return json(400, { error: 'file' })
    const buffer = Buffer.from(await cv.arrayBuffer())
    if (!cvContentOk(cv.name, buffer)) return json(400, { error: 'file' })
    if (limited()) return rateLimited()
    const safeName = cv.name.replace(/[^\w.\- ]+/g, '_').slice(0, 120)
    await sendSiteMail({
      subject: `Site — candidature de ${name} (${position})`,
      text: [`Nom : ${name}`, `Email : ${email}`, `Téléphone : ${phone || '—'}`, `Poste : ${position}`, '', message].join('\n'),
      replyTo: email,
      attachments: [{ filename: safeName, content: buffer }],
    })
    return json(200, { ok: true })
  } catch (err) {
    console.error('[contact] envoi échoué', err instanceof Error ? err.message : err)
    return json(502, { error: 'send' })
  }
}
