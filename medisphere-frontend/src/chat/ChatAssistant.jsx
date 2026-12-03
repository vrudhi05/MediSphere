import { useEffect, useRef, useState } from 'react'
import { ask } from './brain'
import './chat.css'

const titleCase = (s = '') => s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const WELCOME = { from: 'bot', text: 'Hi, I am the MediSphere appointment assistant. I can help with booking, doctors, availability and cancelling. I cannot give medical advice.', chips: ['How do I book?', 'Show doctors', 'My appointments', 'What should I bring?'] }

// Floating chat for the Appointments page. props:
//   doctors, patients, appointments  - live data from the page
//   patientId, formDate              - what is currently selected in the booking form
//   onPickDoctor(doctorId)           - fills the doctor field of the form
export default function ChatAssistant({ doctors, patients, appointments, patientId, formDate, onPickDoctor }) {
  const [open, setOpen] = useState(false)
  const [msgs, setMsgs] = useState([WELCOME])
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const end = useRef(null)

  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs, typing, open])
  useEffect(() => {
    if (!open) return
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [open])

  const send = async (raw) => {
    const q = raw.trim()
    if (!q || typing) return
    setMsgs((m) => [...m, { from: 'me', text: q }])
    setText(''); setTyping(true)
    const r = await ask(q, { doctors, patients, appointments, patientId, formDate })
    setTyping(false)
    setMsgs((m) => [...m, { from: 'bot', ...r }])
  }

  const pick = (d) => {
    onPickDoctor(d.staffId)
    setMsgs((m) => [...m, { from: 'bot', text: `Dr. ${d.firstName} ${d.lastName} is selected in the form. Choose the patient, date and time, then press "Book appointment".` }])
  }

  if (!open) return <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open appointment assistant">💬 Ask assistant</button>

  const last = msgs[msgs.length - 1]
  return (
    <section className="chat" aria-label="Appointment assistant">
      <header>
        <div><b>Appointment assistant</b><small>Appointments only · no medical advice</small></div>
        <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close assistant">✕</button>
      </header>
      <div className="chat-log" role="log" aria-live="polite">
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.from}`}>
            <div className="bubble-text">{m.text}</div>
            {m.doctors?.map((d) => (
              <div className="doc-card" key={d.staffId}>
                <div><b>Dr. {d.firstName} {d.lastName}</b><small>{titleCase(d.specialization)}</small></div>
                <div className="doc-actions">
                  <button className="btn small" onClick={() => pick(d)}>Use in form</button>
                  <button className="btn small ghost" onClick={() => send(`Is Dr. ${d.firstName} ${d.lastName} free on ${formDate}?`)}>Slots</button>
                </div>
              </div>
            ))}
          </div>
        ))}
        {typing && <div className="bubble bot"><div className="bubble-text dots" aria-label="Assistant is typing"><i /><i /><i /></div></div>}
        <div ref={end} />
      </div>
      {last?.from === 'bot' && last.chips && !typing && (
        <div className="chat-chips">{last.chips.map((c) => <button key={c} onClick={() => send(c)}>{c}</button>)}</div>
      )}
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(text) }}>
        <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about appointments…" maxLength={200} aria-label="Message" />
        <button className="btn" disabled={!text.trim() || typing}>Send</button>
      </form>
    </section>
  )
}
