import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { appointmentApi, staffApi, patientApi, errorMessage } from '../api/client'
import { useToast } from '../components/Toast'
import { Field, PageHead, Empty, titleCase } from '../components/ui'
import ChatAssistant from '../chat/ChatAssistant'

// "Paracetamol 500mg, Cetirizine" -> [{ name, qty }]  (the billing page matches names to the catalogue)
const toItems = (text) => String(text).split(/[,;\n]+/).map((t) => t.trim()).filter(Boolean).map((name) => ({ name, qty: 1 }))

const today = () => new Date().toISOString().slice(0, 10)

export default function Appointments() {
  const toast = useToast()
  const navigate = useNavigate()
  const { session } = useAuth()
  const [doctors, setDoctors] = useState([])
  const [patients, setPatients] = useState([])
  const [loadError, setLoadError] = useState('')
  const [appts, setAppts] = useState(null) // null = loading
  const [apptError, setApptError] = useState('')
  const [filter, setFilter] = useState('UPCOMING')
  const [busy, setBusy] = useState(false)
  const [f, setF] = useState({ patientId: '', doctorId: '', appointmentDate: today(), startTime: '10:00', endTime: '10:30', reasonForVisit: '', notes: '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const loadAppts = () => appointmentApi.list()
    .then((l) => { setAppts(l); setApptError('') })
    .catch((e) => { setAppts([]); setApptError(errorMessage(e)) })

  useEffect(() => {
    Promise.all([staffApi.list(), patientApi.list()])
      .then(([staff, pats]) => { setDoctors(staff.filter((s) => s.staffType === 'DOCTOR')); setPatients(pats) })
      .catch((e) => setLoadError(errorMessage(e)))
    loadAppts()
  }, [])

  const patientName = (id) => patients.find((p) => p.patientId === id)?.patientName || id
  const doctorName = (id) => { const d = doctors.find((x) => x.staffId === id); return d ? `Dr. ${d.firstName} ${d.lastName}` : id }

  const cancel = async (a) => {
    if (!window.confirm(`Cancel ${patientName(a.patientId)}'s appointment on ${a.appointmentDate}?`)) return
    try { await appointmentApi.cancel(a.appointmentId); toast.success('Appointment cancelled'); loadAppts() }
    catch (err) { toast.error(errorMessage(err)) }
  }

  const shown = (appts || []).filter((a) =>
    filter === 'ALL' ? true : filter === 'CANCELLED' ? a.status === 'CANCELLED' : a.status !== 'CANCELLED' && a.appointmentDate >= today())

  const submit = async (e) => {
    e.preventDefault()
    if (f.endTime <= f.startTime) return toast.error('End time must be after the start time')
    setBusy(true)
    try {
      // Shape matches AppointmentRequestDto
      await appointmentApi.book(f)
      await loadAppts() // show what is really stored in the database
      toast.success('Appointment booked')
      setF({ ...f, patientId: '', reasonForVisit: '', notes: '' })
    } catch (err) { toast.error(errorMessage(err)) } finally { setBusy(false) }
  }

  return (
    <>
      <PageHead title="Appointments" subtitle="Book a visit with a doctor" />
      {loadError && <div className="banner err">{loadError} The patient and doctor lists need those services running.</div>}
      {apptError && <div className="banner err">Could not load appointments: {apptError}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 420px) minmax(0, 1fr)', gap: 20, alignItems: 'start' }} className="appt-grid">
        <form className="card" style={{ padding: 20, display: 'grid', gap: 14 }} onSubmit={submit}>
          <Field label="Patient">
            <select required value={f.patientId} onChange={set('patientId')}>
              <option value="">Choose a patient…</option>
              {patients.map((p) => <option key={p.patientId} value={p.patientId}>{p.patientName} ({p.patientId})</option>)}
            </select>
          </Field>
          <Field label="Doctor">
            <select required value={f.doctorId} onChange={set('doctorId')}>
              <option value="">Choose a doctor…</option>
              {doctors.map((d) => <option key={d.staffId} value={d.staffId}>Dr. {d.firstName} {d.lastName} · {titleCase(d.specialization)}</option>)}
            </select>
          </Field>
          <Field label="Date"><input type="date" required min={today()} value={f.appointmentDate} onChange={set('appointmentDate')} /></Field>
          <div className="form-grid">
            <Field label="Starts"><input type="time" required value={f.startTime} onChange={set('startTime')} /></Field>
            <Field label="Ends"><input type="time" required value={f.endTime} onChange={set('endTime')} /></Field>
          </div>
          <Field label="Reason for visit"><input required value={f.reasonForVisit} onChange={set('reasonForVisit')} /></Field>
          <Field label="Notes (optional)"><textarea value={f.notes} onChange={set('notes')} /></Field>
          <button className="btn" disabled={busy}>{busy ? 'Booking…' : 'Book appointment'}</button>
        </form>

        <div>
          <div className="tabs" style={{ marginBottom: 12 }}>
            {[['UPCOMING', 'Upcoming'], ['CANCELLED', 'Cancelled'], ['ALL', 'All']].map(([k, label]) => (
              <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{label}</button>
            ))}
          </div>
          <div className="card table-wrap">
            {appts === null ? <Empty title="Loading…" text="" /> : shown.length === 0 ? <Empty title="No appointments" text="Nothing here yet. Book one using the form." /> : (
              <table>
                <thead><tr><th>Patient</th><th>Doctor</th><th>When</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.appointmentId}>
                      <td>{patientName(a.patientId)}<span className="sub">{a.reasonForVisit}</span></td>
                      <td>{doctorName(a.doctorId)}</td>
                      <td>{a.appointmentDate}<span className="sub">{a.startTime} – {a.endTime}</span></td>
                      <td><span className={`pill ${a.status === 'CANCELLED' ? 'red' : 'amber'}`}>{titleCase(a.status)}</span></td>
                      <td><div className="row-actions">
                        {a.medicines && session.role !== 'DOCTOR' && (
                          <button className="btn small ghost" onClick={() => navigate('/billing', { state: { patientId: a.patientId, items: toItems(a.medicines) } })}>Bill prescription</button>
                        )}
                        {a.status !== 'CANCELLED' && session.role !== 'DOCTOR' && <button className="btn small danger-ghost" onClick={() => cancel(a)}>Cancel</button>}
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <ChatAssistant
        doctors={doctors} patients={patients} appointments={appts || []}
        patientId={f.patientId} formDate={f.appointmentDate}
        onPickDoctor={(id) => setF((cur) => ({ ...cur, doctorId: id }))}
      />
    </>
  )
}