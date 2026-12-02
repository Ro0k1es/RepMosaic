import { ChevronRight, Coffee, Cookie, Moon, Plus, Sun, UtensilsCrossed } from 'lucide-react'
import { Btn, Card } from '../../components/ui'
import { MEAL_LABELS, type FoodEntry, type MealType } from '../../lib/types'
import { entryTotals, fmt0 } from '../../lib/nutrition'
import { entrySubtitle, entryTitle } from './foodMath'

/** 每个餐次的小图标与主色 */
const MEAL_ICON: Record<MealType, typeof Coffee> = {
  breakfast: Coffee,
  lunch: Sun,
  dinner: Moon,
  snack: Cookie,
}

const MEAL_COLOR: Record<MealType, string> = {
  breakfast: 'var(--yellow)',
  lunch: 'var(--brand)',
  dinner: 'var(--violet)',
  snack: 'var(--blue)',
}

/**
 * 一个餐次分组卡片：只渲染有记录的餐次。
 * 条目行点击进编辑弹层，底部保留「+ 添加」入口。
 */
export default function MealGroup({
  meal,
  entries,
  onEdit,
  onAdd,
}: {
  meal: MealType
  entries: FoodEntry[]
  onEdit: (entry: FoodEntry) => void
  onAdd: (meal: MealType) => void
}) {
  const Icon = MEAL_ICON[meal]
  const mealKcal = entries.reduce((sum, e) => sum + entryTotals(e).kcal, 0)

  return (
    <Card>
      <div className="between">
        <div className="row gap8">
          <span style={{ color: MEAL_COLOR[meal], display: 'inline-flex' }}>
            <Icon size={16} />
          </span>
          <span className="bold">{MEAL_LABELS[meal]}</span>
          <span className="tiny mute num">{entries.length} 条</span>
        </div>
        <span className="tiny mute num">
          <b style={{ color: 'var(--text)', fontSize: 14 }}>{fmt0(mealKcal)}</b> kcal
        </span>
      </div>

      <div className="divider" style={{ margin: '10px 0 2px' }} />

      {entries.map((entry, i) => (
        <EntryRow
          key={entry.id ?? `${entry.createdAt}-${i}`}
          entry={entry}
          first={i === 0}
          onClick={() => onEdit(entry)}
        />
      ))}

      <div style={{ marginTop: 10 }}>
        <Btn block variant="quiet" onClick={() => onAdd(meal)}>
          <Plus size={16} />
          添加{MEAL_LABELS[meal]}
        </Btn>
      </div>
    </Card>
  )
}

/** 单条记录行：缩略图 + 名称 + 克数/份量 + 右侧总热量 */
function EntryRow({
  entry,
  first,
  onClick,
}: {
  entry: FoodEntry
  first: boolean
  onClick: () => void
}) {
  const totals = entryTotals(entry)
  return (
    <button
      type="button"
      onClick={onClick}
      className="row gap12"
      style={{
        width: '100%',
        textAlign: 'left',
        padding: '10px 0',
        minHeight: 60,
        borderTop: first ? 'none' : '1px solid var(--border)',
      }}
    >
      {entry.photo ? (
        <img
          src={entry.photo}
          alt=""
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            objectFit: 'cover',
            flexShrink: 0,
            background: 'var(--surface-2)',
          }}
        />
      ) : (
        <span
          style={{
            width: 40,
            height: 40,
            borderRadius: 10,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'var(--surface-2)',
            color: 'var(--text-mute)',
          }}
        >
          <UtensilsCrossed size={18} />
        </span>
      )}

      <span className="grow" style={{ minWidth: 0 }}>
        <span
          className="ellipsis"
          style={{ display: 'block', fontSize: 14.5, fontWeight: 600 }}
        >
          {entryTitle(entry.items)}
        </span>
        <span className="tiny mute num" style={{ display: 'block', marginTop: 2 }}>
          {entrySubtitle(entry)}
        </span>
      </span>

      <span
        style={{
          textAlign: 'right',
          flexShrink: 0,
          whiteSpace: 'nowrap',
          display: 'flex',
          alignItems: 'baseline',
          gap: 3,
        }}
      >
        <span className="num bold">{fmt0(totals.kcal)}</span>
        <span className="tiny mute">kcal</span>
      </span>
      <ChevronRight size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
    </button>
  )
}

/** 空餐次占位行：没记录也要保留「+ 添加」入口 */
export function AddMealRow({
  meal,
  onAdd,
}: {
  meal: MealType
  onAdd: (meal: MealType) => void
}) {
  return (
    <button
      type="button"
      onClick={() => onAdd(meal)}
      className="row gap8"
      style={{
        width: '100%',
        minHeight: 48,
        padding: '12px 16px',
        textAlign: 'left',
        color: 'var(--text-mute)',
        background: 'transparent',
        border: '1px dashed var(--border-strong)',
        borderRadius: 'var(--r-lg)',
      }}
    >
      <Plus size={16} />
      <span className="small">添加{MEAL_LABELS[meal]}</span>
      <span className="grow" />
      <span className="tiny mute">还没记录</span>
    </button>
  )
}
