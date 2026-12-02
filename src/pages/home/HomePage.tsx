import { useMemo } from 'react'
import { Camera, ChevronRight, Dumbbell, Flame, Scale, Sparkles, TrendingDown, TrendingUp } from 'lucide-react'
import { PageHead, Ring, Progress, Stat, Card, Section, Empty } from '../../components/ui'
import { LineChart } from '../../components/charts'
import { go } from '../../lib/nav'
import { useCoachInput, useDay, useMetrics, useProfile, useTodayStr } from '../../lib/useData'
import { calcTargets, dayTotals, fmt0, fmt1, totalVolume, workoutKcal } from '../../lib/nutrition'
import { analyze, buildWeeklyPlan, todayPlan } from '../../lib/coach'
import { fmtDateCN, weekdayCN } from '../../lib/dates'
import type { GoalType } from '../../lib/types'

function weightDeltaTone(delta: number, goal: GoalType): { color: string; bg: string } {
  if (Math.abs(delta) < 0.05) return { color: 'var(--text-mute)', bg: 'var(--surface-2)' }
  const good =
    goal === 'lose' ? delta < 0 : goal === 'gain' ? delta > 0 : Math.abs(delta) <= 0.5
  return good
    ? { color: 'var(--green)', bg: 'var(--green-soft)' }
    : { color: 'var(--yellow)', bg: 'var(--yellow-soft)' }
}

export default function HomePage() {
  const profile = useProfile()
  const today = useTodayStr()
  const day = useDay(today)
  const metrics = useMetrics()
  const coachInput = useCoachInput()

  const targets = useMemo(() => calcTargets(profile), [profile])
  const totals = useMemo(() => dayTotals(day.food), [day.food])
  const remaining = Math.max(0, targets.kcal - totals.kcal)
  const over = totals.kcal - targets.kcal

  const burned = useMemo(
    () => day.workouts.reduce((s, w) => s + workoutKcal(w, profile.weightKg, profile.age, profile.sex), 0),
    [day.workouts, profile],
  )

  const report = useMemo(() => (coachInput ? analyze(coachInput) : null), [coachInput])
  const plan = useMemo(() => buildWeeklyPlan(profile), [profile])
  const todayPlanItem = todayPlan(plan, today)

  const weightPoints = useMemo(() => {
    const recent = metrics.filter((m) => m.weightKg).slice(-14)
    return recent.map((m) => ({ label: m.date, value: m.weightKg ?? null }))
  }, [metrics])
  const latestWeight = [...metrics].reverse().find((m) => m.weightKg)?.weightKg ?? profile.weightKg
  const weightDelta = useMemo(() => {
    const withW = metrics.filter((m) => m.weightKg)
    if (withW.length < 2) return null
    return (withW[withW.length - 1].weightKg as number) - (withW[0].weightKg as number)
  }, [metrics])

  const topAdvice = report?.advice.find((a) => a.level === 'warn' || a.level === 'bad') ?? report?.advice[0]

  return (
    <>
      <PageHead
        title={greeting(profile.nickname)}
        sub={`${fmtDateCN(today)} ${weekdayCN(today)}`}
        right={
          <button
            onClick={() => go('me')}
            aria-label="我的"
            style={{
              width: 38,
              height: 38,
              borderRadius: 999,
              background: 'linear-gradient(135deg, #ff8a4c, #ff5630)',
              color: '#fff',
              fontWeight: 700,
              fontSize: 15,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 6px 16px rgba(255,107,44,.3)',
            }}
          >
            {(profile.nickname || '练').slice(0, 1)}
          </button>
        }
      />

      {/* ── 今日摄入 ── */}
      <Card className="card-glow" style={{ padding: 18 }}>
        <div className="row gap12" style={{ alignItems: 'center' }}>
          <Ring value={totals.kcal} cap={targets.kcal} size={126} stroke={11}>
            <div className="tiny mute" style={{ marginBottom: 2 }}>
              {over > 0 ? '超出' : '还可吃'}
            </div>
            <div
              className="num"
              style={{
                fontSize: 26,
                fontWeight: 800,
                letterSpacing: -0.5,
                color: over > 0 ? 'var(--red)' : 'var(--text)',
              }}
            >
              {fmt0(Math.abs(over > 0 ? over : remaining))}
            </div>
            <div className="tiny mute">千卡</div>
          </Ring>

          <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            <MacroRow label="蛋白质" value={totals.protein} target={targets.protein} color="var(--green)" />
            <MacroRow label="碳水" value={totals.carbs} target={targets.carbs} color="var(--blue)" />
            <MacroRow label="脂肪" value={totals.fat} target={targets.fat} color="var(--yellow)" />
          </div>
        </div>

        <div
          className="row between"
          style={{
            marginTop: 16,
            paddingTop: 13,
            borderTop: '1px solid var(--border)',
          }}
        >
          <div className="tiny mute">
            今日摄入 <b style={{ color: 'var(--text)' }} className="num">{fmt0(totals.kcal)}</b> / {fmt0(targets.kcal)} kcal
            {burned > 0 && (
              <span> · 运动消耗 <b style={{ color: 'var(--green)' }} className="num">{fmt0(burned)}</b></span>
            )}
          </div>
          <button
            onClick={() => go('food')}
            className="row gap6 tiny"
            style={{ color: 'var(--brand)', fontWeight: 700 }}
          >
            记录 <ChevronRight size={14} />
          </button>
        </div>
      </Card>

      {/* ── 快捷入口 ── */}
      <div className="grid-2" style={{ marginTop: 12 }}>
        <QuickAction
          icon={<Camera size={18} />}
          title="拍照记饮食"
          desc="AI 自动算热量"
          color="var(--green)"
          bg="var(--green-soft)"
          onClick={() => go('food', 'camera')}
        />
        <QuickAction
          icon={<Dumbbell size={18} />}
          title="开始训练"
          desc={day.workouts.length ? `今天已练 ${day.workouts.length} 次` : '力量 / 有氧'}
          color="var(--brand)"
          bg="var(--brand-soft)"
          onClick={() => go('training')}
        />
      </div>

      {/* ── 今日训练 ── */}
      <Section
        title="今日训练"
        action={
          <button className="section-link" onClick={() => go('training')}>
            全部
          </button>
        }
      >
        {day.workouts.length > 0 ? (
          <Card>
            {day.workouts.map((w) => (
              <div key={w.id} className="row between" style={{ padding: '6px 0' }}>
                <div className="row gap12">
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      background: 'var(--green-soft)',
                      color: 'var(--green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Dumbbell size={18} />
                  </div>
                  <div>
                    <div className="bold small">
                      {w.type === 'cardio' ? w.cardio?.name ?? '有氧' : `${w.exercises.length} 个动作`}
                    </div>
                    <div className="tiny mute num">
                      {w.type === 'cardio'
                        ? `${w.cardio?.durationMin ?? 0} 分钟`
                        : `容量 ${fmt0(totalVolume(w.exercises))} kg`}
                      {' · '}
                      消耗 {fmt0(workoutKcal(w, profile.weightKg, profile.age, profile.sex))} kcal
                    </div>
                  </div>
                </div>
                <div className="pill green">已完成</div>
              </div>
            ))}
          </Card>
        ) : todayPlanItem && todayPlanItem.type !== 'rest' ? (
          <Card onClick={() => go('training')}>
            <div className="row between">
              <div>
                <div className="row gap8">
                  <span className="pill brand">今日计划</span>
                  <span className="bold">{todayPlanItem.title}</span>
                </div>
                <div className="small mute" style={{ marginTop: 6 }}>
                  {todayPlanItem.type === 'cardio'
                    ? `${todayPlanItem.cardio?.name} · ${todayPlanItem.cardio?.minutes} 分钟`
                    : todayPlanItem.exercises.map((e) => e.name).join(' · ')}
                </div>
              </div>
              <ChevronRight size={18} style={{ color: 'var(--text-mute)' }} />
            </div>
          </Card>
        ) : (
          <Card>
            <div className="row gap12">
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-mute)',
                }}
              >
                <Dumbbell size={18} />
              </div>
              <div className="grow">
                <div className="bold small">今天是休息日</div>
                <div className="tiny mute">散步、拉伸也算恢复，别完全不动</div>
              </div>
            </div>
          </Card>
        )}
      </Section>

      {/* ── 体重趋势 ── */}
      <Section
        title="体重"
        action={
          <button className="section-link" onClick={() => go('me')}>
            记录体重
          </button>
        }
      >
        <Card>
          <div className="row between" style={{ marginBottom: 6 }}>
            <div className="row" style={{ alignItems: 'baseline', gap: 6 }}>
              <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: -1 }}>
                {fmt1(latestWeight)}
              </span>
              <span className="small mute">kg</span>
              {weightDelta != null && (() => {
                const tone = weightDeltaTone(weightDelta, profile.goal)
                return (
                  <span
                    className="pill"
                    style={{
                      marginLeft: 6,
                      color: tone.color,
                      background: tone.bg,
                    }}
                  >
                    {weightDelta < 0 ? <TrendingDown size={12} /> : <TrendingUp size={12} />}
                    {Math.abs(weightDelta).toFixed(1)} kg
                  </span>
                )
              })()}
            </div>
            <div className="tiny mute">
              目标 <b style={{ color: 'var(--text)' }} className="num">{fmt1(profile.goalWeightKg)}</b> kg
            </div>
          </div>
          {weightPoints.length >= 2 ? (
            <LineChart points={weightPoints} height={92} color="var(--violet)" unit="kg" />
          ) : (
            <div className="tiny mute" style={{ padding: '14px 0' }}>
              记两次体重就能看到趋势线了
            </div>
          )}
        </Card>
      </Section>

      {/* ── 教练一句话 ── */}
      <Section
        title="教练提醒"
        action={
          <button className="section-link" onClick={() => go('coach')}>
            完整建议
          </button>
        }
      >
        {topAdvice ? (
          <Card onClick={() => go('coach')}>
            <div className="row gap12" style={{ alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background:
                    topAdvice.level === 'good'
                      ? 'var(--green-soft)'
                      : topAdvice.level === 'bad'
                        ? 'var(--red-soft)'
                        : topAdvice.level === 'warn'
                          ? 'var(--yellow-soft)'
                          : 'var(--blue-soft)',
                  color:
                    topAdvice.level === 'good'
                      ? 'var(--green)'
                      : topAdvice.level === 'bad'
                        ? 'var(--red)'
                        : topAdvice.level === 'warn'
                          ? 'var(--yellow)'
                          : 'var(--blue)',
                }}
              >
                {topAdvice.level === 'good' ? <Sparkles size={18} /> : <Flame size={18} />}
              </div>
              <div className="grow">
                <div className="bold small">{topAdvice.title}</div>
                <div className="tiny mute" style={{ marginTop: 3, lineHeight: 1.6 }}>
                  {topAdvice.body.length > 60 ? `${topAdvice.body.slice(0, 60)}…` : topAdvice.body}
                </div>
              </div>
            </div>
          </Card>
        ) : (
          <Empty
            icon={<Scale size={22} />}
            title="还没有数据"
            desc="记录几天饮食和训练，这里会给出针对你的建议"
          />
        )}
      </Section>

      {/* ── 本周 ── */}
      <Section title="本周">
        <Card>
          <div className="grid-3">
            <Stat label="本周训练" value={report?.stats.weekWorkouts ?? 0} unit="次" align="center" />
            <Stat label="平均摄入" value={fmt0(report?.stats.avgKcal ?? 0)} unit="kcal" align="center" />
            <Stat
              label="连续记录"
              value={report?.stats.streak ?? 0}
              unit="天"
              align="center"
              tone="var(--brand)"
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <div className="row between tiny mute" style={{ marginBottom: 6 }}>
              <span>本周训练进度</span>
              <span className="num">
                {report?.stats.weekWorkouts ?? 0}/{profile.weeklyTarget}
              </span>
            </div>
            <Progress
              value={report?.stats.weekWorkouts ?? 0}
              cap={Math.max(1, profile.weeklyTarget)}
              color="var(--brand)"
              thin
            />
          </div>
        </Card>
      </Section>
    </>
  )
}

/* ─────────────── 子组件 ─────────────── */

function MacroRow({
  label,
  value,
  target,
  color,
}: {
  label: string
  value: number
  target: number
  color: string
}) {
  return (
    <div>
      <div className="row between" style={{ marginBottom: 5 }}>
        <span className="tiny" style={{ color: 'var(--text-dim)', fontWeight: 600 }}>
          {label}
        </span>
        <span className="tiny num mute">
          <b style={{ color: value > target * 1.05 ? 'var(--red)' : 'var(--text)' }}>{fmt0(value)}</b>
          <span style={{ opacity: 0.6 }}> / {fmt0(target)}g</span>
        </span>
      </div>
      <Progress value={value} cap={target} color={color} thin />
    </div>
  )
}

function QuickAction({
  icon,
  title,
  desc,
  color,
  bg,
  onClick,
}: {
  icon: React.ReactNode
  title: string
  desc: string
  color: string
  bg: string
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className="card tappable"
      style={{ padding: 14, textAlign: 'left', width: '100%' }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          background: bg,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 10,
        }}
      >
        {icon}
      </div>
      <div style={{ fontSize: 14, fontWeight: 650 }}>{title}</div>
      <div className="tiny mute" style={{ marginTop: 2 }}>
        {desc}
      </div>
    </button>
  )
}

function greeting(name: string): string {
  const h = new Date().getHours()
  const g = h < 6 ? '夜深了' : h < 11 ? '早上好' : h < 14 ? '中午好' : h < 18 ? '下午好' : '晚上好'
  return `${g}${name ? `，${name}` : ''}`
}
