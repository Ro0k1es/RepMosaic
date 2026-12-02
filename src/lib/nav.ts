import { useEffect, useState } from 'react'

export type Tab = 'home' | 'food' | 'training' | 'coach' | 'me'

export const TAB_LABELS: Record<Tab, string> = {
  home: '首页',
  food: '饮食',
  training: '训练',
  coach: '建议',
  me: '我的',
}

/** 导航到某个 tab；param 用于「跳到某个子页面/打开某个弹层」 */
export function go(tab: Tab, param?: string) {
  window.location.hash = param ? `#/${tab}/${param}` : `#/${tab}`
}

export function parseHash(): { tab: Tab; param: string | null } {
  const raw = window.location.hash.replace(/^#\/?/, '')
  const [tab, param] = raw.split('/')
  const valid: Tab[] = ['home', 'food', 'training', 'coach', 'me']
  return {
    tab: (valid.includes(tab as Tab) ? tab : 'home') as Tab,
    param: param || null,
  }
}

export function useRoute() {
  const [route, setRoute] = useState(parseHash)
  useEffect(() => {
    const onHash = () => setRoute(parseHash())
    window.addEventListener('hashchange', onHash)
    if (!window.location.hash) window.location.hash = '#/home'
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return route
}
