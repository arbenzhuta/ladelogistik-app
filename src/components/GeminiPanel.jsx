import { useState } from 'react'
import { frageGemini, auftraegeFuerPrompt, GEMINI_MODELL_STANDARD } from '../utils/gemini.js'
import { befundTexte } from '../utils/journalCheck.js'
import { heuteISO } from './TableCells.jsx'

const SYSTEM = `Du bist der Assistent im Auftragsjournal eines Schweizer Lüftungs-/Kanalbau-Betriebs.
Antworte immer kurz, auf Deutsch (Schweizer Schreibweise, kein ß) und nenne Aufträge mit ihrer Auftr.-Nr.
Felder: datum = Erfassungsdatum, liefertermin + zeit, prodTermin = Produktionstermin, visum = Kürzel,
auftrnr = Auftragsnummer, kunde, objekt = Objekt/Adresse, lieferart, aufAbruf, keineProduktion,
kanaele/formstuecke/rund/armaturen = Mengen, status* = erledigt, erledigt = Auftrag erledigt.
Datumswerte sind im Format JJJJ-MM-TT; gib sie als TT.MM.JJJJ aus.`

export default function GeminiPanel({ auftraege, befunde }) {
  const [offen, setOffen] = useState(false)
  const [key, setKey] = useState(() => localStorage.getItem('geminiKey') || '')
  const [modell, setModell] = useState(() => localStorage.getItem('geminiModell') || GEMINI_MODELL_STANDARD)
  const [keyDraft, setKeyDraft] = useState('')
  const [einstellungen, setEinstellungen] = useState(false)
  const [verlauf, setVerlauf] = useState([])
  const [frage, setFrage] = useState('')
  const [laden, setLaden] = useState(false)
  const [fehler, setFehler] = useState('')

  const speichereKey = () => {
    const k = keyDraft.trim()
    if (!k) return
    localStorage.setItem('geminiKey', k)
    localStorage.setItem('geminiModell', modell.trim() || GEMINI_MODELL_STANDARD)
    setKey(k)
    setKeyDraft('')
    setEinstellungen(false)
  }

  const kontext = () => {
    const regel = auftraege
      .filter((a) => befunde[a.id])
      .map((a) => `- ${a.auftrnr || '(ohne Nr.)'}: ${befundTexte(befunde[a.id]).join(', ')}`)
      .join('\n')
    return `Heute ist ${heuteISO()}.\nAuftragsjournal (JSON):\n${JSON.stringify(auftraegeFuerPrompt(auftraege))}\n\nAutomatische Prüfung hat gefunden:\n${regel || '(keine Probleme)'}`
  }

  const senden = async (text) => {
    if (!text.trim() || laden) return
    const neu = [...verlauf, { rolle: 'user', text: text.trim() }]
    setVerlauf(neu)
    setFrage('')
    setFehler('')
    setLaden(true)
    try {
      // Aktuelle Journal-Daten werden bei jeder Frage mitgeschickt.
      const mitKontext = [{ rolle: 'user', text: kontext() }, { rolle: 'model', text: 'Verstanden.' }, ...neu]
      const antwort = await frageGemini({ key, modell, system: SYSTEM, verlauf: mitKontext })
      setVerlauf([...neu, { rolle: 'model', text: antwort }])
    } catch (e) {
      setFehler(e.message)
    } finally {
      setLaden(false)
    }
  }

  const pruefen = () =>
    senden('Prüfe das Auftragsjournal: Welche Aufträge haben Fehler, Widersprüche oder fehlende Angaben (Datum, Termine, Kunde, Objekt, Lieferart, Mengen/Status, doppelte Nummern)? Liste pro Auftrag kurz, was zu korrigieren ist. Wenn alles stimmt, sag das.')

  return (
    <div className="gm-panel">
      <div className="gm-head" onClick={() => setOffen(!offen)}>
        <span>✨ Gemini-Assistent</span>
        <span className="gm-caret">{offen ? '▴' : '▾'}</span>
      </div>
      {offen && (
        <div className="gm-body">
          {!key || einstellungen ? (
            <div className="gm-setup">
              <p>
                Für Gemini wird ein kostenloser API-Schlüssel benötigt:{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a>{' '}
                → „Create API key“. Der Schlüssel wird nur in diesem Browser gespeichert.
              </p>
              <div className="gm-row">
                <input type="password" placeholder="Gemini API-Schlüssel einfügen" value={keyDraft} onChange={(e) => setKeyDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && speichereKey()} />
                <input className="gm-modell" title="Gemini-Modell" value={modell} onChange={(e) => setModell(e.target.value)} />
                <button className="btn btn-primary btn-small" onClick={speichereKey}>Speichern</button>
                {key && <button className="btn btn-secondary btn-small" onClick={() => setEinstellungen(false)}>Abbrechen</button>}
              </div>
              {key && (
                <button className="at-link" onClick={() => { localStorage.removeItem('geminiKey'); setKey(''); setEinstellungen(false) }}>Schlüssel löschen</button>
              )}
            </div>
          ) : (
            <>
              <div className="gm-row">
                <button className="btn btn-primary btn-small" onClick={pruefen} disabled={laden}>Journal mit Gemini prüfen</button>
                {verlauf.length > 0 && <button className="btn btn-secondary btn-small" onClick={() => { setVerlauf([]); setFehler('') }}>Chat leeren</button>}
                <button className="at-link" style={{ marginLeft: 'auto' }} onClick={() => setEinstellungen(true)}>Einstellungen</button>
              </div>
              <div className="gm-chat">
                {verlauf.length === 0 && <p className="gm-hint">Fragen Sie z. B.: „Welche Aufträge werden diese Woche geliefert?“ oder „Was ist bei ASKO noch offen?“</p>}
                {verlauf.map((m, i) => (
                  <div key={i} className={`gm-msg ${m.rolle === 'user' ? 'gm-user' : 'gm-model'}`}>{m.text}</div>
                ))}
                {laden && <div className="gm-msg gm-model gm-laden">Gemini denkt nach …</div>}
                {fehler && <div className="gm-fehler">⚠ {fehler}</div>}
              </div>
              <div className="gm-row">
                <input placeholder="Frage zum Auftragsjournal …" value={frage} onChange={(e) => setFrage(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && senden(frage)} disabled={laden} />
                <button className="btn btn-primary btn-small" onClick={() => senden(frage)} disabled={laden || !frage.trim()}>Senden</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
