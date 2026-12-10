import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ask } from './brain'

const doc = (staffId, firstName, lastName, specialization) => ({ staffId, firstName, lastName, specialization, staffType: 'DOCTOR' })
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const tomorrow = () => { const d = new Date(); d.setDate(d.getDate() + 1); return ymd(d) }

const ctx = () => ({
  doctors: [doc('D1', 'Anita', 'Rao', 'CARDIOLOGIST'), doc('D2', 'Kiran', 'Shah', 'GENERAL_PHYSICIAN'), doc('D3', 'Meena', 'Iyer', 'PEDIATRICIAN')],
  patients: [{ patientId: 'P1', patientName: 'Ravi Kumar' }],
  appointments: [
    { appointmentId: '1', patientId: 'P1', doctorId: 'D1', appointmentDate: tomorrow(), startTime: '10:00:00', endTime: '10:30:00', status: 'SCHEDULED', reasonForVisit: 'BP check' },
    { appointmentId: '2', patientId: 'P1', doctorId: 'D1', appointmentDate: tomorrow(), startTime: '11:00:00', endTime: '11:30:00', status: 'CANCELLED' },
  ],
  patientId: '',
  formDate: ymd(new Date()),
})

// ask() waits a short "typing" delay, so run it with fake timers
async function say(message, c = ctx()) {
  const p = ask(message, c)
  await vi.advanceTimersByTimeAsync(1000)
  return p
}

beforeEach(() => { vi.useFakeTimers() })

describe('appointment assistant', () => {
  it('greets and offers the menu', async () => {
    const r = await say('hello')
    expect(r.text).toMatch(/help/i)
    expect(r.chips.length).toBeGreaterThan(2)
  })

  it('explains how to book', async () => {
    const r = await say('how do I book an appointment?')
    expect(r.text).toMatch(/Book appointment/)
  })

  it('suggests cardiologists for a heart question (and gives no medical advice)', async () => {
    const r = await say('I have a heart problem, which doctor should I see?')
    expect(r.doctors.map((d) => d.staffId)).toEqual(['D1'])
  })

  it('suggests a paediatrician for a child', async () => {
    expect((await say('my child needs a doctor')).doctors[0].staffId).toBe('D3')
  })

  it('falls back to a general physician when the specialty is not registered', async () => {
    const r = await say('I need a dentist')
    expect(r.text).toMatch(/no dentist/i)
    expect(r.doctors[0].staffId).toBe('D2')
  })

  it('lists booked slots for a doctor and ignores cancelled ones', async () => {
    const r = await say(`is Dr. Rao free on ${tomorrow()}?`)
    expect(r.text).toContain('10:00–10:30')
    expect(r.text).not.toContain('11:00–11:30')
  })

  it('asks which doctor when none is named', async () => {
    const r = await say('is a doctor free tomorrow?')
    expect(r.text).toMatch(/which doctor/i)
    expect(r.doctors.length).toBeGreaterThan(0)
  })

  it('lists upcoming appointments for a named patient', async () => {
    const r = await say('my appointments for Ravi Kumar')
    expect(r.text).toMatch(/Upcoming appointments for Ravi Kumar/)
    expect(r.text).toContain('Dr. Anita Rao')
  })

  it('asks for the patient when none is selected', async () => {
    expect((await say('my appointments')).text).toMatch(/Which patient/i)
  })

  it('explains cancelling and rescheduling', async () => {
    expect((await say('how do I cancel?')).text).toMatch(/Cancel/)
    expect((await say('I want to reschedule')).text).toMatch(/cancel the old appointment/i)
  })

  it('sends emergencies to 112 instead of booking', async () => {
    const r = await say('I have chest pain')
    expect(r.text).toContain('112')
    expect(r.doctors).toBeUndefined()
  })

  it('refuses medicine / dosage advice', async () => {
    expect((await say('what is the dosage of paracetamol')).text).toMatch(/cannot give medical advice/i)
  })

  it('stays on topic for unrelated questions', async () => {
    expect((await say('who won the cricket match?')).text).toMatch(/only help with appointments/i)
  })

  it('admits it has no data on fees', async () => {
    expect((await say('what is the consultation fee?')).text).toMatch(/do not have fees/i)
  })
})
