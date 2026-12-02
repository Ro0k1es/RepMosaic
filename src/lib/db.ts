import Dexie, { liveQuery, type Table } from 'dexie'
import { useEffect, useRef, useState } from 'react'
import type {
  AppSettings,
  BodyMetric,
  FoodEntry,
  Profile,
  Workout,
} from './types'
import { todayStr } from './dates'

/* ───────────────────────── 数据库 ───────────────────────── */

class FitDB extends Dexie {
  foodEntries!: Table<FoodEntry, number>
  workouts!: Table<Workout, number>
  bodyMetrics!: Table<BodyMetric, number>
  meta!: Table<{ key: string; value: unknown }, string>

  constructor() {
    super('repmosaic')
    this.version(1).stores({
      foodEntries: '++id, date, meal, createdAt',
      workouts: '++id, date, type, startAt',
      bodyMetrics: '++id, date, createdAt',
      meta: 'key',
    })
  }
}

export const db = new FitDB()

/* ───────────────────────── 默认值 ───────────────────────── */

export const DEFAULT_PROFILE: Profile = {
  nickname: '',
  sex: 'male',
  age: 25,
  heightCm: 175,
  weightKg: 70,
  goalWeightKg: 70,
  goal: 'maintain',
  activity: 'moderate',
  weeklyTarget: 4,
  updatedAt: 0,
}

export const DEFAULT_SETTINGS: AppSettings = {
  ai: {
    provider: 'zhipu',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6v-flash',
    apiKey: '',
  },
  theme: 'auto',
  firstRun: true,
}

/* ───────────────────────── 读写封装 ───────────────────────── */

async function getMeta<T>(key: string, fallback: T): Promise<T> {
  const row = await db.meta.get(key)
  return row ? ({ ...fallback, ...(row.value as object) } as T) : fallback
}

async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

export const getProfile = () => getMeta<Profile>('profile', DEFAULT_PROFILE)
export const saveProfile = (p: Profile) => setMeta('profile', { ...p, updatedAt: Date.now() })

export const getSettings = () => getMeta<AppSettings>('settings', DEFAULT_SETTINGS)
export const saveSettings = (s: AppSettings) => setMeta('settings', s)

/* ── 饮食 ── */
export async function addFoodEntry(e: Omit<FoodEntry, 'id'>): Promise<number> {
  return (await db.foodEntries.add(e as FoodEntry)) as number
}

export async function updateFoodEntry(id: number, patch: Partial<FoodEntry>) {
  await db.foodEntries.update(id, patch)
}

export async function deleteFoodEntry(id: number) {
  await db.foodEntries.delete(id)
}

export const foodEntriesOfDate = (date: string) =>
  db.foodEntries.where('date').equals(date).toArray()

export const foodEntriesBetween = (from: string, to: string) =>
  db.foodEntries.where('date').between(from, to, true, true).toArray()

export const allFoodEntries = () => db.foodEntries.toArray()

/* ── 训练 ── */
export async function addWorkout(w: Omit<Workout, 'id'>): Promise<number> {
  return (await db.workouts.add(w as Workout)) as number
}

export async function updateWorkout(id: number, patch: Partial<Workout>) {
  await db.workouts.update(id, patch)
}

export async function deleteWorkout(id: number) {
  await db.workouts.delete(id)
}

export const workoutsOfDate = (date: string) =>
  db.workouts.where('date').equals(date).toArray()

export const workoutsBetween = (from: string, to: string) =>
  db.workouts.where('date').between(from, to, true, true).toArray()

export const allWorkouts = () => db.workouts.orderBy('startAt').reverse().toArray()

/* ── 身体数据 ── */
export async function saveBodyMetric(m: Omit<BodyMetric, 'id'>): Promise<number> {
  // 同一天只保留一条：有则覆盖
  const exist = await db.bodyMetrics.where('date').equals(m.date).first()
  if (exist?.id) {
    await db.bodyMetrics.update(exist.id, { ...m, createdAt: Date.now() })
    return exist.id
  }
  return (await db.bodyMetrics.add(m as BodyMetric)) as number
}

export async function deleteBodyMetric(id: number) {
  await db.bodyMetrics.delete(id)
}

export const bodyMetricsAll = () => db.bodyMetrics.orderBy('date').toArray()

/* ── 初始化 & 备份 ── */
export async function ensureFirstRun(): Promise<{ firstRun: boolean }> {
  const s = await getSettings()
  const hasAny =
    (await db.foodEntries.count()) + (await db.workouts.count()) > 0 ||
    (await db.bodyMetrics.count()) > 0
  return { firstRun: s.firstRun && !hasAny }
}

export interface BackupFile {
  app: 'repmosaic'
  version: 1
  exportedAt: string
  profile: Profile
  settings: AppSettings
  foodEntries: FoodEntry[]
  workouts: Workout[]
  bodyMetrics: BodyMetric[]
}

export async function exportBackup(): Promise<BackupFile> {
  return {
    app: 'repmosaic',
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: await getProfile(),
    settings: await getSettings(),
    foodEntries: await db.foodEntries.toArray(),
    workouts: await db.workouts.toArray(),
    bodyMetrics: await db.bodyMetrics.toArray(),
  }
}

export async function importBackup(data: BackupFile, mode: 'replace' | 'merge' = 'replace') {
  if (!data || data.app !== 'repmosaic') throw new Error('不是有效的 RepMosaic 备份文件')
  await db.transaction('rw', db.foodEntries, db.workouts, db.bodyMetrics, db.meta, async () => {
    if (mode === 'replace') {
      await Promise.all([db.foodEntries.clear(), db.workouts.clear(), db.bodyMetrics.clear()])
    }
    if (data.profile) await setMeta('profile', data.profile)
    if (data.settings) await setMeta('settings', data.settings)
    if (data.foodEntries?.length) {
      await db.foodEntries.bulkAdd(
        data.foodEntries.map(({ id: _id, ...rest }) => rest as FoodEntry),
      )
    }
    if (data.workouts?.length) {
      await db.workouts.bulkAdd(data.workouts.map(({ id: _id, ...rest }) => rest as Workout))
    }
    if (data.bodyMetrics?.length) {
      await db.bodyMetrics.bulkAdd(
        (data.bodyMetrics ?? []).map(({ id: _id, ...rest }) => rest as BodyMetric),
      )
    }
    await setMeta('settings', { ...(data.settings ?? DEFAULT_SETTINGS), firstRun: false })
  })
}

export async function clearAllData() {
  await db.transaction('rw', db.foodEntries, db.workouts, db.bodyMetrics, db.meta, async () => {
    await Promise.all([db.foodEntries.clear(), db.workouts.clear(), db.bodyMetrics.clear()])
    await db.meta.clear()
  })
}

/* ───────────────────────── React：数据订阅 ───────────────────────── */

/**
 * 基于 Dexie liveQuery 的订阅式查询：
 * 数据一旦变化（增删改），UI 自动刷新，不需要手动 refresh。
 */
export function useLiveQuery<T>(
  querier: () => Promise<T> | T,
  deps: unknown[] = [],
  initial?: T,
): T | undefined {
  const [value, setValue] = useState<T | undefined>(initial)
  const fnRef = useRef(querier)
  fnRef.current = querier

  useEffect(() => {
    const sub = liveQuery(() => fnRef.current()).subscribe({
      next: (v) => setValue(v),
      error: (e) => console.error('[liveQuery]', e),
    })
    return () => sub.unsubscribe()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  return value
}

/* 常用组合 hook：一次拿到今天的数据 */
export function useToday() {
  return useLiveQuery(
    async () => {
      const date = todayStr()
      const [entries, workouts, profile] = await Promise.all([
        foodEntriesOfDate(date),
        workoutsOfDate(date),
        getProfile(),
      ])
      return { date, entries, workouts, profile }
    },
    [],
  )
}
