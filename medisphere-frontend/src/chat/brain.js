// ---------------------------------------------------------------------------
// Appointment assistant "brain".
//
// It only talks about appointments: booking, doctors, availability, cancelling,
// what to bring. Anything else (medical advice, medicines, other topics) is
// politely declined. It answers from the live data on the page (doctors,
// patients, appointments), so there is no API key and nothing to host.
//
// ask(message, ctx) is async on purpose: to switch to a real LLM later, replace
// the body with a call to a backend endpoint and keep the same return shape:
//   { text, chips?: string[], doctors?: Doctor[] }
// ---------------------------------------------------------------------------

const titleCase = (s = '') => s.toLowerCase().replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const nice = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
const hhmm = (t) => String(t).slice(0, 5)
const has = (t, re) => re.test(t)
const docName = (d) => `Dr. ${d.firstName} ${d.lastName}`

// keyword -> backend Specialization enum value
const SPECIALTIES = [
  ['CARDIOLOGIST', /heart|cardio|blood pressure|\bbp\b/],
  ['NEUROLOGIST', /brain|neuro|headache|migraine|seizure|nerve|numbness/],
  ['ENT_SPECIALIST', /\bear\b|\bnose\b|throat|\bent\b|sinus|tonsil/],
  ['DENTIST', /tooth|teeth|dental|dentist|\bgum/],
  ['HEMATOLOGISTS', /hematolog|haematolog|anemia|anaemia|blood (test|disorder|count)/],
  ['PULMONOLOGIST', /lung|breath|asthma|cough|pulmon/],
  ['GASTROENTEROLOGIST', /stomach|gastro|digest|acidity|liver|abdom|vomit|diarr/],
  ['PEDIATRICIAN', /child|kid|baby|infant|pediatric|paediatric/],
  ['GYNECOLOGIST', /pregnan|gyn(a)?ecolog|period|menstrual/],
  ['GENERAL_PHYSICIAN', /fever|\bcold\b|\bflu\b|general|physician|check ?-?up|weakness|body ache/],
]
const detectSpecialty = (t) => SPECIALTIES.find(([, re]) => re.test(t))?.[0] || null

const EMERGENCY = /chest pain|can'?t breathe|cannot breathe|difficulty breathing|unconscious|severe bleeding|heart attack|stroke|overdose|poison|suicid|snake ?bite|emergency/
const MEDICAL = /medicine|dose|dosage|tablet|prescri|diagnos|treatment|cure|symptom|pain|rash|infection|swelling|injury/

function parseDate(t, fallback) {
  const now = new Date()
  if (/\btoday\b/.test(t)) return ymd(now)
  if (/\btomorrow\b/.test(t)) { now.setDate(now.getDate() + 1); return ymd(now) }
  let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  m = t.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  return fallback
}

const findDoctor = (t, doctors) => doctors.find((d) =>
  [d.firstName, d.lastName].filter((n) => n && n.length > 2).some((n) => t.includes(n.toLowerCase())))

const findPatient = (t, patients, selectedId) =>
  patients.find((p) => t.includes(String(p.patientId).toLowerCase()) ||
    (p.patientName && p.patientName.length > 2 && t.includes(p.patientName.toLowerCase()))) ||
  patients.find((p) => p.patientId === selectedId)

const MENU = ['How do I book?', 'Show doctors', 'My appointments', 'How do I cancel?', 'What should I bring?']

function listDoctors(doctors, spec) {
  const list = spec ? doctors.filter((d) => d.specialization === spec) : doctors
  return list.slice(0, 6)
}

export async function ask(message, ctx) {
  await new Promise((r) => setTimeout(r, 350 + Math.random() * 300)) // feels like typing
  return reply(message, ctx)
}

function reply(message, ctx) {
  const t = message.toLowerCase().trim()
  const { doctors = [], patients = [], appointments = [], patientId = '', formDate = ymd(new Date()) } = ctx
  const today = ymd(new Date())

  if (has(t, EMERGENCY)) {
    return { text: 'This sounds urgent. Please do not wait for an appointment: call 112 (India emergency number) or go to the nearest emergency room right away.' }
  }
  if (has(t, /^(hi|hello|hey|namaste|good (morning|afternoon|evening))\b/)) {
    return { text: 'Hello! I can help you with booking, doctors, availability and cancelling appointments. What would you like to do?', chips: MENU }
  }
  if (has(t, /\b(thanks|thank you|thx)\b/)) return { text: 'You are welcome! Anything else about your appointment?', chips: MENU }
  if (has(t, /\b(bye|goodbye)\b/)) return { text: 'Take care! I am here whenever you need help with appointments.' }

  // ----- cancel / reschedule -----
  if (has(t, /cancel/)) {
    return {
      text: 'To cancel: open the Upcoming list on this page, find the appointment, and press Cancel. The slot is released straight away.\nTo change the time, cancel it and book a new one (rescheduling in one step is not available yet).',
      chips: ['My appointments', 'How do I book?'],
    }
  }
  if (has(t, /resched|postpone|change (the )?(time|date|slot)|move (my )?appointment/)) {
    return { text: 'Rescheduling is done in two steps: cancel the old appointment from the Upcoming list, then book a new slot with the form on the left.', chips: ['How do I cancel?', 'How do I book?'] }
  }

  // ----- things the system has no data for (checked early: "consultation fee" must not trigger the doctor search) -----
  if (has(t, /fee|cost|price|charge|payment|insurance|cashless|address|location|contact|phone|hours|holiday/)) {
    return { text: 'I do not have fees, insurance, address or opening hours in the system. The reception desk can tell you. Medicines are billed at the pharmacy counter.', chips: MENU }
  }

  // ----- my appointments -----
  if (has(t, /my appointment|upcoming|booked|do i have|appointment status|my booking|my visit/)) {
    const p = findPatient(t, patients, patientId)
    if (!p) return { text: 'Which patient? Choose the patient in the form on the left (or type the patient name or ID) and ask again.' }
    const mine = appointments.filter((a) => a.patientId === p.patientId && a.status !== 'CANCELLED' && a.appointmentDate >= today)
      .sort((a, b) => (a.appointmentDate + a.startTime).localeCompare(b.appointmentDate + b.startTime))
    if (!mine.length) return { text: `${p.patientName} has no upcoming appointments.`, chips: ['How do I book?'] }
    const lines = mine.slice(0, 6).map((a) => {
      const d = doctors.find((x) => x.staffId === a.doctorId)
      return `• ${nice(a.appointmentDate)}, ${hhmm(a.startTime)}–${hhmm(a.endTime)} with ${d ? docName(d) : a.doctorId}${a.reasonForVisit ? ` (${a.reasonForVisit})` : ''}`
    })
    return { text: `Upcoming appointments for ${p.patientName}:\n${lines.join('\n')}`, chips: ['How do I cancel?'] }
  }

  // ----- availability -----
  if (has(t, /availab|\bfree\b|slot|busy|timing|\bwhen\b|open/) && !has(t, /bed|room/)) {
    const d = findDoctor(t, doctors)
    if (!d) return { text: 'Which doctor? Tap one below to see their booked slots.', doctors: listDoctors(doctors, detectSpecialty(t)), chips: ['Show doctors'] }
    const date = parseDate(t, formDate)
    const booked = appointments.filter((a) => a.doctorId === d.staffId && a.appointmentDate === date && a.status !== 'CANCELLED')
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
    const body = booked.length
      ? `Already booked:\n${booked.map((a) => `• ${hhmm(a.startTime)}–${hhmm(a.endTime)}`).join('\n')}\nAny other time can be requested in the form.`
      : 'No bookings yet, so every time is open.'
    return { text: `${docName(d)} on ${nice(date)}:\n${body}\n(Working hours are not set up in the system, so confirm unusual times with the reception.)`, chips: ['How do I book?'] }
  }

  // ----- doctors / specialties (also symptoms -> which doctor to see) -----
  const spec = detectSpecialty(t)
  const wantsDoctors = has(t, /doctor|specialist|dr\.?\b|who (can|should)|which (doctor|department)|consult|see a/)
  if (spec || wantsDoctors) {
    const found = listDoctors(doctors, spec)
    const note = has(t, MEDICAL) ? 'I cannot give medical advice, but a ' + titleCase(spec || 'GENERAL_PHYSICIAN') + ' is usually the right doctor to start with. ' : ''
    if (!doctors.length) return { text: 'I cannot see the doctor list right now. Please check that the Staff service is running.' }
    if (!found.length) {
      const gp = listDoctors(doctors, 'GENERAL_PHYSICIAN')
      return { text: `${note}There is no ${titleCase(spec)} registered at the moment.${gp.length ? ' A General Physician can see you first:' : ' Please ask the reception for help.'}`, doctors: gp }
    }
    return { text: `${note}${spec ? titleCase(spec) + 's' : 'Doctors'} available — tap "Use in form" to start booking:`, doctors: found, chips: ['How do I book?'] }
  }

  // ----- how to book -----
  if (has(t, /book|appointment|schedule|register|visit|consult/)) {
    return {
      text: 'Booking takes six steps:\n1. Choose the patient\n2. Choose the doctor (or tap "Use in form" on a doctor here)\n3. Pick the date (today or later)\n4. Set the start and end time\n5. Write the reason for the visit\n6. Press "Book appointment"',
      chips: ['Show doctors', 'Is a doctor free tomorrow?'],
    }
  }

  // ----- what to bring -----
  if (has(t, /bring|carry|document|prepare|arrive|before (the )?visit|what should/)) {
    return { text: 'A good checklist (confirm anything specific with the reception):\n• Photo ID and the patient ID\n• Previous reports, prescriptions and scans\n• A list of current medicines\n• Arrive about 15 minutes early' }
  }

  // ----- out of scope -----
  return {
    text: has(t, MEDICAL)
      ? 'I cannot give medical advice or suggest medicines. I can help you find the right doctor and book a visit.'
      : 'I can only help with appointments: booking, doctors, availability, cancelling and what to bring. What would you like to do?',
    chips: MENU,
  }
}
