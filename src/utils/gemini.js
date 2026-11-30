// Direkter Aufruf der Google-Gemini-API aus dem Browser. Der API-Schlüssel
// wird nur lokal (localStorage) gespeichert.
export const GEMINI_MODELL_STANDARD = 'gemini-flash-latest'

export async function frageGemini({ key, modell, system, verlauf }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modell || GEMINI_MODELL_STANDARD)}:generateContent`
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents: verlauf.map((m) => ({ role: m.rolle, parts: [{ text: m.text }] })),
    }),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data?.error?.message || `Gemini-Fehler (HTTP ${res.status})`)
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim()
  if (!text) throw new Error('Gemini hat keine Antwort geliefert.')
  return text
}

// Aufträge kompakt (ohne leere Felder) für den Prompt aufbereiten.
export function auftraegeFuerPrompt(auftraege) {
  return auftraege.map((a) => {
    const o = {}
    for (const [k, v] of Object.entries(a)) {
      if (v === '' || v === false || v == null) continue
      o[k] = v
    }
    return o
  })
}
