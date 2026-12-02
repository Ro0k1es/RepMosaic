import type { LucideIcon } from 'lucide-react'
import {
  Beef,
  ChevronRight,
  CircleCheck,
  ClipboardList,
  Dumbbell,
  Flame,
  HeartPulse,
  Info,
  NotebookPen,
  OctagonAlert,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from 'lucide-react'
import { Card } from '../../components/ui'
import { go, type Tab } from '../../lib/nav'
import type { AdviceItem, AdviceLevel } from '../../lib/types'

/* ───────────── 图标字典：AdviceItem.icon 是字符串，按名映射到 lucide ───────────── */

const ICON_MAP: Record<string, LucideIcon> = {
  Flame,
  Dumbbell,
  Beef,
  TrendingDown,
  TrendingUp,
  Scale,
  HeartPulse,
  NotebookPen,
  ClipboardList,
  CircleCheck,
  TriangleAlert,
  OctagonAlert,
  Info,
  Sparkles,
}

const LEVEL_ICON: Record<AdviceLevel, LucideIcon> = {
  good: CircleCheck,
  warn: TriangleAlert,
  bad: OctagonAlert,
  info: Info,
}

const LEVEL_STYLE: Record<AdviceLevel, { fg: string; bg: string }> = {
  good: { fg: 'var(--green)', bg: 'var(--green-soft)' },
  warn: { fg: 'var(--yellow)', bg: 'var(--yellow-soft)' },
  bad: { fg: 'var(--red)', bg: 'var(--red-soft)' },
  info: { fg: 'var(--blue)', bg: 'var(--blue-soft)' },
}

const VALID_TABS: string[] = ['home', 'food', 'training', 'coach', 'me']

export default function AdviceCard({ item }: { item: AdviceItem }) {
  const style = LEVEL_STYLE[item.level]
  const Icon = ICON_MAP[item.icon] ?? Sparkles
  const LevelIcon = LEVEL_ICON[item.level]
  const action = item.action
  const canNavigate = !!action?.tab && VALID_TABS.includes(action.tab)

  return (
    <Card style={{ padding: 14 }}>
      <div className="row gap12" style={{ alignItems: 'flex-start' }}>
        <div
          style={{
            width: 40,
            height: 40,
            borderRadius: 999,
            flexShrink: 0,
            background: style.bg,
            color: style.fg,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Icon size={19} />
        </div>

        <div className="grow" style={{ minWidth: 0 }}>
          <div className="row between gap8">
            <div style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.35 }}>{item.title}</div>
            <LevelIcon size={16} color={style.fg} style={{ flexShrink: 0, opacity: 0.85 }} />
          </div>

          <div style={{ fontSize: 13, lineHeight: 1.65, color: 'var(--text-dim)', marginTop: 5 }}>
            {item.body}
          </div>

          {action && (
            <button
              type="button"
              onClick={() => {
                if (canNavigate) go(action.tab as Tab)
              }}
              disabled={!canNavigate}
              style={{
                marginTop: 6,
                height: 40,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                paddingRight: 2,
                fontSize: 13,
                fontWeight: 700,
                color: style.fg,
                opacity: canNavigate ? 1 : 0.6,
              }}
            >
              {action.label}
              <ChevronRight size={15} />
            </button>
          )}
        </div>
      </div>
    </Card>
  )
}
