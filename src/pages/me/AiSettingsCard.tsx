import { useEffect, useState } from 'react'
import {
  CircleCheck,
  CircleX,
  Eye,
  EyeOff,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
} from 'lucide-react'
import { Btn, Card, Chips, Field, Pill, TextInput, useToast } from '../../components/ui'
import { saveSettings } from '../../lib/db'
import { getPreset, testAiConfig, VISION_PRESETS } from '../../lib/vision'
import type { AiConfig, AppSettings } from '../../lib/types'

/** AI 设置：供应商 / Base URL / 模型 / Key / 测试连接 / 保存 */
export default function AiSettingsCard({ settings }: { settings: AppSettings }) {
  const toast = useToast()
  const [draft, setDraft] = useState<AiConfig>(settings.ai)
  const [showKey, setShowKey] = useState(false)
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  /* 外部设置变化（导入备份等）时同步草稿 */
  useEffect(() => {
    setDraft(settings.ai)
    setResult(null)
  }, [settings.ai.provider, settings.ai.baseUrl, settings.ai.model, settings.ai.apiKey])

  const preset = getPreset(draft.provider)

  const patch = (p: Partial<AiConfig>) => {
    setDraft((d) => ({ ...d, ...p }))
    setResult(null)
  }

  function chooseProvider(id: string) {
    const p = getPreset(id)
    setDraft((d) => ({
      ...d,
      provider: id,
      baseUrl: p?.baseUrl ?? '',
      model: p?.model ?? '',
    }))
    setResult(null)
  }

  async function test() {
    if (testing) return
    setTesting(true)
    setResult(null)
    const r = await testAiConfig(draft)
    setResult(r)
    setTesting(false)
  }

  async function save() {
    try {
      await saveSettings({ ...settings, ai: draft })
      toast('AI 设置已保存')
    } catch {
      toast('保存失败，请重试')
    }
  }

  return (
    <Card>
      {/* 顶部说明 */}
      <div
        className="row gap8"
        style={{
          alignItems: 'flex-start',
          padding: '10px 12px',
          borderRadius: 12,
          background: 'var(--surface-2)',
        }}
      >
        <LockKeyhole size={15} style={{ color: 'var(--green)', marginTop: 2, flexShrink: 0 }} />
        <div className="tiny muted" style={{ lineHeight: 1.6 }}>
          Key 只保存在本机浏览器存储（IndexedDB），不会上传到任何服务器。
        </div>
      </div>

      {/* 供应商 */}
      <div className="field" style={{ marginTop: 14 }}>
        <label className="field-label">供应商</label>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {VISION_PRESETS.map((p) => {
            const active = draft.provider === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => chooseProvider(p.id)}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: 10,
                  width: '100%',
                  minHeight: 52,
                  padding: '11px 13px',
                  textAlign: 'left',
                  borderRadius: 14,
                  background: active ? 'var(--brand-soft)' : 'var(--surface-2)',
                  border: `1px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                  transition: 'background 0.15s, border-color 0.15s',
                }}
              >
                <span
                  style={{
                    width: 20,
                    height: 20,
                    borderRadius: 999,
                    marginTop: 1,
                    flexShrink: 0,
                    border: `2px solid ${active ? 'var(--brand)' : 'var(--border-strong)'}`,
                    background: active ? 'var(--brand)' : 'transparent',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {active && <CircleCheck size={13} strokeWidth={3} />}
                </span>

                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="row gap6 wrap">
                    <span style={{ fontSize: 14, fontWeight: 650 }}>{p.name}</span>
                    {p.free && <Pill tone="green">免费</Pill>}
                  </span>
                  <span
                    style={{
                      display: 'block',
                      fontSize: 11.5,
                      color: 'var(--text-mute)',
                      lineHeight: 1.55,
                      marginTop: 3,
                    }}
                  >
                    {p.note}
                  </span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Base URL */}
      <div style={{ marginTop: 14 }}>
        <Field label="Base URL" hint="OpenAI 兼容地址，末尾不用加 /chat/completions">
          <TextInput
            value={draft.baseUrl}
            onChange={(v) => patch({ baseUrl: v })}
            placeholder="https://api.example.com/v1"
            inputMode="url"
          />
        </Field>
      </div>

      {/* 模型 */}
      <div style={{ marginTop: 14 }}>
        <Field label="模型名">
          {preset && preset.models.length > 0 && (
            <Chips
              options={preset.models.map((m) => ({ value: m, label: m }))}
              value={draft.model}
              onChange={(m) => patch({ model: m })}
            />
          )}
          <TextInput
            value={draft.model}
            onChange={(v) => patch({ model: v })}
            placeholder="如 glm-4v-flash"
          />
        </Field>
      </div>

      {/* API Key */}
      <div style={{ marginTop: 14 }}>
        <Field label="API Key">
          <TextInput
            value={draft.apiKey}
            onChange={(v) => patch({ apiKey: v })}
            type={showKey ? 'text' : 'password'}
            placeholder="粘贴你的 API Key"
            suffix={
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? '隐藏 Key' : '显示 Key'}
                style={{
                  width: 40,
                  height: 40,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'var(--text-mute)',
                  marginRight: -10,
                }}
              >
                {showKey ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            }
          />
        </Field>
        {preset?.keyUrl && (
          <a
            href={preset.keyUrl}
            target="_blank"
            rel="noreferrer"
            className="tiny"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              marginTop: 8,
              height: 40,
              color: 'var(--blue)',
            }}
          >
            去 {preset.name} 获取 Key
            <ExternalLink size={12} />
          </a>
        )}
      </div>

      {/* 测试结果 */}
      {result && (
        <div
          className="row gap8"
          style={{
            marginTop: 14,
            alignItems: 'flex-start',
            padding: '10px 12px',
            borderRadius: 12,
            background: result.ok ? 'var(--green-soft)' : 'var(--red-soft)',
            color: result.ok ? 'var(--green)' : 'var(--red)',
            fontSize: 12.5,
            lineHeight: 1.6,
            fontWeight: 600,
          }}
        >
          {result.ok ? (
            <CircleCheck size={15} style={{ marginTop: 1, flexShrink: 0 }} />
          ) : (
            <CircleX size={15} style={{ marginTop: 1, flexShrink: 0 }} />
          )}
          <span>{result.ok ? '连接成功：' : '连接失败：'}{result.message}</span>
        </div>
      )}

      {/* 操作 */}
      <div className="row gap8" style={{ marginTop: 14 }}>
        <div className="grow">
          <Btn block variant="ghost" onClick={() => void test()} disabled={testing || !draft.apiKey}>
            {testing ? <LoaderCircle size={16} className="spin" /> : null}
            {testing ? '测试中…' : '测试连接'}
          </Btn>
        </div>
        <div className="grow">
          <Btn block variant="primary" onClick={() => void save()}>
            保存
          </Btn>
        </div>
      </div>

      <div className="tiny mute" style={{ marginTop: 10, lineHeight: 1.6 }}>
        拍照识食和 AI 教练共用这套配置；换模型时建议先点「测试连接」。
      </div>
    </Card>
  )
}
