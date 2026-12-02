import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { AiConfig } from './types'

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
    fallbacks: ['qwen3.7-plus'],
  },
  {
    id: 'doubao',
    name: '火山方舟 · 豆包 Seed',
    baseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    model: 'doubao-seed-2.0-mini',
    models: ['doubao-seed-2.0-mini', 'doubao-seed-2.1-lite', 'doubao-seed-2.0-lite'],
    keyUrl: 'https://console.volcengine.com/ark',
    note: '最便宜的国产档（0.2 元/百万输入）；需先在方舟控制台开通模型',
    fallbacks: ['doubao-seed-2.1-lite'],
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
    fallbacks: ['gemini-3.1-flash-lite'],
  },
  {
    id: 'openai',
    name: 'OpenAI（需代理）',
    baseUrl: 'https://api.openai.com/v1',
    model: 'gpt-6.1-terra',
    models: ['gpt-6.1-terra', 'gpt-6-luna'],
    keyUrl: 'https://platform.openai.com/api-keys',
    note: '视觉推理稳，但国内无法直连，仅作对照',
  },
  {
    id: 'moonshot',
    name: '月之暗面 Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    model: 'kimi-k3',
    models: ['kimi-k3', 'kimi-k3.1-pro'],
    keyUrl: 'https://platform.kimi.com/',
    note: '支持图片输入，但单价高，不适合高频拍照识别',
  },
  {
    id: 'custom',
    name: '自定义（OpenAI 兼容）',
    baseUrl: '',
    model: '',
    models: [],
    keyUrl: '',
    note: '任何兼容 /chat/completions 且支持图片的服务：中转站、本地 Ollama、one-api 等',
  },
]

export const getPreset = (id: string) => VISION_PRESETS.find((p) => p.id === id)

/* ───────────────────────── 图片压缩 ───────────────────────── */

/** 把用户选的图片压到长边 ≤ maxDim，输出 JPEG dataURL（约 40~120KB） */
export function compressImage(file: Blob, maxDim = 1024, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) return reject(new Error('无法处理图片'))
      ctx.drawImage(img, 0, 0, w, h)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('图片读取失败，换一张试试'))
    }
    img.src = url
  })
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

async function postJson<T = unknown>(
  url: string,
  headers: Record<string, string>,
  body: unknown,
): Promise<HttpResult<T>> {
  // 原生环境用 CapacitorHttp：不走 WebView 的 CORS 预检，国内几家 API 都能通
  if (isNative()) {
    const res = await CapacitorHttp.post({
      url,
      headers,
      data: body,
      connectTimeout: 30000,
      readTimeout: 120000,
    })
    let data = res.data
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data)
      } catch {
        /* 保留原始字符串 */
      }
    }
    return { status: res.status, data: data as T }
  }
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  })
  const text = await res.text()
  let data: unknown = text
  try {
    data = JSON.parse(text)
  } catch {
    /* 保留原始字符串 */
  }
  return { status: res.status, data: data as T }
}

/* ───────────────────────── JSON 容错解析 ───────────────────────── */

const tryParse = <T,>(t: string): T | null => {
  try {
    return JSON.parse(t) as T
  } catch {
    return null
  }
}

/** 从模型输出里抠出 JSON：围栏 → 直接解析 → 首尾花括号 → 修中文引号/尾逗号 → 抢救数组 */
export function extractJson<T = unknown>(text: string): T | null {
  if (!text) return null
  let s = text.trim()
  s = s.replace(/^\s*```[a-zA-Z]*\s*/, '').replace(/\s*```\s*$/, '').trim()

  let obj = tryParse<T>(s)
  if (obj) return obj

  const a = s.indexOf('{')
  const b = s.lastIndexOf('}')
  if (a >= 0 && b > a) {
    obj = tryParse<T>(s.slice(a, b + 1))
    if (obj) return obj
  }

  const cleaned = s
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/,\s*([}\]])/g, '$1')
    .replace(/([{,]\s*)'([^']+)'\s*:/g, '$1"$2":')
  obj = tryParse<T>(cleaned)
  if (obj) return obj

  const m = s.match(/\[[\s\S]*\]/)
  if (m) {
    const arr = tryParse<unknown[]>(m[0])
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

/** 调视觉模型识别食物；429/5xx 时按预设的 fallback 模型自动降级 */
export async function recognizeFood(
  imageDataUrl: string,
  cfg: AiConfig,
  opts?: { prompt?: string; userHint?: string },
): Promise<RecognizeResult> {
  if (!cfg.apiKey) throw new Error('还没有填 API Key：去「我的 → AI 识别设置」配一个（智谱免费）')
  if (!cfg.baseUrl || !cfg.model) throw new Error('AI 设置不完整：需要填 Base URL 和模型名')

  const preset = getPreset(cfg.provider)
  const prompt = opts?.userHint
    ? `${opts.prompt ?? FOOD_PROMPT}\n\n补充信息（用户填写）：${opts.userHint}`
    : (opts?.prompt ?? FOOD_PROMPT)

  const models = [cfg.model, ...(preset?.fallbacks ?? []).filter((m) => m !== cfg.model)]
  let lastErr: Error | null = null

  for (const model of models) {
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

      const res = await postJson<{
        choices?: { message?: { content?: string } }[]
        error?: { message?: string; code?: string }
        message?: string
      }>(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      }, body)

      // 可重试错误 → 换下个模型
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(res.data?.error?.message || `限流或服务异常（HTTP ${res.status}）`)
        continue
      }
      if (res.status < 200 || res.status >= 300) {
        const msg =
          res.data?.error?.message ||
          (typeof (res.data as unknown) === 'string' ? String(res.data).slice(0, 160) : '') ||
          res.data?.message ||
          `HTTP ${res.status}`
        throw new Error(`识别失败：${msg}`)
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

      if (parsed?.error === 'not_food') throw new Error('照片里没看到食物，换个角度再拍一张')
      const list = parsed?.items ?? parsed?.foods ?? []
      const items = normalizeItems(Array.isArray(list) ? list : [])
      if (!items.length) {
        lastErr = new Error('没能识别出具体食物')
        continue
      }
      return { items, note: parsed?.note?.slice(0, 120), model, raw }
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e))
      // 非限流类业务错误（如 401 Key 错）直接抛出，不浪费时间重试
      if (!/限流|HTTP 5|网络|timeout|Failed to fetch/i.test(lastErr.message)) throw lastErr
    }
  }

  throw lastErr ?? new Error('识别失败，请重试')
}

/** 连通性测试：发一句纯文本，看 Key / baseUrl / model 是否可用 */
export async function testAiConfig(cfg: AiConfig): Promise<{ ok: boolean; message: string }> {
  try {
    if (!cfg.apiKey) return { ok: false, message: '没有填 API Key' }
    if (!cfg.baseUrl || !cfg.model) return { ok: false, message: 'Base URL 或模型名为空' }
    const res = await postJson<{
      choices?: { message?: { content?: string } }[]
      error?: { message?: string }
      message?: string
    }>(
      `${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`,
      { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.apiKey}` },
      {
        model: cfg.model,
        max_tokens: 20,
        messages: [{ role: 'user', content: '回复两个字：正常' }],
      },
    )
    if (res.status >= 200 && res.status < 300 && res.data?.choices?.length) {
      return { ok: true, message: `连接正常（${cfg.model}）：${res.data.choices[0]?.message?.content ?? 'OK'}` }
    }
    const err =
      res.data?.error?.message ||
      (typeof (res.data as unknown) === 'string' ? String(res.data).slice(0, 200) : '') ||
      res.data?.message ||
      `HTTP ${res.status}`
    return { ok: false, message: err }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}

/* ───────────────────────── 文本建议（AI 教练追问） ───────────────────────── */

export async function askCoach(
  cfg: AiConfig,
  question: string,
  context: string,
): Promise<string> {
  if (!cfg.apiKey) throw new Error('没有配置 API Key')
  const res = await postJson<{
    choices?: { message?: { content?: string } }[]
    error?: { message?: string }
    message?: string
  }>(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey}`,
  }, {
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
  })
  if (res.status < 200 || res.status >= 300) {
    throw new Error(res.data?.error?.message || `HTTP ${res.status}`)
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
