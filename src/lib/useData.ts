import { useEffect, useState } from 'react'
import {
  useLiveQuery,
  getProfile,
  getSettings,
  foodEntriesBetween,
  workoutsBetween,
  bodyMetricsAll,
} from './db'
import type { AppSettings, BodyMetric, FoodEntry, Profile, Workout } from './types'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from './db'
import { addDays, msUntilMidnight, todayStr } from './dates'
import type { CoachInput } from './coach'

/** 响应式本地日期 YYYY-MM-DD：跨零点及切回前台时自动刷新 */
export function useTodayStr(): string {
  const [today, setToday] = useState(() => todayStr())

  useEffect(() => {
    const sync = () => {
      const next = todayStr()
      setToday((prev) => (prev === next ? prev : next))
    }
    let timer = 0
    const armMidnight = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(() => {
        sync()
        armMidnight()
      }, msUntilMidnight())
    }
    armMidnight()

    const onVisible = () => {
      if (document.visibilityState === 'visible') sync()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', sync)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', sync)
    }
  }, [])

  return today
}

/** 个人档案（实时） */
export function useProfile(): Profile {
  return useLiveQuery(() => getProfile(), [], DEFAULT_PROFILE) ?? DEFAULT_PROFILE
}

/** 设置（实时） */
export function useSettings(): AppSettings {
  return useLiveQuery(() => getSettings(), [], DEFAULT_SETTINGS) ?? DEFAULT_SETTINGS
}

/** 某一天的饮食 + 训练 */
export function useDay(date: string) {
  return useLiveQuery(
    async () => {
      const [food, workouts] = await Promise.all([
        foodEntriesBetween(date, date),
        workoutsBetween(date, date),
      ])
      return { food, workouts }
    },
    [date],
    { food: [] as FoodEntry[], workouts: [] as Workout[] },
  ) as { food: FoodEntry[]; workouts: Workout[] }
}

/** 近 N 天饮食 */
export function useRecentFood(days = 14): FoodEntry[] {
  const to = useTodayStr()
  const from = addDays(to, -(days - 1))
  return useLiveQuery(() => foodEntriesBetween(from, to), [from, to], []) as FoodEntry[]
}

/** 近 N 天训练 */
export function useRecentWorkouts(days = 28): Workout[] {
  const to = useTodayStr()
  const from = addDays(to, -(days - 1))
  return useLiveQuery(() => workoutsBetween(from, to), [from, to], []) as Workout[]
}

/** 全部体重/身体数据 */
export function useMetrics(): BodyMetric[] {
  return useLiveQuery(() => bodyMetricsAll(), [], []) as BodyMetric[]
}

/** 建议引擎所需的完整输入（取近 60 天以完整计算连续记录天数 streak） */
export function useCoachInput(): CoachInput | null {
  const today = useTodayStr()
  const profile = useProfile()
  const food = useRecentFood(60)
  const workouts = useRecentWorkouts(60)
  const metrics = useMetrics()
  return { profile, food, workouts, metrics, today }
}
