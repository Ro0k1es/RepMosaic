import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle, RefreshCw, Send, Settings2, Sparkles } from 'lucide-react'
import { Btn, Card, TextInput } from '../../components/ui'
import { accountToConfig, askCoach, getActiveCoachAccount, getCoachAccounts } from '../../lib/vision'
import { buildCoachContext, type CoachInput } from '../../lib/coach'
import { useSettings } from '../../lib/useData'
import { go } from '../../lib/nav'

const QUICK_QUESTIONS = [
  '今晚吃什么补够蛋白？',
  '减脂卡平台期怎么办？',
  '帮我优化本周训练安排',
]

/**
 * AI 教练（可选增强）：
 * - 未关联任何可用账号：引导去「我的 → AI 账号」
 * - 支持在已关联的多个账号间快速切换（含 DeepSeek 纯文本模型）
 * - 自动容灾：主账号 429/5xx 时顺序尝试其余启用账号
 */
export default function AiCoachCard({ input }: { input: CoachInput | null }) {
  const settings = useSettings()
  const coachAccounts = useMemo(() => getCoachAccounts(settings), [settings])
  const defaultCoach = useMemo(() => getActiveCoachAccount(settings), [settings])

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [answer, setAnswer] = useState('')
  const [answeredBy, setAnsweredBy] = useState('')
  const [error, setError] = useState('')
  const [lastQuestion, setLastQuestion] = useState('')
  const abortRef = useRef<AbortController | null>(null)

  const activeAccount = useMemo(
    () =>
      coachAccounts.find((a) => a.id === selectedId) ??
      defaultCoach ??
      coachAccounts[0] ??
      null,
    [coachAccounts, selectedId, defaultCoach],
  )

  useEffect(() => {
    return () => abortRef.current?.abort()
  }, [])

  async function ask(text: string) {
    const q = text.trim()
    if (!q || loading) return
    if (!input) {
      setError('还没有足够的数据，先记录几天再来问')
      return
    }
    if (!activeAccount) {
      setError('请先关联一个可用的 AI 账号')
      return
    }

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller

    setLastQuestion(q)
    setLoading(true)
    setError('')
    setAnswer('')
    setAnsweredBy('')

    const queue =
      settings.aiAutoFallback !== false
        ? [activeAccount, ...coachAccounts.filter((a) => a.id !== activeAccount.id)]
        : [activeAccount]

    let lastErr: Error | null = null
    try {
      const context = buildCoachContext(input)
      for (const acc of queue) {
        if (controller.signal.aborted) return
        try {
          const reply = await askCoach(accountToConfig(acc), q, context, {
            signal: controller.signal,
          })
          if (!reply.trim()) {
            lastErr = new Error('模型没有返回内容')
            continue
          }
          setAnswer(reply.trim())
          setAnsweredBy(`${acc.name} · ${acc.model}`)
          return
        } catch (e) {
          lastErr = e instanceof Error ? e : new Error(String(e))
          if (lastErr.name === 'AbortError') return
          if (/401|403|unauthorized|invalid_api_key/i.test(lastErr.message)) break
        }
      }
      throw lastErr ?? new Error('调用失败，请重试')
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  /* ── 未关联账号：引导卡 ── */
  if (!activeAccount) {
    return (
      <Card>
        <div className="row gap12" style={{ alignItems: 'flex-start' }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 12,
              flexShrink: 0,
              background: 'var(--violet-soft)',
              color: 'var(--violet)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Sparkles size={19} />
          </div>
          <div className="grow">
            <div style={{ fontSize: 15, fontWeight: 700 }}>关联 AI 账号后可追问个性化建议</div>
            <div className="tiny mute" style={{ marginTop: 4, lineHeight: 1.6 }}>
              支持智谱、百炼、DeepSeek、OpenRouter 等多个账号，可基于你的饮食、训练和体重记录直接问答。
            </div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <Btn block variant="primary" onClick={() => go('me', 'ai')}>
            <Settings2 size={16} />
            去关联 AI 账号
          </Btn>
        </div>
      </Card>
    )
  }

  /* ── 已配置：问答卡 ── */
  return (
    <Card>
      <div className="row between gap8">
        <div className="row gap8" style={{ minWidth: 0 }}>
          <span style={{ color: 'var(--violet)', display: 'flex' }}>
            <Sparkles size={17} />
          </span>
          <span style={{ fontSize: 15, fontWeight: 700 }}>问问 AI 教练</span>
        </div>
        {coachAccounts.length > 1 ? (
          <button
            type="button"
            className="pill violet"
            title="点击切换对话账号"
            onClick={() => {
              const idx = coachAccounts.findIndex((a) => a.id === activeAccount.id)
              const next = coachAccounts[(idx + 1) % coachAccounts.length]
              setSelectedId(next.id)
            }}
          >
            {activeAccount.name} · {activeAccount.model} ↻
          </button>
        ) : (
          <span className="pill violet">{activeAccount.model}</span>
        )}
      </div>

      {/* 快捷追问 */}
      <div className="row gap6" style={{ overflowX: 'auto', marginTop: 10, paddingBottom: 2 }}>
        {QUICK_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            className="chip"
            style={{ height: 30, padding: '0 11px', fontSize: 12 }}
            onClick={() => {
              setQuestion(q)
              void ask(q)
            }}
          >
            {q}
          </button>
        ))}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(question)
        }}
        style={{ marginTop: 10 }}
      >
        <div className="row gap8" style={{ alignItems: 'center' }}>
          <div className="grow">
            <TextInput
              value={question}
              onChange={setQuestion}
              placeholder="比如：平台期怎么破？"
            />
          </div>
          <Btn type="submit" variant="primary" disabled={loading || !question.trim()}>
            {loading ? <LoaderCircle size={16} className="spin" /> : <Send size={16} />}
            {loading ? '思考中' : '发送'}
          </Btn>
        </div>
      </form>

      {loading && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="skeleton" style={{ height: 13, width: '92%' }} />
          <div className="skeleton" style={{ height: 13, width: '78%' }} />
          <div className="skeleton" style={{ height: 13, width: '60%' }} />
        </div>
      )}

      {!loading && answer && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, lineHeight: 1.7 }}>{answer}</div>
          <div className="row between gap8" style={{ marginTop: 8 }}>
            <span className="tiny mute">
              由「{answeredBy || activeAccount.model}」生成 · AI 建议仅供参考
            </span>
            <button
              type="button"
              onClick={() => void ask(lastQuestion)}
              className="row gap6 tiny"
              style={{ height: 40, color: 'var(--text-mute)', fontWeight: 600 }}
            >
              <RefreshCw size={13} />
              重试
            </button>
          </div>
        </div>
      )}

      {!loading && !!error && (
        <div style={{ marginTop: 14 }}>
          <div
            style={{
              padding: '10px 12px',
              borderRadius: 12,
              background: 'var(--red-soft)',
              color: 'var(--red)',
              fontSize: 12.5,
              lineHeight: 1.6,
            }}
          >
            调用失败：{error}
          </div>
          <div style={{ marginTop: 8 }}>
            <Btn variant="quiet" onClick={() => void ask(lastQuestion || question)}>
              <RefreshCw size={14} />
              重试
            </Btn>
          </div>
        </div>
      )}
    </Card>
  )
}
