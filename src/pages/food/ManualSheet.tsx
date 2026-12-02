import { useEffect, useState } from 'react'
import { Btn, Card, Field, Segmented, Sheet, Stepper, TextInput, useToast } from '../../components/ui'
import { addFoodEntry } from '../../lib/db'
import { fmt0 } from '../../lib/nutrition'
import { MEAL_LABELS, type MealType } from '../../lib/types'
import { MEAL_ORDER, guessMeal, round1 } from './foodMath'

/** 从文本里取数字，取不到返回 NaN */
function parseNum(text: string): number {
  const n = parseFloat(text.replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : NaN
}

/** 取一个 ≥0 的数字，空/非法都按 0 处理 */
function numOrZero(text: string): number {
  const n = parseNum(text)
  return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * 手动记录：名称、份量、热量、三大营养素全手填。
 * 热量按「这一份」填，不按每 100g，避免用户自己换算。
 */
export default function ManualSheet({
  open,
  date,
  defaultMeal,
  photo,
  onClose,
}: {
  open: boolean
  date: string
  defaultMeal?: MealType | null
  /** 从拍照失败转过来时带上照片，一起存进记录 */
  photo?: string | null
  onClose: () => void
}) {
  const toast = useToast()
  const [name, setName] = useState('')
  const [grams, setGrams] = useState(100)
  const [kcalText, setKcalText] = useState('')
  const [proteinText, setProteinText] = useState('')
  const [carbsText, setCarbsText] = useState('')
  const [fatText, setFatText] = useState('')
  const [meal, setMeal] = useState<MealType>(defaultMeal ?? guessMeal())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setName('')
    setGrams(100)
    setKcalText('')
    setProteinText('')
    setCarbsText('')
    setFatText('')
    setMeal(defaultMeal ?? guessMeal())
    setError('')
    setSaving(false)
  }, [open, defaultMeal])

  /** 三大营养素理论换算热量，用来提示用户有没有填错 */
  const macroKcal =
    numOrZero(proteinText) * 4 + numOrZero(carbsText) * 4 + numOrZero(fatText) * 9
  const kcalValue = parseNum(kcalText)
  const kcalGap =
    macroKcal > 0 && Number.isFinite(kcalValue) && kcalValue > 0
      ? Math.abs(macroKcal - kcalValue) / kcalValue
      : 0

  const save = async () => {
    const trimmed = name.trim()
    if (!trimmed) {
      setError('先给它起个名字吧，比如「老妈牌番茄炒蛋」')
      return
    }
    if (!Number.isFinite(kcalValue) || kcalValue < 0) {
      setError('热量要填个数字，比如 320')
      return
    }
    if (grams <= 0) {
      setError('份量要大于 0 克')
      return
    }
    setError('')
    setSaving(true)
    try {
      await addFoodEntry({
        date,
        meal,
        items: [
          {
            name: trimmed,
            grams,
            kcal: Math.round(kcalValue),
            protein: round1(numOrZero(proteinText)),
            carbs: round1(numOrZero(carbsText)),
            fat: round1(numOrZero(fatText)),
          },
        ],
        photo: photo ?? null,
        source: 'manual',
        createdAt: Date.now(),
      })
      toast(`已记到${MEAL_LABELS[meal]}：${trimmed}`)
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
      title="手动记录"
      footer={
        <>
          <Btn block variant="quiet" onClick={onClose} disabled={saving}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={save} disabled={saving}>
            {saving ? '保存中…' : '保存'}
          </Btn>
        </>
      }
    >
      {photo && (
        <div className="row gap12">
          <img
            src={photo}
            alt=""
            style={{
              width: 54,
              height: 54,
              borderRadius: 12,
              objectFit: 'cover',
              flexShrink: 0,
              background: 'var(--surface-2)',
            }}
          />
          <span className="tiny mute">这张照片会一起存进记录里</span>
        </div>
      )}

      <Field label="食物名称">
        <TextInput value={name} onChange={setName} placeholder="如 番茄炒蛋" autoFocus />
      </Field>

      <Field label="份量" hint="按这一份实际的克数填，热量不用再换算">
        <Stepper value={grams} onChange={setGrams} step={10} min={0} max={5000} suffix="g" />
      </Field>

      <Field label="热量">
        <TextInput
          value={kcalText}
          onChange={setKcalText}
          placeholder="如 320"
          inputMode="decimal"
          suffix="kcal"
        />
      </Field>

      <div className="grid-3">
        <Field label="蛋白质">
          <TextInput
            value={proteinText}
            onChange={setProteinText}
            placeholder="0"
            inputMode="decimal"
            suffix="g"
          />
        </Field>
        <Field label="碳水">
          <TextInput
            value={carbsText}
            onChange={setCarbsText}
            placeholder="0"
            inputMode="decimal"
            suffix="g"
          />
        </Field>
        <Field label="脂肪">
          <TextInput
            value={fatText}
            onChange={setFatText}
            placeholder="0"
            inputMode="decimal"
            suffix="g"
          />
        </Field>
      </div>

      {macroKcal > 0 && (
        <div
          className="tiny num"
          style={{ color: kcalGap > 0.2 ? 'var(--yellow)' : 'var(--text-mute)' }}
        >
          三大营养素换算约 {fmt0(macroKcal)} kcal
          {kcalGap > 0.2 && Number.isFinite(kcalValue) && kcalValue > 0
            ? '，和上面填的热量差得有点多，检查一下'
            : ''}
        </div>
      )}

      <Field label="记到哪一餐">
        <Segmented
          options={MEAL_ORDER.map((m) => ({ value: m, label: MEAL_LABELS[m] }))}
          value={meal}
          onChange={setMeal}
        />
      </Field>

      {error && (
        <Card className="flat" style={{ padding: 12 }}>
          <div className="small" style={{ color: 'var(--red)' }}>
            {error}
          </div>
        </Card>
      )}
    </Sheet>
  )
}
