import { useMemo, useState } from 'react'
import { EditCell, StatusCell, CheckCell, DatumCell, DatumEditor, badgeStyle, formatDatum } from './TableCells.jsx'
import { LIEFERARTEN, majNummer } from '../utils/auftraege.js'
import { pruefeJournal, befundTexte } from '../utils/journalCheck.js'
import GeminiPanel from './GeminiPanel.jsx'

// Spalten in Gruppen; die erste Spalte jeder Gruppe bekommt eine Trennlinie.
const GRUPPEN = [
  { titel: 'Auftrag', cls: 'g-auftrag', spalten: ['Erl.', 'Datum', 'Visum', 'Auftr.Nr.', 'Kunde', 'Objekt'] },
  { titel: 'Termine', cls: 'g-termine', spalten: ['Liefertermin', 'Zeit', 'Prod.Termin'] },
  { titel: 'Transport', cls: 'g-transport', spalten: ['Lieferart', 'auf Abruf', 'Keine Prod.', 'Bemerkung'] },
  { titel: 'Produktion', cls: 'g-produktion', spalten: ['Kanäle', '✓', 'Formst.', '✓', 'Rund', '✓', 'Armat.', '✓', 'Bemerkung'] },
  { titel: '', cls: '', spalten: ['Prüfung', ''] },
]
const SPALTEN_ANZAHL = GRUPPEN.reduce((n, g) => n + g.spalten.length, 0)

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
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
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
              <thead>
                <tr>
                  {GRUPPEN.map((g, i) => (
                    <th key={i} colSpan={g.spalten.length} className={`aj-gruppe ${g.cls} ${i ? 'aj-gs' : ''}`}>{g.titel}</th>
                  ))}
                </tr>
                <tr>
                  {GRUPPEN.flatMap((g, gi) => g.spalten.map((sp, si) => (
                    <th key={`${gi}-${si}`} className={gi && !si ? 'aj-gs' : ''}>{sp}</th>
                  )))}
                </tr>
              </thead>
              <tbody>
                {gruppen.map(([datum, rows]) => (
                  <Datumsblock
                    key={datum}
                    datum={datum}
                    rows={rows}
                    anzahl={SPALTEN_ANZAHL}
                    onChangeDatum={(neu) => rows.forEach((r) => updateAuftrag(r.id, { datum: neu }))}
                  >
                    {rows.map((e) => {
                      const set = u(e.id)
                      const w = befunde[e.id] || {}
                      const hinweise = befundTexte(befunde[e.id])
                      return (
                        <tr key={e.id} className="tl-row">
                          <StatusCell on={e.erledigt} onToggle={() => set('erledigt', !e.erledigt)} />
                          <DatumCell datum={e.datum} warn={w.datum} onDatum={(v) => set('datum', v)} />
                          <EditCell value={e.visum} badge nowrap onCommit={(v) => set('visum', v)} />
                          <EditCell value={e.auftrnr} warn={w.auftrnr} options={majNummern} nowrap onCommit={(v) => set('auftrnr', v)} />
                          <EditCell value={e.kunde} warn={w.kunde} badge onCommit={(v) => set('kunde', v)} />
                          <EditCell value={e.objekt} warn={w.objekt} onCommit={(v) => set('objekt', v)} />
                          <DatumCell datum={e.liefertermin} warn={w.liefertermin} onDatum={(v) => set('liefertermin', v)} />
                          <EditCell value={e.zeit} type="time" nowrap onCommit={(v) => set('zeit', v)} />
                          <DatumCell datum={e.prodTermin} warn={w.prodTermin} onDatum={(v) => set('prodTermin', v)} />
                          <EditCell value={e.lieferart} warn={w.lieferart} badge options={LIEFERARTEN} nowrap onCommit={(v) => set('lieferart', v)} />
                          <CheckCell checked={e.aufAbruf} onToggle={() => set('aufAbruf', !e.aufAbruf)} />
                          <CheckCell checked={e.keineProduktion} onToggle={() => set('keineProduktion', !e.keineProduktion)} />
                          <EditCell value={e.bemerkungTransp} onCommit={(v) => set('bemerkungTransp', v)} />
                          <EditCell value={e.kanaele} warn={w.kanaele} type="number" align="center" nowrap onCommit={(v) => set('kanaele', v)} />
                          <StatusCell on={e.statusKA} onToggle={() => set('statusKA', !e.statusKA)} />
                          <EditCell value={e.formstuecke} warn={w.formstuecke} type="number" align="center" nowrap onCommit={(v) => set('formstuecke', v)} />
                          <StatusCell on={e.statusFST} onToggle={() => set('statusFST', !e.statusFST)} />
                          <EditCell value={e.rund} warn={w.rund} type="number" align="center" nowrap onCommit={(v) => set('rund', v)} />
                          <StatusCell on={e.statusR} onToggle={() => set('statusR', !e.statusR)} />
                          <EditCell value={e.armaturen} warn={w.armaturen} type="number" align="center" nowrap onCommit={(v) => set('armaturen', v)} />
                          <StatusCell on={e.statusArmaturen} onToggle={() => set('statusArmaturen', !e.statusArmaturen)} />
                          <EditCell value={e.bemerkungProd} onCommit={(v) => set('bemerkungProd', v)} />
                          <td className="aj-pruef aj-gs">
                            {hinweise.length
                              ? <span className="aj-pruef-warn" title={hinweise.join('\n')}>⚠ {hinweise.length}</span>
                              : <span className="aj-pruef-ok" title="Vollständig">✓</span>}
                          </td>
                          <td><button className="btn btn-danger btn-small" onClick={() => removeAuftrag(e.id)} title="Löschen">✕</button></td>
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
    </div>
  )
}

function Datumsblock({ datum, rows, anzahl, children, onChangeDatum }) {
  const [editing, setEditing] = useState(false)
  const istDatum = datum && datum !== '—'
  return (
    <>
      <tr className="tl-group-row">
        <td colSpan={anzahl}>
          <div className="tl-group-head">
            <div>
              {editing ? (
                <DatumEditor
                  datum={istDatum ? datum : ''}
                  erlaubeLeer={false}
                  onCommit={onChangeDatum}
                  onClose={() => setEditing(false)}
                />
              ) : (
                <span
                  className="tl-group-badge"
                  style={{ ...badgeStyle(datum), cursor: 'pointer' }}
                  onClick={() => setEditing(true)}
                  title="Klicken zum Ändern des Datums"
                >
                  {istDatum ? formatDatum(datum) : 'Ohne Datum'}
                </span>
              )}
              <span className="tl-group-count">{rows.length}</span>
            </div>
          </div>
        </td>
      </tr>
      {children}
    </>
  )
}

