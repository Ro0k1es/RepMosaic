/**
 * 仅开发/演示环境使用：一键灌入 30 天模拟数据，方便截图与体验空页面以外效果。
 * 在浏览器控制台执行：await (await import('/src/dev/seed.ts')).seedDemo()
 */
import { FOOD_DB } from '../data/fooddb'
import { CARDIO_ACTIVITIES, EXERCISES } from '../data/exercises'
import { db, getProfile, saveProfile } from '../lib/db'
import { toDateStr } from '../lib/dates'
import type { BodyMetric, FoodEntry, FoodItem, MealType, StrengthExercise, Workout } from '../lib/types'

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return toDateStr(d)
}

function pickFood(name: string) {
  return FOOD_DB.find((f) => f.name.includes(name)) ?? FOOD_DB[0]
}

function itemOf(name: string, grams: number): FoodItem {
  const f = pickFood(name)
  const k = grams / 100
  return {
    name: f.name,
    grams,
    kcal: Math.round(f.per100g.kcal * k),
    protein: Math.round(f.per100g.protein * k * 10) / 10,
    carbs: Math.round(f.per100g.carbs * k * 10) / 10,
    fat: Math.round(f.per100g.fat * k * 10) / 10,
    fiber: Math.round((f.per100g.fiber ?? 0) * k * 10) / 10,
  }
}

const MEALS: { meal: MealType; plan: [string, number][] }[] = [
  { meal: 'breakfast', plan: [['燕麦', 60], ['牛奶', 250], ['鸡蛋', 100]] },
  { meal: 'lunch', plan: [['米饭', 200], ['鸡胸肉', 150], ['西兰花', 150]] },
  { meal: 'dinner', plan: [['米饭', 150], ['番茄炒蛋', 200], ['青菜', 150]] },
  { meal: 'snack', plan: [['酸奶', 150], ['香蕉', 100]] },
]

export async function seedDemo() {
  const today = toDateStr(new Date())

  await saveProfile({
    ...(await getProfile()),
    nickname: 'Rocky',
    sex: 'male',
    age: 24,
    heightCm: 178,
    weightKg: 71.6,
    goalWeightKg: 68,
    goal: 'lose',
    activity: 'moderate',
    weeklyTarget: 4,
    updatedAt: Date.now(),
  })

  // 30 天体重（缓慢下降 + 波动）
  const metrics: BodyMetric[] = []
  for (let i = 29; i >= 0; i -= 3) {
    const w = 73.2 - (29 - i) * 0.055 + (Math.sin(i) * 0.25)
    metrics.push({
      date: daysAgo(i),
      weightKg: Math.round((w + 0.9) * 10) / 10,
      bodyFatPct: Math.round((20 - (29 - i) * 0.05) * 10) / 10,
      createdAt: Date.now() - i * 86400000,
    })
  }

  // 14 天饮食（每天 3~4 餐，随机漏掉一餐制造真实感）
  const food: Omit<FoodEntry, 'id'>[] = []
  for (let i = 13; i >= 0; i--) {
    const date = daysAgo(i)
    const skip = i % 5 === 3 ? 'snack' : null
    for (const { meal, plan } of MEALS) {
      if (meal === skip) continue
      if (i === 0 && meal === 'dinner') continue // 今天还没吃晚饭
      const scale = 0.9 + ((i * 7) % 5) / 20
      const items = plan.map(([name, grams]) => itemOf(name, Math.round(grams * scale)))
      if (i % 4 === 1) items.push(itemOf('奶茶', 500))
      food.push({
        date,
        meal,
        items,
        source: i % 3 === 0 ? 'ai' : i % 3 === 1 ? 'search' : 'manual',
        createdAt: Date.parse(date + 'T08:00:00') + Math.random() * 3600000,
      })
    }
  }

  // 28 天训练：每周 3~4 次力量 + 2 次有氧
  const workouts: Omit<Workout, 'id'>[] = []
  for (let i = 27; i >= 1; i--) {
    const date = daysAgo(i)
    const dow = new Date(date).getDay()
    if ([1, 3, 5, 6].includes(dow)) {
      const pool = EXERCISES.filter((e) => ['chest', 'back', 'legs', 'shoulders'].includes(e.muscle))
      const chosen = [pool[(i * 3) % pool.length], pool[(i * 7 + 5) % pool.length]]
      const exercises: StrengthExercise[] = chosen.map((ex, k) => ({
        exerciseId: ex.id,
        name: ex.name,
        muscle: ex.muscle,
        sets: Array.from({ length: 3 }, (_, s) => ({
          weightKg: 20 + k * 15 + s * 2.5 + (27 - i) * 0.5,
          reps: 8 + ((s + k) % 4),
          done: true,
          rpe: null as number | null,
        })),
      }))
      const start = Date.parse(date + 'T19:00:00')
      workouts.push({
        date,
        type: 'strength',
        startAt: start,
        endAt: start + (48 + (i % 10)) * 60000,
        exercises,
        cardio: null,
        createdAt: start,
      })
    }
    if ([2, 6].includes(dow) && i % 2 === 1) {
      const act = CARDIO_ACTIVITIES[3]
      const start = Date.parse(date + 'T07:30:00')
      workouts.push({
        date,
        type: 'cardio',
        startAt: start,
        endAt: start + 32 * 60000,
        exercises: [],
        cardio: {
          activityId: act.id,
          name: act.name,
          durationMin: 32,
          distanceKm: 5.2,
          avgHr: 148,
          intensity: 'moderate',
          kcal: Math.round(act.met * 3.5 * 71.6 / 200 * 32),
        },
        createdAt: start,
      })
    }
  }

  await db.transaction('rw', db.foodEntries, db.workouts, db.bodyMetrics, async () => {
    await Promise.all([db.foodEntries.clear(), db.workouts.clear(), db.bodyMetrics.clear()])
    await db.foodEntries.bulkAdd(food as FoodEntry[])
    await db.workouts.bulkAdd(workouts as Workout[])
    await db.bodyMetrics.bulkAdd(metrics)
  })

  return {
    food: food.length,
    workouts: workouts.length,
    metrics: metrics.length,
    today,
  }
}
