import { useEffect, useState } from 'react'
import { Btn, Field, Sheet, Stepper, TextInput, useToast } from '../../components/ui'
import { getProfile, saveBodyMetric, saveProfile } from '../../lib/db'
import { fmtDateFull, todayStr } from '../../lib/dates'
import { fmt1 } from '../../lib/nutrition'

/** 记录今日身体数据 Sheet */
export default function BodySheet({
  open,
  defaultWeight,
  onClose,
}: {
  open: boolean
  defaultWeight: number
  onClose: () => void
}) {
  const toast = useToast()
  const today = todayStr()
  const [weight, setWeight] = useState(defaultWeight)
  const [bodyFat, setBodyFat] = useState('')
  const [waist, setWaist] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setWeight(Math.round((defaultWeight || 70) * 10) / 10)
    setBodyFat('')
    setWaist('')
    setSaving(false)
  }, [open, defaultWeight])

  const parseOptional = (raw: string): number | null => {
    const t = raw.trim()
    if (!t) return null
    const n = Number(t)
    return Number.isFinite(n) ? n : NaN
  }

  async function save() {
    if (saving) return
    const fat = parseOptional(bodyFat)
    const waistCm = parseOptional(waist)
    if (Number.isNaN(fat)) {
      toast('体脂率请填数字')
      return
    }
    if (fat != null && (fat < 3 || fat > 60)) {
      toast('体脂率一般在 3%~60% 之间')
      return
    }
    if (Number.isNaN(waistCm)) {
      toast('腰围请填数字')
      return
    }
    if (waistCm != null && (waistCm < 40 || waistCm > 200)) {
      toast('腰围一般在 40~200cm 之间')
      return
    }
    setSaving(true)
    try {
      await saveBodyMetric({
        date: today,
        weightKg: weight,
        bodyFatPct: fat,
        waistCm,
        createdAt: Date.now(),
      })
      const profile = await getProfile()
      const synced = Math.abs(profile.weightKg - weight) >= 0.05
      if (synced) {
        await saveProfile({ ...profile, weightKg: weight })
      }
      toast(synced ? '身体数据已保存，已同步更新档案体重' : '今天的身体数据已保存')
      onClose()
    } catch {
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="记录身体数据"
      footer={
        <>
          <Btn block variant="quiet" onClick={onClose}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={() => void save()} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </Btn>
        </>
      }
    >
      <div className="tiny mute">{fmtDateFull(today)} · 同一天只保留一条，重复记录会覆盖</div>

      <Field label="体重">
        <Stepper
          value={weight}
          onChange={setWeight}
          step={0.1}
          decimals={1}
          min={30}
          max={250}
          suffix="kg"
        />
      </Field>

      <Field label="体脂率（选填）">
        <TextInput
          value={bodyFat}
          onChange={setBodyFat}
          placeholder="如 18.5"
          inputMode="decimal"
          suffix="%"
        />
      </Field>

      <Field label="腰围（选填）">
        <TextInput
          value={waist}
          onChange={setWaist}
          placeholder="如 82"
          inputMode="decimal"
          suffix="cm"
        />
      </Field>

      <div className="tiny mute" style={{ lineHeight: 1.6 }}>
        当前体重 {fmt1(weight)} kg。建议固定在早上空腹、上完厕所后称，波动更小。
      </div>
    </Sheet>
  )
}
