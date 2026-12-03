import { useEffect, useRef, useState } from 'react'
import { Btn, Field, Segmented, Sheet, TextInput } from '../../components/ui'
import { go } from '../../lib/nav'
import { fmt0 } from '../../lib/nutrition'
import { accountToConfig, askCoach, getActiveCoachAccount } from '../../lib/vision'
import { MEAL_LABELS, type AppSettings, type MacroTotals, type MealType, type NutritionTargets } from '../../lib/types'
import { MEAL_ORDER, guessMeal } from './foodMath'

export default function MealPlanSheet({
  settings, totals, targets, hasRecords, onClose,
}: {
  settings: AppSettings
  totals: MacroTotals
  targets: NutritionTargets
  hasRecords: boolean
  onClose: () => void
}) {
  const account = getActiveCoachAccount(settings)
  const [meal, setMeal] = useState<MealType>(guessMeal)
  const [preference, setPreference] = useState('')
  const [loading, setLoading] = useState(false)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const activeRequest = useRef<AbortController | null>(null)

  useEffect(() => () => activeRequest.current?.abort(), [])

  async function generate() {
    if (!account || activeRequest.current) return
    const controller = new AbortController()
    activeRequest.current = controller
    setLoading(true)
    setError('')
    setAnswer('')

    const context = [
      `今天的目标 ${fmt0(targets.kcal)} kcal、蛋白质 ${fmt0(targets.protein)} g。`,
      hasRecords
        ? `今天已记录 ${fmt0(totals.kcal)} kcal、蛋白质 ${fmt0(totals.protein)} g，可能还有未记录的餐食。`
        : '今天还没有饮食记录，实际已摄入量未知。',
    ].join(' ')
    const question = [
      `给我两种可执行的${MEAL_LABELS[meal]}搭配，用常见食物，给出大致份量和一个替换选项。`,
      '把热量和蛋白质目标当参考，不要求一餐补齐全天差额，超过日目标也不建议跳餐或补偿性限制。',
      `优先考虑我的食材、口味或忌口：${preference.trim().slice(0, 160) || '没有指定'}。`,
    ].join(' ')

    try {
      const suggestion = (await askCoach(accountToConfig(account), question, context, {
        signal: controller.signal,
      })).trim()
      if (!suggestion) throw new Error('模型没有返回配餐建议')
      if (!controller.signal.aborted) setAnswer(suggestion)
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : '生成失败，请重试')
      }
    } finally {
      activeRequest.current = null
      if (!controller.signal.aborted) setLoading(false)
    }
  }

  return (
    <Sheet open onClose={onClose} title="AI 配餐">
      {account ? (
        <form
          style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          onSubmit={(event) => {
            event.preventDefault()
            void generate()
          }}
        >
          <Field label="想安排哪一餐">
            <Segmented<MealType>
              options={MEAL_ORDER.map((value) => ({
                value, label: MEAL_LABELS[value],
              }))}
              value={meal}
              onChange={setMeal}
            />
          </Field>
          <Field label="手头食材或口味">
            <TextInput
              value={preference}
              onChange={(value) => setPreference(value.slice(0, 160))}
              placeholder="例如鸡蛋、豆腐、番茄，想吃清淡一点"
            />
          </Field>
          <p className="tiny mute" style={{ margin: 0 }}>
            本次会把你填写的内容和今天记录的热量、蛋白质汇总发送给「{account.name}」。
          </p>
          <Btn type="submit" variant="primary" block disabled={loading}>
            {loading ? '正在搭配…' : '生成配餐建议'}
          </Btn>
          {error && <p role="alert" className="small" style={{ color: 'var(--red)', margin: 0 }}>{error}</p>}
          {answer && (
            <div role="status" className="small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.7 }}>
              {answer}
            </div>
          )}
        </form>
      ) : (
        <>
          <p className="small muted">配餐使用已配置的 AI 教练账号，也支持纯文本模型。</p>
          <Btn block variant="primary" onClick={() => { onClose(); go('me', 'ai') }}>
            去关联 AI 账号
          </Btn>
        </>
      )}
    </Sheet>
  )
}
