import { useEffect, useMemo, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  Download,
  ExternalLink,
  Palette,
  Pencil,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react'
import {
  Btn,
  Card,
  ConfirmSheet,
  Empty,
  PageHead,
  Pill,
  Section,
  Segmented,
  Sheet,
  Stat,
  useToast,
} from '../../components/ui'
import { LineChart } from '../../components/charts'
import {
  clearAllData,
  deleteBodyMetric,
  exportBackup,
  importBackup,
  saveSettings,
  type BackupFile,
} from '../../lib/db'
import { go, useRoute } from '../../lib/nav'
import { useMetrics, useProfile, useSettings, useTodayStr } from '../../lib/useData'
import { bmi, bmiLabel, calcTargets, fmt0, fmt1 } from '../../lib/nutrition'
import {
  GOAL_LABELS,
  type AppSettings,
  type BodyMetric,
  type GoalType,
  type NutritionTargets,
  type Profile,
} from '../../lib/types'
import { addDays, lastNDates, relativeDay } from '../../lib/dates'
import ProfileSheet from './ProfileSheet'
import BodySheet from './BodySheet'
import AiSettingsCard from './AiSettingsCard'

const BMI_TONE: Record<string, string> = {
  green: 'var(--green)',
  yellow: 'var(--yellow)',
  red: 'var(--red)',
  blue: 'var(--blue)',
}

const VERSION = __APP_VERSION__
const REPO_URL = 'https://github.com/Ro0k1es/RepMosaic'
const androidBackup = registerPlugin<{
  save(options: { name: string; json: string }): Promise<{ saved: boolean }>
}>('BackupFile')

export default function ProfilePage() {
  const route = useRoute()
  const profile = useProfile()
  const settings = useSettings()
  const metrics = useMetrics()
  const toast = useToast()
  const today = useTodayStr()

  const targets = useMemo(() => calcTargets(profile), [profile])
  const bmiValue = bmi(profile.weightKg, profile.heightCm)
  const bmiInfo = bmiLabel(bmiValue)

  /* ── 体重趋势 ── */
  const withWeight = useMemo(() => metrics.filter((m) => m.weightKg != null), [metrics])
  const latest = withWeight[withWeight.length - 1]
  const latestWeight = latest?.weightKg ?? profile.weightKg

  const delta7 = weightDelta(withWeight, latest?.weightKg ?? null, addDays(today, -7))
  const delta30 = weightDelta(withWeight, latest?.weightKg ?? null, addDays(today, -30))

  const points = useMemo(() => {
    const byDate = new Map<string, number>()
    for (const m of metrics) {
      if (m.weightKg != null) byDate.set(m.date, m.weightKg)
    }
    return lastNDates(30, today).map((d) => ({ label: d, value: byDate.get(d) ?? null }))
  }, [metrics, today])

  const history = useMemo(() => [...metrics].reverse().slice(0, 10), [metrics])
  const validPoints = points.filter((p) => p.value != null).length

  /* ── 弹层与锚点状态 ── */
  const [profileOpen, setProfileOpen] = useState(false)
  const [bodyOpen, setBodyOpen] = useState(false)
  const [clearOpen, setClearOpen] = useState(false)
  const [deleteId, setDeleteId] = useState<number | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [exportIncludeKeys, setExportIncludeKeys] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const aiAnchorRef = useRef<HTMLDivElement | null>(null)

  /* 从拍照或教练引导跳到 #/me/ai 时，自动滚动至 AI 账号卡片 */
  useEffect(() => {
    if (route.param !== 'ai') return
    const t = window.setTimeout(() => {
      aiAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      go('me')
    }, 80)
    return () => window.clearTimeout(t)
  }, [route.param])

  /* ── 主题 ── */
  async function changeTheme(theme: AppSettings['theme']) {
    try {
      await saveSettings({ ...settings, theme })
    } catch {
      toast('切换失败，请重试')
    }
  }

  /* ── 导出备份 ── */
  async function handleExport(includeApiKeys: boolean) {
    setExporting(true)
    try {
      const data = await exportBackup({ includeApiKeys })
      const json = JSON.stringify(data, null, 2)
      const name = `repmosaic-backup-${today.replace(/-/g, '')}.json`
      if (Capacitor.getPlatform() === 'android') {
        const { saved } = await androidBackup.save({ name, json })
        if (!saved) return
        toast('备份已保存到你选择的位置')
      } else {
        const blob = new Blob([json], { type: 'application/json' })
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = name
        document.body.appendChild(a)
        a.click()
        a.remove()
        window.setTimeout(() => URL.revokeObjectURL(url), 1500)
        toast('已请求浏览器下载备份')
      }
      setExportOpen(false)
    } catch {
      toast('导出失败，请重试')
    } finally {
      setExporting(false)
    }
  }

  /* ── 选择备份文件 ── */
  async function handlePickFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const text = await file.text()
      const data = JSON.parse(text) as BackupFile
      if (!data || data.app !== 'repmosaic') throw new Error('不是 RepMosaic 的备份文件')
      setPending(data)
      setImportOpen(true)
    } catch (err) {
      toast(err instanceof Error ? `导入失败：${err.message}` : '导入失败：文件无法解析')
    }
  }

  async function handleImport() {
    if (!pending) return
    try {
      const { missingKeysCount } = await importBackup(pending, 'replace')
      toast(
        missingKeysCount > 0
          ? `备份已导入；有 ${missingKeysCount} 个 AI 账号需去「AI 账号」补填 Key`
          : '备份已导入',
      )
    } catch (err) {
      toast(err instanceof Error ? `导入失败：${err.message}` : '导入失败')
    }
  }

  async function handleClear() {
    try {
      await clearAllData()
      toast('数据已清空')
    } catch {
      toast('清空失败，请重试')
    }
  }

  async function handleDeleteMetric() {
    if (deleteId == null) return
    try {
      await deleteBodyMetric(deleteId)
      toast('已删除')
    } catch {
      toast('删除失败，请重试')
    }
  }

  return (
    <>
      <PageHead title="我的" />

      <div style={{ height: 6 }} />

      {/* ═══════════ 档案卡 ═══════════ */}
      <Card className="card-glow">
        <div className="row gap12">
          <div
            style={{
              width: 54,
              height: 54,
              borderRadius: 999,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 23,
              fontWeight: 800,
              color: '#fff',
              background: 'linear-gradient(135deg, #ff8a4c, #ff5630)',
              boxShadow: '0 6px 18px rgba(255,107,44,.3)',
            }}
          >
            {(profile.nickname || '练').slice(0, 1)}
          </div>

          <div className="grow" style={{ minWidth: 0 }}>
            <div className="row gap8" style={{ minWidth: 0 }}>
              <div
                className="ellipsis"
                style={{ fontSize: 19, fontWeight: 750, letterSpacing: -0.3 }}
              >
                {profile.nickname || '还没设置昵称'}
              </div>
              <Pill tone="brand">{GOAL_LABELS[profile.goal]}</Pill>
            </div>
            <div
              className="row gap6 wrap"
              style={{ marginTop: 6, fontSize: 12.5, color: 'var(--text-dim)' }}
            >
              <span className="num">身高 {fmt0(profile.heightCm)}cm</span>
              <span className="dot" />
              <span className="num">体重 {fmt1(profile.weightKg)}kg</span>
              <span className="dot" />
              <span>
                BMI{' '}
                <b className="num" style={{ color: BMI_TONE[bmiInfo.tone] }}>
                  {fmt1(bmiValue)}
                </b>{' '}
                <span style={{ color: BMI_TONE[bmiInfo.tone] }}>{bmiInfo.text}</span>
              </span>
            </div>
          </div>

          <Btn variant="ghost" onClick={() => setProfileOpen(true)}>
            <Pencil size={15} />
            编辑
          </Btn>
        </div>

        <div
          className="row between"
          style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}
        >
          <span className="tiny mute">
            目标体重{' '}
            <b className="num" style={{ color: 'var(--text)' }}>
              {fmt1(profile.goalWeightKg)}
            </b>{' '}
            kg
          </span>
          <span className="tiny mute">
            每周计划 <b className="num" style={{ color: 'var(--text)' }}>{profile.weeklyTarget}</b> 练
          </span>
        </div>
      </Card>

      {/* ═══════════ 每日目标 ═══════════ */}
      <Section title="每日目标" action={<span className="tiny mute">按档案自动计算</span>}>
        <Card>
          <div className="grid-3">
            <Stat label="基础代谢" value={fmt0(targets.bmr)} unit="kcal" align="center" />
            <Stat label="日常消耗" value={fmt0(targets.tdee)} unit="kcal" align="center" />
            <Stat
              label="目标热量"
              value={fmt0(targets.kcal)}
              unit="kcal"
              align="center"
              tone="var(--brand)"
            />
          </div>

          <div className="divider" />

          <div className="grid-3">
            <MacroStat label="蛋白质" value={targets.protein} color="var(--green)" />
            <MacroStat label="碳水" value={targets.carbs} color="var(--blue)" />
            <MacroStat label="脂肪" value={targets.fat} color="var(--yellow)" />
          </div>

          <div className="tiny mute" style={{ marginTop: 14, lineHeight: 1.65 }}>
            {goalExplain(profile, targets)}
          </div>

          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            style={{
              width: '100%',
              height: 44,
              marginTop: 10,
              paddingTop: 10,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span className="tiny" style={{ color: 'var(--text-dim)' }}>
              体重变化后记得更新档案
            </span>
            <span className="row gap6 tiny" style={{ color: 'var(--brand)', fontWeight: 700 }}>
              去更新
              <ChevronRight size={14} />
            </span>
          </button>
        </Card>
      </Section>

      {/* ═══════════ 身体数据 ═══════════ */}
      <Section
        title="身体数据"
        action={
          <button
            type="button"
            onClick={() => setBodyOpen(true)}
            style={{
              height: 40,
              padding: '0 14px',
              borderRadius: 12,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              background: 'var(--brand)',
              color: '#fff',
              fontSize: 13,
              fontWeight: 700,
              boxShadow: '0 6px 16px rgba(255,107,44,.28)',
            }}
          >
            <Plus size={15} />
            记录今天
          </button>
        }
      >
        <Card>
          <div className="row between gap12" style={{ alignItems: 'flex-end' }}>
            <div>
              <div className="tiny mute">最新体重</div>
              <div className="row" style={{ alignItems: 'baseline', gap: 5 }}>
                <span
                  className="num"
                  style={{ fontSize: 32, fontWeight: 800, letterSpacing: -1, lineHeight: 1.1 }}
                >
                  {fmt1(latestWeight)}
                </span>
                <span className="small mute">kg</span>
              </div>
              <div className="tiny mute" style={{ marginTop: 2 }}>
                {latest ? `更新于 ${relativeDay(latest.date)}` : '还没有记录'}
              </div>
            </div>

            <div className="row gap8">
              <DeltaChip label="7 天前" delta={delta7} goal={profile.goal} />
              <DeltaChip label="30 天前" delta={delta30} goal={profile.goal} />
            </div>
          </div>

          <div style={{ marginTop: 14 }}>
            {validPoints >= 2 ? (
              <LineChart points={points} height={110} color="var(--violet)" unit="kg" />
            ) : history.length > 0 ? (
              <div className="tiny mute" style={{ padding: '14px 0' }}>
                记满 2 次体重就能看到最近 30 天的趋势线。
              </div>
            ) : null}
          </div>

          {history.length > 0 ? (
            <div className="list" style={{ marginTop: 14 }}>
              {history.map((m) => (
                <div key={m.id ?? m.date} className="list-row">
                  <div className="row-main">
                    <div className="row-title num">
                      {m.weightKg != null ? `${fmt1(m.weightKg)} kg` : '未记体重'}
                    </div>
                    <div className="row-sub num">
                      {[
                        m.bodyFatPct != null ? `体脂 ${fmt1(m.bodyFatPct)}%` : null,
                        m.waistCm != null ? `腰围 ${fmt1(m.waistCm)}cm` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '仅体重'}
                    </div>
                  </div>
                  <div className="tiny mute num" style={{ flexShrink: 0 }}>
                    {relativeDay(m.date)}
                  </div>
                  <button
                    type="button"
                    aria-label="删除这条记录"
                    onClick={() => setDeleteId(m.id ?? null)}
                    style={{
                      width: 40,
                      height: 40,
                      marginRight: -8,
                      flexShrink: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--text-mute)',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div style={{ marginTop: 14 }}>
              <Empty
                icon={<Plus size={20} />}
                title="还没有身体数据"
                desc="点右上角「记录今天」，记下体重就开始有趋势了"
              />
            </div>
          )}
        </Card>
      </Section>

      {/* ═══════════ AI 账号 ═══════════ */}
      <div ref={aiAnchorRef}>
        <Section title="AI 账号" action={<span className="tiny mute">拍照识食 / 教练问答</span>}>
          <AiSettingsCard settings={settings} />
        </Section>
      </div>

      {/* ═══════════ 外观 ═══════════ */}
      <Section title="外观">
        <Card>
          <div className="row gap12">
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                flexShrink: 0,
                background: 'var(--violet-soft)',
                color: 'var(--violet)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Palette size={17} />
            </div>
            <div className="grow">
              <div className="bold small">主题</div>
              <div className="tiny mute" style={{ marginTop: 2 }}>
                跟随系统会随手机的深色模式自动切换
              </div>
            </div>
          </div>
          <div style={{ marginTop: 12 }}>
            <Segmented<'auto' | 'dark' | 'light'>
              options={[
                { value: 'auto', label: '跟随系统' },
                { value: 'dark', label: '深色' },
                { value: 'light', label: '浅色' },
              ]}
              value={settings.theme}
              onChange={(v) => void changeTheme(v)}
            />
          </div>
        </Card>
      </Section>

      {/* ═══════════ 数据管理 ═══════════ */}
      <Section title="数据管理" action={<span className="tiny mute">全部存在本机</span>}>
        <div className="list">
          <ActionRow
            icon={<Download size={16} />}
            color="var(--blue)"
            bg="var(--blue-soft)"
            title="导出备份"
            sub="生成 JSON 文件保存到手机（默认脱敏不含 Key）"
            onClick={() => {
              setExportIncludeKeys(false)
              setExportOpen(true)
            }}
          />
          <ActionRow
            icon={<Upload size={16} />}
            color="var(--green)"
            bg="var(--green-soft)"
            title="导入备份"
            sub="从 JSON 文件恢复（会覆盖现有数据）"
            onClick={() => fileRef.current?.click()}
          />
          <ActionRow
            icon={<Trash2 size={16} />}
            color="var(--red)"
            bg="var(--red-soft)"
            title="清空所有数据"
            sub="饮食、训练、身体数据全部删除"
            danger
            onClick={() => setClearOpen(true)}
          />
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json"
          onChange={(e) => void handlePickFile(e)}
          style={{ display: 'none' }}
        />
        <div className="tiny mute" style={{ marginTop: 10, lineHeight: 1.6 }}>
          导入采用「覆盖」模式：当前数据会被备份文件替换，建议先导出一次。
        </div>
      </Section>

      {/* ═══════════ 关于 ═══════════ */}
      <Section title="关于">
        <div className="list">
          <div className="list-row">
            <div className="row-main">
              <div className="row-title">版本</div>
            </div>
            <div className="small mute num">{VERSION}</div>
          </div>
          <a
            className="list-row"
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            style={{ color: 'inherit', textDecoration: 'none' }}
          >
            <div className="row-main">
              <div className="row-title">开源仓库</div>
              <div className="row-sub">github.com/Ro0k1es/RepMosaic</div>
            </div>
            <ExternalLink size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
          </a>
        </div>
        <div className="tiny mute" style={{ marginTop: 10, lineHeight: 1.65 }}>
          数据 100% 存在本机，卸载 App 前记得导出备份。
        </div>
      </Section>

      {/* ═══════════ 弹层 ═══════════ */}
      <ProfileSheet open={profileOpen} profile={profile} onClose={() => setProfileOpen(false)} />

      <BodySheet open={bodyOpen} defaultWeight={latestWeight} onClose={() => setBodyOpen(false)} />

      <Sheet
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="导出备份"
        footer={
          <>
            <Btn block variant="quiet" onClick={() => setExportOpen(false)}>
              取消
            </Btn>
            <Btn block variant="primary" disabled={exporting} onClick={() => void handleExport(exportIncludeKeys)}>
              {exporting ? '正在导出…' : '导出 JSON'}
            </Btn>
          </>
        }
      >
        <div className="small muted" style={{ lineHeight: 1.65 }}>
          将饮食记录、训练记录、体重趋势、个人档案与 AI 模型结构打包为 JSON 文件。
        </div>
        <div
          className="row between gap12"
          style={{
            padding: '12px 14px',
            borderRadius: 14,
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
          }}
        >
          <div className="grow">
            <div className="small bold">同时包含 API Key</div>
            <div className="tiny mute" style={{ marginTop: 2 }}>
              仅建议在自己换机迁移时勾选；分享给他人时请保持关闭以免泄露私钥
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={exportIncludeKeys}
            onClick={() => setExportIncludeKeys((v) => !v)}
            className={`chip ${exportIncludeKeys ? 'active' : ''}`}
          >
            {exportIncludeKeys ? '包含' : '脱敏'}
          </button>
        </div>
      </Sheet>

      <ConfirmSheet
        open={importOpen}
        title="导入会覆盖现有数据"
        desc={
          <>
            备份文件包含 {pending?.foodEntries?.length ?? 0} 条饮食、{pending?.workouts?.length ?? 0}{' '}
            次训练、{pending?.bodyMetrics?.length ?? 0} 条身体数据。
            <br />
            导入后当前数据会被替换，且无法撤销。建议先导出一次备份。
          </>
        }
        okText="覆盖导入"
        danger
        onOk={() => void handleImport()}
        onClose={() => {
          setImportOpen(false)
          setPending(null)
        }}
      />

      <ConfirmSheet
        open={clearOpen}
        title="清空所有数据？"
        desc="饮食、训练、身体数据、档案和 AI 设置都会被永久删除，无法恢复。建议先导出备份。"
        okText="永久清空"
        danger
        onOk={() => void handleClear()}
        onClose={() => setClearOpen(false)}
      />

      <ConfirmSheet
        open={deleteId != null}
        title="删除这条记录？"
        desc="删除后无法恢复，体重趋势图也会相应变化。"
        okText="删除"
        danger
        onOk={() => void handleDeleteMetric()}
        onClose={() => setDeleteId(null)}
      />
    </>
  )
}

/* ═══════════════════════ 子组件 ═══════════════════════ */

function MacroStat({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div
      style={{
        padding: '10px 6px',
        borderRadius: 12,
        background: 'var(--surface-2)',
        textAlign: 'center',
      }}
    >
      <div className="tiny mute">{label}</div>
      <div
        className="num"
        style={{ fontSize: 18, fontWeight: 750, color, lineHeight: 1.35, marginTop: 2 }}
      >
        {fmt0(value)}
        <span style={{ fontSize: 11, color: 'var(--text-mute)', marginLeft: 2 }}>g</span>
      </div>
    </div>
  )
}

function DeltaChip({
  label,
  delta,
  goal,
}: {
  label: string
  delta: number | null
  goal: GoalType
}) {
  if (delta == null) {
    return (
      <div
        style={{
          minWidth: 62,
          padding: '6px 8px',
          borderRadius: 10,
          background: 'var(--surface-2)',
          textAlign: 'center',
        }}
      >
        <div style={{ fontSize: 10, color: 'var(--text-mute)' }}>{label}</div>
        <div className="tiny num mute">—</div>
      </div>
    )
  }

  const flat = Math.abs(delta) < 0.05
  const down = delta < 0
  const good =
    goal === 'lose' ? down : goal === 'gain' ? delta > 0 : Math.abs(delta) <= 0.5
  const color = flat ? 'var(--text-mute)' : good ? 'var(--green)' : 'var(--yellow)'
  const bg = flat ? 'var(--surface-2)' : good ? 'var(--green-soft)' : 'var(--yellow-soft)'

  return (
    <div
      style={{
        minWidth: 62,
        padding: '6px 8px',
        borderRadius: 10,
        background: bg,
        textAlign: 'center',
      }}
    >
      <div style={{ fontSize: 10, color: 'var(--text-mute)' }}>{label}</div>
      <div
        className="num"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 2,
          color,
          fontSize: 12.5,
          fontWeight: 750,
        }}
      >
        {!flat && (down ? <ArrowDownRight size={12} /> : <ArrowUpRight size={12} />)}
        {flat ? '0.0' : fmt1(Math.abs(delta))}
        <span style={{ fontSize: 10, fontWeight: 600 }}>kg</span>
      </div>
    </div>
  )
}

function ActionRow({
  icon,
  color,
  bg,
  title,
  sub,
  danger,
  onClick,
}: {
  icon: ReactNode
  color: string
  bg: string
  title: string
  sub?: string
  danger?: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className="list-row"
      onClick={onClick}
      style={{ width: '100%', textAlign: 'left' }}
    >
      <div
        style={{
          width: 34,
          height: 34,
          borderRadius: 10,
          flexShrink: 0,
          background: bg,
          color,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {icon}
      </div>
      <div className="row-main">
        <div className="row-title" style={danger ? { color: 'var(--red)' } : undefined}>
          {title}
        </div>
        {sub && <div className="row-sub">{sub}</div>}
      </div>
      <ChevronRight size={16} style={{ color: 'var(--text-mute)', flexShrink: 0 }} />
    </button>
  )
}

/* ═══════════════════════ 工具 ═══════════════════════ */

/** 以 before 日（含）之前最近的一条体重，计算与最新体重的差值 */
function weightDelta(list: BodyMetric[], latest: number | null, before: string): number | null {
  if (latest == null) return null
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i]
    if (m.weightKg != null && m.date <= before) {
      return Math.round((latest - m.weightKg) * 10) / 10
    }
  }
  return null
}

function goalExplain(profile: Profile, targets: NutritionTargets): string {
  if (profile.goal === 'lose') {
    return `减脂 = TDEE × 0.82，蛋白质 2g/kg：每天目标 ${fmt0(targets.kcal)} kcal，缺口约 ${fmt0(
      targets.tdee - targets.kcal,
    )} kcal，建议每周减 0.3~0.7kg。`
  }
  if (profile.goal === 'gain') {
    return `增肌 = TDEE × 1.12，蛋白质 1.8g/kg：每天目标 ${fmt0(targets.kcal)} kcal，盈余约 ${fmt0(
      targets.kcal - targets.tdee,
    )} kcal，建议每周增 0.15~0.35kg。`
  }
  return `维持 = TDEE，蛋白质 1.6g/kg：每天目标 ${fmt0(targets.kcal)} kcal，体重稳定就是达标。`
}
