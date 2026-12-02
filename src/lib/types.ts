/**
 * RepMosaic 全局数据模型
 * 所有页面 / 数据层 / 建议引擎都基于这里的类型。
 */

export type Sex = 'male' | 'female'
export type GoalType = 'lose' | 'maintain' | 'gain'
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'veryActive'
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack'
export type WorkoutType = 'strength' | 'cardio'
export type Intensity = 'low' | 'moderate' | 'high'

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: '早餐',
  lunch: '午餐',
  dinner: '晚餐',
  snack: '加餐',
}

export const GOAL_LABELS: Record<GoalType, string> = {
  lose: '减脂',
  maintain: '维持',
  gain: '增肌',
}

export const ACTIVITY_LABELS: Record<ActivityLevel, string> = {
  sedentary: '久坐少动',
  light: '轻度活动',
  moderate: '中等活动',
  active: '经常运动',
  veryActive: '高强度',
}

export const ACTIVITY_FACTORS: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  veryActive: 1.9,
}

/** 个人档案（单条，存在 settings 表的 profile 键里） */
export interface Profile {
  nickname: string
  sex: Sex
  age: number
  heightCm: number
  weightKg: number
  goalWeightKg: number
  goal: GoalType
  activity: ActivityLevel
  weeklyTarget: number // 每周计划训练次数
  updatedAt: number
}

export interface FoodItem {
  name: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber?: number
}

export interface FoodEntry {
  id?: number
  date: string // YYYY-MM-DD
  meal: MealType
  items: FoodItem[]
  photo?: string | null // 压缩后的 dataURL（约 30KB）
  source: 'ai' | 'search' | 'manual'
  note?: string
  createdAt: number
}

export interface StrengthSet {
  weightKg: number | null
  reps: number | null
  done: boolean
  rpe?: number | null
}

export interface StrengthExercise {
  exerciseId: string
  name: string
  muscle: string
  sets: StrengthSet[]
}

export interface CardioEntry {
  activityId: string
  name: string
  durationMin: number
  distanceKm: number | null
  avgHr: number | null
  intensity: Intensity
  kcal: number
}

export interface Workout {
  id?: number
  date: string
  type: WorkoutType
  startAt: number
  endAt: number
  exercises: StrengthExercise[]
  cardio: CardioEntry | null
  note?: string
  createdAt: number
}

export interface BodyMetric {
  id?: number
  date: string
  weightKg?: number | null
  bodyFatPct?: number | null
  waistCm?: number | null
  createdAt: number
}

/** 多模态 / 文本模型配置 */
export interface AiConfig {
  provider: string // 预设 id，如 'zhipu' | 'dashscope' | 'custom'
  baseUrl: string
  model: string
  apiKey: string
}

export interface AppSettings {
  ai: AiConfig
  theme: 'dark' | 'light' | 'auto'
  firstRun: boolean
}

/* ---------- 汇总类型 ---------- */
export interface MacroTotals {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber: number
}

export interface NutritionTargets {
  bmr: number
  tdee: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  waterMl: number
}

export interface DaySummary {
  date: string
  totals: MacroTotals
  entries: FoodEntry[]
}

/* ---------- 建议引擎 ---------- */
export type AdviceLevel = 'good' | 'warn' | 'bad' | 'info'

export interface AdviceItem {
  id: string
  level: AdviceLevel
  icon: string // lucide 图标名
  title: string
  body: string
  action?: { label: string; tab?: string }
}

export interface ScorePart {
  id: string
  label: string
  score: number // 0-100
  hint: string
}

export interface CoachReport {
  score: number
  parts: ScorePart[]
  advice: AdviceItem[]
  stats: {
    daysLogged: number
    workouts: number
    avgKcal: number
    avgProtein: number
    weightDelta: number | null
    streak: number
  }
}
