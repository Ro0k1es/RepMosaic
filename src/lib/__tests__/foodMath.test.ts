import { describe, expect, it } from 'vitest'
import {
  applyGrams,
  applyKcal,
  editableFromItem,
  entrySubtitle,
  entryTitle,
  guessMeal,
  macroPercents,
  per100From,
} from '../../pages/food/foodMath'

describe('foodMath helpers', () => {
  it('scales grams via locked per100 without cumulative rounding drift', () => {
    const init = editableFromItem({
      name: '鸡胸肉',
      grams: 150,
      kcal: 199,
      protein: 37.5,
      carbs: 0,
      fat: 4.5,
    })
    const up = applyGrams(init, 300)
    expect(up.grams).toBe(300)
    expect(up.kcal).toBe(398)
    expect(up.protein).toBe(75)

    const back = applyGrams(up, 150)
    expect(back.kcal).toBe(199)
    expect(back.protein).toBe(37.5)
  })

  it('guards per100From against zero or NaN grams', () => {
    const p = per100From(0, { kcal: 100, protein: 10, carbs: 10, fat: 2 })
    expect(Number.isFinite(p.kcal)).toBe(true)
    expect(p.kcal).toBe(100)
  })

  it('recomputes per100 cleanly when editing kcal directly', () => {
    const init = editableFromItem({
      name: '杂粮包',
      grams: 100,
      kcal: 200,
      protein: 8,
      carbs: 36,
      fat: 2,
    })
    const edited = applyKcal(init, 300)
    expect(edited.kcal).toBe(300)
    expect(edited.per100.kcal).toBe(300)
    const doubled = applyGrams(edited, 200)
    expect(doubled.kcal).toBe(600)
  })

  it('guarantees macroPercents sums to 100 when macros are positive', () => {
    const p = macroPercents(76, 132, 27)
    expect(p.protein + p.carbs + p.fat).toBe(100)
    expect(macroPercents(0, 0, 0)).toEqual({ protein: 0, carbs: 0, fat: 0 })
  })

  it('formats entry titles, subtitles, and guesses meals by hour', () => {
    expect(entryTitle([])).toBe('空记录')
    expect(
      entryTitle([{ name: '燕麦', grams: 60, kcal: 220, protein: 8, carbs: 36, fat: 4 }]),
    ).toBe('燕麦')
    expect(
      entrySubtitle({
        items: [
          { name: '燕麦', grams: 60, kcal: 220, protein: 8, carbs: 36, fat: 4 },
          { name: '牛奶', grams: 250, kcal: 150, protein: 8, carbs: 12, fat: 8 },
        ],
      }),
    ).toBe('2 项 · 共 310 g')

    expect(guessMeal(8)).toBe('breakfast')
    expect(guessMeal(12)).toBe('lunch')
    expect(guessMeal(18)).toBe('dinner')
    expect(guessMeal(22)).toBe('snack')
  })
})
