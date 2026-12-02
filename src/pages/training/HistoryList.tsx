/**
 * 训练记录（历史）：
 * 本周概览（次数 / 容量 / 有氧分钟 + 14 天热力）、按月倒序分组、
 * 展开查看每组重量×次数（或时长 / 距离 / 心率 / 强度）、删除需确认。
 */
import { useState } from 'react'
import { Activity, ChevronDown, Dumbbell, History, Trash2 } from 'lucide-react'
import {
  Btn,
  Card,
  ConfirmSheet,
  Empty,
  Pill,
  Progress,
  Section,
  Stat,
  useToast,
} from '../../components/ui'
import { HeatStrip } from '../../components/charts'
import { deleteWorkout } from '../../lib/db'
import { fmtDateCN, fmtMinutes, fmtTime, lastNDates, todayStr } from '../../lib/dates'
import {
  fmt0,
  fmt1,
  totalVolume,
  workoutKcal,
  workingSets,
} from '../../lib/nutrition'
import type { Profile, Workout } from '../../lib/types'
import { INTENSITY_LABELS, muscleLabel, muscleSummary } from './session'

function monthKey(date: string): string {
  return date.slice(0, 7)
}

function previousMonthKey(): string {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export default function HistoryList({
  workouts,
  week,
  profile,
}: {
  workouts: Workout[]
  week: Workout[]
  profile: Profile
}) {
  const toast = useToast()
  const [expanded, setExpanded] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Workout | null>(null)

  /* ── 本周概览 ── */
  const weekVolume = week
    .filter((w) => w.type === 'strength')
    .reduce((n, w) => n + totalVolume(w.exercises), 0)
  const weekCardioMin = week
    .filter((w) => w.type === 'cardio')
    .reduce((n, w) => n + (w.cardio?.durationMin ?? 0), 0)

  // 热力按「当天训练分钟数」累积，比单纯计数更能反映训练量
  const days = lastNDates(14)
  const heatByDate = new Map<string, number>()
  for (const w of workouts) {
    const minutes = Math.max(1, Math.round((w.endAt - w.startAt) / 60000))
    heatByDate.set(w.date, (heatByDate.get(w.date) ?? 0) + minutes)
  }
  const heatValues = days.map((d) => heatByDate.get(d) ?? 0)

  /* ── 按月分组（倒序） ── */
  const sorted = [...workouts].sort((a, b) => b.startAt - a.startAt)
  const currentMonth = todayStr().slice(0, 7)
  const lastMonth = previousMonthKey()
  const groups = [
    {
      key: 'current',
      label: '本月',
      items: sorted.filter((w) => monthKey(w.date) === currentMonth),
    },
    {
      key: 'last',
      label: '上月',
      items: sorted.filter((w) => monthKey(w.date) === lastMonth),
    },
    {
      key: 'older',
      label: '更早',
      items: sorted.filter(
        (w) => monthKey(w.date) !== currentMonth && monthKey(w.date) !== lastMonth,
      ),
    },
  ].filter((g) => g.items.length > 0)

  async function removeWorkout() {
    const target = pendingDelete
    if (!target?.id) return
    try {
      await deleteWorkout(target.id)
      setExpanded(null)
      toast('训练记录已删除')
    } catch (err) {
      console.error('[TrainingPage] 删除训练记录失败', err)
      toast('删除失败，请重试')
    }
  }

  function renderDetail(w: Workout) {
    if (w.type === 'cardio') {
      const c = w.cardio
      return (
        <div className="grid-2" style={{ rowGap: 14 }}>
          <Stat label="时长" value={c ? fmtMinutes(c.durationMin) : '—'} />
          <Stat label="距离" value={c?.distanceKm != null ? `${fmt1(c.distanceKm)} km` : '未记录'} />
          <Stat
            label="平均心率"
            value={c?.avgHr != null ? c.avgHr : '未记录'}
            unit={c?.avgHr != null ? 'bpm' : undefined}
          />
          <Stat label="强度" value={c ? INTENSITY_LABELS[c.intensity] : '—'} />
        </div>
      )
    }

    return (
      <div>
        <div className="tiny mute" style={{ marginBottom: 8 }}>
          重量(kg) × 次数
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {w.exercises.map((ex, i) => (
            <div key={`${ex.exerciseId}-${i}`}>
              <div className="row between gap8">
                <span className="small" style={{ fontWeight: 600 }}>
                  {ex.name}
                </span>
                <span className="tiny mute">
                  {muscleLabel(ex.muscle)} · {ex.sets.filter((s) => s.done).length}/{ex.sets.length} 组
                </span>
              </div>
              <div className="row wrap gap6" style={{ marginTop: 6 }}>
                {ex.sets.map((s, j) => (
                  <Pill key={j} tone={s.done ? 'green' : undefined}>
                    {s.weightKg != null ? fmt1(s.weightKg) : '—'} × {s.reps ?? '—'}
                  </Pill>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    )
  }

  function renderRow(w: Workout) {
    const id = w.id ?? 0
    const open = expanded === id
    const isStrength = w.type === 'strength'
    const kcal = workoutKcal(w, profile.weightKg, profile.age, profile.sex)
    const durationMin = Math.max(1, Math.round((w.endAt - w.startAt) / 60000))

    const title = isStrength
      ? w.exercises.length > 0
        ? `${muscleSummary(w.exercises.map((e) => e.muscle))} · ${w.exercises.length} 个动作`
        : '力量训练'
      : (w.cardio?.name ?? '有氧训练')

    const sub = isStrength
      ? `${fmtDateCN(w.date)} · ${fmtMinutes(durationMin)} · 容量 ${fmt0(totalVolume(w.exercises))} kg · ${workingSets(w.exercises)} 组`
      : `${fmtDateCN(w.date)} · ${fmtMinutes(w.cardio?.durationMin ?? durationMin)}${
          w.cardio?.distanceKm != null ? ` · ${fmt1(w.cardio.distanceKm)} km` : ''
        }`

    return (
      <Card key={id} style={{ padding: 14 }}>
        <button
          type="button"
          className="row gap12"
          style={{ width: '100%', textAlign: 'left', minHeight: 48 }}
          onClick={() => setExpanded(open ? null : id)}
          aria-expanded={open}
        >
          <span
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              background: isStrength ? 'var(--brand-soft)' : 'var(--blue-soft)',
              color: isStrength ? 'var(--brand)' : 'var(--blue)',
            }}
          >
            {isStrength ? <Dumbbell size={19} /> : <Activity size={19} />}
          </span>

          <span className="grow">
            <span className="row between gap8">
              <span className="ellipsis" style={{ fontSize: 15, fontWeight: 650 }}>
                {title}
              </span>
              <span
                className="num"
                style={{ fontSize: 15, fontWeight: 750, color: 'var(--brand)', whiteSpace: 'nowrap' }}
              >
                {fmt0(kcal)}
                <span className="tiny mute" style={{ fontWeight: 600 }}>
                  {' '}
                  kcal
                </span>
              </span>
            </span>
            <span className="tiny mute ellipsis" style={{ display: 'block', marginTop: 2 }}>
              {sub}
            </span>
          </span>

          <ChevronDown
            size={16}
            style={{
              flexShrink: 0,
              color: 'var(--text-mute)',
              transform: open ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.16s',
            }}
          />
        </button>

        {open && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
            {renderDetail(w)}
            <div className="row between gap8" style={{ marginTop: 14 }}>
              <span className="tiny mute num">
                {fmtTime(w.startAt)} - {fmtTime(w.endAt)}
              </span>
              <Btn variant="quiet" onClick={() => setPendingDelete(w)}>
                <Trash2 size={15} />
                删除记录
              </Btn>
            </div>
          </div>
        )}
      </Card>
    )
  }

  if (workouts.length === 0) {
    return (
      <Card style={{ marginTop: 16 }}>
        <Empty
          icon={<History size={26} />}
          title="还没有训练记录"
          desc="回到「力量」或「有氧」记录第一次训练，这里会按月份整理你的全部历史。"
        />
      </Card>
    )
  }

  return (
    <div>
      <Section title="本周概览" action={<span className="tiny mute">周一至今天</span>}>
        <Card>
          <div className="grid-3">
            <Stat
              label="训练次数"
              value={week.length}
              unit="次"
              sub={`目标 ${profile.weeklyTarget} 次`}
              tone={week.length >= profile.weeklyTarget ? 'var(--green)' : undefined}
            />
            <Stat label="总容量" value={fmt0(weekVolume)} unit="kg" />
            <Stat label="有氧时长" value={fmt0(weekCardioMin)} unit="分钟" />
          </div>

          <div style={{ marginTop: 14 }}>
            <Progress value={week.length} cap={Math.max(1, profile.weeklyTarget)} thin />
          </div>

          <div className="divider" />

          <div className="row between" style={{ marginBottom: 8 }}>
            <span className="small bold">最近 14 天训练热力</span>
            <span className="tiny mute">按训练分钟着色</span>
          </div>
          <HeatStrip days={days} values={heatValues} />
          <div className="row between" style={{ marginTop: 6 }}>
            <span className="tiny mute">{fmtDateCN(days[0])}</span>
            <span className="tiny mute">今天</span>
          </div>
        </Card>
      </Section>

      {groups.map((g) => (
        <Section
          key={g.key}
          title={g.label}
          action={<span className="tiny mute">{g.items.length} 条</span>}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{g.items.map(renderRow)}</div>
        </Section>
      ))}

      <ConfirmSheet
        open={pendingDelete != null}
        title="删除这条训练记录？"
        desc={
          pendingDelete
            ? `${fmtDateCN(pendingDelete.date)} · ${
                pendingDelete.type === 'strength'
                  ? '力量训练'
                  : (pendingDelete.cardio?.name ?? '有氧训练')
              }，删除后不可恢复。`
            : undefined
        }
        okText="删除"
        danger
        onOk={removeWorkout}
        onClose={() => setPendingDelete(null)}
      />
    </div>
  )
}
