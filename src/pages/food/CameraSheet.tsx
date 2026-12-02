import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import {
  Camera,
  ChevronLeft,
  ImagePlus,
  LoaderCircle,
  RotateCw,
  Sparkles,
  Trash,
  TriangleExclamationPoint,
} from 'lucide-react'
import {
  Btn,
  Card,
  Field,
  Segmented,
  Sheet,
  Stepper,
  TextInput,
  useToast,
} from '../../components/ui'
import { addFoodEntry, getSettings } from '../../lib/db'
import { go } from '../../lib/nav'
import { fmt0, fmt1 } from '../../lib/nutrition'
import { MEAL_LABELS, type MealType } from '../../lib/types'
import { compressImage, recognizeFood } from '../../lib/vision'
import {
  MEAL_ORDER,
  applyGrams,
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
  /** 未配置 / Key 有问题：引导去「我的 → AI 设置」 */
  noKey?: boolean
}

const VIEW_TITLE: Record<View, string> = {
  pick: '拍照识别',
  preview: '确认照片',
  analyzing: 'AI 识别中',
  review: '确认识别结果',
  error: '识别没成功',
}

/** 把各种异常翻译成用户能看懂的中文提示 */
function friendlyError(err: unknown): ErrState {
  const raw = err instanceof Error ? err.message : String(err)
  const detail = raw.length > 180 ? `${raw.slice(0, 180)}…` : raw
  if (/api\s?key|401|403|unauthorized|鉴权|令牌|Key 无效/i.test(raw)) {
    return { message: 'API Key 好像不对，去「我的 → AI 设置」检查一下', detail, noKey: true }
  }
  if (/baseUrl|model|设置不完整/i.test(raw)) {
    return { message: 'AI 设置还不完整，去「我的 → AI 设置」补一下服务地址和模型名', detail, noKey: true }
  }
  if (/AI 响应超时/i.test(raw)) {
    return { message: 'AI 等了太久没回应，可能网络慢或模型在排队，稍后重试', detail }
  }
  if (/Failed to fetch|NetworkError|network|timeout|abort/i.test(raw)) {
    return { message: '连不上 AI 服务，检查一下网络再试', detail }
  }
  if (/429|额度|quota|rate limit/i.test(raw)) {
    return { message: 'AI 服务忙或免费额度用完了，过一会儿再试', detail }
  }
  if (/没(能|有|看到)识别|没看到食物|不是食物|识别结果为空|看不清/i.test(raw)) {
    return { message: '这张照片没看清是什么菜，换个角度重新拍一张', detail }
  }
  return { message: '识别失败了，可以重试，或者改成手动记录', detail }
}

/**
 * 拍照识别流程（全部在同一个弹层内切换视图）：
 * 选图/拍照 → 压缩 → 预览 → 开始识别 → 骨架屏 → 结果确认（可改名称/克数/删除）→ 保存。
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
  const fileRef = useRef<HTMLInputElement>(null)
  /** 请求令牌：关掉弹层 / 重新识别时 +1，用来丢弃过期结果 */
  const reqRef = useRef(0)

  const [view, setView] = useState<View>('pick')
  const [photo, setPhoto] = useState<string | null>(null)
  const [items, setItems] = useState<EditableItem[]>([])
  const [meal, setMeal] = useState<MealType>(defaultMeal ?? guessMeal())
  const [err, setErr] = useState<ErrState | null>(null)
  /** 模型给的一句话估算依据（可选） */
  const [note, setNote] = useState('')
  const [compressing, setCompressing] = useState(false)
  const [saving, setSaving] = useState(false)

  // 每次打开都重置，避免看到上一次的残留
  useEffect(() => {
    reqRef.current += 1
    if (!open) return
    setView('pick')
    setPhoto(null)
    setItems([])
    setErr(null)
    setNote('')
    setCompressing(false)
    setSaving(false)
    setMeal(defaultMeal ?? guessMeal())
  }, [open, defaultMeal])

  /* ── 选图 → 压缩 → 预览 ── */
  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    // 清空 value，方便重新选同一张图也能触发 change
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

  /* ── 开始识别 ── */
  const runRecognize = async () => {
    const dataUrl = photo
    if (!dataUrl) {
      setView('pick')
      return
    }
    const token = ++reqRef.current
    setErr(null)
    setView('analyzing')
    let timer: number | undefined
    try {
      const settings = await getSettings()
      if (token !== reqRef.current) return
      if (!settings.ai.apiKey) {
        setErr({ message: '还没有配置 AI 识别', noKey: true })
        setView('error')
        return
      }
      // 兜底超时：模型排队 / 自动降级换模型时可能很久不返回，别让用户一直干等
      const timeout = new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('AI 响应超时')), 90000)
      })
      const res = await Promise.race([recognizeFood(dataUrl, settings.ai), timeout])
      if (token !== reqRef.current) return
      setItems(res.items.map(editableFromRecognized))
      setNote(res.note ?? '')
      setMeal(defaultMeal ?? guessMeal())
      setView('review')
    } catch (e) {
      if (token !== reqRef.current) return
      setErr(friendlyError(e))
      setView('error')
    } finally {
      if (timer) window.clearTimeout(timer)
    }
  }

  const cancelRecognize = () => {
    reqRef.current += 1
    onClose()
  }

  /* ── 结果确认：改名称 / 改克数 / 删单项 ── */
  const renameItem = (index: number, name: string) =>
    setItems((prev) => prev.map((it, i) => (i === index ? { ...it, name } : it)))

  const changeGrams = (index: number, grams: number) =>
    setItems((prev) => prev.map((it, i) => (i === index ? applyGrams(it, grams) : it)))

  const removeItem = (index: number) =>
    setItems((prev) => prev.filter((_, i) => i !== index))

  /* ── 保存 ── */
  const save = async () => {
    const list = items.filter((it) => it.grams > 0)
    if (!list.length) {
      toast('至少保留一项食物')
      return
    }
    setSaving(true)
    try {
      await addFoodEntry({
        date,
        meal,
        items: list.map(toFoodItem),
        photo,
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

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={VIEW_TITLE[view]}
      footer={renderFooter()}
    >
      {/* 隐藏的拍照 / 相册入口（移动端会直接调起相机） */}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        onChange={onFileChange}
      />

      {view === 'pick' && (
        <>
          <button
            type="button"
            className="photo-pick"
            onClick={() => fileRef.current?.click()}
            disabled={compressing}
          >
            {compressing ? (
              <>
                <LoaderCircle size={28} className="spin" />
                <span className="small">正在压缩图片…</span>
              </>
            ) : (
              <>
                <ImagePlus size={30} />
                <span className="small">点这里拍照，或从相册选一张</span>
              </>
            )}
          </button>
          <div className="tiny mute" style={{ lineHeight: 1.7 }}>
            · 俯拍整盘菜，尽量把碗筷、手指一起拍进去当参照
            <br />· 亮一点、别逆光，深色汤汁单独拍会更准
            <br />· 照片只发给你配置的 AI 服务，本地只存压缩后的小图
          </div>
        </>
      )}

      {view === 'preview' && photo && (
        <>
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
              style={{ width: '100%', maxHeight: 280, objectFit: 'cover', display: 'block' }}
            />
          </div>
          <div className="tiny mute" style={{ lineHeight: 1.6 }}>
            看清了吗？太暗、太糊或者只拍到一角的话，建议重拍一张，识别会准很多。
          </div>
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
                style={{ width: '100%', maxHeight: 160, objectFit: 'cover', display: 'block', opacity: 0.75 }}
              />
            </div>
          )}
          <div className="row gap8">
            <LoaderCircle size={16} className="spin" style={{ color: 'var(--brand)' }} />
            <span className="small bold">AI 正在分析照片…</span>
          </div>
          <div className="tiny mute" style={{ lineHeight: 1.6 }}>
            一般 3~10 秒；菜品多、模型慢的时候会久一点，先别关掉页面。
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="skeleton" style={{ height: 14, width: '68%' }} />
            <div className="skeleton" style={{ height: 14, width: '46%' }} />
            <div className="skeleton" style={{ height: 52, width: '100%' }} />
            <div className="skeleton" style={{ height: 14, width: '58%' }} />
            <div className="skeleton" style={{ height: 52, width: '100%' }} />
          </div>
        </>
      )}

      {view === 'error' && (
        <>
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
                  ? '去「我的 → AI 设置」填一个 API Key（智谱 GLM 有免费额度），之后拍照就能自动算热量。'
                  : '也可以换一张更清楚的照片重试，或者手动记录这一餐。'}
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
                style={{ width: '100%', maxHeight: 140, objectFit: 'cover', display: 'block', opacity: 0.7 }}
              />
            </div>
          )}

          <Btn block variant="quiet" onClick={() => fileRef.current?.click()}>
            <Camera size={16} />
            换一张照片
          </Btn>

          {err?.noKey && photo && (
            <Btn block variant="quiet" onClick={runRecognize}>
              <RotateCw size={16} />
              配好 Key 再重试一次
            </Btn>
          )}

          {err?.detail && (
            <div className="tiny mute" style={{ lineHeight: 1.5, wordBreak: 'break-all' }}>
              技术细节：{err.detail}
            </div>
          )}
        </>
      )}

      {view === 'review' && (
        <>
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
                <div className="tiny mute">识别到 {items.length} 项，共 {fmt0(gramsTotal)} g</div>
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
                    <TextInput value={it.name} onChange={(v) => renameItem(i, v)} placeholder="食物名称" />
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    aria-label={`删除 ${it.name}`}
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
                <div className="row between gap12" style={{ marginTop: 10 }}>
                  <div style={{ width: 168 }}>
                    <Stepper
                      value={it.grams}
                      onChange={(g) => changeGrams(i, g)}
                      step={10}
                      min={0}
                      max={5000}
                      suffix="g"
                    />
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div className="num bold">{fmt0(it.kcal)}</div>
                    <div className="tiny mute">kcal</div>
                  </div>
                </div>
                <div className="tiny mute num" style={{ marginTop: 8 }}>
                  蛋白 {fmt1(it.protein)} g · 碳水 {fmt1(it.carbs)} g · 脂肪 {fmt1(it.fat)} g
                </div>
              </Card>
            ))}
          </div>

          {items.length === 0 && (
            <div className="tiny mute center" style={{ padding: '8px 0' }}>
              都删掉了，去相册换一张照片重新识别吧
            </div>
          )}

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

          <div className="row gap8 tiny mute">
            <Sparkles size={14} style={{ color: 'var(--brand)' }} />
            AI 估的克数不一定准，按实际份量微调一下会更好
          </div>
        </>
      )}
    </Sheet>
  )

  /* ── 底部按钮随视图切换 ── */
  function renderFooter() {
    if (view === 'pick') {
      return (
        <>
          <Btn block variant="quiet" onClick={onClose}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={() => fileRef.current?.click()} disabled={compressing}>
            <Camera size={16} />
            拍照 / 选图
          </Btn>
        </>
      )
    }
    if (view === 'preview') {
      return (
        <>
          <Btn block variant="quiet" onClick={() => fileRef.current?.click()}>
            <ChevronLeft size={16} />
            重拍
          </Btn>
          <Btn block variant="primary" onClick={runRecognize}>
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
          <Btn block variant="primary" onClick={save} disabled={saving || items.length === 0}>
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
          <Btn block variant="primary" onClick={() => go('me')}>
            去 AI 设置
          </Btn>
        </>
      )
    }
    return (
      <>
        <Btn block variant="quiet" onClick={() => onManual(photo, meal)}>
          改成手动记录
        </Btn>
        <Btn block variant="primary" onClick={runRecognize} disabled={!photo}>
          <RotateCw size={16} />
          重试
        </Btn>
      </>
    )
  }
}
