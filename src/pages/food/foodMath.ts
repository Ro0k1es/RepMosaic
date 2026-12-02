/**
 * 饮食页纯计算工具
 * ------------------------------------------------------------------
 * 这里的函数不依赖 React / 数据库，只做「克数 ↔ 营养值」的换算和展示文案，
 * 方便单独验证，也避免各个弹层里各写一套换算逻辑。
 *
 * 换算约定：
 *   1. 存进数据库的 FoodItem 记录的是「这一份（grams 克）」的营养值，不是每 100g；
 *   2. 为了在用户改克数时联动重算，编辑态额外保留 per100（每 100g 系数）；
 *   3. 所有重算都以 per100 为基准，所以反复加减克数不会累积误差。
 */
import type { FoodItem, MealType } from '../../lib/types'
import { fmt0 } from '../../lib/nutrition'
import type { RecognizedItem } from '../../lib/vision'

/** 餐次的固定展示顺序：早餐 → 午餐 → 晚餐 → 加餐 */
export const MEAL_ORDER: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack']

/** 每 100g 的营养值（改克数时的换算基准） */
export interface NutritionPer100 {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber?: number
}

/** 一份食物（某个克数下）的营养值 */
export interface NutritionValues {
  kcal: number
  protein: number
  carbs: number
  fat: number
  fiber?: number
}

/**
 * 编辑中的食物条目。
 * per100 是「每 100g 系数」，grams 变化时都用它重新算，反复调整不会漂移。
 */
export interface EditableItem extends NutritionValues {
  name: string
  grams: number
  per100: NutritionPer100
  confidence?: number
}

/** 保留 1 位小数 */
export function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** 把数字夹在 [min, max] 里；传入 NaN 时回落到 min */
export function clampNumber(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min
  return Math.min(max, Math.max(min, n))
}

/**
 * 每 100g 系数：由「某个份量下的营养值」反推。
 * 例：一份 150g 的番茄炒蛋 260 kcal → 每 100g ≈ 173.3 kcal。
 * grams 异常（0 / 负数 / NaN）时按 1:1 处理，避免出现 Infinity。
 */
export function per100From(grams: number, values: NutritionValues): NutritionPer100 {
  const factor = Number.isFinite(grams) && grams > 0 ? 100 / grams : 1
  return {
    kcal: values.kcal * factor,
    protein: values.protein * factor,
    carbs: values.carbs * factor,
    fat: values.fat * factor,
    fiber: values.fiber === undefined ? undefined : values.fiber * factor,
  }
}

/**
 * 用「每 100g 系数」算出任意克数下的营养值。
 * 热量取整（千卡不显示小数），三大营养素保留 1 位小数。
 */
export function scalePer100(per100: NutritionPer100, grams: number): NutritionValues {
  const ratio = (Number.isFinite(grams) ? Math.max(0, grams) : 0) / 100
  return {
    kcal: Math.round(per100.kcal * ratio),
    protein: round1(per100.protein * ratio),
    carbs: round1(per100.carbs * ratio),
    fat: round1(per100.fat * ratio),
    fiber: per100.fiber === undefined ? undefined : round1(per100.fiber * ratio),
  }
}

/** 已有记录项 → 可编辑项（每 100g 系数从它当前的数值反推） */
export function editableFromItem(item: FoodItem): EditableItem {
  const per100 = per100From(item.grams, item)
  return {
    name: item.name,
    grams: item.grams,
    per100,
    ...scalePer100(per100, item.grams),
  }
}

/** 视觉模型识别结果 → 可编辑项（per100 由识别出的份量反推） */
export function editableFromRecognized(item: RecognizedItem): EditableItem {
  const per100 = per100From(item.grams, item)
  return {
    name: item.name,
    grams: item.grams,
    per100,
    kcal: Math.round(item.kcal),
    protein: round1(item.protein),
    carbs: round1(item.carbs),
    fat: round1(item.fat),
    confidence: item.confidence,
  }
}

/** 改克数：以 per100 为基准重算营养值（Stepper / 手输都走这里） */
export function applyGrams(item: EditableItem, grams: number): EditableItem {
  const g = Math.round(clampNumber(grams, 0, 5000))
  return {
    name: item.name,
    grams: g,
    per100: item.per100,
    confidence: item.confidence,
    ...scalePer100(item.per100, g),
  }
}

/** 补加或修正热量时重算每 100g 系数（蛋白/碳水/脂肪按原比例微调或保留） */
export function applyKcal(item: EditableItem, kcal: number): EditableItem {
  const nextKcal = Math.round(clampNumber(kcal, 0, 5000))
  const ratio = item.kcal > 0 ? nextKcal / item.kcal : 1
  const nextValues: NutritionValues = {
    kcal: nextKcal,
    protein: item.kcal > 0 ? round1(item.protein * ratio) : item.protein,
    carbs: item.kcal > 0 ? round1(item.carbs * ratio) : item.carbs,
    fat: item.kcal > 0 ? round1(item.fat * ratio) : item.fat,
    fiber: item.fiber,
  }
  return {
    ...item,
    ...nextValues,
    per100: per100From(item.grams || 100, nextValues),
  }
}

/** 可编辑项 → 存库用的 FoodItem */
export function toFoodItem(item: EditableItem): FoodItem {
  return {
    name: item.name.trim() || '未命名食物',
    grams: item.grams,
    kcal: item.kcal,
    protein: item.protein,
    carbs: item.carbs,
    fat: item.fat,
    fiber: item.fiber,
  }
}

/** 记录标题：单项直接用食物名，多项用「A、B 等 N 项」 */
export function entryTitle(items: FoodItem[]): string {
  if (items.length === 0) return '空记录'
  if (items.length === 1) return items[0].name || '未命名食物'
  const head = items
    .slice(0, 2)
    .map((i) => i.name || '未命名食物')
    .join('、')
  return `${head} 等 ${items.length} 项`
}

/** 所有 item 的总克数 */
export function totalGrams(items: Array<{ grams: number }>): number {
  return items.reduce((sum, i) => sum + (Number.isFinite(i.grams) ? i.grams : 0), 0)
}

/** 所有 item 的总热量 */
export function totalKcal(items: Array<{ kcal: number }>): number {
  return items.reduce((sum, i) => sum + (Number.isFinite(i.kcal) ? i.kcal : 0), 0)
}

/** 记录副标题：单项「150 g」，多项「3 项 · 共 380 g」 */
export function entrySubtitle(entry: { items: FoodItem[] }): string {
  const items = entry.items
  if (items.length === 0) return '没有食物'
  if (items.length === 1) return `${fmt0(items[0].grams)} g`
  return `${items.length} 项 · 共 ${fmt0(totalGrams(items))} g`
}

/** 按小时猜餐次：10 点前早餐，15 点前午餐，21 点前晚餐，其余算加餐 */
export function guessMeal(hour = new Date().getHours()): MealType {
  if (hour < 10) return 'breakfast'
  if (hour < 15) return 'lunch'
  if (hour < 21) return 'dinner'
  return 'snack'
}

/**
 * 三大宏量营养素的热量占比（蛋白/碳水 4 kcal/g，脂肪 9 kcal/g）。
 * 百分比取整，且合计保证 100%（脂肪吃掉取整误差，避免出现 99% 或 101%）。
 */
export function macroPercents(
  protein: number,
  carbs: number,
  fat: number,
): { protein: number; carbs: number; fat: number } {
  const pK = Math.max(0, protein) * 4
  const cK = Math.max(0, carbs) * 4
  const fK = Math.max(0, fat) * 9
  const total = pK + cK + fK
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 }
  const p = Math.round((pK / total) * 100)
  const c = Math.round((cK / total) * 100)
  return { protein: p, carbs: c, fat: Math.max(0, 100 - p - c) }
}
