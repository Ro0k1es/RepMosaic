/**
 * 力量训练 · 空闲态：
 * 上次训练卡片（日期 / 总容量 / 动作数）、开始训练大按钮、本周统计。
 * 没有历史时给出引导与新手建议。
 */
import { Dumbbell, Flame, Sparkles } from 'lucide-react'
import { Btn, Card, Empty, Pill, Progress, Section, Stat } from '../../components/ui'
import { fmtDateFull, fmtTime, relativeDay } from '../../lib/dates'
import { fmt0, totalVolume, workoutKcal, workingSets } from '../../lib/nutrition'
import type { Profile, Workout } from '../../lib/types'
import { muscleSummary } from './session'

export default function StrengthHome({
  lastStrength,
  week,
  profile,
  onStart,
}: {
  lastStrength: Workout | null
  week: Workout[]
  profile: Profile
  onStart: () => void
}) {
  // 训练次数按「全部训练」统计（与每周目标、页面顶部保持一致），
  // 容量 / 组数只看力量训练。
  const weekStrength = week.filter((w) => w.type === 'strength')
  const weekVolume = weekStrength.reduce((n, w) => n + totalVolume(w.exercises), 0)
  const weekSets = weekStrength.reduce((n, w) => n + workingSets(w.exercises), 0)
  const weekCount = week.length

  const lastVolume = lastStrength ? totalVolume(lastStrength.exercises) : 0
  const lastKcal = lastStrength
    ? workoutKcal(lastStrength, profile.weightKg, profile.age, profile.sex)
    : 0
  const lastMuscles = lastStrength ? muscleSummary(lastStrength.exercises.map((e) => e.muscle)) : ''

  return (
    <div>
      <Section
        title="上次训练"
        action={
          lastStrength ? <span className="tiny mute">{relativeDay(lastStrength.date)}</span> : undefined
        }
      >
        {lastStrength ? (
          <Card className="card-glow">
            <div className="row between gap12">
              <div className="grow">
                <div className="tiny mute">
                  {fmtDateFull(lastStrength.date)} · {fmtTime(lastStrength.startAt)}
                </div>
                <div style={{ fontSize: 20, fontWeight: 750, marginTop: 3, letterSpacing: '-0.01em' }}>
                  {lastMuscles}
                </div>
                <div className="tiny mute" style={{ marginTop: 3 }}>
                  {lastStrength.exercises.length} 个动作 · {workingSets(lastStrength.exercises)} 组
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="stat-label">消耗</div>
                <div className="num" style={{ fontSize: 21, fontWeight: 750, color: 'var(--brand)' }}>
                  {fmt0(lastKcal)}
                  <span className="stat-unit">kcal</span>
                </div>
              </div>
            </div>

            <div className="divider" />

            <div className="grid-3">
              <Stat label="总容量" value={fmt0(lastVolume)} unit="kg" />
              <Stat label="动作数" value={lastStrength.exercises.length} unit="个" />
              <Stat label="完成组数" value={workingSets(lastStrength.exercises)} unit="组" />
            </div>
          </Card>
        ) : (
          <Card>
            <Empty
              icon={<Dumbbell size={26} />}
              title="还没有力量训练记录"
              desc="点下面的「开始训练」，记录你的第一组重量，容量和进步曲线都会自动算好。"
            />
          </Card>
        )}
      </Section>

      <div style={{ marginTop: 16 }}>
        <Btn block variant="primary" size="lg" onClick={onStart}>
          <Dumbbell size={20} />
          开始训练
        </Btn>
      </div>

      <Section title="本周统计">
        <Card>
          <div className="grid-3">
            <Stat
              label="训练次数"
              value={weekCount}
              unit="次"
              sub={`目标 ${profile.weeklyTarget} 次`}
              tone={weekCount >= profile.weeklyTarget ? 'var(--green)' : undefined}
            />
            <Stat label="总容量" value={fmt0(weekVolume)} unit="kg" />
            <Stat label="总组数" value={weekSets} unit="组" />
          </div>
          <div style={{ marginTop: 14 }}>
            <Progress value={weekCount} cap={Math.max(1, profile.weeklyTarget)} thin />
            <div className="row between" style={{ marginTop: 6 }}>
              <span className="tiny mute">
                本周已完成 {weekCount} / {profile.weeklyTarget} 次
              </span>
              <span className="tiny mute">
                {weekCount >= profile.weeklyTarget ? '目标达成 🎉' : '继续加油'}
              </span>
            </div>
          </div>
        </Card>
      </Section>

      {!lastStrength && (
        <Section title="新手建议">
          <Card className="flat">
            <div className="row gap8" style={{ marginBottom: 8 }}>
              <Sparkles size={17} style={{ color: 'var(--brand)' }} />
              <span className="small bold">第一次训练，从简单开始</span>
            </div>
            <div className="small muted" style={{ lineHeight: 1.75 }}>
              · 先热身 5-10 分钟，再开始正式组
              <br />· 选 4-5 个动作，复合动作放在前面
              <br />· 每个动作 3 组、每组 8-12 次，组间休息 60-120 秒
              <br />· 重量以「最后 2 次有点吃力但动作不变形」为准
            </div>
          </Card>
        </Section>
      )}

      {lastStrength && lastStrength.exercises.length > 0 && (
        <div className="row center gap6" style={{ marginTop: 14, justifyContent: 'center' }}>
          <Flame size={14} style={{ color: 'var(--brand)' }} />
          <span className="tiny mute">今天练完记得回到「记录」看看本周进度</span>
        </div>
      )}
    </div>
  )
}
