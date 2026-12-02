import type {
  ActivityLevel,
  CardioEntry,
  FoodEntry,
  FoodItem,
  GoalType,
  MacroTotals,
  NutritionTargets,
  Profile,
  StrengthExercise,
  Workout,
} from './types'
import { ACTIVITY_FACTORS } from './types'

/* ───────────────────────── 基础代谢 / 每日消耗 ───────────────────────── */

/** Mifflin-St Jeor 公式（比 Harris-Benedict 更准） */
export function calcBMR(p: Pick<Profile, 'sex' | 'age' | 'heightCm' | 'weightKg'>): number {
  const base = 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age
  return Math.round(p.sex === 'male' ? base + 5 : base - 161)
}

export function calcTDEE(p: Profile): number {
  return Math.round(calcBMR(p) * ACTIVITY_FACTORS[p.activity as ActivityLevel])
}

/** 目标热量：减脂 -18%，增肌 +12%，维持 0；不低于 BMR*1.1 保底 */
export function calcKcalTarget(p: Profile): number {
  const tdee = calcTDEE(p)
  const pct = p.goal === 'lose' ? -0.18 : p.goal === 'gain' ? 0.12 : 0
  const bmr = calcBMR(p)
  return Math.max(Math.round(tdee * (1 + pct)), Math.round(bmr * 1.1))
}

/** 三大宏量目标（克） */
export function calcTargets(p: Profile): NutritionTargets {
  const bmr = calcBMR(p)
  const tdee = calcTDEE(p)
  const kcal = calcKcalTarget(p)

  // 蛋白质：减脂 2.0 g/kg，维持 1.6，增肌 1.8；体重低于 BMI 18.5 时上限放宽
  const proteinPerKg = p.goal === 'lose' ? 2.0 : p.goal === 'gain' ? 1.8 : 1.6
  const protein = Math.round(p.weightKg * proteinPerKg)
  // 脂肪：占总热量 25%~30%
  const fatPct = p.goal === 'lose' ? 0.25 : 0.27
  const fat = Math.round((kcal * fatPct) / 9)
  // 碳水：剩余热量
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4))

  return {
    bmr,
    tdee,
    kcal,
    protein,
    carbs,
    fat,
    waterMl: Math.round(p.weightKg * 33 + 400),
  }
}

/* ───────────────────────── 汇总 ───────────────────────── */

export const EMPTY_TOTALS: MacroTotals = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 }

export function itemTotals(i: FoodItem): MacroTotals {
  return {
    kcal: i.kcal,
    protein: i.protein,
    carbs: i.carbs,
    fat: i.fat,
    fiber: i.fiber ?? 0,
  }
}

export function sumTotals(list: MacroTotals[]): MacroTotals {
  return list.reduce(
    (a, b) => ({
      kcal: a.kcal + b.kcal,
      protein: a.protein + b.protein,
      carbs: a.carbs + b.carbs,
      fat: a.fat + b.fat,
      fiber: a.fiber + b.fiber,
    }),
    { ...EMPTY_TOTALS },
  )
}

export function entryTotals(e: FoodEntry): MacroTotals {
  return sumTotals(e.items.map(itemTotals))
}

export function dayTotals(entries: FoodEntry[]): MacroTotals {
  return sumTotals(entries.map(entryTotals))
}

/* ───────────────────────── 热量消耗估算 ───────────────────────── */

/**
 * 有氧消耗：kcal = MET × 3.5 × 体重(kg) / 200 × 分钟
 * 心率修正：若有平均心率，用 Keytel 公式估算（更贴近个人），再做折中。
 */
export function cardioKcal(met: number, weightKg: number, minutes: number): number {
  return Math.round(((met * 3.5 * weightKg) / 200) * minutes)
}

/** Keytel 公式：男性 ((-55.0969 + 0.6309HR + 0.1988W + 0.2017A)/4.184)×t(min) */
export function keytelKcal(
  hr: number,
  weightKg: number,
  age: number,
  minutes: number,
  sex: 'male' | 'female',
): number {
  const male = (-55.0969 + 0.6309 * hr + 0.1988 * weightKg + 0.2017 * age) / 4.184
  const female = (-20.4022 + 0.4472 * hr - 0.1263 * weightKg + 0.074 * age) / 4.184
  return Math.round((sex === 'male' ? male : female) * minutes)
}

export function estimateCardio(
  c: CardioEntry,
  met: number,
  weightKg: number,
  age = 25,
  sex: 'male' | 'female' = 'male',
): number {
  if (!c.durationMin) return 0
  const base = cardioKcal(met || 6, weightKg, c.durationMin)
  if (c.avgHr && c.avgHr > 80) {
    const k = keytelKcal(c.avgHr, weightKg, age, c.durationMin, sex)
    // 心率法优先，但限制在与 MET 估算 ±40% 的区间内，避免手表数据离谱
    return Math.round(Math.min(Math.max(k, base * 0.6), base * 1.4))
  }
  const factor = c.intensity === 'high' ? 1.15 : c.intensity === 'low' ? 0.85 : 1
  return Math.round(base * factor)
}

/** 力量训练消耗：按有效训练时长 × 平均 MET 5.0（中等强度抗阻） */
export function strengthKcal(durationMin: number, weightKg: number): number {
  return Math.round(((5.0 * 3.5 * weightKg) / 200) * durationMin)
}

export function workoutKcal(w: Workout, weightKg: number, age = 25, sex: 'male' | 'female' = 'male'): number {
  if (w.type === 'cardio' && w.cardio) {
    if (w.cardio.kcal > 0) return w.cardio.kcal
    return estimateCardio(w.cardio, 6, weightKg, age, sex)
  }
  const minutes = Math.max(10, Math.round((w.endAt - w.startAt) / 60000))
  return strengthKcal(minutes, weightKg)
}

/** 力量训练有效组数（完成的组） */
export function workingSets(exercises: StrengthExercise[]): number {
  return exercises.reduce((n, e) => n + e.sets.filter((s) => s.done).length, 0)
}

/** 总容量（吨）= Σ 重量 × 次数 */
export function totalVolume(exercises: StrengthExercise[]): number {
  let v = 0
  for (const e of exercises) {
    for (const s of e.sets) {
      if (s.done && s.weightKg && s.reps) v += s.weightKg * s.reps
    }
  }
  return Math.round(v)
}

/* ───────────────────────── 身体指标 ───────────────────────── */

export function bmi(weightKg: number, heightCm: number): number {
  if (!heightCm) return 0
  const h = heightCm / 100
  return Math.round((weightKg / (h * h)) * 10) / 10
}

export function bmiLabel(v: number): { text: string; tone: 'green' | 'yellow' | 'red' | 'blue' } {
  if (v < 18.5) return { text: '偏瘦', tone: 'blue' }
  if (v < 24) return { text: '正常', tone: 'green' }
  if (v < 28) return { text: '偏胖', tone: 'yellow' }
  return { text: '肥胖', tone: 'red' }
}

/** 每周合理体重变化（kg/周） */
export function weeklyRate(goal: GoalType, weightKg: number): number {
  const kg = weightKg || 70
  if (goal === 'lose') return Math.max(0.25, Math.min(0.9, kg * 0.007))
  if (goal === 'gain') return Math.max(0.15, Math.min(0.45, kg * 0.0035))
  return 0
}

/* ───────────────────────── 展示格式化 ───────────────────────── */

export function fmt0(n: number): string {
  return Math.round(n).toLocaleString('zh-CN')
}

export function fmt1(n: number): string {
  return (Math.round(n * 10) / 10).toLocaleString('zh-CN')
}

export function pct(a: number, b: number): number {
  if (!b) return 0
  return Math.max(0, Math.min(100, Math.round((a / b) * 100)))
}

export function fmtWeight(n: number): string {
  return (Math.round(n * 10) / 10).toFixed(1)
}
