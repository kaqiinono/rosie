import { describe, it, expect } from 'vitest'
import {
  shouldAutoSubmitNumberPad,
  intAnswer,
  decimalAnswer,
  remainderAnswer,
  fractionAnswer,
} from '@rosie/calc'

describe('shouldAutoSubmitNumberPad', () => {
  it('rejects incomplete int prefix', () => {
    expect(shouldAutoSubmitNumberPad('1', intAnswer(12))).toBe(false)
    expect(shouldAutoSubmitNumberPad('12', intAnswer(12))).toBe(true)
  })

  it('rejects wrong full-length int', () => {
    expect(shouldAutoSubmitNumberPad('13', intAnswer(12))).toBe(false)
  })

  it('accepts matching decimals with or without trailing zeros', () => {
    const whole = decimalAnswer(24, 1)
    expect(shouldAutoSubmitNumberPad('24', whole)).toBe(true)
    expect(shouldAutoSubmitNumberPad('24.0', whole)).toBe(true)
    const tenths = decimalAnswer(2.5, 2)
    expect(shouldAutoSubmitNumberPad('2.5', tenths)).toBe(true)
    expect(shouldAutoSubmitNumberPad('2.50', tenths)).toBe(true)
  })

  it('waits for complete input and an exact decimal match', () => {
    expect(shouldAutoSubmitNumberPad('', decimalAnswer(0, 1))).toBe(false)
    expect(shouldAutoSubmitNumberPad('0', decimalAnswer(0, 1))).toBe(true)
    expect(shouldAutoSubmitNumberPad('24.', decimalAnswer(24, 1))).toBe(false)
    expect(shouldAutoSubmitNumberPad('24.01', decimalAnswer(24, 1))).toBe(false)
    const a = decimalAnswer(1.5, 1) // formatAnswer → "1.5"
    expect(shouldAutoSubmitNumberPad('1', a)).toBe(false)
    expect(shouldAutoSubmitNumberPad('1.', a)).toBe(false)
    expect(shouldAutoSubmitNumberPad('1.5', a)).toBe(true)
  })

  it('never auto-submits rem/frac kinds', () => {
    expect(shouldAutoSubmitNumberPad('3…1', remainderAnswer(3, 1))).toBe(false)
    expect(shouldAutoSubmitNumberPad('1/2', fractionAnswer(1, 2))).toBe(false)
  })

  it('trims whitespace', () => {
    expect(shouldAutoSubmitNumberPad(' 12 ', intAnswer(12))).toBe(true)
  })
})
