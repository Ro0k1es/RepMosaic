import { useEffect, useMemo, useRef, useState } from 'react'
import { Camera, ChevronRight, Plus, Search, Sparkles } from 'lucide-react'
import {
  Btn,
  Card,
  DateNav,
  Empty,
  PageHead,
  Progress,
  Ring,
  Section,
} from '../../components/ui'
import { BarChart, MacroBar } from '../../components/charts'
import { go, useRoute } from '../../lib/nav'
import { useDay, useProfile, useRecentFood, useSettings, useTodayStr } from '../../lib/useData'
import { calcTargets, dayTotals, entryTotals, fmt0 } from '../../lib/nutrition'
import { getVisionAccounts } from '../../lib/vision'
import {
  fmtDateCN,
  isToday,
  lastNDates,
  relativeDay,
  weekdayCN,
} from '../../lib/dates'
import type { FoodEntry, MealType } from '../../lib/types'
import MealGroup, { AddMealRow } from './MealGroup'
import RecordSheet, { type RecordFlow } from './RecordSheet'
import CameraSheet from './CameraSheet'
import SearchSheet from './SearchSheet'
import ManualSheet from './ManualSheet'
import MealPlanSheet from './MealPlanSheet'
import EntryEditor from './EntryEditor'
import { MEAL_ORDER, macroPercents } from './foodMath'

/**
 * 饮食记录页
 * 结构：日期切换 → 今日概览（热量环 + 三大宏量）→ AI 提示 → 四餐分组 → 近 7 天趋势，
 * 右下角 FAB 打开「拍照 / 搜索 / 手动 / 复制昨天」四个记录入口。
 */
export default function FoodPage() {
  const route = useRoute()
  const profile = useProfile()
  const settings = useSettings()
  const today = useTodayStr()
  const prevTodayRef = useRef(today)

  const [date, setDate] = useState(today)
  useEffect(() => {
    if (prevTodayRef.current !== today) {
      if (date === prevTodayRef.current) setDate(today)
      prevTodayRef.current = today
    }
  }, [today, date])

  const day = useDay(date)
  const recent = useRecentFood(7)
  const visionAccounts = useMemo(() => getVisionAccounts(settings), [settings])

  /* ── 弹层状态 ── */
  const [recordOpen, setRecordOpen] = useState(false)
  const [recordMeal, setRecordMeal] = useState<MealType | null>(null)
  const [flow, setFlow] = useState<RecordFlow | null>(null)
  const [flowMeal, setFlowMeal] = useState<MealType | null>(null)
  const [manualPhoto, setManualPhoto] = useState<string | null>(null)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [mealPlanOpen, setMealPlanOpen] = useState(false)

  const targets = useMemo(() => calcTargets(profile), [profile])
  const totals = useMemo(() => dayTotals(day.food), [day.food])
  const percents = useMemo(
    () => macroPercents(totals.protein, totals.carbs, totals.fat),
    [totals],
  )

  const groups = useMemo(
    () =>
      MEAL_ORDER.map((meal) => ({
        meal,
        entries: day.food
          .filter((e) => e.meal === meal)
          .sort((a, b) => a.createdAt - b.createdAt),
      })),
    [day.food],
  )

  /** 近 7 天（含今天）每天的热量，以及有记录那几天的平均值 */
  const trend = useMemo(() => {
    const byDate = new Map<string, number>()
    for (const entry of recent) {
      byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entryTotals(entry).kcal)
    }
    const dates = lastNDates(7, today)
    const list = dates.map((d) => ({
      label: d === today ? '今天' : weekdayCN(d).slice(1),
      value: byDate.get(d) ?? 0,
      highlight: d === today,
    }))
    const logged = list.filter((p) => p.value > 0)
    const avg = logged.length
      ? logged.reduce((sum, p) => sum + p.value, 0) / logged.length
      : 0
    return { dates, list, avg, loggedDays: logged.length }
  }, [recent, today])

  /* 从首页「拍照记饮食」跳过来（#/food/camera）时直接打开相机弹层 */
  useEffect(() => {
    if (route.param !== 'camera') return
    setManualPhoto(null)
    setFlowMeal(null)
    setRecordOpen(false)
    setFlow('camera')
    go('food') // 清掉 param，回到这个页面再点一次还能触发
  }, [route.param])

  const openRecord = (meal: MealType | null = null) => {
    setRecordMeal(meal)
    setRecordOpen(true)
  }

  const startFlow = (kind: RecordFlow) => {
    setManualPhoto(null)
    setFlowMeal(recordMeal)
    setRecordOpen(false)
    setFlow(kind)
  }

  /** 拍照 / 搜索失败时，带着照片和餐次转去手动记录 */
  const toManual = (photo: string | null, meal: MealType) => {
    setManualPhoto(photo)
    setFlowMeal(meal)
    setFlow('manual')
  }

  const closeFlow = () => setFlow(null)

  const over = totals.kcal > targets.kcal
  const remaining = Math.abs(targets.kcal - totals.kcal)

  return (
    <>
      <PageHead
        title={
          <span className="row gap8">
            饮食
            {!isToday(date) && <span className="pill brand lg">{relativeDay(date)}</span>}
          </span>
        }
        sub={
          isToday(date)
            ? `${fmtDateCN(date)} ${weekdayCN(date)}`
            : `正在看 ${fmtDateCN(date)} ${weekdayCN(date)} 的记录`
        }
      />

      <DateNav
        date={date}
        onChange={setDate}
        label={relativeDay(date)}
        right={
          !isToday(date) ? (
            <Btn size="sm" variant="quiet" onClick={() => setDate(today)}>
              回到今天
            </Btn>
          ) : undefined
        }
      />

      {/* ── 概览 ── */}
      <Card className="card-glow" style={{ padding: 18 }}>
        <div className="row gap12">
          <Ring
            value={totals.kcal}
            cap={targets.kcal || 1}
            size={118}
            stroke={10}
            color={over ? 'var(--red)' : 'var(--brand)'}
          >
            <div className="tiny mute" style={{ marginBottom: 2 }}>
              {over ? '超出' : '还剩余'}
            </div>
            <div
              className="num"
              style={{
                fontSize: 25,
                fontWeight: 800,
                letterSpacing: -0.6,
                color: over ? 'var(--red)' : 'var(--text)',
              }}
            >
              {fmt0(remaining)}
            </div>
            <div className="tiny mute">千卡</div>
          </Ring>

          <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <MacroLine
              label="蛋白质"
              value={totals.protein}
              target={targets.protein}
              color="var(--green)"
            />
            <MacroLine label="碳水" value={totals.carbs} target={targets.carbs} color="var(--blue)" />
            <MacroLine label="脂肪" value={totals.fat} target={targets.fat} color="var(--yellow)" />
          </div>
        </div>

        <div style={{ marginTop: 15 }}>
          <MacroBar protein={totals.protein} carbs={totals.carbs} fat={totals.fat} />
          <div className="row gap12" style={{ marginTop: 8 }}>
            <span className="tiny mute num">
              <span className="dot" style={{ background: 'var(--green)', marginRight: 4 }} />
              蛋白 {percents.protein}%
            </span>
            <span className="tiny mute num">
              <span className="dot" style={{ background: 'var(--blue)', marginRight: 4 }} />
              碳水 {percents.carbs}%
            </span>
            <span className="tiny mute num">
              <span className="dot" style={{ background: 'var(--yellow)', marginRight: 4 }} />
              脂肪 {percents.fat}%
            </span>
          </div>
        </div>

        <div className="row between" style={{ marginTop: 12 }}>
          <span className="tiny mute num">
            已摄入 <b style={{ color: 'var(--text)' }}>{fmt0(totals.kcal)}</b> / 目标{' '}
            {fmt0(targets.kcal)} kcal
          </span>
          <span className="tiny mute num">
            {day.food.length ? `${day.food.length} 条记录` : '还没有记录'}
          </span>
        </div>
      </Card>

      {date === today && (
        <div style={{ marginTop: 10 }}>
          <Btn variant="quiet" block onClick={() => setMealPlanOpen(true)}>
            <Sparkles size={16} />
            AI 配餐
          </Btn>
        </div>
      )}

      {/* ── 没关联 AI 识图账号时的引导 ── */}
      {visionAccounts.length === 0 && (
        <Card
          onClick={() => go('me', 'ai')}
          style={{
            marginTop: 12,
            padding: 13,
            background: 'var(--brand-soft)',
            borderColor: 'transparent',
          }}
        >
          <div className="row gap12">
            <Sparkles size={18} style={{ color: 'var(--brand)', flexShrink: 0 }} />
            <div className="grow">
              <div className="small bold" style={{ color: 'var(--brand)' }}>
                还没关联 AI 识图账号
              </div>
              <div className="tiny" style={{ color: 'var(--text-dim)', marginTop: 2 }}>
                去「我的 → AI 账号」绑定智谱（免费）或百炼账号，拍照就能自动算热量
              </div>
            </div>
            <ChevronRight size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
          </div>
        </Card>
      )}

      {/* ── 餐次分组 ── */}
      <Section
        title={isToday(date) ? '今天吃了什么' : `${relativeDay(date)}吃了什么`}
        action={
          <span className="tiny mute num">
            {day.food.length} 条 · {fmt0(totals.kcal)} kcal
          </span>
        }
      >
        {day.food.length === 0 ? (
          <Card>
            <Empty
              icon={<Camera size={24} />}
              title="拍一张，自动算热量"
              desc="拍下这顿饭，AI 会认出食物并估算克数和营养，不用一个个翻食物库"
              action={
                <div className="row gap8" style={{ marginTop: 4 }}>
                  <Btn variant="primary" onClick={() => startFlow('camera')}>
                    <Camera size={16} />
                    拍照识别
                  </Btn>
                  <Btn variant="quiet" onClick={() => startFlow('search')}>
                    <Search size={16} />
                    搜索食物
                  </Btn>
                </div>
              }
            />
          </Card>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {groups.map((group) =>
              group.entries.length > 0 ? (
                <MealGroup
                  key={group.meal}
                  meal={group.meal}
                  entries={group.entries}
                  onEdit={setEditing}
                  onAdd={openRecord}
                />
              ) : (
                <AddMealRow key={group.meal} meal={group.meal} onAdd={openRecord} />
              ),
            )}
          </div>
        )}
      </Section>

      {/* ── 近 7 天趋势 ── */}
      <Section
        title="近 7 天热量"
        action={<span className="tiny mute num">平均 {fmt0(trend.avg)} kcal</span>}
      >
        <Card>
          <BarChart
            data={trend.list}
            height={96}
            target={targets.kcal}
            selectedIndex={trend.dates.indexOf(date)}
            onSelect={(idx) => {
              const targetDate = trend.dates[idx]
              if (targetDate) setDate(targetDate)
            }}
          />
          <div className="row between" style={{ marginTop: 10 }}>
            <span className="tiny mute">点击柱子可切换日期 · 虚线为目标 {fmt0(targets.kcal)} kcal</span>
            <span className="tiny mute num">已记录 {trend.loggedDays} / 7 天</span>
          </div>
        </Card>
      </Section>

      {/* 给底部 FAB 留出空间 */}
      <div aria-hidden style={{ height: 64 }} />

      <button className="fab" onClick={() => openRecord()} aria-label="记录饮食">
        <Plus size={20} />
        记录
      </button>

      {/* ── 弹层 ── */}
      {mealPlanOpen && date === today && (
        <MealPlanSheet
          settings={settings}
          totals={totals}
          targets={targets}
          hasRecords={day.food.length > 0}
          onClose={() => setMealPlanOpen(false)}
        />
      )}

      <RecordSheet
        open={recordOpen}
        date={date}
        meal={recordMeal}
        onClose={() => setRecordOpen(false)}
        onStart={startFlow}
      />

      <CameraSheet
        open={flow === 'camera'}
        date={date}
        defaultMeal={flowMeal}
        onClose={closeFlow}
        onManual={toManual}
      />

      <SearchSheet
        open={flow === 'search'}
        date={date}
        defaultMeal={flowMeal}
        onClose={closeFlow}
        onManual={() => {
          setManualPhoto(null)
          setFlow('manual')
        }}
      />

      <ManualSheet
        open={flow === 'manual'}
        date={date}
        defaultMeal={flowMeal}
        photo={manualPhoto}
        onClose={closeFlow}
      />

      <EntryEditor entry={editing} onClose={() => setEditing(null)} />
    </>
  )
}

/* ─────────────── 小部件 ─────────────── */

/** 概览卡右侧的一行：名称 + 已摄入/目标 + 进度条 */
function MacroLine({
  label,
  value,
  target,
  color,
}: {
  label: string
  value: number
  target: number
  color: string
}) {
  const isOver = target > 0 && value > target * 1.05
  return (
    <div>
      <div className="row between" style={{ marginBottom: 5 }}>
        <span className="tiny" style={{ color: 'var(--text-dim)', fontWeight: 600 }}>
          {label}
        </span>
        <span className="tiny num mute">
          <b style={{ color: isOver ? 'var(--red)' : 'var(--text)' }}>{fmt0(value)}</b>
          <span style={{ opacity: 0.65 }}> / {fmt0(target)} g</span>
        </span>
      </div>
      <Progress value={value} cap={target || 1} color={color} thin />
    </div>
  )
}
