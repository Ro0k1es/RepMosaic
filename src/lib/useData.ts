import { useLiveQuery, getProfile, getSettings, foodEntriesBetween, workoutsBetween, bodyMetricsAll } from './db'
import type {
  AppSettings,
  BodyMetric,
  FoodEntry,
  Profile,
  Workout,
} from './types'
import { DEFAULT_PROFILE, DEFAULT_SETTINGS } from './db'
import { addDays, todayStr } from './dates'
import type { CoachInput } from './coach'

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

/** 近 14 天饮食 */
export function useRecentFood(days = 14): FoodEntry[] {
  const from = addDays(todayStr(), -(days - 1))
  const to = todayStr()
  return useLiveQuery(() => foodEntriesBetween(from, to), [days], []) as FoodEntry[]
}

/** 近 28 天训练 */
export function useRecentWorkouts(days = 28): Workout[] {
  const from = addDays(todayStr(), -(days - 1))
  const to = todayStr()
  return useLiveQuery(() => workoutsBetween(from, to), [days], []) as Workout[]
}

/** 全部体重/身体数据 */
export function useMetrics(): BodyMetric[] {
  return useLiveQuery(() => bodyMetricsAll(), [], []) as BodyMetric[]
}

/** 建议引擎所需的完整输入 */
export function useCoachInput(): CoachInput | null {
  const profile = useProfile()
  const food = useRecentFood(14)
  const workouts = useRecentWorkouts(28)
  const metrics = useMetrics()
  return { profile, food, workouts, metrics, today: todayStr() }
}
