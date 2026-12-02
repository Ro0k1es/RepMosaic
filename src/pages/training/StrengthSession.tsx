/**
 * 力量训练 · 训练中界面（同页内视图，不弹层）
 *
 * 状态设计：
 * - 全部训练数据只存在于组件 state（exercises: DraftExercise[]，字符串重量/次数），
 *   不做「每改一个字就写库」，退出 / 保存时才一次性转成 StrengthExercise 写入 db。
 * - 顶部会话计时用 startAt + 每秒 tick 的 now 计算，不依赖累计计数，息屏 / 切后台也准。
 * - 休息计时器复用同一个 now 时钟：只存结束时间戳 endsAt（+ 原始秒数用于 ±15s），
 *   同一时间只有一份 rest state，勾选新一组会直接覆盖旧的休息。
 */
import { useEffect, useRef, useState } from 'react'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  MoreHorizontal,
  Plus,
  SkipForward,
  Timer,
} from 'lucide-react'
import { Btn, Card, Checkbox, ConfirmSheet, Empty, Pill, Stat, useToast } from '../../components/ui'
import { addWorkout } from '../../lib/db'
import { fmtDuration, fmtMinutes, fmtTime, toDateStr } from '../../lib/dates'
import { fmt0, strengthKcal } from '../../lib/nutrition'
import type { Profile } from '../../lib/types'
import ExercisePicker from './ExercisePicker'
import type { Exercise } from './catalog'
import {
  draftFromExercise,
  draftVolume,
  draftWorkingSets,
  draftToStrength,
  emptyDraftSet,
  minutesBetween,
  muscleLabel,
  normalizeRepsInput,
  normalizeWeightInput,
  sanitizeWeightText,
  type DraftExercise,
  type DraftSet,
} from './session'

interface RestState {
  endsAt: number
  totalSec: number
  exerciseId: string
}

export default function StrengthSession({
  profile,
  onSaved,
  onDiscard,
}: {
  profile: Profile
  onSaved: () => void
  onDiscard: () => void
}) {
  const toast = useToast()

  /* ── 会话 ── */
  const [startAt] = useState(() => Date.now())
  const [now, setNow] = useState(() => Date.now())
  const [exercises, setExercises] = useState<DraftExercise[]>([])

  /* ── 休息计时器（同一时间只有一份） ── */
  const [rest, setRest] = useState<RestState | null>(null)

  /* ── 弹层 / 确认 ── */
  const [pickerOpen, setPickerOpen] = useState(false)
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [removeTarget, setRemoveTarget] = useState<DraftExercise | null>(null)
  const [saving, setSaving] = useState(false)

  /* ── 长按删除动作 ── */
  const pressTimer = useRef<number | null>(null)
  const longPressed = useRef(false)
  const clearPressTimer = () => {
    if (pressTimer.current != null) {
      window.clearTimeout(pressTimer.current)
      pressTimer.current = null
    }
  }
  useEffect(() => () => clearPressTimer(), [])

  /* ── 每秒时钟：会话计时 + 休息倒计时共用 ── */
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  /* ── 休息结束：清掉计时器并轻提示（只触发一次） ── */
  useEffect(() => {
    if (!rest) return
    if (now >= rest.endsAt) {
      setRest(null)
      toast('休息结束，开始下一组 💪')
    }
  }, [now, rest, toast])

  const elapsedSec = Math.max(0, Math.floor((now - startAt) / 1000))
  const restLeftSec = rest ? Math.max(0, Math.ceil((rest.endsAt - now) / 1000)) : 0
  const durationMin = minutesBetween(startAt, now)
  const doneSets = draftWorkingSets(exercises)
  const volume = draftVolume(exercises)
  const kcalNow = strengthKcal(durationMin, profile.weightKg)

  /* ───────────────────────── 动作 / 组操作 ───────────────────────── */

  function updateSet(exId: string, setId: string, patch: Partial<DraftSet>) {
    setExercises((list) =>
      list.map((ex) =>
        ex.id !== exId
          ? ex
          : { ...ex, sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) },
      ),
    )
  }

  function toggleSetDone(exId: string, setId: string, done: boolean) {
    const ex = exercises.find((e) => e.id === exId)
    updateSet(exId, setId, { done })
    // 勾选完成 → 以该动作建议休息时间自动开始倒计时；取消勾选不影响当前休息
    if (done && ex) {
      setRest({ endsAt: Date.now() + ex.restSec * 1000, totalSec: ex.restSec, exerciseId: ex.id })
    }
  }

  function addSet(exId: string) {
    setExercises((list) =>
      list.map((ex) => {
        if (ex.id !== exId) return ex
        const prev = ex.sets[ex.sets.length - 1]
        return { ...ex, sets: [...ex.sets, emptyDraftSet(prev?.weight ?? '', prev?.reps ?? '')] }
      }),
    )
  }

  function toggleCollapse(exId: string) {
    setExercises((list) =>
      list.map((ex) => (ex.id === exId ? { ...ex, collapsed: !ex.collapsed } : ex)),
    )
  }

  function removeExercise() {
    const target = removeTarget
    if (!target) return
    setExercises((list) => list.filter((ex) => ex.id !== target.id))
    if (rest?.exerciseId === target.id) setRest(null)
    toast('已删除动作')
  }

  function addExercise(catalogItem: Exercise) {
    if (exercises.some((ex) => ex.exerciseId === catalogItem.id)) {
      setPickerOpen(false)
      toast('这个动作已经在训练里了')
      return
    }
    setExercises((list) => [...list, draftFromExercise(catalogItem)])
    setPickerOpen(false)
  }

  /* ───────────────────────── 长按 / 折叠 ───────────────────────── */

  function beginLongPress(ex: DraftExercise) {
    longPressed.current = false
    clearPressTimer()
    pressTimer.current = window.setTimeout(() => {
      longPressed.current = true
      setRemoveTarget(ex)
    }, 550)
  }

  function handleTitleClick(exId: string) {
    if (longPressed.current) {
      longPressed.current = false
      return
    }
    toggleCollapse(exId)
  }

  /* ───────────────────────── 休息计时器操作 ───────────────────────── */

  function adjustRest(deltaSec: number) {
    setRest((r) => {
      if (!r) return r
      return {
        ...r,
        totalSec: Math.max(15, r.totalSec + deltaSec),
        endsAt: r.endsAt + deltaSec * 1000,
      }
    })
  }

  function skipRest() {
    setRest(null)
    toast('已跳过休息')
  }

  /* ───────────────────────── 保存 ───────────────────────── */

  function requestFinish() {
    if (doneSets === 0) {
      toast('至少完成一组再保存')
      return
    }
    setConfirmSaveOpen(true)
  }

  async function saveWorkout() {
    if (saving) return
    setSaving(true)
    try {
      const endAt = Date.now()
      await addWorkout({
        date: toDateStr(new Date(startAt)),
        type: 'strength',
        startAt,
        endAt,
        exercises: draftToStrength(exercises),
        cardio: null,
        createdAt: endAt,
      })
      setRest(null)
      toast('训练已保存，干得漂亮 💪')
      onSaved()
    } catch (err) {
      console.error('[TrainingPage] 保存力量训练失败', err)
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  /* ───────────────────────── 渲染 ───────────────────────── */

  return (
    <div>
      {/* 顶部计时器 + 结束保存 */}
      <Card className="card-glow" style={{ marginTop: 16 }}>
        <div className="row between gap12" style={{ flexWrap: 'wrap' }}>
          <div className="grow">
            <div className="row gap6 tiny mute">
              <span className="dot" />
              训练中
            </div>
            <div
              className="num"
              style={{ fontSize: 36, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.15 }}
            >
              {fmtDuration(elapsedSec)}
            </div>
            <div className="tiny mute">
              开始于 {fmtTime(startAt)} · {exercises.length} 个动作
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'stretch' }}>
            <Btn variant="green" onClick={requestFinish} disabled={saving}>
              <Check size={17} />
              结束并保存
            </Btn>
            <button
              type="button"
              className="btn btn-sm btn-quiet"
              style={{ height: 40 }}
              onClick={() => setDiscardOpen(true)}
            >
              放弃本次训练
            </button>
          </div>
        </div>

        <div className="divider" style={{ margin: '12px 0' }} />

        <div className="row wrap gap12">
          <span className="tiny mute">
            已完成{' '}
            <b className="num" style={{ color: 'var(--green)' }}>
              {doneSets}
            </b>{' '}
            组
          </span>
          <span className="tiny mute">
            容量 <b className="num">{fmt0(volume)}</b> kg
          </span>
          <span className="tiny mute">
            预计消耗 <b className="num">{fmt0(kcalNow)}</b> kcal
          </span>
        </div>
      </Card>

      {/* 休息计时器 */}
      {rest && (
        <div
          className="rest-timer"
          style={{ marginTop: 12, flexWrap: 'wrap', gap: 10 }}
          role="timer"
          aria-live="off"
        >
          <Timer size={18} />
          <span className="num" style={{ fontSize: 20 }}>
            {fmtDuration(restLeftSec)}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            style={{ height: 40 }}
            onClick={() => adjustRest(-15)}
          >
            −15s
          </button>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            style={{ height: 40 }}
            onClick={() => adjustRest(15)}
          >
            +15s
          </button>
          <button
            type="button"
            className="btn btn-sm btn-quiet"
            style={{ height: 40 }}
            onClick={skipRest}
          >
            <SkipForward size={14} />
            跳过
          </button>
        </div>
      )}

      {/* 动作列表 */}
      <div style={{ marginTop: 14 }}>
        {exercises.length === 0 ? (
          <Card>
            <Empty
              icon={<Dumbbell size={26} />}
              title="先添加一个动作"
              desc="从动作库挑选第一个动作，训练中随时可以继续添加。"
              action={
                <Btn variant="primary" onClick={() => setPickerOpen(true)}>
                  <Plus size={17} />
                  添加动作
                </Btn>
              }
            />
          </Card>
        ) : (
          exercises.map((ex) => {
            const doneCount = ex.sets.filter((s) => s.done).length
            return (
              <Card key={ex.id} style={{ marginTop: 12, padding: 14 }}>
                <div className="row between gap8">
                  <button
                    type="button"
                    className="row grow gap8"
                    style={{ textAlign: 'left', minHeight: 40, alignItems: 'center' }}
                    onClick={() => handleTitleClick(ex.id)}
                    onPointerDown={() => beginLongPress(ex)}
                    onPointerUp={clearPressTimer}
                    onPointerLeave={clearPressTimer}
                    onPointerCancel={clearPressTimer}
                    onContextMenu={(e) => {
                      e.preventDefault()
                      setRemoveTarget(ex)
                    }}
                    aria-expanded={!ex.collapsed}
                  >
                    <span style={{ fontSize: 16, fontWeight: 700 }}>{ex.name}</span>
                    <Pill tone="brand">{muscleLabel(ex.muscle)}</Pill>
                    {ex.collapsed && (
                      <span className="tiny mute">
                        {doneCount}/{ex.sets.length} 组
                      </span>
                    )}
                    <span className="grow" />
                    {ex.collapsed ? (
                      <ChevronDown size={16} style={{ color: 'var(--text-mute)' }} />
                    ) : (
                      <ChevronUp size={16} style={{ color: 'var(--text-mute)' }} />
                    )}
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ width: 40, height: 40, flexShrink: 0 }}
                    aria-label={`更多操作：${ex.name}`}
                    onClick={() => setRemoveTarget(ex)}
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                {!ex.collapsed && (
                  <div style={{ marginTop: 12 }}>
                    <div className="set-row tiny mute" style={{ marginBottom: 6 }}>
                      <div style={{ textAlign: 'center' }}>组</div>
                      <div style={{ textAlign: 'center' }}>重量 kg</div>
                      <div style={{ textAlign: 'center' }}>次数</div>
                      <div />
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {ex.sets.map((s, i) => (
                        <div className="set-row" key={s.id}>
                          <div
                            className="tiny num mute"
                            style={{ textAlign: 'center', opacity: s.done ? 0.5 : 1 }}
                          >
                            {i + 1}
                          </div>
                          <input
                            className="set-input"
                            inputMode="decimal"
                            aria-label={`${ex.name} 第 ${i + 1} 组重量`}
                            placeholder="0"
                            value={s.weight}
                            style={s.done ? { opacity: 0.5 } : undefined}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, { weight: sanitizeWeightText(e.target.value) })
                            }
                            onBlur={() =>
                              updateSet(ex.id, s.id, { weight: normalizeWeightInput(s.weight) })
                            }
                          />
                          <input
                            className="set-input"
                            inputMode="numeric"
                            aria-label={`${ex.name} 第 ${i + 1} 组次数`}
                            placeholder="0"
                            value={s.reps}
                            style={s.done ? { opacity: 0.5 } : undefined}
                            onChange={(e) =>
                              updateSet(ex.id, s.id, {
                                reps: e.target.value.replace(/[^\d]/g, ''),
                              })
                            }
                            onBlur={() =>
                              updateSet(ex.id, s.id, { reps: normalizeRepsInput(s.reps) })
                            }
                          />
                          <Checkbox
                            checked={s.done}
                            onChange={(v) => toggleSetDone(ex.id, s.id, v)}
                          />
                        </div>
                      ))}
                    </div>

                    <div className="row between gap8" style={{ marginTop: 10 }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-quiet"
                        style={{ height: 40 }}
                        onClick={() => addSet(ex.id)}
                      >
                        <Plus size={15} />
                        添加一组
                      </button>
                      <span className="tiny mute">
                        组间休息 {ex.restSec}s
                        {doneCount > 0 ? ` · 已完成 ${doneCount}/${ex.sets.length}` : ''}
                      </span>
                    </div>
                  </div>
                )}
              </Card>
            )
          })
        )}
      </div>

      {/* 底部操作（已有动作时才展示，空状态由上方空态卡的按钮负责） */}
      {exercises.length > 0 && (
        <>
          <div className="row gap8" style={{ marginTop: 14 }}>
            <Btn variant="ghost" block onClick={() => setPickerOpen(true)}>
              <Plus size={17} />
              添加动作
            </Btn>
            <Btn variant="primary" block onClick={requestFinish} disabled={saving}>
              <Check size={17} />
              结束并保存
            </Btn>
          </div>
          <div className="tiny mute center" style={{ marginTop: 8 }}>
            训练数据先保存在本页，点「结束并保存」后才会写入记录
          </div>
        </>
      )}

      {/* 添加动作弹层 */}
      <ExercisePicker
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onPick={addExercise}
      />

      {/* 结束确认 */}
      <ConfirmSheet
        open={confirmSaveOpen}
        title="结束并保存"
        okText={saving ? '保存中…' : '保存训练'}
        desc={
          <>
            <div className="grid-3" style={{ marginBottom: 12 }}>
              <Stat label="时长" value={fmt0(durationMin)} unit="分钟" />
              <Stat label="总容量" value={fmt0(volume)} unit="kg" />
              <Stat label="预计消耗" value={fmt0(kcalNow)} unit="kcal" />
            </div>
            <div>
              共 {exercises.length} 个动作、完成 {doneSets} 组，保存后可在「记录」里查看。
            </div>
          </>
        }
        onOk={saveWorkout}
        onClose={() => setConfirmSaveOpen(false)}
      />

      {/* 删除动作确认 */}
      <ConfirmSheet
        open={removeTarget != null}
        title="删除这个动作？"
        desc={
          removeTarget
            ? `「${removeTarget.name}」及其 ${removeTarget.sets.length} 组输入会一起移除。`
            : undefined
        }
        okText="删除"
        danger
        onOk={removeExercise}
        onClose={() => setRemoveTarget(null)}
      />

      {/* 放弃训练确认 */}
      <ConfirmSheet
        open={discardOpen}
        title="放弃本次训练？"
        desc="本次训练的组数、重量都不会保存，且不可恢复。"
        okText="放弃训练"
        danger
        onOk={onDiscard}
        onClose={() => setDiscardOpen(false)}
      />
    </div>
  )
}
