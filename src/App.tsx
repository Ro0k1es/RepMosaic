import { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from 'react'
import { Dumbbell, House, Sparkles, User, UtensilsCrossed } from 'lucide-react'
import { TAB_LABELS, go, useRoute, type Tab } from './lib/nav'
import { getSettings, saveSettings } from './lib/db'
import { useSettings } from './lib/useData'
import { consumeOpenRouterCallback, createAccountId } from './lib/vision'
import { Btn, Card, ToastProvider, useToast } from './components/ui'
import HomePage from './pages/home/HomePage'
import TrainingPage from './pages/training/TrainingPage'
import './styles/global.css'

const FoodPage = lazy(() => import('./pages/food/FoodPage'))
const CoachPage = lazy(() => import('./pages/coach/CoachPage'))
const ProfilePage = lazy(() => import('./pages/me/ProfilePage'))

const TABS: { tab: Tab; icon: typeof House }[] = [
  { tab: 'home', icon: House },
  { tab: 'food', icon: UtensilsCrossed },
  { tab: 'training', icon: Dumbbell },
  { tab: 'coach', icon: Sparkles },
  { tab: 'me', icon: User },
]

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  state = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || '页面发生未知异常' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[RepMosaic ErrorBoundary]', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="app-shell" style={{ padding: 20, justifyContent: 'center' }}>
          <Card>
            <div style={{ fontSize: 18, fontWeight: 750 }}>页面遇到了一点小问题</div>
            <div className="small muted" style={{ marginTop: 8, lineHeight: 1.6 }}>
              本地记录数据不会丢失，点下方重新加载即可恢复。
            </div>
            <div className="tiny mute" style={{ marginTop: 8, wordBreak: 'break-all' }}>
              {this.state.message}
            </div>
            <div style={{ marginTop: 16 }}>
              <Btn block variant="primary" onClick={() => window.location.reload()}>
                重新加载
              </Btn>
            </div>
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}

function PageFallback() {
  return (
    <div style={{ paddingTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <div className="skeleton" style={{ height: 32, width: '42%' }} />
      <div className="skeleton" style={{ height: 140, width: '100%' }} />
      <div className="skeleton" style={{ height: 96, width: '100%' }} />
    </div>
  )
}

function AppInner() {
  const route = useRoute()
  const settings = useSettings()
  const toast = useToast()
  const [trainingActive, setTrainingActive] = useState(false)

  /* 主题：auto 跟随系统 */
  useEffect(() => {
    const apply = () => {
      const dark =
        settings.theme === 'dark' ||
        (settings.theme === 'auto' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', dark ? '#0a0c10' : '#f4f6fa')
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme])

  /* 承接 OpenRouter PKCE OAuth 回调 */
  useEffect(() => {
    let alive = true
    void (async () => {
      try {
        const key = await consumeOpenRouterCallback()
        if (!key || !alive) return
        const cur = await getSettings()
        const accounts = [...(cur.aiAccounts ?? [])]
        const existingIdx = accounts.findIndex((a) => a.provider === 'openrouter')
        const accId = existingIdx >= 0 ? accounts[existingIdx].id : createAccountId()
        const acc = {
          id: accId,
          name: existingIdx >= 0 ? accounts[existingIdx].name : 'OpenRouter 授权账号',
          provider: 'openrouter',
          baseUrl: 'https://openrouter.ai/api/v1',
          apiKey: key,
          model: existingIdx >= 0 ? accounts[existingIdx].model : 'google/gemini-2.5-flash',
          enabled: true,
          supportsVision: true,
          lastStatus: 'unknown' as const,
        }
        if (existingIdx >= 0) accounts[existingIdx] = acc
        else accounts.push(acc)
        await saveSettings({
          ...cur,
          aiAccounts: accounts,
          visionAccountId: cur.visionAccountId ?? accId,
          coachAccountId: cur.coachAccountId ?? accId,
        })
        toast('OpenRouter 授权绑定成功')
        go('me', 'ai')
      } catch (e) {
        if (!alive) return
        toast(e instanceof Error ? `OpenRouter 授权失败：${e.message}` : 'OpenRouter 授权失败')
      }
    })()
    return () => {
      alive = false
    }
  }, [toast])

  /* 切换 tab 时回到顶部 */
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [route.tab])

  return (
    <div className="app-shell">
      {/* 训练页常驻挂载：切 tab 不会丢掉未保存的训练会话 */}
      <div style={{ display: route.tab === 'training' ? 'block' : 'none' }}>
        <main className="page">
          <TrainingPage onTrainingChange={setTrainingActive} />
        </main>
      </div>
      {route.tab === 'training' ? null : (
        <main className="page" key={route.tab}>
          <Suspense fallback={<PageFallback />}>
            {route.tab === 'home' && <HomePage />}
            {route.tab === 'food' && <FoodPage />}
            {route.tab === 'coach' && <CoachPage />}
            {route.tab === 'me' && <ProfilePage />}
          </Suspense>
        </main>
      )}

      <nav className="tabbar">
        {TABS.map(({ tab, icon: Icon }) => (
          <button
            key={tab}
            className={`tab ${route.tab === tab ? 'active' : ''}`}
            onClick={() => go(tab)}
            aria-label={TAB_LABELS[tab]}
          >
            <Icon size={21} strokeWidth={route.tab === tab ? 2.4 : 1.9} />
            <span>{TAB_LABELS[tab]}</span>
            <i className={`dot ${tab === 'training' && trainingActive ? 'live' : ''}`} />
          </button>
        ))}
      </nav>
    </div>
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AppInner />
      </ToastProvider>
    </ErrorBoundary>
  )
}
