import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { AiAccount, AiConfig, AppSettings } from './types'

/* ───────────────────────── 供应商预设 ───────────────────────── */
/**
 * 统一走 OpenAI 兼容的 /chat/completions 协议，只有 baseUrl / model 不同。
 * 模型名与价格核实于 2026-12，详见 docs/research/vision-providers.md。
 */
export interface VisionPreset {
  id: string
  name: string
  baseUrl: string
  model: string
  models: string[]
  keyUrl: string
  note: string
  free?: boolean
  /** 是否支持图片输入（如 DeepSeek 仅支持纯文本，为 false） */
  supportsVision?: boolean
  /** 是否可免填 API Key（如本地 Ollama） */
  keyOptional?: boolean
  supportsJsonMode?: boolean
  /** 429/5xx 时依次降级的备用模型 */
  fallbacks?: string[]
}

export const VISION_PRESETS: VisionPreset[] = [
  {
    id: 'zhipu',
    name: '智谱 GLM-4.6V（免费）',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.6v-flash',
    models: ['glm-4.6v-flash', 'glm-4.6v-flashx', 'glm-4.6v', 'glm-5.3-flash'],
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    note: 'glm-4.6v-flash 永久免费、支持中文识别；免费档偶发限流会自动降级',
    free: true,
    supportsVision: true,
    supportsJsonMode: true,
    fallbacks: ['glm-4.6v-flashx', 'glm-4.6v'],
  },
  {
    id: 'dashscope',
    name: '阿里云百炼 · 通义 Qwen',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen3.8-omni-flash',
    models: ['qwen3.8-omni-flash', 'qwen3.7-plus', 'qwen3-vl-plus'],
    keyUrl: 'https://bailian.console.aliyun.com/?apiKey=1',
    note: '中餐识别强，新用户 100 万 token 免费额度（90 天）；一张图约 0.002 元',
    free: true,
    supportsVision: true,
    fallbacks: ['qwen3.7-plus'],
  },
  {
    id: 'doubao',
    name: '火山方舟 · 豆包 Seed',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-seed-2.0-mini',
    models: ['doubao-seed-2.0-mini', 'doubao-seed-2.1-lite', 'doubao-seed-2.0-lite'],
    keyUrl: 'https://console.volcengine.com/ark',
    note: '极低单价国产档（0.2 元/百万输入）；需先在方舟控制台开通模型',
    supportsVision: true,
    fallbacks: ['doubao-seed-2.1-lite'],
  },
  {
    id: 'siliconflow',
    name: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    model: 'Qwen/Qwen2.5-VL-72B-Instruct',
    models: [
      'Qwen/Qwen2.5-VL-72B-Instruct',
      'Qwen/Qwen2.5-VL-7B-Instruct',
      'THUDM/GLM-4.1V-9B-Thinking',
    ],
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    note: '国内直连，聚合多款开源视觉与推理模型；新用户有免费体验额度',
    free: true,
    supportsVision: true,
  },
  {
    id: 'openrouter',
    name: 'OpenRouter（多模型聚合）',
    baseUrl: 'https://openrouter.ai/api/v1',
    model: 'google/gemini-2.5-flash',
    models: [
      'google/gemini-2.5-flash',
      'openai/gpt-4o-mini',
      'qwen/qwen2.5-vl-72b-instruct',
    ],
    keyUrl: 'https://openrouter.ai/keys',
    note: '一个账号切换全球视觉/文本模型，支持 PKCE 一键授权或粘贴 Key',
    supportsVision: true,
  },
  {
    id: 'gemini',
    name: 'Google Gemini（需代理）',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    model: 'gemini-3.5-flash-lite',
    models: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash'],
    keyUrl: 'https://aistudio.google.com/apikey',
    note: '有免费额度、识别质量好，但国内需要能访问 Google',
    free: true,
    supportsVision: true,
    fallbacks: ['gemini-3.1-flash-lite'],
  },
  {
    id: 'openai',
    name: 'OpenAI（需代理）',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-6.1-terra',
    models: ['gpt-6.1-terra', 'gpt-6-luna'],
    keyUrl: 'https://platform.openai.com/api-keys',
    note: '视觉推理稳，但国内无法直连，需代理',
    supportsVision: true,
    supportsJsonMode: true,
  },
  {
    id: 'moonshot',
    name: '月之暗面 Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'kimi-k3',
    models: ['kimi-k3', 'kimi-k3.1-pro'],
    keyUrl: 'https://platform.kimi.com/',
    note: '支持图片输入，但单价高，适合做备用或教练追问',
    supportsVision: true,
  },
  {
    id: 'deepseek',
    name: 'DeepSeek（仅 AI 教练）',
    baseUrl: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyUrl: 'https://platform.deepseek.com/api_keys',
    note: '仅支持纯文本推理（不支持拍照识食），非常适合做 AI 教练主力',
    supportsVision: false,
  },
  {
    id: 'ollama',
    name: '本地 Ollama（免 Key）',
    baseUrl: 'http://127.0.0.1:11434/v1',
    model: 'qwen2.5vl:7b',
    models: ['qwen2.5vl:7b', 'llama3.2-vision', 'gemma3:12b'],
    keyUrl: '',
    note: '连接本机或局域网运行的 Ollama OpenAI 兼容端点，无需 API Key',
    free: true,
    supportsVision: true,
    keyOptional: true,
  },
  {
    id: 'custom',
    name: '自定义（OpenAI 兼容）',
    baseUrl: '',
    model: '',
    models: [],
    keyUrl: '',
    note: '任何兼容 /chat/completions 的服务：中转站、one-api、vLLM 等',
    supportsVision: true,
  },
]

export const getPreset = (id: string) => VISION_PRESETS.find((p) => p.id === id)

/* ───────────────────────── 多账号辅助 ───────────────────────── */

export function requiresApiKey(provider: string, baseUrl: string): boolean {
  const preset = getPreset(provider)
  if (preset?.keyOptional) return false
  return !/^https?:\/\/(localhost|127\.0\.0\.1|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(
    baseUrl.trim(),
  )
}

export function isAccountUsable(acc: AiAccount): boolean {
  if (!acc.enabled) return false
  if (!acc.baseUrl.trim() || !acc.model.trim()) return false
  if (requiresApiKey(acc.provider, acc.baseUrl) && !acc.apiKey.trim()) return false
  return true
}

export function accountToConfig(acc: AiAccount): AiConfig {
  return {
    provider: acc.provider,
    baseUrl: acc.baseUrl,
    model: acc.model,
    apiKey: acc.apiKey,
  }
}

export function getVisionAccounts(settings: AppSettings): AiAccount[] {
  return (settings.aiAccounts ?? []).filter((a) => a.supportsVision && isAccountUsable(a))
}

export function getCoachAccounts(settings: AppSettings): AiAccount[] {
  return (settings.aiAccounts ?? []).filter((a) => isAccountUsable(a))
}

export function getActiveVisionAccount(settings: AppSettings): AiAccount | null {
  const list = getVisionAccounts(settings)
  if (!list.length) return null
  return list.find((a) => a.id === settings.visionAccountId) ?? list[0]
}

export function getActiveCoachAccount(settings: AppSettings): AiAccount | null {
  const list = getCoachAccounts(settings)
  if (!list.length) return null
  return list.find((a) => a.id === settings.coachAccountId) ?? list[0]
}

export function createAccountId(): string {
  return `acc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

/* ───────────────────────── OpenRouter PKCE OAuth ───────────────────────── */

const OR_PKCE_STORAGE_KEY = 'repmosaic_or_pkce_verifier'

function base64UrlEncode(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let str = ''
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i])
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

/** 发起 OpenRouter PKCE 授权（仅浏览器 / PWA 环境） */
export async function startOpenRouterPkce(): Promise<void> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('当前环境不支持浏览器 PKCE 授权，请直接粘贴 API Key')
  }
  const randomBytes = new Uint8Array(32)
  window.crypto.getRandomValues(randomBytes)
  const verifier = base64UrlEncode(randomBytes.buffer)
  const digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))
  const challenge = base64UrlEncode(digest)
  localStorage.setItem(OR_PKCE_STORAGE_KEY, verifier)
  const callbackUrl = `${window.location.origin}${window.location.pathname}`
  const authUrl =
    `https://openrouter.ai/auth?callback_url=${encodeURIComponent(callbackUrl)}` +
    `&code_challenge=${encodeURIComponent(challenge)}&code_challenge_method=S256`
  window.location.assign(authUrl)
}

/** 检查地址栏是否有 OpenRouter PKCE 回调 code，若有则换取 API Key */
export async function consumeOpenRouterCallback(): Promise<string | null> {
  if (typeof window === 'undefined') return null
  const params = new URLSearchParams(window.location.search)
  const code = params.get('code')
  const verifier = localStorage.getItem(OR_PKCE_STORAGE_KEY)
  if (!code || !verifier) return null

  localStorage.removeItem(OR_PKCE_STORAGE_KEY)
  const cleanUrl = `${window.location.pathname}${window.location.hash}`
  window.history.replaceState({}, '', cleanUrl)

  const res = await requestJson<{ key?: string; error?: { message?: string }; message?: string }>(
    'POST',
    'https://openrouter.ai/api/v1/auth/keys',
    { 'Content-Type': 'application/json' },
    { code, code_verifier: verifier, code_challenge_method: 'S256' },
  )
  if (res.status < 200 || res.status >= 300 || !res.data?.key) {
    throw new Error(extractErrMessage(res.data, res.status))
  }
  return res.data.key
}

/* ───────────────────────── 图片压缩 ───────────────────────── */

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('图片读取失败，换一张试试'))
    img.src = src
  })
}

/** 把用户选的图片压到长边 ≤ maxDim，输出 JPEG dataURL（约 40~120KB） */
export async function compressImage(
  file: Blob,
  maxDim = 1024,
  quality = 0.82,
): Promise<string> {
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImageElement(url)
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
    const w = Math.max(1, Math.round(img.width * scale))
    const h = Math.max(1, Math.round(img.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法处理图片')
    ctx.drawImage(img, 0, 0, w, h)
    return canvas.toDataURL('image/jpeg', quality)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** 生成落库用的小缩略图（默认长边 ≤ 360px），显著降低 IndexedDB 体积 */
export async function compressThumbnail(
  source: Blob | string,
  maxDim = 360,
  quality = 0.72,
): Promise<string> {
  if (typeof source !== 'string') {
    return compressImage(source, maxDim, quality)
  }
  const img = await loadImageElement(source)
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return source
  ctx.drawImage(img, 0, 0, w, h)
  return canvas.toDataURL('image/jpeg', quality)
}

/* ───────────────────────── HTTP（原生环境绕过 CORS） ───────────────────────── */

const isNative = () => {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export interface HttpResult<T = unknown> {
  status: number
  data: T
}

function makeAbortError(): Error {
  const err = new Error('请求已取消')
  err.name = 'AbortError'
  return err
}

function tryParseResponse(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw
  try {
    return JSON.parse(raw)
  } catch {
    return raw
  }
}

async function requestJson<T = unknown>(
  method: 'GET' | 'POST',
  url: string,
  headers: Record<string, string>,
  body?: unknown,
  signal?: AbortSignal,
): Promise<HttpResult<T>> {
  if (signal?.aborted) throw makeAbortError()

  // 原生环境用 CapacitorHttp：不走 WebView 的 CORS 预检，国内几家 API 都能通
  if (isNative()) {
    const reqPromise = CapacitorHttp.request({
      method,
      url,
      headers,
      data: body,
      connectTimeout: 30000,
      readTimeout: 120000,
    }).then((res) => ({
      status: res.status,
      data: tryParseResponse(res.data) as T,
    }))

    if (!signal) return reqPromise
    return new Promise<HttpResult<T>>((resolve, reject) => {
      const onAbort = () => reject(makeAbortError())
      signal.addEventListener('abort', onAbort, { once: true })
      reqPromise.then(
        (v) => {
          signal.removeEventListener('abort', onAbort)
          resolve(v)
        },
        (e) => {
          signal.removeEventListener('abort', onAbort)
          reject(e)
        },
      )
    })
  }

  const res = await fetch(url, {
    method,
    headers,
    body: method === 'POST' && body !== undefined ? JSON.stringify(body) : undefined,
    signal,
  })
  const text = await res.text()
  return { status: res.status, data: tryParseResponse(text) as T }
}

function buildAuthHeaders(cfg: Pick<AiConfig, 'provider' | 'baseUrl' | 'apiKey'>, json = true): Record<string, string> {
  const headers: Record<string, string> = {}
  if (json) headers['Content-Type'] = 'application/json'
  if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`
  return headers
}

function extractErrMessage(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const obj = data as { error?: { message?: string }; message?: string }
    if (obj.error?.message) return obj.error.message
    if (obj.message) return obj.message
  }
  if (typeof data === 'string' && data.trim()) return data.trim().slice(0, 180)
  return `HTTP ${status}`
}

/* ───────────────────────── JSON 容错解析 ───────────────────────── */

const tryParse = <T,>(t: string): T | null => {
  try {
    return JSON.parse(t) as T
  } catch {
    return null
  }
}

function sanitizeJsonText(raw: string): string {
  return raw
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/([{,]\s*)'([^']+)'\s*:/g, '$1"$2":')
}

/** 从模型输出里抠出 JSON：围栏 → 直接解析 → 首尾花括号 → 修中文引号/尾逗号 → 抢救数组 */
export function extractJson<T = unknown>(text: string): T | null {
  if (!text) return null
  let s = text.trim()
  s = s.replace(/^\s*```[a-zA-Z]*\s*/, '').replace(/\s*```\s*$/, '').trim()

  let obj = tryParse<T>(s)
  if (obj) return (Array.isArray(obj) ? { items: obj } : obj) as T

  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a >= 0 && b > a) {
    obj = tryParse<T>(s.slice(a, b + 1))
    if (obj) return obj
  }

  obj = tryParse<T>(sanitizeJsonText(s))
  if (obj) return obj

  // 针对截取后的首尾花括号清洗
  if (a >= 0 && b > a) {
    obj = tryParse<T>(sanitizeJsonText(s.slice(a, b + 1)))
    if (obj) return obj
  }

  const m = s.match(/\[[\s\S]*\]/)
  if (m) {
    const arr = tryParse<unknown[]>(m[0]) ?? tryParse<unknown[]>(sanitizeJsonText(m[0]))
    if (arr) return { items: arr } as T
  }
  return null
}

/* ───────────────────────── 食物识别 ───────────────────────── */

export interface RecognizedItem {
  name: string
  grams: number
  kcal: number
  protein: number
  carbs: number
  fat: number
  confidence?: number
}

export interface RecognizeResult {
  items: RecognizedItem[]
  note?: string
  model: string
  raw: string
  latencyMs?: number
}

export interface MultiRecognizeResult extends RecognizeResult {
  accountId: string
  accountName: string
  usedFallback: boolean
}

export const FOOD_PROMPT = `你是营养师。先判断这张图是否包含可食用的食物；若不是食物，只返回 {"error":"not_food"}。

若是食物，识别画面中每一道菜/食物，估算可食部分重量（克），并按中国食物成分表给出营养值。要求：
1) 只输出一个 JSON 对象，不要 markdown 代码块、不要解释文字。
2) 数值一律为数字，不要带单位字符串。
3) grams 为可食部分估计重量；kcal/protein/carbs/fat 是该份食物的总量（不是每 100g）。
4) confidence 为 0~1 小数，表示对该项的把握。
5) total 为所有 items 的合计。
6) 无法识别时宁可给低 confidence，也不要编造菜名。
7) name 用具体的中国叫法（如"番茄炒蛋""米饭""无糖豆浆"），最多 8 项，同类合并。
8) 有参照物（碗、盘、手掌、筷子、易拉罐）请据此换算份量；包装食品优先按营养成分表。

输出结构（严格照此字段名）：
{"items":[{"name":"菜名（中文）","grams":0,"kcal":0,"protein":0,"carbs":0,"fat":0,"confidence":0.0}],
 "total":{"grams":0,"kcal":0,"protein":0,"carbs":0,"fat":0},
 "note":"可选：一句话说明估算依据（如烹饪方式、油脂量）"}`

interface RawItem {
  name?: unknown
  grams?: unknown
  weight?: unknown
  kcal?: unknown
  calories?: unknown
  protein?: unknown
  carbs?: unknown
  fat?: unknown
  confidence?: unknown
  [k: string]: unknown
}

function normalizeItems(list: RawItem[]): RecognizedItem[] {
  return list
    .map((it) => {
      const grams = clampNum(numOf(it.grams ?? it.weight ?? it['克数']), 0, 5000)
      return {
        name: String(it.name ?? it['菜名'] ?? '未知食物').trim().slice(0, 40) || '未知食物',
        grams: Math.round(grams),
        kcal: Math.round(clampNum(numOf(it.kcal ?? it.calories ?? it['热量']), 0, 5000)),
        protein: round1(clampNum(numOf(it.protein ?? it['蛋白质']), 0, 500)),
        carbs: round1(clampNum(numOf(it.carbs ?? it['碳水']), 0, 500)),
        fat: round1(clampNum(numOf(it.fat ?? it['脂肪']), 0, 500)),
        confidence: clampNum(numOf(it.confidence), 0, 1) || undefined,
      }
    })
    .filter((it) => it.name && it.grams > 0)
}

function isNonRetryableRecognizeError(err: Error): boolean {
  if (err.name === 'AbortError') return true
  return /照片里没看到食物|不是食物|401|403|unauthorized|invalid_api_key|鉴权|还没有填 API Key|设置不完整/i.test(
    err.message,
  )
}

/** 调视觉模型识别食物；429/5xx 时按预设的 fallback 模型自动降级 */
export async function recognizeFood(
  imageDataUrl: string,
  cfg: AiConfig,
  opts?: { prompt?: string; userHint?: string; signal?: AbortSignal },
): Promise<RecognizeResult> {
  if (requiresApiKey(cfg.provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
    throw new Error('还没有填 API Key：去「我的 → AI 账号」配一个（智谱免费）')
  }
  if (!cfg.baseUrl.trim() || !cfg.model.trim()) {
    throw new Error('AI 设置不完整：需要填 Base URL 和模型名')
  }

  const preset = getPreset(cfg.provider)
  const prompt = opts?.userHint?.trim()
    ? `${opts.prompt ?? FOOD_PROMPT}\n\n补充信息（用户填写）：${opts.userHint.trim()}`
    : (opts?.prompt ?? FOOD_PROMPT)

  const models = [cfg.model, ...(preset?.fallbacks ?? []).filter((m) => m !== cfg.model)]
  let lastErr: Error | null = null
  const t0 = Date.now()

  for (const model of models) {
    if (opts?.signal?.aborted) throw makeAbortError()
    try {
      const body: Record<string, unknown> = {
        model,
        temperature: 0.15,
        max_tokens: 1000,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          },
        ],
      }
      if (preset?.supportsJsonMode) body.response_format = { type: 'json_object' }

      const res = await requestJson<{
        choices?: { message?: { content?: string } }[]
        error?: { message?: string; code?: string }
        message?: string
      }>(
        'POST',
        `${cfg.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`,
        buildAuthHeaders(cfg),
        body,
        opts?.signal,
      )

      // 可重试错误 → 换下个模型
      if (res.status === 429 || res.status >= 500) {
        const msg = extractErrMessage(res.data, res.status)
        const suffix = msg === `HTTP ${res.status}` ? '' : `：${msg}`
        lastErr = new Error(
          res.status === 429
            ? `限流或额度不足（HTTP 429）${suffix}`
            : `服务异常（HTTP ${res.status}）${suffix}`,
        )
        continue
      }
      if (res.status < 200 || res.status >= 300) {
        const msg = extractErrMessage(res.data, res.status)
        throw new Error(`识别失败（HTTP ${res.status}）：${msg}`)
      }

      const raw = res.data?.choices?.[0]?.message?.content ?? ''
      if (!raw) {
        lastErr = new Error('模型没有返回内容')
        continue
      }

      const parsed = extractJson<{
        items?: RawItem[]
        foods?: RawItem[]
        error?: string
        note?: string
      }>(raw)

      if (parsed && !Array.isArray(parsed) && parsed.error === 'not_food') {
        throw new Error('照片里没看到食物，换个角度再拍一张')
      }
      const list = Array.isArray(parsed) ? parsed : (parsed?.items ?? parsed?.foods ?? [])
      const items = normalizeItems(Array.isArray(list) ? list : [])
      if (!items.length) {
        lastErr = new Error('没能识别出具体食物')
        continue
      }
      return {
        items,
        note: parsed?.note?.slice(0, 120),
        model,
        raw,
        latencyMs: Date.now() - t0,
      }
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
      if (isNonRetryableRecognizeError(lastErr)) throw lastErr
      // 对明确业务错误（如 400/404），不要继续在同账号降级了
      if (/HTTP 4\d\d/.test(lastErr.message) && !/HTTP 429/.test(lastErr.message)) throw lastErr
    }
  }

  throw lastErr ?? new Error('识别失败，请重试')
}

/**
 * 多账号拍照识食：优先使用主账号（含其同供应商模型降级链），
 * 若遇到限流(429)/服务端异常(5xx)/网络超时等错误且允许自动切号，则顺次尝试备用启用视觉账号。
 */
export async function recognizeFoodWithAccounts(
  imageDataUrl: string,
  primary: AiAccount,
  fallbacks: AiAccount[],
  opts?: {
    userHint?: string
    autoFallback?: boolean
    signal?: AbortSignal
    attemptTimeoutMs?: number
  },
): Promise<MultiRecognizeResult> {
  const queue =
    opts?.autoFallback === false
      ? [primary]
      : [
          primary,
          ...fallbacks.filter(
            (a) => a.id !== primary.id && a.supportsVision && isAccountUsable(a),
          ),
        ]

  const perAttemptMs =
    opts?.attemptTimeoutMs !== undefined ? opts.attemptTimeoutMs : queue.length > 1 ? 35_000 : 0
  let lastErr: Error | null = null

  for (let i = 0; i < queue.length; i++) {
    const acc = queue[i]
    if (opts?.signal?.aborted) throw makeAbortError()

    let attemptTimedOut = false
    const attemptController = perAttemptMs > 0 ? new AbortController() : null
    const onParentAbort = () => attemptController?.abort()
    let timer: ReturnType<typeof globalThis.setTimeout> | undefined

    if (attemptController) {
      opts?.signal?.addEventListener('abort', onParentAbort, { once: true })
      timer = globalThis.setTimeout(() => {
        attemptTimedOut = true
        attemptController.abort()
      }, perAttemptMs)
    }

    try {
      const res = await recognizeFood(imageDataUrl, accountToConfig(acc), {
        userHint: opts?.userHint,
        signal: attemptController ? attemptController.signal : opts?.signal,
      })
      return {
        ...res,
        accountId: acc.id,
        accountName: acc.name,
        usedFallback: i > 0,
      }
    } catch (e) {
      if (opts?.signal?.aborted) throw makeAbortError()
      if (attemptTimedOut) {
        lastErr = new Error('AI 响应超时')
        continue
      }
      lastErr = e instanceof Error ? e : new Error(String(e))
      if (isNonRetryableRecognizeError(lastErr)) throw lastErr
    } finally {
      if (timer !== undefined) globalThis.clearTimeout(timer)
      if (attemptController) opts?.signal?.removeEventListener('abort', onParentAbort)
    }
  }

  throw lastErr ?? new Error('识别失败，请重试')
}

/* ───────────────────────── 模型列表与连通性测试 ───────────────────────── */

/** 拉取当前账号的可用模型 ID 列表 */
export async function fetchAccountModels(
  cfg: Pick<AiConfig, 'provider' | 'baseUrl' | 'apiKey'>,
  signal?: AbortSignal,
): Promise<string[]> {
  if (!cfg.baseUrl.trim()) throw new Error('请先填写 Base URL')
  if (requiresApiKey(cfg.provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
    throw new Error('请先填写 API Key')
  }
  const url = `${cfg.baseUrl.trim().replace(/\/+$/, '')}/models`
  const res = await requestJson<{
    data?: Array<{ id?: string }>
    models?: Array<{ id?: string; name?: string }>
    error?: { message?: string }
    message?: string
  }>('GET', url, buildAuthHeaders(cfg, false), undefined, signal)

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`拉取模型失败（HTTP ${res.status}）：${extractErrMessage(res.data, res.status)}`)
  }
  const rawList = Array.isArray(res.data?.data)
    ? res.data.data.map((m) => m?.id)
    : Array.isArray(res.data?.models)
      ? res.data.models.map((m) => m?.id ?? m?.name)
      : Array.isArray(res.data)
        ? (res.data as Array<{ id?: string }>).map((m) => m?.id)
        : []
  const models = Array.from(
    new Set(rawList.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)),
  )
  if (!models.length) throw new Error('接口没有返回可用模型列表，可手动输入模型名')
  return models
}

/** 连通性测试：发一句纯文本，看 Key / baseUrl / model 是否可用并测算延迟 */
export async function testAiConfig(
  cfg: AiConfig,
  signal?: AbortSignal,
): Promise<{ ok: boolean; message: string; latencyMs?: number }> {
  const t0 = Date.now()
  try {
    if (requiresApiKey(cfg.provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
      return { ok: false, message: '没有填 API Key' }
    }
    if (!cfg.baseUrl.trim() || !cfg.model.trim()) {
      return { ok: false, message: 'Base URL 或模型名为空' }
    }
    const res = await requestJson<{
      choices?: { message?: { content?: string } }[]
      error?: { message?: string }
      message?: string
    }>(
      'POST',
      `${cfg.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`,
      buildAuthHeaders(cfg),
      {
        model: cfg.model,
        max_tokens: 20,
        messages: [{ role: 'user', content: '回复两个字：正常' }],
      },
      signal,
    )
    const latencyMs = Date.now() - t0
    if (res.status >= 200 && res.status < 300 && res.data?.choices?.length) {
      const reply = res.data.choices[0]?.message?.content?.trim() || 'OK'
      return {
        ok: true,
        latencyMs,
        message: `${cfg.model} 响应正常（${latencyMs}ms）：${reply}`,
      }
    }
    const err = extractErrMessage(res.data, res.status)
    if (res.status === 401 || res.status === 403) {
      return { ok: false, latencyMs, message: `API Key 无效或无权限（HTTP ${res.status}）：${err}` }
    }
    if (res.status === 404) {
      return { ok: false, latencyMs, message: `接口地址或模型名不存在（HTTP 404）：${err}` }
    }
    if (res.status === 429) {
      return { ok: false, latencyMs, message: `触发限流或额度不足（HTTP 429）：${err}` }
    }
    return { ok: false, latencyMs, message: `${err}（HTTP ${res.status}）` }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    if (/Failed to fetch|NetworkError/i.test(msg)) {
      return {
        ok: false,
        message: '连接被拦截或网络不可达（网页端可能受 CORS 限制，打包 Android APK 后可直连）',
      }
    }
    return { ok: false, message: msg }
  }
}

/* ───────────────────────── 文本建议（AI 教练追问） ───────────────────────── */

export async function askCoach(
  cfg: AiConfig,
  question: string,
  context: string,
  opts?: { signal?: AbortSignal },
): Promise<string> {
  if (requiresApiKey(cfg.provider, cfg.baseUrl) && !cfg.apiKey.trim()) {
    throw new Error('没有配置 API Key')
  }
  const res = await requestJson<{
    choices?: { message?: { content?: string } }[]
    error?: { message?: string }
    message?: string
  }>(
    'POST',
    `${cfg.baseUrl.trim().replace(/\/+$/, '')}/chat/completions`,
    buildAuthHeaders(cfg),
    {
      model: cfg.model,
      temperature: 0.6,
      max_tokens: 900,
      messages: [
        {
          role: 'system',
          content:
            '你是一名务实的私人健身教练兼营养师。用简体中文回答，口语化、具体、可执行。不要长篇大论和免责声明，只给 3~5 条要点，每条不超过 40 字。',
        },
        { role: 'user', content: `我的数据：\n${context}\n\n问题：${question}` },
      ],
    },
    opts?.signal,
  )
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`HTTP ${res.status}：${extractErrMessage(res.data, res.status)}`)
  }
  return res.data?.choices?.[0]?.message?.content ?? ''
}

/* ───────────────────────── 小工具 ───────────────────────── */

function numOf(v: unknown): number {
  if (typeof v === 'number') return v
  const n = parseFloat(String(v ?? '').replace(/[^\d.\-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function clampNum(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function round1(n: number): number {
  return Math.round(n * 10) / 10
}

/** 把识别结果换算成每 100g（用户改份量时联动） */
export function per100g(it: RecognizedItem) {
  const k = it.grams > 0 ? 100 / it.grams : 1
  return {
    kcal: it.kcal * k,
    protein: it.protein * k,
    carbs: it.carbs * k,
    fat: it.fat * k,
  }
}

/** 按每 100g 系数 + 新克数重算 */
export function scaleItem(it: RecognizedItem, newGrams: number, per100?: ReturnType<typeof per100g>) {
  const p = per100 ?? per100g(it)
  const f = newGrams / 100
  return {
    ...it,
    grams: Math.round(newGrams),
    kcal: Math.round(p.kcal * f),
    protein: round1(p.protein * f),
    carbs: round1(p.carbs * f),
    fat: round1(p.fat * f),
  }
}
