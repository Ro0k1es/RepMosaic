import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Camera,
  CircleCheck,
  CircleX,
  ExternalLink,
  Eye,
  EyeOff,
  LoaderCircle,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  Btn,
  Chips,
  Field,
  Pill,
  Sheet,
  TextInput,
  useToast,
} from '../../components/ui'
import type { AiAccount } from '../../lib/types'
import {
  createAccountId,
  fetchAccountModels,
  getPreset,
  requiresApiKey,
  startOpenRouterPkce,
  testAiConfig,
  VISION_PRESETS,
} from '../../lib/vision'

function presetShortName(id: string): string {
  const p = getPreset(id)
  if (!p) return id
  return p.name.split('（')[0].split('·')[0].trim()
}

/** 新增 / 编辑关联的 API 账号弹层 */
export default function AccountSheet({
  open,
  initial,
  initialPresetId,
  onClose,
  onSave,
}: {
  open: boolean
  initial: AiAccount | null
  initialPresetId?: string
  onClose: () => void
  onSave: (account: AiAccount) => Promise<void> | void
}) {
  const toast = useToast()

  const [provider, setProvider] = useState('zhipu')
  const [name, setName] = useState('')
  const [nameDirty, setNameDirty] = useState(false)
  const [baseUrl, setBaseUrl] = useState('')
  const [model, setModel] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [supportsVision, setSupportsVision] = useState(true)
  const [enabled, setEnabled] = useState(true)
  const [showKey, setShowKey] = useState(false)

  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<{
    ok: boolean
    message: string
    latencyMs?: number
  } | null>(null)

  const [fetchingModels, setFetchingModels] = useState(false)
  const [fetchedModels, setFetchedModels] = useState<string[]>([])
  const [modelQuery, setModelQuery] = useState('')
  const modelsRequest = useRef<AbortController | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  useEffect(() => {
    if (!open) return
    if (initial) {
      setProvider(initial.provider)
      setName(initial.name)
      setNameDirty(true)
      setBaseUrl(initial.baseUrl)
      setModel(initial.model)
      setApiKey(initial.apiKey)
      setSupportsVision(initial.supportsVision)
      setEnabled(initial.enabled)
      setTestResult(
        initial.lastStatus === 'ok'
          ? {
              ok: true,
              message: `上次测试正常${initial.lastLatencyMs ? `（${initial.lastLatencyMs}ms）` : ''}`,
              latencyMs: initial.lastLatencyMs,
            }
          : initial.lastStatus === 'error' && initial.lastError
            ? { ok: false, message: initial.lastError }
            : null,
      )
    } else {
      const pid = initialPresetId || 'zhipu'
      const p = getPreset(pid) ?? VISION_PRESETS[0]
      setProvider(p.id)
      setName(presetShortName(p.id))
      setNameDirty(false)
      setBaseUrl(p.baseUrl)
      setModel(p.model)
      setApiKey('')
      setSupportsVision(p.supportsVision !== false)
      setEnabled(true)
      setTestResult(null)
    }
    setShowKey(false)
    setTesting(false)
    setFetchingModels(false)
    setFetchedModels([])
    setModelQuery('')
    setSaving(false)
    setFormError('')
    return () => {
      modelsRequest.current?.abort()
      modelsRequest.current = null
    }
  }, [open, initial, initialPresetId])

  const preset = getPreset(provider)
  const needKey = requiresApiKey(provider, baseUrl)

  function clearModelList() {
    modelsRequest.current?.abort()
    modelsRequest.current = null
    setFetchingModels(false)
    setFetchedModels([])
    setModelQuery('')
  }

  function pickProvider(id: string) {
    const p = getPreset(id)
    setProvider(id)
    if (p) {
      setBaseUrl(p.baseUrl)
      setModel(p.model)
      setSupportsVision(p.supportsVision !== false)
      if (!nameDirty) setName(presetShortName(id))
    }
    clearModelList()
    setTestResult(null)
    setFormError('')
  }

  const candidateModels = useMemo(() => {
    const list = fetchedModels.length ? fetchedModels : (preset?.models ?? [])
    const q = modelQuery.trim().toLowerCase()
    if (!q) return list
    return list.filter((m) => m.toLowerCase().includes(q))
  }, [preset, fetchedModels, modelQuery])

  async function handleFetchModels() {
    if (modelsRequest.current) return
    const request = new AbortController()
    modelsRequest.current = request
    setFetchingModels(true)
    setFormError('')
    try {
      const list = await fetchAccountModels({ provider, baseUrl, apiKey }, request.signal)
      if (request.signal.aborted) return
      setFetchedModels(list)
      setModelQuery('')
    } catch (e) {
      if (!request.signal.aborted) toast(e instanceof Error ? e.message : String(e))
    } finally {
      if (modelsRequest.current === request) {
        modelsRequest.current = null
        setFetchingModels(false)
      }
    }
  }

  async function handleTest() {
    if (testing) return
    setTesting(true)
    setTestResult(null)
    setFormError('')
    const res = await testAiConfig({ provider, baseUrl, model, apiKey })
    setTestResult(res)
    setTesting(false)
  }

  async function handleOpenRouterAuth() {
    try {
      await startOpenRouterPkce()
    } catch (e) {
      toast(e instanceof Error ? e.message : '无法发起授权')
    }
  }

  async function handleSave() {
    if (saving) return
    const trimmedUrl = baseUrl.trim()
    const trimmedModel = model.trim()
    const trimmedKey = apiKey.trim()
    if (!trimmedUrl) {
      setFormError('请填写 Base URL')
      return
    }
    if (!trimmedModel) {
      setFormError('请填写或选择一个模型名')
      return
    }
    if (needKey && !trimmedKey) {
      setFormError('请填写 API Key')
      return
    }

    setSaving(true)
    setFormError('')
    try {
      const account: AiAccount = {
        id: initial?.id ?? createAccountId(),
        name: name.trim() || presetShortName(provider),
        provider,
        baseUrl: trimmedUrl,
        apiKey: trimmedKey,
        model: trimmedModel,
        enabled,
        supportsVision,
        lastStatus: testResult
          ? testResult.ok
            ? 'ok'
            : 'error'
          : (initial?.lastStatus ?? 'unknown'),
        lastTestedAt: testResult ? Date.now() : initial?.lastTestedAt,
        lastLatencyMs: testResult?.latencyMs ?? initial?.lastLatencyMs,
        lastError: testResult && !testResult.ok ? testResult.message : undefined,
      }
      await onSave(account)
      onClose()
    } catch {
      setFormError('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={initial ? '编辑 API 账号' : '关联 API 账号'}
      footer={
        <>
          <Btn block variant="quiet" onClick={onClose} disabled={saving}>
            取消
          </Btn>
          <Btn block variant="primary" onClick={() => void handleSave()} disabled={saving}>
            {saving ? '保存中…' : '保存账号'}
          </Btn>
        </>
      }
    >
      {/* 供应商选择 */}
      <Field label="选择服务商">
        <div className="grid-2" style={{ gap: 8 }}>
          {VISION_PRESETS.map((p) => {
            const active = provider === p.id
            return (
              <button
                key={p.id}
                type="button"
                aria-pressed={active}
                onClick={() => pickProvider(p.id)}
                style={{
                  padding: '10px 11px',
                  borderRadius: 12,
                  textAlign: 'left',
                  background: active ? 'var(--brand-soft)' : 'var(--surface-2)',
                  border: `1px solid ${active ? 'var(--brand)' : 'var(--border)'}`,
                  transition: 'background 0.15s, border-color 0.15s',
                }}
              >
                <div
                  className="ellipsis"
                  style={{
                    fontSize: 13,
                    fontWeight: 650,
                    color: active ? 'var(--brand)' : 'var(--text)',
                  }}
                >
                  {presetShortName(p.id)}
                </div>
                <div className="row gap6" style={{ marginTop: 4 }}>
                  {p.free && <Pill tone="green">免费</Pill>}
                  {p.supportsVision === false && <Pill tone="violet">仅教练</Pill>}
                  {p.keyOptional && <Pill tone="blue">免 Key</Pill>}
                  {!p.free && p.supportsVision !== false && !p.keyOptional && (
                    <span className="tiny mute ellipsis">{p.model || '自定义'}</span>
                  )}
                </div>
              </button>
            )
          })}
        </div>
        {preset?.note && (
          <div
            className="tiny mute"
            style={{
              marginTop: 4,
              padding: '8px 10px',
              borderRadius: 10,
              background: 'var(--surface-2)',
              lineHeight: 1.55,
            }}
          >
            {preset.note}
          </div>
        )}
      </Field>

      {/* 账号别名 */}
      <Field label="账号备注名" hint="多个账号时方便区分，如「主力免费」「中转备用」">
        <TextInput
          value={name}
          onChange={(v) => {
            setName(v)
            setNameDirty(true)
          }}
          placeholder="如 智谱免费主力"
        />
      </Field>

      {/* API Key */}
      <Field
        label={needKey ? 'API Key' : 'API Key（本地/免密服务可留空）'}
        hint={!needKey ? '本机 Ollama 或局域网服务无需填写 Key' : undefined}
      >
        <TextInput
          value={apiKey}
          onChange={(v) => {
            setApiKey(v)
            clearModelList()
            setTestResult(null)
          }}
          type={showKey ? 'text' : 'password'}
          placeholder={needKey ? '粘贴你的 API Key' : '可留空'}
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

        <div className="row wrap gap8" style={{ marginTop: 2 }}>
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
                height: 34,
                color: 'var(--blue)',
              }}
            >
              去 {presetShortName(preset.id)} 获取 Key
              <ExternalLink size={12} />
            </a>
          )}
          {provider === 'openrouter' && (
            <Btn size="sm" variant="ghost" onClick={() => void handleOpenRouterAuth()}>
              <Sparkles size={13} />
              浏览器一键授权绑定
            </Btn>
          )}
        </div>
      </Field>

      {/* Base URL */}
      <Field label="Base URL" hint="OpenAI 兼容接口地址，末尾无需加 /chat/completions">
        <TextInput
          value={baseUrl}
          onChange={(v) => {
            setBaseUrl(v)
            clearModelList()
            setTestResult(null)
          }}
          placeholder="https://api.example.com/v1"
          inputMode="url"
        />
      </Field>

      {/* 模型选择 */}
      <Field
        label={
          <span className="row between" style={{ width: '100%' }}>
            <span>模型名</span>
            <button
              type="button"
              onClick={() => void handleFetchModels()}
              disabled={fetchingModels || !baseUrl.trim()}
              className="row gap6 tiny"
              style={{ color: 'var(--brand)', fontWeight: 650 }}
            >
              {fetchingModels ? (
                <LoaderCircle size={13} className="spin" />
              ) : (
                <RefreshCw size={13} />
              )}
              {fetchingModels ? '拉取中…' : '拉取可用模型'}
            </button>
          </span>
        }
      >
        {fetchedModels.length > 0 && (
          <div className="tiny mute">
            接口返回 {fetchedModels.length} 个模型，选中后可测试连接。
          </div>
        )}
        {fetchedModels.length > 8 && (
          <TextInput
            value={modelQuery}
            onChange={setModelQuery}
            placeholder={`筛选已拉取的 ${fetchedModels.length} 个模型…`}
            icon={<Search size={15} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />}
          />
        )}
        {candidateModels.length > 0 && (
          <div style={{ maxHeight: 168, overflowY: 'auto' }}>
            <Chips
              options={candidateModels.map((m) => ({ value: m, label: m }))}
              value={model}
              onChange={(m) => {
                setModel(m)
                setTestResult(null)
              }}
            />
          </div>
        )}
        {fetchedModels.length > 0 && candidateModels.length === 0 && (
          <div className="tiny mute">没有匹配的模型</div>
        )}
        <TextInput
          value={model}
          onChange={(v) => {
            setModel(v)
            setTestResult(null)
          }}
          placeholder="输入或点击上方模型名"
        />
      </Field>

      {/* 能力开关 */}
      <div className="row between gap12" style={{ padding: '4px 0' }}>
        <div className="row gap8">
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 10,
              background: supportsVision ? 'var(--brand-soft)' : 'var(--surface-2)',
              color: supportsVision ? 'var(--brand)' : 'var(--text-mute)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Camera size={17} />
          </span>
          <div>
            <div className="small bold">支持拍照识图</div>
            <div className="tiny mute">关闭后仅用于「AI 教练」纯文本问答</div>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={supportsVision}
          onClick={() => setSupportsVision((v) => !v)}
          className={`chip ${supportsVision ? 'active' : ''}`}
        >
          {supportsVision ? '已开启' : '仅文本'}
        </button>
      </div>

      {/* 测试结果 */}
      {testResult && (
        <div
          className="row gap8"
          style={{
            alignItems: 'flex-start',
            padding: '10px 12px',
            borderRadius: 12,
            background: testResult.ok ? 'var(--green-soft)' : 'var(--red-soft)',
            color: testResult.ok ? 'var(--green)' : 'var(--red)',
            fontSize: 12.5,
            lineHeight: 1.6,
            fontWeight: 600,
          }}
        >
          {testResult.ok ? (
            <CircleCheck size={15} style={{ marginTop: 2, flexShrink: 0 }} />
          ) : (
            <CircleX size={15} style={{ marginTop: 2, flexShrink: 0 }} />
          )}
          <span>{testResult.message}</span>
        </div>
      )}

      {formError && (
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 12,
            background: 'var(--red-soft)',
            color: 'var(--red)',
            fontSize: 12.5,
            fontWeight: 600,
          }}
        >
          {formError}
        </div>
      )}

      <Btn block variant="ghost" onClick={() => void handleTest()} disabled={testing}>
        {testing ? <LoaderCircle size={16} className="spin" /> : null}
        {testing ? '测试连通性…' : '测试连接（发一条消息验证）'}
      </Btn>
    </Sheet>
  )
}
