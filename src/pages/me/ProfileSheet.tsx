import { useEffect, useState } from 'react'
import { Btn, Field, Segmented, Sheet, Stepper, TextInput, useToast } from '../../components/ui'
import { saveProfile } from '../../lib/db'
import {
  ACTIVITY_LABELS,
  GOAL_LABELS,
  type ActivityLevel,
  type GoalType,
  type Profile,
  type Sex,
} from '../../lib/types'

/** 编辑档案 Sheet */
export default function ProfileSheet({
  open,
  profile,
  onClose,
}: {
  open: boolean
  profile: Profile
  onClose: () => void
}) {
  const toast = useToast()
  const [draft, setDraft] = useState<Profile>(profile)

  useEffect(() => {
    if (open) setDraft(profile)
  }, [open, profile])

  const patch = (p: Partial<Profile>) => setDraft((d) => ({ ...d, ...p }))

  async function save() {
    try {
      await saveProfile({ ...draft, nickname: draft.nickname.trim(), updatedAt: Date.now() })
      toast('档案已保存')
      onClose()
    } catch {
      toast('保存失败，请重试')
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="编辑档案"
      footer={
        <>
          <Btn block variant="quiet" onClick={onClose}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={() => void save()}>
            保存
          </Btn>
        </>
      }
    >
      <Field label="昵称">
        <TextInput
          value={draft.nickname}
          onChange={(v) => patch({ nickname: v })}
          placeholder="怎么称呼你"
        />
      </Field>

      <Field label="性别">
        <Segmented<Sex>
          options={[
            { value: 'male', label: '男' },
            { value: 'female', label: '女' },
          ]}
          value={draft.sex}
          onChange={(v) => patch({ sex: v })}
        />
      </Field>

      <div className="field-row">
        <Field label="年龄">
          <Stepper
            value={draft.age}
            onChange={(v) => patch({ age: v })}
            min={12}
            max={90}
            suffix="岁"
          />
        </Field>
        <Field label="身高">
          <Stepper
            value={draft.heightCm}
            onChange={(v) => patch({ heightCm: v })}
            min={120}
            max={230}
            suffix="cm"
          />
        </Field>
      </div>

      <div className="field-row">
        <Field label="体重">
          <Stepper
            value={draft.weightKg}
            onChange={(v) => patch({ weightKg: v })}
            step={0.1}
            decimals={1}
            min={30}
            max={250}
            suffix="kg"
          />
        </Field>
        <Field label="目标体重">
          <Stepper
            value={draft.goalWeightKg}
            onChange={(v) => patch({ goalWeightKg: v })}
            step={0.1}
            decimals={1}
            min={30}
            max={250}
            suffix="kg"
          />
        </Field>
      </div>

      <Field label="目标">
        <Segmented<GoalType>
          options={[
            { value: 'lose', label: GOAL_LABELS.lose },
            { value: 'maintain', label: GOAL_LABELS.maintain },
            { value: 'gain', label: GOAL_LABELS.gain },
          ]}
          value={draft.goal}
          onChange={(v) => patch({ goal: v })}
        />
      </Field>

      <Field label="日常活动量" hint="按最近一个月的平均水平选，宁可选低一档">
        <select
          className="input"
          value={draft.activity}
          onChange={(e) => patch({ activity: e.target.value as ActivityLevel })}
        >
          {(Object.keys(ACTIVITY_LABELS) as ActivityLevel[]).map((key) => (
            <option key={key} value={key}>
              {ACTIVITY_LABELS[key]}
            </option>
          ))}
        </select>
      </Field>

      <Field label="每周计划训练次数" hint="会用来生成建议和本周训练计划">
        <Stepper
          value={draft.weeklyTarget}
          onChange={(v) => patch({ weeklyTarget: v })}
          min={2}
          max={6}
          suffix="练"
        />
      </Field>
    </Sheet>
  )
}
