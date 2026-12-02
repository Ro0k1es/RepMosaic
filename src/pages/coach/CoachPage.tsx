import { useMemo } from 'react'
import { ArrowRight, ClipboardList, Sparkles } from 'lucide-react'
import { Card, Empty, PageHead, Ring, Section } from '../../components/ui'
import { MiniRing } from '../../components/charts'
import { analyze, buildWeeklyPlan } from '../../lib/coach'
import type { CoachReport } from '../../lib/types'
import { useCoachInput, useProfile } from '../../lib/useData'
import { fmt0 } from '../../lib/nutrition'
import { go } from '../../lib/nav'
import AdviceCard from './AdviceCard'
import AiCoachCard from './AiCoachCard'
import WeeklyPlanCard from './WeeklyPlanCard'

const PART_COLORS: Record<string, string> = {
  diet: 'var(--green)',
  training: 'var(--brand)',
  body: 'var(--violet)',
  habit: 'var(--blue)',
}

function scoreColor(score: number): string {
  if (score >= 80) return 'var(--green)'
  if (score >= 60) return 'var(--brand)'
  if (score >= 40) return 'var(--yellow)'
  return 'var(--red)'
}

export default function CoachPage() {
  const profile = useProfile()
  const input = useCoachInput()

  /* 数据源（profile / food / workouts / metrics）变化时才重算 */
  const report = useMemo<CoachReport | null>(() => {
    if (!input) return null
    return analyze(input)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input?.profile, input?.food, input?.workouts, input?.metrics, input?.today])

  const plan = useMemo(() => buildWeeklyPlan(profile), [profile])
  const needData = (report?.stats.daysLogged ?? 0) < 2

  return (
    <>
      <PageHead title="建议" sub="根据你的记录实时计算" />

      <div style={{ height: 6 }} />

      {/* ── 数据不足引导 ── */}
      {needData && (
        <Card
          style={{
            background: 'var(--blue-soft)',
            borderColor: 'transparent',
            padding: 16,
            marginBottom: 12,
          }}
        >
          <div className="row gap12" style={{ alignItems: 'flex-start' }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                flexShrink: 0,
                background: 'var(--surface)',
                color: 'var(--blue)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ClipboardList size={19} />
            </div>
            <div className="grow">
              <div style={{ fontSize: 15, fontWeight: 700 }}>先记录 3 天，我才能算趋势</div>
              <div className="small" style={{ color: 'var(--text-dim)', marginTop: 4, lineHeight: 1.65 }}>
                近 14 天只记了 {report?.stats.daysLogged ?? 0} 天饮食。记录越连续，评分和建议越准。
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => go('food')}
            style={{
              marginTop: 12,
              width: '100%',
              height: 44,
              borderRadius: 14,
              background: 'var(--blue)',
              color: '#fff',
              fontSize: 14.5,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            去记录饮食
            <ArrowRight size={16} />
          </button>
        </Card>
      )}

      {/* ── 教练评分 ── */}
      {report ? (
        <ScoreCard report={report} />
      ) : (
        <Card>
          <div className="row gap12">
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                background: 'var(--surface-2)',
                color: 'var(--text-mute)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={19} />
            </div>
            <div className="grow">
              <div style={{ fontSize: 15, fontWeight: 700 }}>正在读取你的记录</div>
              <div className="tiny mute" style={{ marginTop: 3 }}>
                稍等一下，数据加载出来就会显示评分
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* ── 今日建议 ── */}
      <Section
        title="今日建议"
        action={<span className="tiny mute">按优先级排列</span>}
      >
        {report && report.advice.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {report.advice.map((item) => (
              <AdviceCard key={item.id} item={item} />
            ))}
          </div>
        ) : (
          <Empty
            icon={<Sparkles size={22} />}
            title="还没有可给的建议"
            desc="再记录几天饮食和训练，这里会按优先级列出要改的地方"
          />
        )}
      </Section>

      {/* ── AI 教练 ── */}
      <Section title="AI 教练" action={<span className="tiny mute">可选</span>}>
        <AiCoachCard input={input} />
      </Section>

      {/* ── 本周训练计划 ── */}
      <Section title="本周训练计划">
        <WeeklyPlanCard plan={plan} profile={profile} />
      </Section>
    </>
  )
}

/* ───────────────────────── 评分卡 ───────────────────────── */

function ScoreCard({ report }: { report: CoachReport }) {
  return (
    <Card className="card-glow" style={{ padding: 18 }}>
      <div className="row gap12" style={{ alignItems: 'center' }}>
        <Ring value={report.score} size={132} stroke={12} color={scoreColor(report.score)}>
          <div
            className="num"
            style={{ fontSize: 40, fontWeight: 800, letterSpacing: -2, lineHeight: 1.05 }}
          >
            {report.score}
          </div>
          <div className="tiny mute">综合评分</div>
        </Ring>

        <div
          className="grow"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12px 6px',
            minWidth: 0,
          }}
        >
          {report.parts.map((part) => {
            const color = PART_COLORS[part.id] ?? 'var(--brand)'
            return (
              <div
                key={part.id}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  minWidth: 0,
                }}
              >
                <MiniRing
                  value={part.score}
                  size={38}
                  stroke={4}
                  color={color}
                  label={part.label}
                />
                <div
                  className="mute"
                  title={part.hint}
                  style={{
                    fontSize: 10,
                    lineHeight: 1.35,
                    textAlign: 'center',
                    marginTop: 3,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                  }}
                >
                  {part.hint}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <div
        className="tiny muted"
        style={{
          marginTop: 14,
          paddingTop: 12,
          borderTop: '1px solid var(--border)',
          lineHeight: 1.6,
        }}
      >
        综合评分 = 饮食 / 训练 / 体重 / 坚持 四项平均（各占 25%）；近 14 天记了{' '}
        <b className="num" style={{ color: 'var(--text)' }}>
          {fmt0(report.stats.daysLogged)}
        </b>{' '}
        天，数据越全越准。
      </div>
    </Card>
  )
}
