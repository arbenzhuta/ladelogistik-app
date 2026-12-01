import { useMemo, useState } from 'react'
import { EditCell, StatusCell, CheckCell, DatumCell, DatumZeitCell, DatumEditor, formatDatum } from './TableCells.jsx'
import { LIEFERARTEN, majNummer } from '../utils/auftraege.js'
import { pruefeJournal, befundTexte } from '../utils/journalCheck.js'
import GeminiPanel from './GeminiPanel.jsx'

// Spaltenreihenfolge wie im Airtable-Auftragsjournal.
const SPALTEN = [
  'Datum', 'Visum', 'Auft.Nr.', 'Kunde', 'Objekt', 'Liefertermin', 'Prod.Termin',
  'Keine Produktion', 'auf Abruf', 'Lieferart', 'Bemerkung Transp.',
  'Kanäle', 'Status-KA', 'Formstücke', 'Status-FST', 'Rund', 'Status-R',
  'Armaturen', 'Status-Armaturen', 'Bemerkung Prod.', 'Erledigt', 'Prüfung', '',
]

export default function Auftragsjournal({ auftraege, updateAuftrag, addAuftrag, removeAuftrag, frachtstuecke = [] }) {
  const [filterDatum, setFilterDatum] = useState('')
  const [nurProbleme, setNurProbleme] = useState(false)

  const befunde = useMemo(() => pruefeJournal(auftraege), [auftraege])
  const problemAnzahl = Object.values(befunde).reduce((n, p) => n + befundTexte(p).length, 0)
  const problemAuftraege = Object.keys(befunde).length

  const majNummern = useMemo(
    () => [...new Set(frachtstuecke.map((f) => majNummer(f.majFile)).filter(Boolean))].sort(),
    [frachtstuecke]
  )

  const datumOptionen = useMemo(
    () => [...new Set(auftraege.map((e) => e.datum).filter(Boolean))].sort(),
    [auftraege]
  )

  const gefiltert = useMemo(
    () => auftraege.filter((e) => (!filterDatum || e.datum === filterDatum) && (!nurProbleme || befunde[e.id])),
    [auftraege, filterDatum, nurProbleme, befunde]
  )

  const gruppen = useMemo(() => {
    const map = new Map()
    for (const e of gefiltert) {
      const key = e.datum || '—'
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(e)
    }
    for (const arr of map.values()) {
      arr.sort((a, b) => (a.auftrnr || '').localeCompare(b.auftrnr || ''))
    }
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
  }, [gefiltert])

  // Mengen einer MAJ-Datei nach Journal-Spalten zusammenfassen.
  // kanal -> Kanäle, bogen/konus -> Formstücke, spiro/rund -> Rund.
  const mengenFuer = (nr) => {
    const teile = frachtstuecke.filter((f) => majNummer(f.majFile) === nr)
    const summe = (typen) =>
      teile.filter((t) => typen.includes(t.typ)).reduce((s, t) => s + (Number(t.anzahl) || Number(t.menge) || 1), 0)
    const kanaele = summe(['kanal'])
    const formstuecke = summe(['bogen', 'konus'])
    const rund = summe(['spiro', 'rund'])
    return {
      kanaele: kanaele ? String(kanaele) : '',
      formstuecke: formstuecke ? String(formstuecke) : '',
      rund: rund ? String(rund) : '',
    }
  }

  // Pro MAJ-Datei einen Auftrag anlegen bzw. vorhandenen aktualisieren –
  // überträgt jeweils alle geparsten Mengen individuell.
  const ausMaj = () => {
    majNummern.forEach((nr) => {
      const mengen = mengenFuer(nr)
      const exist = auftraege.find((e) => e.auftrnr === nr)
      if (exist) updateAuftrag(exist.id, mengen)
      else addAuftrag({ auftrnr: nr, datum: filterDatum || '', ...mengen })
    })
  }

  const u = (id) => (feld, wert) => updateAuftrag(id, { [feld]: wert })

  return (
    <div className="at-view">
      <div className="at-filterbar">
        <div className="at-filter-pill">
          <span>Datum is</span>
          <select value={filterDatum} onChange={(e) => setFilterDatum(e.target.value)}>
            <option value="">Alle</option>
            {datumOptionen.map((d) => <option key={d} value={d}>{formatDatum(d)}</option>)}
          </select>
        </div>
        {filterDatum && <button className="at-link" onClick={() => setFilterDatum('')}>Zurücksetzen</button>}
        <span className={`aj-summary ${problemAnzahl ? 'warn' : 'ok'}`}>
          {problemAnzahl ? `⚠ ${problemAnzahl} Hinweise in ${problemAuftraege} Aufträgen` : '✓ Alle Aufträge vollständig'}
        </span>
        <label className="aj-check-label">
          <input type="checkbox" checked={nurProbleme} onChange={(e) => setNurProbleme(e.target.checked)} /> nur mit Hinweisen
        </label>
        <div className="at-filterbar-right">
          {majNummern.length > 0 && (
            <button className="btn btn-secondary btn-small" onClick={ausMaj} title="Pro importierter MAJ-Datei einen Auftrag anlegen">+ aus MAJ</button>
          )}
          <button className="btn btn-primary btn-small" onClick={() => addAuftrag({ datum: filterDatum || '' })}>+ Auftrag</button>
        </div>
      </div>

      <GeminiPanel auftraege={auftraege} befunde={befunde} />

      <div className="at-tablecard">
        {gefiltert.length === 0 ? (
          <p style={{ color: '#888' }}>Keine Aufträge. Mit „+ Auftrag" oder „+ aus MAJ" anlegen.</p>
        ) : (
          <div className="tl-table-wrap">
            <table className="tl-table aj-table">
              <tbody>
                {gruppen.map(([datum, rows]) => (
                  <Datumsblock
                    key={datum}
                    datum={datum}
                    rows={rows}
                    onAdd={() => addAuftrag({ datum: datum === '—' ? '' : datum })}
                    onChangeDatum={(neu) => rows.forEach((r) => updateAuftrag(r.id, { datum: neu }))}
                  >
                    {rows.map((e) => {
                      const set = u(e.id)
                      const w = befunde[e.id] || {}
                      const hinweise = befundTexte(befunde[e.id])
                      return (
                        <tr key={e.id} className="tl-row">
                          <DatumCell datum={e.datum} warn={w.datum} onDatum={(v) => set('datum', v)} />
                          <EditCell value={e.visum} badge nowrap onCommit={(v) => set('visum', v)} />
                          <EditCell value={e.auftrnr} warn={w.auftrnr} options={majNummern} nowrap onCommit={(v) => set('auftrnr', v)} />
                          <EditCell value={e.kunde} warn={w.kunde} badge onCommit={(v) => set('kunde', v)} />
                          <EditCell value={e.objekt} warn={w.objekt} onCommit={(v) => set('objekt', v)} />
                          <DatumZeitCell datum={e.liefertermin} zeit={e.zeit} warn={w.liefertermin} onCommit={(neu) => updateAuftrag(e.id, { ...(neu.datum !== undefined && { liefertermin: neu.datum }), ...(neu.zeit !== undefined && { zeit: neu.zeit }) })} />
                          <DatumCell datum={e.prodTermin} warn={w.prodTermin} onDatum={(v) => set('prodTermin', v)} />
                          <CheckCell checked={e.keineProduktion} onToggle={() => set('keineProduktion', !e.keineProduktion)} />
                          <CheckCell checked={e.aufAbruf} onToggle={() => set('aufAbruf', !e.aufAbruf)} />
                          <EditCell value={e.lieferart} warn={w.lieferart} badge options={LIEFERARTEN} nowrap onCommit={(v) => set('lieferart', v)} />
                          <EditCell value={e.bemerkungTransp} onCommit={(v) => set('bemerkungTransp', v)} />
                          <EditCell value={e.kanaele} warn={w.kanaele} type="number" nowrap onCommit={(v) => set('kanaele', v)} />
                          <StatusCell on={e.statusKA} onToggle={() => set('statusKA', !e.statusKA)} />
                          <EditCell value={e.formstuecke} warn={w.formstuecke} type="number" nowrap onCommit={(v) => set('formstuecke', v)} />
                          <StatusCell on={e.statusFST} onToggle={() => set('statusFST', !e.statusFST)} />
                          <EditCell value={e.rund} warn={w.rund} type="number" nowrap onCommit={(v) => set('rund', v)} />
                          <StatusCell on={e.statusR} onToggle={() => set('statusR', !e.statusR)} />
                          <EditCell value={e.armaturen} warn={w.armaturen} type="number" nowrap onCommit={(v) => set('armaturen', v)} />
                          <StatusCell on={e.statusArmaturen} onToggle={() => set('statusArmaturen', !e.statusArmaturen)} />
                          <EditCell value={e.bemerkungProd} onCommit={(v) => set('bemerkungProd', v)} />
                          <StatusCell on={e.erledigt} onToggle={() => set('erledigt', !e.erledigt)} />
                          <td className="aj-pruef">
                            {hinweise.length
                              ? <span className="aj-pruef-warn" title={hinweise.join('\n')}>⚠ {hinweise.length}</span>
                              : <span className="aj-pruef-ok" title="Vollständig">✓</span>}
                          </td>
                          <td><button className="aj-del" onClick={() => removeAuftrag(e.id)} title="Löschen">✕</button></td>
                        </tr>
                      )
                    })}
                  </Datumsblock>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <div className="aj-footer">{gefiltert.length.toLocaleString('de-CH')} Aufträge</div>
    </div>
  )
}

function Datumsblock({ datum, rows, children, onChangeDatum, onAdd }) {
  const [editing, setEditing] = useState(false)
  const [zu, setZu] = useState(false)
  const istDatum = datum && datum !== '—'
  return (
    <>
      <tr className="aj-group-row">
        <td colSpan={SPALTEN.length}>
          <div className="aj-group-label">Datum</div>
          <div className="aj-group-head">
            <button className="aj-toggle" onClick={() => setZu(!zu)} title={zu ? 'Aufklappen' : 'Zuklappen'}>{zu ? '▸' : '▾'}</button>
            {editing ? (
              <DatumEditor datum={istDatum ? datum : ''} erlaubeLeer={false} onCommit={onChangeDatum} onClose={() => setEditing(false)} />
            ) : (
              <span className="aj-group-date" onClick={() => setEditing(true)} title="Klicken, um das Datum aller Aufträge dieser Gruppe zu ändern">
                {istDatum ? formatDatum(datum) : 'Ohne Datum'}
              </span>
            )}
            <span className="aj-group-count">{rows.length}</span>
          </div>
        </td>
      </tr>
      {!zu && (
        <>
          <tr className="aj-head-row">
            {SPALTEN.map((sp, i) => <th key={i}>{sp}</th>)}
          </tr>
          {children}
          <tr className="aj-add-row">
            <td colSpan={SPALTEN.length}><button className="aj-add" onClick={onAdd}>+ Auftrag hinzufügen</button></td>
          </tr>
        </>
      )}
    </>
  )
}
