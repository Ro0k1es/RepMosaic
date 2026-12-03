import { useEffect, useState, type ReactNode } from 'react'
import {
  Camera,
  ChevronRight,
  Copy,
  LoaderCircle,
  PenLine,
  Search,
} from 'lucide-react'
import { Btn, Pill, Sheet, useToast } from '../../components/ui'
import { addFoodEntry, foodEntriesOfDate, useLiveQuery } from '../../lib/db'
import { FOOD_DB_META } from '../../data/fooddb'
import { addDays, relativeDay } from '../../lib/dates'
import { MEAL_LABELS, type FoodEntry, type MealType } from '../../lib/types'

export type RecordFlow = 'camera' | 'search' | 'manual'

/**
 * 「＋ 记录」底部弹层：四个入口。
 * 复制昨天在这里直接完成（逐条 addFoodEntry，保留原来的餐次与数值）。
 */
export default function RecordSheet({
  open,
  date,
  meal,
  onClose,
  onStart,
}: {
  open: boolean
  date: string
  /** 从某个餐次的「+ 添加」进来的目标餐次，只用于提示 */
  meal: MealType | null
  onClose: () => void
  onStart: (flow: RecordFlow) => void
}) {
  const toast = useToast()
  const prevDate = addDays(date, -1)
  const prevEntries =
    useLiveQuery(() => foodEntriesOfDate(prevDate), [prevDate], [] as FoodEntry[]) ?? []
  const [copying, setCopying] = useState(false)

  useEffect(() => {
    if (!open) setCopying(false)
  }, [open])

  const copyPrev = async () => {
    if (copying) return
    if (!prevEntries.length) {
      toast('前一天还没有记录，先记一条吧')
      return
    }
    setCopying(true)
    try {
      // 逐条写入：保留原餐次、食物明细和照片，时间戳用当前时间
      for (const entry of prevEntries) {
        await addFoodEntry({
          date,
          meal: entry.meal,
          items: entry.items.map((item) => ({ ...item })),
          photo: entry.photo ?? null,
          source: entry.source,
          createdAt: Date.now(),
        })
      }
      toast(`已复制${relativeDay(prevDate)}的 ${prevEntries.length} 条记录`)
      onClose()
    } catch {
      toast('复制失败，请重试')
    } finally {
      setCopying(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title="记录饮食" footer={
      <Btn block variant="quiet" onClick={onClose}>
        取消
      </Btn>
    }>
      {meal && (
        <div className="row gap8">
          <Pill tone="brand">{MEAL_LABELS[meal]}</Pill>
          <span className="tiny mute">保存时会默认记到这一餐，也可以改</span>
        </div>
      )}

      <OptionRow
        icon={<Camera size={22} />}
        title="拍照识别"
        badge="推荐"
        desc="拍一张，AI 自动认出食物、算克数和热量"
        color="var(--brand)"
        bg="var(--brand-soft)"
        onClick={() => onStart('camera')}
      />

      <OptionRow
        icon={<Search size={22} />}
        title="搜索食物库"
        badge="最准"
        desc={`${FOOD_DB_META.total.toLocaleString('zh-CN')} 条食物，按每 100g 与份量精确换算`}
        color="var(--blue)"
        bg="var(--blue-soft)"
        onClick={() => onStart('search')}
      />

      <OptionRow
        icon={<PenLine size={22} />}
        title="手动记录"
        desc="自己填热量和三大营养素，适合包装食品"
        color="var(--violet)"
        bg="var(--violet-soft)"
        onClick={() => onStart('manual')}
      />

      <OptionRow
        icon={<Copy size={22} />}
        title={`复制${relativeDay(prevDate)}`}
        desc={
          prevEntries.length
            ? `${relativeDay(prevDate)}有 ${prevEntries.length} 条，一键搬过来`
            : `${relativeDay(prevDate)}还没有记录`
        }
        color="var(--green)"
        bg="var(--green-soft)"
        disabled={copying || prevEntries.length === 0}
        right={
          copying ? (
            <LoaderCircle size={16} className="spin" style={{ color: 'var(--green)' }} />
          ) : (
            <ChevronRight size={18} style={{ color: 'var(--text-mute)' }} />
          )
        }
        onClick={copyPrev}
      />
    </Sheet>
  )
}

/** 弹层里的一个大入口行 */
function OptionRow({
  icon,
  title,
  desc,
  badge,
  color,
  bg,
  right,
  disabled,
  onClick,
}: {
  icon: ReactNode
  title: string
  desc: string
  badge?: string
  color: string
  bg: string
  right?: ReactNode
  disabled?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="card tappable"
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: 14,
        width: '100%',
        textAlign: 'left',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <div className="row gap12">
        <span
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            background: bg,
            color,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          {icon}
        </span>
        <span className="grow" style={{ minWidth: 0 }}>
          <span className="row gap8">
            <span className="bold">{title}</span>
            {badge && <span className="pill brand tiny">{badge}</span>}
          </span>
          <span className="tiny mute" style={{ display: 'block', marginTop: 3 }}>
            {desc}
          </span>
        </span>
        {right ?? <ChevronRight size={18} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />}
      </div>
    </button>
  )
}
