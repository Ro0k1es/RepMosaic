import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import {
  Camera,
  ChevronLeft,
  ImagePlus,
  LoaderCircle,
  Plus,
  RefreshCw,
  RotateCw,
  Sparkles,
  Trash,
  TriangleExclamationPoint,
} from 'lucide-react'
import {
  Btn,
  Card,
  Field,
  Pill,
  Segmented,
  Sheet,
  Stepper,
  TextInput,
  useToast,
} from '../../components/ui'
import { addFoodEntry, getSettings } from '../../lib/db'
import { go } from '../../lib/nav'
import { fmt0, fmt1 } from '../../lib/nutrition'
import { MEAL_LABELS, type AiAccount, type MealType } from '../../lib/types'
import { useSettings } from '../../lib/useData'
import {
  compressImage,
  compressThumbnail,
  getActiveVisionAccount,
  getVisionAccounts,
  recognizeFoodWithAccounts,
} from '../../lib/vision'
import {
  MEAL_ORDER,
  applyGrams,
  applyKcal,
  editableFromRecognized,
  guessMeal,
  toFoodItem,
  totalGrams,
  totalKcal,
  type EditableItem,
} from './foodMath'

type View = 'pick' | 'preview' | 'analyzing' | 'review' | 'error'

interface ErrState {
  message: string
  detail?: string
  /** 未配置 / Key 有问题：引导去「我的 → AI 账号」 */
  noKey?: boolean
}

interface RecognizeMeta {
  accountId: string
  accountName: string
  model: string
  usedFallback: boolean
  latencyMs?: number
}

const VIEW_TITLE: Record<View, string> = {
  pick: '拍照识别',
  preview: '确认照片',
  analyzing: 'AI 识别中',
  review: '确认识别结果',
  error: '识别没成功',
}

const HINT_TAGS = ['少油', '半份', '无糖', '外卖重油']

/** 把各种异常翻译成用户能看懂的中文提示 */
function friendlyError(err: unknown): ErrState {
  const raw = err instanceof Error ? err.message : String(err)
  const detail = raw.length > 180 ? `${raw.slice(0, 180)}…` : raw
  if (/api\s?key|401|403|unauthorized|鉴权|令牌|Key 无效/i.test(raw)) {
    return { message: 'API Key 好像不对，去「我的 → AI 账号」检查一下', detail, noKey: true }
  }
  if (/baseUrl|model|设置不完整|还没有填 API Key/i.test(raw)) {
    return { message: '还没有可用的识图账号，去「我的 → AI 账号」关联一个', detail, noKey: true }
  }
  if (/AI 响应超时/i.test(raw)) {
    return { message: 'AI 等了太久没回应，可能网络慢或模型在排队，稍后重试', detail }
  }
  if (/Failed to fetch|NetworkError|network|timeout|abort/i.test(raw)) {
    return { message: '连不上 AI 服务，检查一下网络再试', detail }
  }
  if (/429|额度|quota|rate limit|限流/i.test(raw)) {
    return { message: 'AI 服务忙或免费额度用完了，可以切换其他账号或稍后再试', detail }
  }
  if (/没(能|有|看到)识别|没看到食物|不是食物|识别结果为空|看不清/i.test(raw)) {
    return { message: '这张照片没看清是什么菜，换个角度重新拍一张', detail }
  }
  return { message: '识别失败了，可以重试，或者改成手动记录', detail }
}

/**
 * 拍照识别流程（全部在同一个弹层内切换视图）：
 * 拍照/选相册图 → 压缩 → 预览(支持账号切换 + 补充说明) → 识别(支持多账号自动降级与 Abort) →
 * 结果确认(来源标注 + 低置信度提示 + 补加一项 + 换号重识) → 缩略图保存。
 */
export default function CameraSheet({
  open,
  date,
  defaultMeal,
  onClose,
  onManual,
}: {
  open: boolean
  date: string
  defaultMeal?: MealType | null
  onClose: () => void
  /** 识别失败时，带着照片转去手动记录 */
  onManual: (photo: string | null, meal: MealType) => void
}) {
  const toast = useToast()
  const settings = useSettings()
  const visionAccounts = useMemo(() => getVisionAccounts(settings), [settings])
  const defaultAccount = useMemo(() => getActiveVisionAccount(settings), [settings])

  const cameraRef = useRef<HTMLInputElement>(null)
  const albumRef = useRef<HTMLInputElement>(null)
  /** 请求令牌与 AbortController：关弹层 / 取消 / 重识时立刻中止 */
  const reqRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  const [view, setView] = useState<View>('pick')
  const [photo, setPhoto] = useState<string | null>(null)
  const [userHint, setUserHint] = useState('')
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null)
  const [items, setItems] = useState<EditableItem[]>([])
  const [meal, setMeal] = useState<MealType>(defaultMeal ?? guessMeal())
  const [err, setErr] = useState<ErrState | null>(null)
  const [note, setNote] = useState('')
  const [meta, setMeta] = useState<RecognizeMeta | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [saving, setSaving] = useState(false)

  const activeAccount = useMemo<AiAccount | null>(() => {
    if (!visionAccounts.length) return null
    return (
      visionAccounts.find((a) => a.id === selectedAccountId) ??
      defaultAccount ??
      visionAccounts[0]
    )
  }, [visionAccounts, selectedAccountId, defaultAccount])

  // 每次打开重置；关闭时立即中止进行中请求
  useEffect(() => {
    reqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    if (!open) return
    setView('pick')
    setPhoto(null)
    setUserHint('')
    setSelectedAccountId(defaultAccount?.id ?? null)
    setItems([])
    setErr(null)
    setNote('')
    setMeta(null)
    setCompressing(false)
    setSaving(false)
    setMeal(defaultMeal ?? guessMeal())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultMeal])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  /* ── 选图 → 压缩 → 预览 ── */
  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setErr({ message: '选中的不是图片，请重新选一张照片' })
      setView('error')
      return
    }
    setCompressing(true)
    setErr(null)
    try {
      const dataUrl = await compressImage(file)
      setPhoto(dataUrl)
      setView('preview')
    } catch {
      setErr({ message: '这张图片读不出来，换一张试试' })
      setView('error')
    } finally {
      setCompressing(false)
    }
  }

  function appendHintTag(tag: string) {
    setUserHint((prev) => {
      const parts = prev
        .split(/[，,\s]+/)
        .map((s) => s.trim())
        .filter(Boolean)
      if (parts.includes(tag)) return parts.filter((s) => s !== tag).join('，')
      return [...parts, tag].join('，')
    })
  }

  /* ── 开始识别（支持指定账号覆盖） ── */
  const runRecognize = async (overrideAccountId?: string) => {
    const dataUrl = photo
    if (!dataUrl) {
      setView('pick')
      return
    }
    const token = ++reqRef.current
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setErr(null)
    setView('analyzing')
    let timedOut = false
    const timer = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, 90000)

    try {
      const latestSettings = await getSettings()
      if (token !== reqRef.current) return
      const available = getVisionAccounts(latestSettings)
      const targetId = overrideAccountId ?? selectedAccountId ?? latestSettings.visionAccountId
      const primary =
        available.find((a) => a.id === targetId) ?? getActiveVisionAccount(latestSettings)

      if (!primary) {
        setErr({ message: '还没有配置支持拍照识图的 API 账号', noKey: true })
        setView('error')
        return
      }

      const res = await recognizeFoodWithAccounts(dataUrl, primary, available, {
        userHint: userHint.trim() || undefined,
        autoFallback: latestSettings.aiAutoFallback !== false,
        signal: controller.signal,
      })
      if (token !== reqRef.current) return

      setItems(res.items.map(editableFromRecognized))
      setNote(res.note ?? '')
      setSelectedAccountId(res.accountId)
      setMeta({
        accountId: res.accountId,
        accountName: res.accountName,
        model: res.model,
        usedFallback: res.usedFallback,
        latencyMs: res.latencyMs,
      })
      setMeal(defaultMeal ?? guessMeal())
      setView('review')
    } catch (e) {
      if (token !== reqRef.current) return
      if (e instanceof Error && e.name === 'AbortError') {
        if (timedOut) {
          setErr(friendlyError(new Error('AI 响应超时')))
          setView('error')
        }
        return
      }
      setErr(friendlyError(e))
      setView('error')
    } finally {
      window.clearTimeout(timer)
      if (abortRef.current === controller) abortRef.current = null
    }
  }

  const cancelRecognize = () => {
    reqRef.current += 1
    abortRef.current?.abort()
    abortRef.current = null
    onClose()
  }

  const switchToNextAndRetry = () => {
    if (visionAccounts.length < 2) return
    const curId = meta?.accountId ?? activeAccount?.id
    const idx = visionAccounts.findIndex((a) => a.id === curId)
    const nextAcc = visionAccounts[(idx + 1) % visionAccounts.length]
    setSelectedAccountId(nextAcc.id)
    void runRecognize(nextAcc.id)
  }

  /* ── 结果确认：改名称 / 改克数 / 改热量 / 补加 / 删除 ── */
  const renameItem = (index: number, name: string) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, name } : it)))

  const changeGrams = (index: number, grams: number) =>
    setItems((prev) => prev.map((it, i) => (i === index ? applyGrams(it, grams) : it)))

  const changeKcal = (index: number, kcal: number) =>
    setItems((prev) => prev.map((it, i) => (i === index ? applyKcal(it, kcal) : it)))

  const removeItem = (index: number) =>
    setItems((prev) => prev.filter((_, i) => i !== index))

  const addMissingItem = () => {
    setItems((prev) => [
      ...prev,
      {
        name: '',
        grams: 100,
        kcal: 150,
        protein: 5,
        carbs: 20,
        fat: 5,
        per100: { kcal: 150, protein: 5, carbs: 20, fat: 5 },
      },
    ])
  }

  /* ── 保存（落库用 360px 缩略图） ── */
  const save = async () => {
    const list = items.filter((it) => it.grams > 0)
    if (!list.length) {
      toast('至少保留一项食物')
      return
    }
    setSaving(true)
    try {
      let storedPhoto: string | null = photo
      if (photo) {
        try {
          storedPhoto = await compressThumbnail(photo, 360, 0.72)
        } catch {
          storedPhoto = photo
        }
      }
      await addFoodEntry({
        date,
        meal,
        items: list.map(toFoodItem),
        photo: storedPhoto,
        source: 'ai',
        createdAt: Date.now(),
      })
      toast(`已记到${MEAL_LABELS[meal]}，共 ${fmt0(totalKcal(list))} 千卡`)
      onClose()
    } catch {
      toast('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  const kcalTotal = totalKcal(items)
  const gramsTotal = totalGrams(items)

  function renderAccountBar() {
    if (!visionAccounts.length) return null
    return (
      <div
        className="row gap8"
        style={{
          padding: '8px 10px',
          borderRadius: 12,
          background: 'var(--surface-2)',
          overflowX: 'auto',
        }}
      >
        <span className="tiny mute" style={{ flexShrink: 0 }}>
          识别账号
        </span>
        <div className="row gap6" style={{ overflowX: 'auto' }}>
          {visionAccounts.map((acc) => {
            const active = acc.id === activeAccount?.id
            return (
              <button
                key={acc.id}
                type="button"
                onClick={() => setSelectedAccountId(acc.id)}
                className={`chip ${active ? 'active' : ''}`}
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
              >
                {acc.name}
              </button>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <Sheet
      open={open}
      onClose={cancelRecognize}
      title={VIEW_TITLE[view]}
      footer={renderFooter()}
    >
      {/* 隐藏双入口：一个直调后置相机，一个选系统相册 */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={onFileChange}
      />
      <input
        ref={albumRef}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={onFileChange}
      />

      {view === 'pick' && (
        <>
          {visionAccounts.length === 0 && (
            <button
              type="button"
              onClick={() => {
                onClose()
                go('me', 'ai')
              }}
              className="row between gap8"
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--brand-soft)',
                color: 'var(--brand)',
                textAlign: 'left',
              }}
            >
              <span className="tiny bold">还没关联支持拍照识图的 API 账号，点此去关联 →</span>
            </button>
          )}

          <div className="grid-2" style={{ gap: 10 }}>
            <button
              type="button"
              className="photo-pick"
              style={{ aspectRatio: '1 / 1' }}
              onClick={() => cameraRef.current?.click()}
              disabled={compressing}
            >
              {compressing ? (
                <LoaderCircle size={26} className="spin" />
              ) : (
                <Camera size={30} style={{ color: 'var(--brand)' }} />
              )}
              <span className="small bold" style={{ color: 'var(--text)' }}>
                {compressing ? '压缩图片中…' : '拍照识别'}
              </span>
              <span className="tiny mute">直接调用相机</span>
            </button>

            <button
              type="button"
              className="photo-pick"
              style={{ aspectRatio: '1 / 1' }}
              onClick={() => albumRef.current?.click()}
              disabled={compressing}
            >
              <ImagePlus size={30} style={{ color: 'var(--blue)' }} />
              <span className="small bold" style={{ color: 'var(--text)' }}>
                从相册选图
              </span>
              <span className="tiny mute">外卖截图 / 历史照片</span>
            </button>
          </div>

          <div className="tiny mute" style={{ lineHeight: 1.7 }}>
            · 俯拍整盘菜，尽量把碗筷、易拉罐或手指一起拍进去当参照
            <br />· 亮一点、别逆光；可同时关联多个免费/付费 API 账号自动兜底
          </div>
        </>
      )}

      {view === 'preview' && photo && (
        <>
          {renderAccountBar()}

          <div
            style={{
              borderRadius: 'var(--r-lg)',
              overflow: 'hidden',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
            }}
          >
            <img
              src={photo}
              alt="待识别的餐食照片"
              style={{ width: '100%', maxHeight: 240, objectFit: 'cover', display: 'block' }}
            />
          </div>

          <Field label="补充说明（选填）" hint="告诉 AI 烹饪方式或实际份量，估算会准很多">
            <TextInput
              value={userHint}
              onChange={setUserHint}
              placeholder="如：少油 / 半碗米饭 / 无糖去冰"
            />
            <div className="row wrap gap6">
              {HINT_TAGS.map((tag) => {
                const on = userHint.includes(tag)
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => appendHintTag(tag)}
                    className={`chip ${on ? 'active' : ''}`}
                    style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          </Field>
        </>
      )}

      {view === 'analyzing' && (
        <>
          {photo && (
            <div
              style={{
                borderRadius: 'var(--r-lg)',
                overflow: 'hidden',
                background: 'var(--surface-2)',
              }}
            >
              <img
                src={photo}
                alt="正在识别的照片"
                style={{
                  width: '100%',
                  maxHeight: 160,
                  objectFit: 'cover',
                  display: 'block',
                  opacity: 0.75,
                }}
              />
            </div>
          )}
          <div className="row gap8">
            <LoaderCircle size={16} className="spin" style={{ color: 'var(--brand)' }} />
            <span className="small bold">
              正在用「{activeAccount?.name ?? 'AI'}」分析照片…
            </span>
          </div>
          <div className="tiny mute" style={{ lineHeight: 1.6 }}>
            一般 3~10 秒；若主账号触发限流，将自动切换备用视觉账号。
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="skeleton" style={{ height: 14, width: '68%' }} />
            <div className="skeleton" style={{ height: 14, width: '46%' }} />
            <div className="skeleton" style={{ height: 52, width: '100%' }} />
            <div className="skeleton" style={{ height: 52, width: '100%' }} />
          </div>
        </>
      )}

      {view === 'error' && (
        <>
          {renderAccountBar()}

          <div className="row gap12" style={{ alignItems: 'flex-start' }}>
            <span
              style={{
                width: 42,
                height: 42,
                borderRadius: 13,
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--red-soft)',
                color: 'var(--red)',
              }}
            >
              <TriangleExclamationPoint size={20} />
            </span>
            <div className="grow">
              <div className="bold small">{err?.message ?? '识别失败了'}</div>
              <div className="tiny mute" style={{ marginTop: 4, lineHeight: 1.6 }}>
                {err?.noKey
                  ? '去「我的 → AI 账号」关联智谱 GLM（永久免费）或阿里云百炼，之后拍照就能自动算热量。'
                  : '可以切换上方识别账号重试、换一张更清晰的照片，或者改成手动记录。'}
              </div>
            </div>
          </div>

          {photo && (
            <div
              style={{
                borderRadius: 'var(--r-lg)',
                overflow: 'hidden',
                background: 'var(--surface-2)',
              }}
            >
              <img
                src={photo}
                alt="识别失败的照片"
                style={{
                  width: '100%',
                  maxHeight: 130,
                  objectFit: 'cover',
                  display: 'block',
                  opacity: 0.7,
                }}
              />
            </div>
          )}

          <div className="row gap8">
            <Btn block variant="quiet" onClick={() => cameraRef.current?.click()}>
              <Camera size={15} />
              重拍
            </Btn>
            <Btn block variant="quiet" onClick={() => albumRef.current?.click()}>
              <ImagePlus size={15} />
              换相册图
            </Btn>
          </div>

          {err?.detail && (
            <div className="tiny mute" style={{ lineHeight: 1.5, wordBreak: 'break-all' }}>
              技术细节：{err.detail}
            </div>
          )}
        </>
      )}

      {view === 'review' && (
        <>
          {meta && (
            <div className="row between gap8 wrap">
              <div className="row gap6 wrap">
                <span className="tiny mute">
                  由「{meta.accountName} · {meta.model}」识别
                  {meta.latencyMs ? ` · ${(meta.latencyMs / 1000).toFixed(1)}s` : ''}
                </span>
                {meta.usedFallback && <Pill tone="blue">已自动切备用</Pill>}
              </div>
              {visionAccounts.length >= 2 && (
                <button
                  type="button"
                  onClick={switchToNextAndRetry}
                  className="row gap6 tiny"
                  style={{ color: 'var(--brand)', fontWeight: 650 }}
                >
                  <RefreshCw size={12} />
                  换账号重识
                </button>
              )}
            </div>
          )}

          <Card className="card-glow" style={{ padding: 14 }}>
            <div className="row gap12">
              {photo && (
                <img
                  src={photo}
                  alt=""
                  style={{
                    width: 62,
                    height: 62,
                    borderRadius: 12,
                    objectFit: 'cover',
                    flexShrink: 0,
                    background: 'var(--surface-2)',
                  }}
                />
              )}
              <div className="grow">
                <div className="tiny mute">
                  识别到 {items.length} 项，共 {fmt0(gramsTotal)} g
                </div>
                <div className="row" style={{ alignItems: 'baseline', gap: 5 }}>
                  <span className="num" style={{ fontSize: 30, fontWeight: 800, letterSpacing: -1 }}>
                    {fmt0(kcalTotal)}
                  </span>
                  <span className="small mute">千卡</span>
                </div>
                <div className="tiny mute num">
                  蛋白 {fmt1(items.reduce((s, i) => s + i.protein, 0))} · 碳水{' '}
                  {fmt1(items.reduce((s, i) => s + i.carbs, 0))} · 脂肪{' '}
                  {fmt1(items.reduce((s, i) => s + i.fat, 0))} g
                </div>
              </div>
            </div>
          </Card>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {items.map((it, i) => (
              <Card key={i} className="flat" style={{ padding: 12 }}>
                <div className="row gap8">
                  <div className="grow">
                    <TextInput
                      value={it.name}
                      onChange={(v) => renameItem(i, v)}
                      placeholder="输入食物名称"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    aria-label={`删除 ${it.name || '此项'}`}
                    style={{
                      width: 40,
                      height: 40,
                      flexShrink: 0,
                      borderRadius: 12,
                      background: 'var(--red-soft)',
                      color: 'var(--red)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Trash size={16} />
                  </button>
                </div>

                {it.confidence != null && it.confidence < 0.6 && (
                  <div style={{ marginTop: 8 }}>
                    <Pill tone="yellow">识别把握较低，请核对菜名与份量</Pill>
                  </div>
                )}

                <div className="row between gap12" style={{ marginTop: 10 }}>
                  <div style={{ width: 164 }}>
                    <Stepper
                      value={it.grams}
                      onChange={(g) => changeGrams(i, g)}
                      step={10}
                      min={0}
                      max={5000}
                      suffix="g"
                    />
                  </div>
                  <div style={{ width: 112 }}>
                    <TextInput
                      value={String(it.kcal)}
                      onChange={(v) => {
                        const n = parseFloat(v.replace(/[^\d.]/g, ''))
                        changeKcal(i, Number.isFinite(n) ? n : 0)
                      }}
                      inputMode="numeric"
                      suffix="kcal"
                    />
                  </div>
                </div>
                <div className="tiny mute num" style={{ marginTop: 8 }}>
                  蛋白 {fmt1(it.protein)} g · 碳水 {fmt1(it.carbs)} g · 脂肪 {fmt1(it.fat)} g
                </div>
              </Card>
            ))}
          </div>

          <Btn block variant="quiet" onClick={addMissingItem}>
            <Plus size={15} />
            补加一项漏识别的食物
          </Btn>

          {note && (
            <div className="row gap8 tiny mute" style={{ alignItems: 'flex-start', lineHeight: 1.6 }}>
              <Sparkles size={14} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
              <span>{note}</span>
            </div>
          )}

          <Field label="记到哪一餐">
            <Segmented
              options={MEAL_ORDER.map((m) => ({ value: m, label: MEAL_LABELS[m] }))}
              value={meal}
              onChange={setMeal}
            />
          </Field>
        </>
      )}
    </Sheet>
  )

  /* ── 底部按钮随视图切换 ── */
  function renderFooter() {
    if (view === 'pick') {
      return (
        <Btn block variant="quiet" onClick={onClose}>
          取消
        </Btn>
      )
    }
    if (view === 'preview') {
      return (
        <>
          <Btn block variant="quiet" onClick={() => setView('pick')}>
            <ChevronLeft size={16} />
            换一张
          </Btn>
          <Btn block variant="primary" onClick={() => void runRecognize()}>
            <Sparkles size={16} />
            开始识别
          </Btn>
        </>
      )
    }
    if (view === 'analyzing') {
      return (
        <Btn block variant="quiet" onClick={cancelRecognize}>
          取消识别
        </Btn>
      )
    }
    if (view === 'review') {
      return (
        <>
          <Btn block variant="quiet" onClick={onClose} disabled={saving}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={() => void save()} disabled={saving || items.length === 0}>
            {saving ? '保存中…' : '保存'}
          </Btn>
        </>
      )
    }
    // error
    if (err?.noKey) {
      return (
        <>
          <Btn block variant="quiet" onClick={() => onManual(photo, meal)}>
            改成手动记录
          </Btn>
          <Btn
            block
            variant="primary"
            onClick={() => {
              onClose()
              go('me', 'ai')
            }}
          >
            去关联 AI 账号
          </Btn>
        </>
      )
    }
    return (
      <>
        <Btn block variant="quiet" onClick={() => onManual(photo, meal)}>
          改成手动记录
        </Btn>
        <Btn block variant="primary" onClick={() => void runRecognize()} disabled={!photo}>
          <RotateCw size={16} />
          重试
        </Btn>
      </>
    )
  }
}
