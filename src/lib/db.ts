import Dexie, { liveQuery, type Table } from 'dexie'
import { useEffect, useRef, useState } from 'react'
import type {
  AiAccount,
  AppSettings,
  BodyMetric,
  FoodEntry,
  Profile,
  Workout,
} from './types'
import { todayStr } from './dates'
import { accountToConfig, getPreset, isAccountUsable, requiresApiKey } from './vision'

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
  aiAccounts: [],
  visionAccountId: undefined,
  coachAccountId: undefined,
  aiAutoFallback: true,
  theme: 'auto',
  firstRun: true,
}

/* ───────────────────────── 设置规范化 & 多账号迁移 ───────────────────────── */

function defaultAccountName(provider: string, idx: number): string {
  const preset = getPreset(provider)
  if (preset) return preset.name.split('（')[0].split('·')[0].trim()
  return provider && provider !== 'custom' ? provider : `API 账号 ${idx + 1}`
}

/**
 * 规范化设置并完成向后兼容迁移：
 * - 若旧版本（v0.1.0）只存在 `ai` 且有 apiKey（或免 Key 预设如 Ollama），自动迁成第一条 AiAccount；
 * - 若 `aiAccounts` 显式为空数组 `[]`（用户删空了所有账号），不再复活旧配置；
 * - 自动保证 `settings.ai` 与默认视觉账号保持同步。
 */
export function normalizeSettings(raw?: Partial<AppSettings> | null): AppSettings {
  const src = raw ?? {}
  const hasAccountsField = Array.isArray(src.aiAccounts)
  let accounts: AiAccount[] = []

  if (hasAccountsField) {
    accounts = (src.aiAccounts ?? []).map((a, idx) => {
      const provider = String(a?.provider || 'custom')
      const preset = getPreset(provider)
      return {
        id: String(a?.id || `acc_${idx + 1}`),
        name: String(a?.name || '').trim() || defaultAccountName(provider, idx),
        provider,
        baseUrl: String(a?.baseUrl ?? preset?.baseUrl ?? ''),
        apiKey: String(a?.apiKey ?? ''),
        model: String(a?.model ?? preset?.model ?? ''),
        enabled: a?.enabled !== false,
        supportsVision:
          typeof a?.supportsVision === 'boolean'
            ? a.supportsVision
            : (preset?.supportsVision ?? true),
        lastStatus: a?.lastStatus ?? 'unknown',
        lastTestedAt: a?.lastTestedAt,
        lastLatencyMs: a?.lastLatencyMs,
        lastError: a?.lastError,
      }
    })
  } else if (src.ai) {
    const provider = String(src.ai.provider || 'zhipu')
    const preset = getPreset(provider)
    const baseUrl = String(src.ai.baseUrl || preset?.baseUrl || '')
    const model = String(src.ai.model || preset?.model || '')
    const apiKey = String(src.ai.apiKey ?? '')
    const shouldMigrate =
      Boolean(apiKey.trim()) ||
      (!requiresApiKey(provider, baseUrl) && Boolean(baseUrl.trim()) && Boolean(model.trim()))
    if (shouldMigrate) {
      accounts = [
        {
          id: 'acc_migrated',
          name: defaultAccountName(provider, 0),
          provider,
          baseUrl,
          apiKey,
          model,
          enabled: true,
          supportsVision: preset?.supportsVision ?? true,
          lastStatus: 'unknown',
        },
      ]
    }
  }

  const visionCandidate =
    accounts.find((a) => a.id === src.visionAccountId && a.supportsVision && isAccountUsable(a)) ??
    accounts.find((a) => a.supportsVision && isAccountUsable(a)) ??
    accounts.find((a) => a.id === src.visionAccountId && a.supportsVision) ??
    accounts.find((a) => a.supportsVision)
  const visionAccountId = visionCandidate?.id

  const coachCandidate =
    accounts.find((a) => a.id === src.coachAccountId && isAccountUsable(a)) ??
    accounts.find((a) => isAccountUsable(a)) ??
    accounts.find((a) => a.id === src.coachAccountId) ??
    accounts[0]
  const coachAccountId = coachCandidate?.id

  const syncAccount =
    accounts.find((a) => a.id === visionAccountId && isAccountUsable(a)) ??
    accounts.find((a) => a.supportsVision && isAccountUsable(a)) ??
    accounts.find((a) => isAccountUsable(a)) ??
    visionCandidate ??
    accounts[0]

  const ai = syncAccount
    ? accountToConfig(syncAccount)
    : hasAccountsField
      ? { ...DEFAULT_SETTINGS.ai, apiKey: '' }
      : { ...DEFAULT_SETTINGS.ai, ...(src.ai ?? {}) }

  const theme =
    src.theme === 'dark' || src.theme === 'light' || src.theme === 'auto' ? src.theme : 'auto'

  return {
    ai,
    aiAccounts: accounts,
    visionAccountId,
    coachAccountId,
    aiAutoFallback: src.aiAutoFallback !== false,
    theme,
    firstRun: src.firstRun !== undefined ? Boolean(src.firstRun) : true,
  }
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

export async function getSettings(): Promise<AppSettings> {
  const row = await db.meta.get('settings')
  return normalizeSettings(row?.value as Partial<AppSettings> | undefined)
}

export async function saveSettings(s: AppSettings): Promise<void> {
  await setMeta('settings', normalizeSettings(s))
}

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
  apiKeysIncluded?: boolean
  profile: Profile
  settings: AppSettings
  foodEntries: FoodEntry[]
  workouts: Workout[]
  bodyMetrics: BodyMetric[]
}

export async function exportBackup(opts?: { includeApiKeys?: boolean }): Promise<BackupFile> {
  const includeKeys = opts?.includeApiKeys ?? false
  const settings = await getSettings()
  const exportedSettings: AppSettings = includeKeys
    ? settings
    : {
        ...settings,
        ai: { ...settings.ai, apiKey: '' },
        aiAccounts: (settings.aiAccounts ?? []).map((acc) => ({ ...acc, apiKey: '' })),
      }

  return {
    app: 'repmosaic',
    version: 1,
    exportedAt: new Date().toISOString(),
    apiKeysIncluded: includeKeys,
    profile: await getProfile(),
    settings: exportedSettings,
    foodEntries: await db.foodEntries.toArray(),
    workouts: await db.workouts.toArray(),
    bodyMetrics: await db.bodyMetrics.toArray(),
  }
}

export async function importBackup(
  data: BackupFile,
  mode: 'replace' | 'merge' = 'replace',
): Promise<{ missingKeysCount: number }> {
  if (!data || data.app !== 'repmosaic') throw new Error('不是有效的 RepMosaic 备份文件')
  if (data.foodEntries != null && !Array.isArray(data.foodEntries)) {
    throw new Error('备份中的饮食记录格式无效')
  }
  if (data.workouts != null && !Array.isArray(data.workouts)) {
    throw new Error('备份中的训练记录格式无效')
  }
  if (data.bodyMetrics != null && !Array.isArray(data.bodyMetrics)) {
    throw new Error('备份中的身体数据格式无效')
  }

  let missingKeysCount = 0

  await db.transaction('rw', db.foodEntries, db.workouts, db.bodyMetrics, db.meta, async () => {
    const existingSettings = await getSettings()

    if (mode === 'replace') {
      await Promise.all([db.foodEntries.clear(), db.workouts.clear(), db.bodyMetrics.clear()])
    }
    if (data.profile) await setMeta('profile', { ...DEFAULT_PROFILE, ...data.profile })

    if (data.settings) {
      const normalized = normalizeSettings(data.settings)
      const existingList = existingSettings.aiAccounts ?? []
      const mergedAccounts = (normalized.aiAccounts ?? []).map((acc) => {
        if (acc.apiKey.trim()) return acc
        const matched = existingList.find(
          (ex) =>
            ex.apiKey.trim() &&
            (ex.id === acc.id || (ex.provider === acc.provider && ex.baseUrl === acc.baseUrl)),
        )
        return matched ? { ...acc, apiKey: matched.apiKey } : acc
      })
      const finalSettings = normalizeSettings({
        ...normalized,
        aiAccounts: mergedAccounts,
        firstRun: false,
      })
      missingKeysCount = (finalSettings.aiAccounts ?? []).filter(
        (a) => requiresApiKey(a.provider, a.baseUrl) && !a.apiKey.trim(),
      ).length
      await setMeta('settings', finalSettings)
    } else {
      await setMeta('settings', { ...existingSettings, firstRun: false })
    }

    if (data.foodEntries?.length) {
      await db.foodEntries.bulkAdd(
        data.foodEntries.map(({ id: _id, ...rest }) => rest as FoodEntry),
      )
    }
    if (data.workouts?.length) {
      await db.workouts.bulkAdd(data.workouts.map(({ id: _id, ...rest }) => rest as Workout))
    }
    if (data.bodyMetrics?.length) {
      // 保持「同一天只保留一条」不变量
      const byDate = new Map<string, Omit<BodyMetric, 'id'>>()
      for (const m of data.bodyMetrics) {
        if (!m?.date) continue
        const { id: _id, ...rest } = m
        byDate.set(m.date, rest)
      }
      if (mode === 'replace') {
        await db.bodyMetrics.bulkAdd(Array.from(byDate.values()) as BodyMetric[])
      } else {
        for (const metric of byDate.values()) {
          const exist = await db.bodyMetrics.where('date').equals(metric.date).first()
          if (exist?.id) await db.bodyMetrics.update(exist.id, metric)
          else await db.bodyMetrics.add(metric as BodyMetric)
        }
      }
    }
  })

  return { missingKeysCount }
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
