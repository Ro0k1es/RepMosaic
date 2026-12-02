import { useState } from 'react'
import { ChevronDown, Info } from 'lucide-react'
import { Card } from '../../components/ui'
import { todayPlan, type PlanDay } from '../../lib/coach'
import { GOAL_LABELS, type Profile } from '../../lib/types'

const TYPE_LABEL: Record<PlanDay['type'], string> = {
  strength: '力量',
  cardio: '有氧',
  rest: '休息',
}

const TYPE_PILL: Record<PlanDay['type'], string> = {
  strength: 'pill brand',
  cardio: 'pill blue',
  rest: 'pill',
}

/** 本周训练计划：7 天列表，今天高亮，点开看动作清单 */
export default function WeeklyPlanCard({ plan, profile }: { plan: PlanDay[]; profile: Profile }) {
  const todayItem = todayPlan(plan)
  const todayWeekday = todayItem?.day ?? ''
  const [openDay, setOpenDay] = useState<string | null>(
    () => plan.find((p) => p.day === todayWeekday && p.type !== 'rest')?.day ?? null,
  )

  return (
    <Card style={{ padding: 0 }}>
      <div
        className="row gap6"
        style={{ padding: '12px 16px 10px', color: 'var(--text-mute)', alignItems: 'flex-start' }}
      >
        <Info size={13} style={{ marginTop: 2, flexShrink: 0 }} />
        <div className="tiny" style={{ lineHeight: 1.6 }}>
          按你的目标（{GOAL_LABELS[profile.goal]}）和每周 {profile.weeklyTarget} 练生成，不是硬性要求。
        </div>
      </div>

      <div className="list" style={{ border: 'none', borderRadius: 0, background: 'transparent' }}>
        {plan.map((day, i) => {
          const isToday = day.day === todayWeekday
          const open = openDay === day.day
          return (
            <div
              key={day.day}
              style={{
                borderBottom: i < plan.length - 1 ? '1px solid var(--border)' : 'none',
              }}
            >
              <div
                className="list-row"
                role="button"
                aria-expanded={open}
                onClick={() => setOpenDay(open ? null : day.day)}
                style={{
                  cursor: 'pointer',
                  borderBottom: 'none',
                  background: isToday ? 'var(--brand-soft)' : undefined,
                  paddingTop: 12,
                  paddingBottom: 12,
                }}
              >
                <div
                  style={{
                    width: 32,
                    flexShrink: 0,
                    fontSize: 12.5,
                    fontWeight: 700,
                    color: isToday ? 'var(--brand)' : 'var(--text-mute)',
                  }}
                >
                  {day.day}
                </div>

                <div className="row-main">
                  <div className="row gap6" style={{ minWidth: 0 }}>
                    <span className="row-title" style={{ fontSize: 14.5 }}>
                      {day.title}
                    </span>
                    {isToday && (
                      <span
                        className="pill brand"
                        style={{ height: 19, fontSize: 10.5, padding: '0 7px' }}
                      >
                        今天
                      </span>
                    )}
                  </div>
                  <div className="row-sub">
                    {day.type === 'strength'
                      ? `${day.exercises.length} 个动作`
                      : day.type === 'cardio'
                        ? `${day.cardio?.name ?? '有氧'} · ${day.cardio?.minutes ?? 0} 分钟`
                        : '休息 / 散步'}
                  </div>
                </div>

                <span className={TYPE_PILL[day.type]}>{TYPE_LABEL[day.type]}</span>
                <ChevronDown
                  size={16}
                  style={{
                    color: 'var(--text-mute)',
                    flexShrink: 0,
                    transition: 'transform 0.2s',
                    transform: open ? 'rotate(180deg)' : 'none',
                  }}
                />
              </div>

              {open && (
                <div
                  style={{
                    padding: '2px 16px 14px 48px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  {day.type === 'strength' &&
                    day.exercises.map((ex) => (
                      <div key={ex.exerciseId} className="row between gap12">
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ex.name}</div>
                          <div className="tiny mute">{ex.muscle}</div>
                        </div>
                        <div
                          className="tiny num"
                          style={{ color: 'var(--text-dim)', fontWeight: 700, flexShrink: 0 }}
                        >
                          {ex.sets} 组 × {ex.reps}
                        </div>
                      </div>
                    ))}

                  {day.type === 'strength' && day.exercises.length === 0 && (
                    <div className="tiny mute">动作库还在准备中，先按平时习惯练</div>
                  )}

                  {day.type === 'cardio' && (
                    <div className="tiny" style={{ color: 'var(--text-dim)', lineHeight: 1.6 }}>
                      {day.cardio?.name ?? '有氧'} · {day.cardio?.minutes ?? 30} 分钟中等强度（能说话但微喘）
                    </div>
                  )}

                  {day.type === 'rest' && (
                    <div className="tiny mute" style={{ lineHeight: 1.6 }}>
                      散步 20 分钟或做拉伸，恢复也是训练的一部分。
                    </div>
                  )}

                  {day.note && (
                    <div className="tiny" style={{ color: 'var(--brand)', lineHeight: 1.6 }}>
                      {day.note}
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </Card>
  )
}
