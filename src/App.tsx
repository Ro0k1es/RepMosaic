import { useEffect } from 'react'
import { Dumbbell, House, Sparkles, User, UtensilsCrossed } from 'lucide-react'
import { TAB_LABELS, go, useRoute, type Tab } from './lib/nav'
import { useSettings } from './lib/useData'
import { ToastProvider } from './components/ui'
import HomePage from './pages/home/HomePage'
import FoodPage from './pages/food/FoodPage'
import TrainingPage from './pages/training/TrainingPage'
import CoachPage from './pages/coach/CoachPage'
import ProfilePage from './pages/me/ProfilePage'
import './styles/global.css'

const TABS: { tab: Tab; icon: typeof House }[] = [
  { tab: 'home', icon: House },
  { tab: 'food', icon: UtensilsCrossed },
  { tab: 'training', icon: Dumbbell },
  { tab: 'coach', icon: Sparkles },
  { tab: 'me', icon: User },
]

export default function App() {
  const route = useRoute()
  const settings = useSettings()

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

  /* 切换 tab 时回到顶部 */
  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [route.tab])

  return (
    <ToastProvider>
      <div className="app-shell">
        {/* 训练页常驻挂载：切 tab 不会丢掉未保存的训练会话 */}
        <div style={{ display: route.tab === 'training' ? 'block' : 'none' }}>
          <main className="page">
            <TrainingPage />
          </main>
        </div>
        {route.tab === 'training' ? null : (
          <main className="page" key={route.tab}>
            {route.tab === 'home' && <HomePage />}
            {route.tab === 'food' && <FoodPage />}
            {route.tab === 'coach' && <CoachPage />}
            {route.tab === 'me' && <ProfilePage />}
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
              <i className="dot" />
            </button>
          ))}
        </nav>
      </div>
    </ToastProvider>
  )
}
