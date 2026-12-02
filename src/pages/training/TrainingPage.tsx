/**
 * 训练页（力量 + 有氧）入口。
 *
 * - 顶部 chip：力量 / 有氧 / 记录。
 * - 数据通过 useLiveQuery 订阅：全部训练（历史）+ 本周训练 + 档案；
 *   写入统一走 db.ts（addWorkout / deleteWorkout），UI 自动刷新。
 * - 力量区块始终挂载（非当前 tab 时仅隐藏），保证训练中的会话在切换
 *   chip 时不会被卸载丢失；有氧表单与历史列表按需渲染。
 */
import { useEffect, useState } from 'react'
import { PageHead, Pill, Tabs, useToast } from '../../components/ui'
import {
  allWorkouts,
  DEFAULT_PROFILE,
  getProfile,
  useLiveQuery,
  workoutsBetween,
} from '../../lib/db'
import { startOfWeek } from '../../lib/dates'
import { useTodayStr } from '../../lib/useData'
import CardioForm from './CardioForm'
import HistoryList from './HistoryList'
import StrengthHome from './StrengthHome'
import StrengthSession from './StrengthSession'

type TrainingTab = 'strength' | 'cardio' | 'history'

const TABS: { value: TrainingTab; label: string }[] = [
  { value: 'strength', label: '力量' },
  { value: 'cardio', label: '有氧' },
  { value: 'history', label: '记录' },
]

export default function TrainingPage({
  onTrainingChange,
}: {
  onTrainingChange?: (active: boolean) => void
}) {
  const toast = useToast()
  const today = useTodayStr()
  const [tab, setTab] = useState<TrainingTab>('strength')
  const [training, setTraining] = useState(false)

  useEffect(() => {
    onTrainingChange?.(training)
  }, [training, onTrainingChange])

  const data = useLiveQuery(async () => {
    const [all, week, profile] = await Promise.all([
      allWorkouts(),
      workoutsBetween(startOfWeek(today), today),
      getProfile(),
    ])
    return { all, week, profile }
  }, [today])

  const workouts = data?.all ?? []
  const week = data?.week ?? []
  const profile = data?.profile ?? DEFAULT_PROFILE

  const lastStrength = workouts.find((w) => w.type === 'strength') ?? null
  const weeklyTarget = Math.max(1, profile.weeklyTarget)

  function startTraining() {
    setTraining(true)
    setTab('strength')
    toast('开始训练，加油！')
  }

  return (
    <>
      <PageHead
        title="训练"
        sub={`本周 ${week.length} / ${weeklyTarget} 次 · 力量与有氧都记在这里`}
        right={
          <Pill tone={training ? 'green' : 'brand'} lg>
            {training ? '训练中' : '动起来'}
          </Pill>
        }
      />

      <Tabs tabs={TABS} value={tab} onChange={setTab} />

      <div style={{ marginTop: 4 }}>
        {/* 力量：训练中会话保持挂载，切 tab 不会丢数据 */}
        <div style={{ display: tab === 'strength' ? 'block' : 'none' }}>
          {training ? (
            <StrengthSession
              profile={profile}
              onSaved={() => setTraining(false)}
              onDiscard={() => {
                setTraining(false)
                toast('已放弃本次训练')
              }}
            />
          ) : (
            <StrengthHome
              lastStrength={lastStrength}
              week={week}
              profile={profile}
              onStart={startTraining}
            />
          )}
        </div>

        {tab === 'cardio' && <CardioForm profile={profile} />}

        {tab === 'history' && <HistoryList workouts={workouts} week={week} profile={profile} />}
      </div>
    </>
  )
}
