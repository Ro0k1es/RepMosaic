/**
 * 有氧训练表单：
 * 项目卡片网格（名称 + MET 强度标签）→ 时长 / 距离 / 心率 / 强度 →
 * 实时 kcal 估算（estimateCardio，按 profile 体重/年龄/性别）→ 确认保存。
 */
import { useMemo, useState } from 'react'
import { Activity, Check, Flame, HeartPulse, Save } from 'lucide-react'
import {
  Btn,
  Card,
  ConfirmSheet,
  Empty,
  Field,
  Pill,
  Section,
  Segmented,
  Stat,
  Stepper,
  TextInput,
  useToast,
} from '../../components/ui'
import { addWorkout } from '../../lib/db'
import { fmtMinutes, todayStr } from '../../lib/dates'
import { estimateCardio, fmt0, fmt1, fmtWeight } from '../../lib/nutrition'
import type { CardioEntry, Intensity, Profile } from '../../lib/types'
import { CARDIO_ACTIVITIES } from './catalog'
import { INTENSITY_LABELS } from './session'

const INTENSITY_OPTIONS: { value: Intensity; label: string }[] = [
  { value: 'low', label: '轻松' },
  { value: 'moderate', label: '中等' },
  { value: 'high', label: '高强度' },
]

function metTone(met: number): 'green' | 'yellow' | 'red' {
  if (met >= 9) return 'red'
  if (met >= 6.5) return 'yellow'
  return 'green'
}

function metLabel(met: number): string {
  if (met >= 9) return '高强度'
  if (met >= 6.5) return '中等强度'
  return '轻松'
}

export default function CardioForm({ profile }: { profile: Profile }) {
  const toast = useToast()

  const [activityId, setActivityId] = useState(CARDIO_ACTIVITIES[0]?.id ?? '')
  const [duration, setDuration] = useState(30)
  const [distance, setDistance] = useState(0)
  const [hrText, setHrText] = useState('')
  const [intensity, setIntensity] = useState<Intensity>('moderate')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  const activity = CARDIO_ACTIVITIES.find((a) => a.id === activityId) ?? CARDIO_ACTIVITIES[0]

  const avgHr = useMemo(() => {
    const n = parseInt(hrText.replace(/[^\d]/g, ''), 10)
    return Number.isFinite(n) && n >= 40 && n <= 240 ? n : null
  }, [hrText])

  const distanceKm =
    activity?.distanceBased && distance > 0 ? Math.round(distance * 10) / 10 : null

  const cardio = useMemo<CardioEntry | null>(() => {
    if (!activity) return null
    return {
      activityId: activity.id,
      name: activity.name,
      durationMin: duration,
      distanceKm,
      avgHr,
      intensity,
      kcal: 0,
    }
  }, [activity, duration, distanceKm, avgHr, intensity])

  const kcal =
    cardio && activity
      ? estimateCardio(cardio, activity.met, profile.weightKg, profile.age, profile.sex)
      : 0

  function pickActivity(id: string, distanceBased: boolean) {
    setActivityId(id)
    if (!distanceBased) setDistance(0)
  }

  function requestSave() {
    if (!cardio) return
    setConfirmOpen(true)
  }

  async function save() {
    if (saving || !activity || !cardio) return
    setSaving(true)
    try {
      const endAt = Date.now()
      const startAt = endAt - duration * 60000
      await addWorkout({
        date: todayStr(),
        type: 'cardio',
        startAt,
        endAt,
        exercises: [],
        cardio: { ...cardio, kcal },
        createdAt: endAt,
      })
      toast(`${activity.name} ${duration} 分钟 · ${fmt0(kcal)} kcal 已记录`)
      // 保存后重置表单，方便连续记录
      setDuration(30)
      setDistance(0)
      setHrText('')
      setIntensity('moderate')
    } catch (err) {
      console.error('[TrainingPage] 保存有氧训练失败', err)
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  if (!activity || !cardio) {
    return (
      <Card style={{ marginTop: 16 }}>
        <Empty
          icon={<Activity size={24} />}
          title="暂无可选有氧项目"
          desc="动作库尚未加载完成，稍后再试。"
        />
      </Card>
    )
  }

  return (
    <div>
      <Section title="选择项目">
        <div className="grid-2">
          {CARDIO_ACTIVITIES.map((a) => {
            const selected = a.id === activity.id
            return (
              <button
                key={a.id}
                type="button"
                className="card tappable"
                style={{
                  padding: 12,
                  textAlign: 'left',
                  minHeight: 74,
                  borderColor: selected ? 'var(--brand)' : undefined,
                  background: selected ? 'var(--brand-soft)' : undefined,
                }}
                onClick={() => pickActivity(a.id, a.distanceBased)}
              >
                <div className="row between gap6">
                  <span
                    className="small"
                    style={{ fontWeight: 650, color: selected ? 'var(--brand)' : 'var(--text)' }}
                  >
                    {a.name}
                  </span>
                  {selected && <Check size={16} style={{ color: 'var(--brand)', flexShrink: 0 }} />}
                </div>
                <div className="row between gap6" style={{ marginTop: 8 }}>
                  <Pill tone={metTone(a.met)}>{metLabel(a.met)}</Pill>
                  <span className="tiny mute num">MET {a.met}</span>
                </div>
              </button>
            )
          })}
        </div>
      </Section>

      <Section title="训练详情">
        <Card>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <Field label="时长">
              <Stepper value={duration} onChange={setDuration} step={5} min={5} max={300} suffix="分钟" />
            </Field>

            {activity.distanceBased && (
              <Field label="距离（公里）" hint="可留空：保持 0 即不记录距离">
                <Stepper
                  value={distance}
                  onChange={setDistance}
                  step={0.1}
                  min={0}
                  max={200}
                  decimals={1}
                  suffix="km"
                />
              </Field>
            )}

            <Field label="平均心率（可选）" hint={avgHr ? '已结合心率修正估算' : '填入后估算会更贴近你的实际消耗'}>
              <TextInput
                value={hrText}
                onChange={setHrText}
                placeholder="如 135"
                inputMode="numeric"
                suffix="bpm"
                icon={<HeartPulse size={18} />}
              />
            </Field>

            <Field label="强度">
              <Segmented options={INTENSITY_OPTIONS} value={intensity} onChange={setIntensity} />
            </Field>
          </div>
        </Card>
      </Section>

      <Card className="card-glow" style={{ marginTop: 14 }}>
        <div className="row between gap12">
          <div className="grow">
            <div className="tiny mute">预计消耗</div>
            <div
              className="num"
              style={{
                fontSize: 44,
                fontWeight: 800,
                letterSpacing: '-0.03em',
                lineHeight: 1.1,
                color: 'var(--brand)',
              }}
            >
              {fmt0(kcal)}
              <span style={{ fontSize: 16, fontWeight: 700, marginLeft: 4 }}>kcal</span>
            </div>
            <div className="tiny mute" style={{ marginTop: 2 }}>
              {activity.name} · 按体重 {fmtWeight(profile.weightKg)}kg 估算
            </div>
            {(distanceKm != null || avgHr) && (
              <div className="tiny mute" style={{ marginTop: 4 }}>
                {distanceKm != null ? `距离 ${fmt1(distanceKm)} km` : ''}
                {distanceKm != null && avgHr ? ' · ' : ''}
                {avgHr ? `平均心率 ${avgHr} bpm` : ''}
              </div>
            )}
          </div>
          <Flame size={30} style={{ color: 'var(--brand)', flexShrink: 0 }} />
        </div>
      </Card>

      <div style={{ marginTop: 14 }}>
        <Btn block variant="primary" size="lg" onClick={requestSave} disabled={saving}>
          <Save size={18} />
          保存有氧记录
        </Btn>
      </div>
      <div className="tiny mute center" style={{ marginTop: 8 }}>
        消耗按 MET × 体重估算，仅供记录参考
      </div>

      <ConfirmSheet
        open={confirmOpen}
        title="保存有氧记录？"
        okText={saving ? '保存中…' : '保存'}
        desc={
          <>
            <div className="grid-2" style={{ marginBottom: 12 }}>
              <Stat label="项目" value={activity.name} />
              <Stat label="时长" value={fmtMinutes(duration)} />
              <Stat
                label="距离"
                value={distanceKm != null ? `${fmt1(distanceKm)} km` : '未记录'}
              />
              <Stat label="预计消耗" value={fmt0(kcal)} unit="kcal" />
            </div>
            <div>
              强度：{INTENSITY_LABELS[intensity]}
              {avgHr ? ` · 平均心率 ${avgHr} bpm` : ''}
            </div>
          </>
        }
        onOk={save}
        onClose={() => setConfirmOpen(false)}
      />
    </div>
  )
}
