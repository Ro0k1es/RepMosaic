import { useState } from 'react'
import { LoaderCircle, RefreshCw, Send, Settings2, Sparkles } from 'lucide-react'
import { Btn, Card, Pill, TextInput } from '../../components/ui'
import { askCoach } from '../../lib/vision'
import { buildCoachContext, type CoachInput } from '../../lib/coach'
import { useSettings } from '../../lib/useData'
import { go } from '../../lib/nav'

/**
 * AI 教练（可选增强）：
 * - 未配置 apiKey：引导去「我的 → AI 设置」
 * - 调用中：按钮 loading + 骨架
 * - 成功：卡片内 pre-wrap 渲染，底部标注模型
 * - 失败：红色提示 + 重试
 */
export default function AiCoachCard({ input }: { input: CoachInput | null }) {
  const settings = useSettings()
  const ai = settings.ai
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [lastQuestion, setLastQuestion] = useState('')

  const configured = !!ai.apiKey

  async function ask(text: string) {
    const q = text.trim()
    if (!q || loading) return
    if (!input) {
      setError('还没有足够的数据，先记录几天再来问')
      return
    }
    setLastQuestion(q)
    setLoading(true)
    setError('')
    setAnswer('')
    try {
      const reply = await askCoach(ai, q, buildCoachContext(input))
      if (!reply.trim()) throw new Error('模型没有返回内容，换个模型或重试')
      setAnswer(reply.trim())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }

  /* ── 未配置：引导卡 ── */
  if (!configured) {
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
            <div style={{ fontSize: 15, fontWeight: 700 }}>配置 AI 后可追问个性化建议</div>
            <div className="tiny mute" style={{ marginTop: 4, lineHeight: 1.6 }}>
              给教练配一个模型，就能基于你的饮食、训练和体重记录直接问答，比如「晚上饿了能吃什么」。
            </div>
          </div>
        </div>
        <div style={{ marginTop: 12 }}>
          <Btn block variant="primary" onClick={() => go('me')}>
            <Settings2 size={16} />
            去配置 AI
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
        <Pill tone="violet">{ai.model || '未选模型'}</Pill>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void ask(question)
        }}
        style={{ marginTop: 12 }}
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
            <span className="tiny mute">已由 {ai.model} 生成 · AI 建议仅供参考</span>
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
