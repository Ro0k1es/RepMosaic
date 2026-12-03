import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  Camera,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  LockKeyhole,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { Btn, Card, Chips, ConfirmSheet, Pill, useToast } from '../../components/ui'
import { saveSettings } from '../../lib/db'
import type { AiAccount, AppSettings } from '../../lib/types'
import {
  accountToConfig,
  getActiveCoachAccount,
  getActiveVisionAccount,
  getCoachAccounts,
  getPreset,
  getVisionAccounts,
  testAiConfig,
} from '../../lib/vision'
import AccountSheet from './AccountSheet'

const QODER_SIGN_IN_URL = 'https://qoder.cn/users/sign-in'

function providerLabel(id: string): string {
  const p = getPreset(id)
  return p ? p.name.split('（')[0].split('·')[0].trim() : id
}

/**
 * AI 账号关联与场景路由卡（对标 Mirasim 多账号管理）：
 * - 关联多个 OpenAI 兼容 API 账号（智谱 / 百炼 / 豆包 / 硅基流动 / OpenRouter / DeepSeek / Ollama / 自定义）
 * - 分别指定「拍照识食」与「AI 教练」默认账号
 * - 开启后主账号限流/异常时自动切到备用启用视觉账号
 */
export default function AiSettingsCard({ settings }: { settings: AppSettings }) {
  const toast = useToast()
  const accounts = settings.aiAccounts ?? []
  const visionAccounts = getVisionAccounts(settings)
  const coachAccounts = getCoachAccounts(settings)
  const activeVisionId = getActiveVisionAccount(settings)?.id
  const activeCoachId = getActiveCoachAccount(settings)?.id

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editing, setEditing] = useState<AiAccount | null>(null)
  const [presetHint, setPresetHint] = useState<string | undefined>(undefined)
  const [testingId, setTestingId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<AiAccount | null>(null)

  const autoFallback = settings.aiAutoFallback !== false

  function openNew(presetId?: string) {
    setEditing(null)
    setPresetHint(presetId)
    setSheetOpen(true)
  }

  function openEdit(acc: AiAccount) {
    setEditing(acc)
    setPresetHint(undefined)
    setSheetOpen(true)
  }

  async function persistAccounts(
    nextAccounts: AiAccount[],
    patch?: Partial<Pick<AppSettings, 'visionAccountId' | 'coachAccountId' | 'aiAutoFallback'>>,
  ) {
    await saveSettings({
      ...settings,
      ...patch,
      aiAccounts: nextAccounts,
    })
  }

  async function handleSaveAccount(acc: AiAccount) {
    const exists = accounts.some((a) => a.id === acc.id)
    const nextAccounts = exists
      ? accounts.map((a) => (a.id === acc.id ? acc : a))
      : [...accounts, acc]

    const patch: Partial<Pick<AppSettings, 'visionAccountId' | 'coachAccountId'>> = {}
    if (!settings.visionAccountId && acc.supportsVision && acc.enabled) {
      patch.visionAccountId = acc.id
    }
    if (!settings.coachAccountId && acc.enabled) {
      patch.coachAccountId = acc.id
    }
    await persistAccounts(nextAccounts, patch)
    toast(exists ? `已更新账号「${acc.name}」` : `已关联账号「${acc.name}」`)
  }

  async function toggleEnabled(acc: AiAccount) {
    const next = accounts.map((a) => (a.id === acc.id ? { ...a, enabled: !a.enabled } : a))
    await persistAccounts(next)
  }

  async function testOne(acc: AiAccount) {
    if (testingId) return
    setTestingId(acc.id)
    try {
      const res = await testAiConfig(accountToConfig(acc))
      const next = accounts.map((a) =>
        a.id === acc.id
          ? {
              ...a,
              lastStatus: (res.ok ? 'ok' : 'error') as 'ok' | 'error',
              lastTestedAt: Date.now(),
              lastLatencyMs: res.latencyMs,
              lastError: res.ok ? undefined : res.message,
            }
          : a,
      )
      await persistAccounts(next)
      toast(res.ok ? `「${acc.name}」连接正常 (${res.latencyMs ?? 0}ms)` : `测试失败：${res.message}`)
    } finally {
      setTestingId(null)
    }
  }

  async function confirmDelete() {
    if (!deleting) return
    const next = accounts.filter((a) => a.id !== deleting.id)
    await persistAccounts(next)
    toast(`已移除账号「${deleting.name}」`)
    setDeleting(null)
  }

  return (
    <>
      <Card>
        {/* 隐私说明 */}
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
            支持关联多个 API 账号，Key 仅存在本机 IndexedDB；可分别指定拍照识食和 AI 教练主力，限流时自动切换备用。
          </div>
        </div>

        <div className="list" style={{ marginTop: 12 }}>
          <a
            className="list-row"
            href={QODER_SIGN_IN_URL}
            target={Capacitor.isNativePlatform() ? undefined : '_blank'}
            rel="noopener noreferrer"
          >
            <div className="row-main">
              <div className="row-title">Qoder 官网 · 企业登录</div>
              <div className="row-sub">在浏览器选择企业登录，输入学校邮箱。</div>
            </div>
            <ExternalLink size={16} aria-hidden="true" style={{ flexShrink: 0 }} />
          </a>
        </div>

        {/* ── 空态快捷引导 ── */}
        {accounts.length === 0 ? (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="small bold">快速关联第一个账号</div>
            <QuickConnectRow
              title="智谱 GLM-4.6V（推荐 · 永久免费）"
              desc="手机号注册拿 Key，中文食物识别与结构化输出稳定"
              tone="green"
              badge="免费"
              onClick={() => openNew('zhipu')}
            />
            <QuickConnectRow
              title="阿里云百炼 · 通义 Qwen"
              desc="新用户送 100 万 token，中餐和外卖识别更准"
              tone="brand"
              badge="中餐强"
              onClick={() => openNew('dashscope')}
            />
            <Btn block variant="ghost" onClick={() => openNew()}>
              <Plus size={16} />
              关联其他 API（OpenRouter / 硅基流动 / DeepSeek / 本地 Ollama）
            </Btn>
          </div>
        ) : (
          <>
            {/* ── 已关联账号列表 ── */}
            <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              {accounts.map((acc) => {
                const isVisionDefault = activeVisionId === acc.id
                const isCoachDefault = activeCoachId === acc.id
                const statusColor = !acc.enabled
                  ? 'var(--text-mute)'
                  : acc.lastStatus === 'ok'
                    ? 'var(--green)'
                    : acc.lastStatus === 'error'
                      ? 'var(--red)'
                      : 'var(--yellow)'

                return (
                  <div
                    key={acc.id}
                    style={{
                      padding: 13,
                      borderRadius: 14,
                      background: 'var(--surface-2)',
                      border: `1px solid ${
                        isVisionDefault || isCoachDefault
                          ? 'color-mix(in srgb, var(--brand) 38%, transparent)'
                          : 'var(--border)'
                      }`,
                      opacity: acc.enabled ? 1 : 0.62,
                    }}
                  >
                    <div className="row between gap8">
                      <div className="row gap8 grow" style={{ minWidth: 0 }}>
                        <span
                          title={
                            acc.lastStatus === 'ok'
                              ? '最近测试可用'
                              : acc.lastStatus === 'error'
                                ? '最近测试失败'
                                : '尚未测试'
                          }
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: 999,
                            background: statusColor,
                            flexShrink: 0,
                          }}
                        />
                        <span className="bold small ellipsis">{acc.name}</span>
                        {!acc.supportsVision && <Pill tone="violet">仅文本</Pill>}
                        {isVisionDefault && <Pill tone="brand">识图默认</Pill>}
                        {isCoachDefault && <Pill tone="blue">教练默认</Pill>}
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={acc.enabled}
                        onClick={() => void toggleEnabled(acc)}
                        className="tiny"
                        style={{
                          padding: '4px 10px',
                          borderRadius: 999,
                          fontWeight: 650,
                          background: acc.enabled ? 'var(--green-soft)' : 'var(--surface-3)',
                          color: acc.enabled ? 'var(--green)' : 'var(--text-mute)',
                          flexShrink: 0,
                        }}
                      >
                        {acc.enabled ? '已启用' : '已停用'}
                      </button>
                    </div>

                    <div className="tiny mute num ellipsis" style={{ marginTop: 6 }}>
                      {providerLabel(acc.provider)} · {acc.model}
                      {acc.lastStatus === 'ok' && acc.lastLatencyMs
                        ? ` · ${acc.lastLatencyMs}ms`
                        : ''}
                    </div>

                    {acc.lastStatus === 'error' && acc.lastError && (
                      <div
                        className="tiny ellipsis"
                        style={{ color: 'var(--red)', marginTop: 4 }}
                        title={acc.lastError}
                      >
                        上次报错：{acc.lastError}
                      </div>
                    )}

                    <div
                      className="row gap8"
                      style={{
                        marginTop: 10,
                        paddingTop: 9,
                        borderTop: '1px solid var(--border)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => void testOne(acc)}
                        disabled={testingId === acc.id}
                        className="row gap6 tiny"
                        style={{
                          height: 32,
                          padding: '0 10px',
                          borderRadius: 9,
                          background: 'var(--surface-3)',
                          color: 'var(--text-dim)',
                          fontWeight: 600,
                        }}
                      >
                        {testingId === acc.id ? (
                          <LoaderCircle size={13} className="spin" />
                        ) : (
                          <RefreshCw size={13} />
                        )}
                        测试
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(acc)}
                        className="row gap6 tiny"
                        style={{
                          height: 32,
                          padding: '0 10px',
                          borderRadius: 9,
                          background: 'var(--surface-3)',
                          color: 'var(--text-dim)',
                          fontWeight: 600,
                        }}
                      >
                        <Pencil size={13} />
                        编辑
                      </button>
                      <span className="grow" />
                      <button
                        type="button"
                        aria-label={`删除 ${acc.name}`}
                        onClick={() => setDeleting(acc)}
                        className="row gap6 tiny"
                        style={{
                          height: 32,
                          padding: '0 10px',
                          borderRadius: 9,
                          color: 'var(--red)',
                          fontWeight: 600,
                        }}
                      >
                        <Trash2 size={13} />
                        删除
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            <div style={{ marginTop: 12 }}>
              <Btn block variant="ghost" onClick={() => openNew()}>
                <Plus size={16} />
                关联新账号
              </Btn>
            </div>

            {/* ── 场景路由与故障转移 ── */}
            <div className="divider" />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div className="row gap6 tiny" style={{ color: 'var(--text-dim)', fontWeight: 650, marginBottom: 7 }}>
                  <Camera size={14} style={{ color: 'var(--brand)' }} />
                  拍照识食默认账号
                </div>
                {visionAccounts.length > 0 ? (
                  <Chips
                    options={visionAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                    }))}
                    value={activeVisionId ?? visionAccounts[0].id}
                    onChange={(id) => void persistAccounts(accounts, { visionAccountId: id })}
                  />
                ) : (
                  <div className="tiny" style={{ color: 'var(--yellow)' }}>
                    当前没有已启用且支持识图的账号（可开启上面账号或新加支持视觉的模型）
                  </div>
                )}
              </div>

              <div>
                <div className="row gap6 tiny" style={{ color: 'var(--text-dim)', fontWeight: 650, marginBottom: 7 }}>
                  <Sparkles size={14} style={{ color: 'var(--violet)' }} />
                  AI 教练默认账号
                </div>
                {coachAccounts.length > 0 ? (
                  <Chips
                    options={coachAccounts.map((a) => ({
                      value: a.id,
                      label: a.name,
                    }))}
                    value={activeCoachId ?? coachAccounts[0].id}
                    onChange={(id) => void persistAccounts(accounts, { coachAccountId: id })}
                  />
                ) : (
                  <div className="tiny mute">请至少启用一个账号</div>
                )}
              </div>

              <div
                className="row between gap12"
                style={{
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: 'var(--surface-2)',
                }}
              >
                <div className="row gap8 grow" style={{ minWidth: 0 }}>
                  <ShieldCheck
                    size={17}
                    style={{ color: autoFallback ? 'var(--green)' : 'var(--text-mute)', flexShrink: 0 }}
                  />
                  <div className="grow">
                    <div className="small bold">限流 / 异常时自动切备用账号</div>
                    <div className="tiny mute" style={{ marginTop: 2 }}>
                      {visionAccounts.length >= 2
                        ? `遇 429 或超时自动顺试另外 ${visionAccounts.length - 1} 个视觉账号`
                        : '再关联 1 个支持识图的账号即可自动兜底'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={autoFallback}
                  onClick={() => void persistAccounts(accounts, { aiAutoFallback: !autoFallback })}
                  className={`chip ${autoFallback ? 'active' : ''}`}
                >
                  {autoFallback ? '开启' : '关闭'}
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AccountSheet
        open={sheetOpen}
        initial={editing}
        initialPresetId={presetHint}
        onClose={() => setSheetOpen(false)}
        onSave={handleSaveAccount}
      />

      <ConfirmSheet
        open={!!deleting}
        title="移除这个 API 账号？"
        desc={
          deleting
            ? `「${deleting.name}」的本地配置和 API Key 将被移除，之后可随时重新关联。`
            : undefined
        }
        okText="移除"
        danger
        onOk={() => void confirmDelete()}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}

function QuickConnectRow({
  title,
  desc,
  tone,
  badge,
  onClick,
}: {
  title: string
  desc: string
  tone: 'green' | 'brand'
  badge: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="row gap12"
      style={{
        width: '100%',
        padding: '12px 13px',
        borderRadius: 14,
        textAlign: 'left',
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
      }}
    >
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="row gap8 wrap">
          <span className="small bold">{title}</span>
          <Pill tone={tone}>{badge}</Pill>
        </div>
        <div className="tiny mute" style={{ marginTop: 3 }}>
          {desc}
        </div>
      </div>
      <ChevronRight size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
    </button>
  )
}
