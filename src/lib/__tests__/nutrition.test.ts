import { describe, expect, it } from 'vitest'
import {
  calcBMR,
  calcKcalTarget,
  calcTargets,
  calcTDEE,
  estimateCardio,
  totalVolume,
  workingSets,
} from '../nutrition'
import type { Profile, StrengthExercise } from '../types'

const baseProfile: Profile = {
  nickname: 'Tester',
  sex: 'male',
  age: 28,
  heightCm: 178,
  weightKg: 75,
  goalWeightKg: 70,
  goal: 'lose',
  activity: 'moderate',
  weeklyTarget: 4,
  updatedAt: 0,
}

describe('nutrition calculations', () => {
  it('computes Mifflin-St Jeor BMR for male and female', () => {
    expect(calcBMR(baseProfile)).toBe(Math.round(10 * 75 + 6.25 * 178 - 5 * 28 + 5))
    expect(calcBMR({ ...baseProfile, sex: 'female' })).toBe(
      Math.round(10 * 75 + 6.25 * 178 - 5 * 28 - 161),
    )
  })

  it('computes TDEE and goal calorie targets with BMR*1.1 floor', () => {
    const bmr = calcBMR(baseProfile)
    const tdee = calcTDEE(baseProfile)
    expect(tdee).toBe(Math.round(bmr * 1.55))
    expect(calcKcalTarget(baseProfile)).toBe(Math.round(tdee * 0.82))
    expect(calcKcalTarget({ ...baseProfile, goal: 'gain' })).toBe(Math.round(tdee * 1.12))
    expect(calcKcalTarget({ ...baseProfile, goal: 'maintain' })).toBe(tdee)

    // 久坐减脂时，0.82 * 1.2 = 0.984 < 1.1，必须兜底到 BMR * 1.1
    const sedentaryLose: Profile = { ...baseProfile, activity: 'sedentary', goal: 'lose' }
    expect(calcKcalTarget(sedentaryLose)).toBe(Math.round(calcBMR(sedentaryLose) * 1.1))
  })

  it('computes macro targets without negative carbs', () => {
    const t = calcTargets(baseProfile)
    expect(t.protein).toBe(150) // 75 * 2.0
    expect(t.fat).toBe(Math.round((t.kcal * 0.25) / 9))
    expect(t.carbs).toBeGreaterThan(0)
  })

  it('estimates cardio kcal with intensity factor and clamps Keytel HR within ±40%', () => {
    const base = estimateCardio(
      {
        activityId: 'jog',
        name: '慢跑',
        durationMin: 30,
        distanceKm: 4,
        avgHr: null,
        intensity: 'moderate',
        kcal: 0,
      },
      7,
      70,
    )
    const high = estimateCardio(
      {
        activityId: 'jog',
        name: '慢跑',
        durationMin: 30,
        distanceKm: 4,
        avgHr: null,
        intensity: 'high',
        kcal: 0,
      },
      7,
      70,
    )
    expect(high).toBeGreaterThan(base)

    const extremeHr = estimateCardio(
      {
        activityId: 'jog',
        name: '慢跑',
        durationMin: 30,
        distanceKm: 4,
        avgHr: 220,
        intensity: 'moderate',
        kcal: 0,
      },
      7,
      70,
      25,
      'male',
    )
    expect(extremeHr).toBeLessThanOrEqual(Math.round(base * 1.4) + 1)
    expect(extremeHr).toBeGreaterThanOrEqual(Math.round(base * 0.6) - 1)
  })

  it('counts working sets and total volume only for completed sets', () => {
    const exercises: StrengthExercise[] = [
      {
        exerciseId: 'bench',
        name: '卧推',
        muscle: 'chest',
        sets: [
          { weightKg: 60, reps: 10, done: true },
          { weightKg: 70, reps: 8, done: true },
          { weightKg: 80, reps: 6, done: false },
        ],
      },
    ]
    expect(workingSets(exercises)).toBe(2)
    expect(totalVolume(exercises)).toBe(60 * 10 + 70 * 8)
  })
})
