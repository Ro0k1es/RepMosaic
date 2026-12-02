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

/** 多模态 / 文本模型配置（单配置形状，供调用层使用） */
export interface AiConfig {
  provider: string // 预设 id，如 'zhipu' | 'dashscope' | 'openrouter' | 'custom'
  baseUrl: string
  model: string
  apiKey: string
}

/** 单个已关联的 API 账号（可配置多个，按场景分别指定默认） */
export interface AiAccount {
  id: string
  name: string // 账号别名，如「智谱免费主力」「百炼中餐」「公司中转」
  provider: string
  baseUrl: string
  apiKey: string
  model: string
  enabled: boolean
  supportsVision: boolean // 是否支持拍照识食（如 DeepSeek 仅文本为 false）
  lastStatus?: 'ok' | 'error' | 'unknown'
  lastTestedAt?: number
  lastLatencyMs?: number
  lastError?: string
}

export interface AppSettings {
  ai: AiConfig // 与当前默认视觉账号（或首个可用账号）保持同步，向后兼容旧版结构
  aiAccounts?: AiAccount[]
  visionAccountId?: string // 拍照识食默认账号 ID
  coachAccountId?: string // AI 教练默认账号 ID
  aiAutoFallback?: boolean // 默认 true：429/5xx/超时时自动切备用启用视觉账号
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
    workouts: number // 近 14 天训练次数
    weekWorkouts: number // 本自然周（周一至今）训练次数
    avgKcal: number
    avgProtein: number
    weightDelta: number | null
    streak: number
  }
}
