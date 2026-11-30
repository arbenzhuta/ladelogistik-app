// Regelbasierte Kontrolle des Auftragsjournals. Liefert pro Auftrag die
// gefundenen Probleme (Feld -> Text), damit die Zellen markiert werden können.
import { istGueltigesDatum } from '../components/TableCells.jsx'

const MENGEN = [
  ['kanaele', 'statusKA', 'Kanäle'],
  ['formstuecke', 'statusFST', 'Formstücke'],
  ['rund', 'statusR', 'Rund'],
  ['armaturen', 'statusArmaturen', 'Armaturen'],
]

export function pruefeJournal(auftraege) {
  const nrZaehler = new Map()
  for (const a of auftraege) {
    const nr = String(a.auftrnr || '').trim()
    if (nr) nrZaehler.set(nr, (nrZaehler.get(nr) || 0) + 1)
  }

  const befunde = {}
  for (const a of auftraege) {
    const p = {}
    const add = (feld, text) => { p[feld] = p[feld] ? `${p[feld]}; ${text}` : text }

    if (!a.datum) add('datum', 'Kein Datum')
    else if (!istGueltigesDatum(a.datum)) add('datum', 'Ungültiges Datum')
    if (a.liefertermin && !istGueltigesDatum(a.liefertermin)) add('liefertermin', 'Ungültiges Datum')
    if (a.prodTermin && !istGueltigesDatum(a.prodTermin)) add('prodTermin', 'Ungültiges Datum')

    const nr = String(a.auftrnr || '').trim()
    if (!nr) add('auftrnr', 'Keine Auftr.-Nr.')
    else if (nrZaehler.get(nr) > 1) add('auftrnr', 'Auftr.-Nr. doppelt')

    if (!String(a.kunde || '').trim()) add('kunde', 'Kein Kunde')
    if (!String(a.objekt || '').trim()) add('objekt', 'Kein Objekt / keine Adresse')
    if (!a.lieferart && !a.aufAbruf) add('lieferart', 'Keine Lieferart')
    if (!a.liefertermin && !a.aufAbruf) add('liefertermin', 'Kein Liefertermin')

    if (a.keineProduktion && a.prodTermin) add('prodTermin', 'Prod.-Termin gesetzt, aber „Keine Prod.“ angehakt')
    if (!a.keineProduktion && a.prodTermin && a.liefertermin && a.prodTermin > a.liefertermin)
      add('prodTermin', 'Prod.-Termin liegt nach dem Liefertermin')
    if (a.datum && a.liefertermin && a.liefertermin < a.datum)
      add('liefertermin', 'Liefertermin liegt vor dem Erfassungsdatum')

    for (const [feld, status, name] of MENGEN) {
      const v = String(a[feld] ?? '').trim()
      if (v && (!Number.isFinite(Number(v)) || Number(v) < 0)) add(feld, `${name}: ungültige Menge`)
      if (a[status] && !v) add(feld, `${name}: Status erledigt, aber keine Menge`)
    }

    if (Object.keys(p).length) befunde[a.id] = p
  }
  return befunde
}

export function befundTexte(p) {
  return p ? Object.values(p).flatMap((t) => t.split('; ')) : []
}
