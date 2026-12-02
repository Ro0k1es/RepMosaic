/**
 * 力量训练「训练中」状态的纯函数与草稿类型。
 *
 * 训练中的数据只存在于组件 state（DraftSet 用字符串保存原始输入，
 * 这样输入框可以直接编辑、允许清空/小数点），保存时再一次性转成
 * db 里的 StrengthExercise / StrengthSet。
 */
import { totalVolume, workingSets } from '../../lib/nutrition'
import type { Intensity, StrengthExercise, StrengthSet } from '../../lib/types'
import { MUSCLE_LABELS, type Exercise, type MuscleGroup } from './catalog'

let seq = 0

/** 草稿行的稳定 key（不持久化，仅用于 React 列表） */
export function uid(prefix = 'x'): string {
  seq += 1
  return `${prefix}-${seq}-${Math.random().toString(36).slice(2, 7)}`
}

/* ───────────────────────── 草稿类型 ───────────────────────── */

export interface DraftSet {
  id: string
  weight: string
  reps: string
  done: boolean
}

export interface DraftExercise {
  id: string
  exerciseId: string
  name: string
  muscle: MuscleGroup
  restSec: number
  collapsed: boolean
  sets: DraftSet[]
}

/** 新建一组空数据；可带入上一组的重量/次数 */
export function emptyDraftSet(weight = '', reps = ''): DraftSet {
  return { id: uid('set'), weight, reps, done: false }
}

/** 从动作库条目按默认组数 / 次数初始化一个动作 */
export function draftFromExercise(e: Exercise): DraftExercise {
  const count = Math.max(1, Math.round(e.defaultSets) || 1)
  const reps = String(Math.max(1, Math.round(e.defaultReps) || 8))
  return {
    id: uid('ex'),
    exerciseId: e.id,
    name: e.name,
    muscle: e.muscle,
    restSec: Math.max(15, Math.round(e.restSec) || 90),
    collapsed: false,
    sets: Array.from({ length: count }, () => emptyDraftSet('', reps)),
  }
}

/* ───────────────────────── 输入解析（0.5kg 步进） ───────────────────────── */

/** 重量：支持 0.5kg 步进，空 / 非法返回 null */
export function parseWeight(text: string): number | null {
  const n = parseFloat(text.replace(/[^\d.]/g, ''))
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(999, Math.round(n * 2) / 2)
}

/** 次数：正整数，空 / 非法返回 null */
export function parseReps(text: string): number | null {
  const n = parseInt(text.replace(/[^\d]/g, ''), 10)
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(999, n)
}

/** 失焦时把重量输入对齐到 0.5kg 步进（如 62.3 → 62.5） */
export function normalizeWeightInput(text: string): string {
  const n = parseWeight(text)
  return n == null ? '' : String(n)
}

export function normalizeRepsInput(text: string): string {
  const n = parseReps(text)
  return n == null ? '' : String(n)
}

/** 输入过程中的轻量清洗：重量只留数字和一个小数点 */
export function sanitizeWeightText(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, '')
  const dot = cleaned.indexOf('.')
  if (dot < 0) return cleaned
  return cleaned.slice(0, dot + 1) + cleaned.slice(dot + 1).replace(/\./g, '')
}

/* ───────────────────────── 草稿 → 数据库实体 ───────────────────────── */

/** 只保留「至少完成一组」的动作，避免留下空动作 */
export function draftToStrength(list: DraftExercise[]): StrengthExercise[] {
  return list
    .map<StrengthExercise>((ex) => ({
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscle: ex.muscle,
      sets: ex.sets.map<StrengthSet>((s) => ({
        weightKg: parseWeight(s.weight),
        reps: parseReps(s.reps),
        done: s.done,
      })),
    }))
    .filter((ex) => ex.sets.some((s) => s.done))
}

/** 实时总容量（kg）= Σ 已完成的重量 × 次数 */
export const draftVolume = (list: DraftExercise[]): number => totalVolume(draftToStrength(list))

/** 实时已完成组数 */
export const draftWorkingSets = (list: DraftExercise[]): number =>
  workingSets(draftToStrength(list))

/** 训练时长（分钟，向上取整，至少 1 分钟） */
export function minutesBetween(startAt: number, endAt: number): number {
  return Math.max(1, Math.round((endAt - startAt) / 60000))
}

/* ───────────────────────── 展示辅助 ───────────────────────── */

/** 需要按固定顺序展示的部位（与动作库枚举一致） */
export const MUSCLE_ORDER: MuscleGroup[] = [
  'chest',
  'back',
  'legs',
  'glutes',
  'shoulders',
  'arms',
  'core',
  'fullbody',
]

export const INTENSITY_LABELS: Record<Intensity, string> = {
  low: '轻松',
  moderate: '中等',
  high: '高强度',
}

/** db 里的 muscle 是 string，取不到标签时回退原值 */
export function muscleLabel(muscle: string): string {
  return muscle in MUSCLE_LABELS ? MUSCLE_LABELS[muscle as MuscleGroup] : muscle
}

/** 去重后的肌群摘要，如「胸 + 背」；没有值时回退「力量训练」 */
export function muscleSummary(muscles: string[], max = 2): string {
  const labels: string[] = []
  for (const m of muscles) {
    const label = muscleLabel(m)
    if (label && !labels.includes(label)) labels.push(label)
  }
  if (!labels.length) return '力量训练'
  return labels.slice(0, max).join(' + ')
}
