import { describe, expect, it } from 'vitest'
import { calcBill } from './BillingContext'

const LINES = [
  { qty: 10, price: 2.5, gst: 12 },   // 25.00
  { qty: 1, price: 520, gst: 5 },     // 520.00   -> subtotal 545.00
]

describe('calcBill', () => {
  it('returns zeros for an empty bill', () => {
    expect(calcBill([], 'PERCENT', '')).toMatchObject({ subtotal: 0, discount: 0, gst: 0, total: 0, roundOff: 0 })
  })

  it('adds GST per line with no discount', () => {
    const r = calcBill(LINES, 'PERCENT', '')
    expect(r.subtotal).toBe(545)
    expect(r.gst).toBe(29)            // 3.00 (12% of 25) + 26.00 (5% of 520)
    expect(r.total).toBe(574)
    expect(r.roundOff).toBe(0)
  })

  it('applies a percentage discount before GST (worked example)', () => {
    const r = calcBill(LINES, 'PERCENT', 10)
    expect(r.discount).toBe(54.5)
    expect(r.gst).toBe(26.1)          // GST is charged on the discounted amount
    expect(r.gstByRate).toEqual({ 5: 23.4, 12: 2.7 })
    expect(r.total).toBe(517)         // 545 - 54.50 + 26.10 = 516.60 -> rounded
    expect(r.roundOff).toBe(0.4)
  })

  it('applies a flat discount', () => {
    expect(calcBill(LINES, 'FLAT', 45).discount).toBe(45)
  })

  it('never lets the discount exceed the subtotal', () => {
    const r = calcBill(LINES, 'FLAT', 99999)
    expect(r.discount).toBe(545)
    expect(r.total).toBe(0)
    expect(calcBill(LINES, 'PERCENT', 250).discount).toBe(545)
  })

  it('ignores a negative discount', () => {
    expect(calcBill(LINES, 'FLAT', -50).discount).toBe(0)
  })

  it('always produces a whole-rupee total', () => {
    for (const d of [0, 3, 7.5, 12.34, 33]) {
      expect(Number.isInteger(calcBill(LINES, 'PERCENT', d).total)).toBe(true)
    }
  })
})
