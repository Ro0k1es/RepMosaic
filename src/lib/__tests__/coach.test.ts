import { describe, expect, it } from 'vitest'
import { analyze, buildWeeklyPlan } from '../coach'
import { addDays } from '../dates'
import type { FoodEntry, Profile, Workout } from '../types'

const profile: Profile = {
  nickname: 'Rocky',
  sex: 'male',
  age: 25,
  heightCm: 175,
  weightKg: 72,
  goalWeightKg: 68,
  goal: 'lose',
  activity: 'moderate',
  weeklyTarget: 4,
  updatedAt: 0,
}

function makeFood(date: string, kcal = 1800, protein = 140): FoodEntry {
  return {
    date,
    meal: 'lunch',
    items: [{ name: '测试餐', grams: 400, kcal, protein, carbs: 160, fat: 50 }],
    source: 'manual',
    createdAt: 1,
  }
}

function makeWorkout(date: string): Workout {
  return {
    date,
    type: 'cardio',
    startAt: 1000,
    endAt: 2000,
    exercises: [],
    cardio: {
      activityId: 'jog',
      name: '慢跑',
      durationMin: 30,
      distanceKm: 4,
      avgHr: null,
      intensity: 'moderate',
      kcal: 280,
    },
    createdAt: 1000,
  }
}

describe('coach analyze & weekly plan', () => {
  it('handles streak=0, streak=1, and streak>14 properly', () => {
    const today = '2026-12-02' // 周三

    const empty = analyze({ profile, food: [], workouts: [], metrics: [], today })
    expect(empty.stats.streak).toBe(0)
    expect(empty.parts.find((p) => p.id === 'habit')?.hint).toBe('今天还没记录')
    expect(Number.isNaN(empty.score)).toBe(false)

    const oneDay = analyze({
      profile,
      food: [makeFood(today)],
      workouts: [],
      metrics: [],
      today,
    })
    expect(oneDay.stats.streak).toBe(1)
    expect(oneDay.parts.find((p) => p.id === 'habit')?.hint).toBe('已连续记录 1 天')

    const longFood = Array.from({ length: 22 }, (_, i) => makeFood(addDays(today, -i)))
    const longStreak = analyze({
      profile,
      food: longFood,
      workouts: [],
      metrics: [],
      today,
    })
    expect(longStreak.stats.streak).toBe(22)
    expect(longStreak.stats.daysLogged).toBe(14)
  })

  it('tracks natural week workouts separately from 14-day workouts', () => {
    const today = '2026-12-02' // 周三，本周一为 2026-11-30
    const workouts = [
      makeWorkout('2026-11-26'), // 上周四
      makeWorkout('2026-11-28'), // 上周六
      makeWorkout('2026-11-30'), // 本周一
      makeWorkout('2026-12-02'), // 本周三
    ]
    const report = analyze({ profile, food: [], workouts, metrics: [], today })
    expect(report.stats.workouts).toBe(4)
    expect(report.stats.weekWorkouts).toBe(2)
  })

  it('avoids duplicate exercises between A/B days in 4-day and 6-day splits', () => {
    for (const target of [4, 6]) {
      const plan = buildWeeklyPlan({ ...profile, goal: 'gain', weeklyTarget: target })
      expect(plan).toHaveLength(7)
      const strengthDays = plan.filter((d) => d.type === 'strength')
      const ids = strengthDays.flatMap((d) => d.exercises.map((e) => e.exerciseId))
      const uniqueIds = new Set(ids)
      // 轮换后 A/B 日动作不应大面积完全重复
      expect(uniqueIds.size).toBeGreaterThan(strengthDays[0].exercises.length + strengthDays[1].exercises.length)
    }
  })

  it('adds 2 cardio days for lose goal and keeps 7 ordered days', () => {
    const plan = buildWeeklyPlan({ ...profile, goal: 'lose', weeklyTarget: 3 })
    expect(plan).toHaveLength(7)
    expect(plan.map((d) => d.day)).toEqual(['周一', '周二', '周三', '周四', '周五', '周六', '周日'])
    expect(plan.filter((d) => d.type === 'cardio')).toHaveLength(2)
  })
})
