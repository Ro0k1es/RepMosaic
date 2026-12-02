/**
 * 「添加动作」底部弹层：部位 chip 筛选 + 关键词搜索 + 动作列表。
 * 点击某个动作后由父级按动作库默认组数 / 次数初始化并加入训练。
 */
import { useEffect, useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { Chips, Empty, Pill, Sheet, TextInput } from '../../components/ui'
import {
  EQUIPMENT_LABELS,
  MUSCLE_LABELS,
  searchExercises,
  type Exercise,
  type MuscleGroup,
} from './catalog'
import { MUSCLE_ORDER } from './session'

type MuscleFilter = MuscleGroup | 'all'

const MUSCLE_FILTERS: { value: MuscleFilter; label: string }[] = [
  { value: 'all', label: '全部' },
  ...MUSCLE_ORDER.map((m) => ({ value: m as MuscleFilter, label: MUSCLE_LABELS[m] })),
]

export default function ExercisePicker({
  open,
  onClose,
  onPick,
}: {
  open: boolean
  onClose: () => void
  onPick: (exercise: Exercise) => void
}) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<MuscleFilter>('all')

  // 每次重新打开都回到「全部 + 空搜索」，避免上次筛选状态干扰
  useEffect(() => {
    if (open) {
      setQuery('')
      setMuscle('all')
    }
  }, [open])

  const results = useMemo(
    () => searchExercises(query, muscle === 'all' ? undefined : muscle),
    [query, muscle],
  )

  return (
    <Sheet open={open} onClose={onClose} title="添加动作">
      <TextInput
        value={query}
        onChange={setQuery}
        placeholder="搜索动作名称，如 卧推 / squat"
        inputMode="search"
        icon={<Search size={18} />}
      />

      <Chips options={MUSCLE_FILTERS} value={muscle} onChange={setMuscle} />

      <div className="list" style={{ maxHeight: '46vh', overflowY: 'auto' }}>
        {results.length === 0 ? (
          <Empty icon={<Search size={22} />} title="没有找到动作" desc="换个关键词，或切换到「全部」部位再试" />
        ) : (
          results.map((e) => (
            <button
              key={e.id}
              type="button"
              className="list-row"
              style={{ width: '100%', textAlign: 'left', minHeight: 56 }}
              onClick={() => onPick(e)}
            >
              <div className="row-main">
                <div className="row-title">{e.name}</div>
                <div className="row-sub">
                  {EQUIPMENT_LABELS[e.equipment]} · {MUSCLE_LABELS[e.muscle]}
                  {e.compound ? ' · 复合动作' : ''}
                </div>
              </div>
              <span className="tiny mute num">
                {e.defaultSets} 组 × {e.defaultReps}
              </span>
              <Plus size={16} style={{ flexShrink: 0, color: 'var(--brand)' }} />
            </button>
          ))
        )}
      </div>

      <div className="row between">
        <span className="tiny mute">共 {results.length} 个动作</span>
        <Pill tone="brand">点击即可加入训练</Pill>
      </div>
    </Sheet>
  )
}
