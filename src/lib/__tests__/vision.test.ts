import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractJson,
  getActiveCoachAccount,
  getActiveVisionAccount,
  recognizeFoodWithAccounts,
} from '../vision'
import { normalizeSettings } from '../db'
import type { AiAccount } from '../types'

describe('extractJson resilience', () => {
  it('parses fenced markdown, extra prose, Chinese quotes, trailing commas, and bare arrays', () => {
    expect(
      extractJson<{ items: { name: string }[] }>('```json\n{"items":[{"name":"鸡胸肉"}]}\n```'),
    ).toEqual({ items: [{ name: '鸡胸肉' }] })

    expect(
      extractJson<{ items: { name: string }[] }>(
        '识别结果如下：\n{“items”:[{‘name’:“米饭”,}],}\n祝用餐愉快',
      ),
    ).toEqual({ items: [{ name: '米饭' }] })

    expect(extractJson<{ items: { name: string }[] }>('[{"name":"鸡蛋"}]')).toEqual({
      items: [{ name: '鸡蛋' }],
    })

    expect(extractJson('完全不是JSON内容')).toBeNull()
  })
})

describe('normalizeSettings migration & sync', () => {
  it('migrates legacy v0.1.0 single aiKey into first AiAccount and syncs settings.ai', () => {
    const migrated = normalizeSettings({
      ai: {
        provider: 'dashscope',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        model: 'qwen3.8-omni-flash',
        apiKey: 'sk-legacy-123',
      },
      theme: 'dark',
      firstRun: false,
    })

    expect(migrated.aiAccounts).toHaveLength(1)
    expect(migrated.aiAccounts?.[0].apiKey).toBe('sk-legacy-123')
    expect(migrated.visionAccountId).toBe(migrated.aiAccounts?.[0].id)
    expect(migrated.coachAccountId).toBe(migrated.aiAccounts?.[0].id)
    expect(migrated.ai.model).toBe('qwen3.8-omni-flash')
  })

  it('does not resurrect deleted accounts when aiAccounts is explicitly empty', () => {
    const cleared = normalizeSettings({
      ai: {
        provider: 'zhipu',
        baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
        model: 'glm-4.6v-flash',
        apiKey: 'old-key',
      },
      aiAccounts: [],
    })
    expect(cleared.aiAccounts).toHaveLength(0)
    expect(cleared.ai.apiKey).toBe('')
  })

  it('promotes the next usable account when the active default account is disabled', () => {
    const normalized = normalizeSettings({
      aiAccounts: [
        {
          id: 'v1',
          name: '智谱主号',
          provider: 'zhipu',
          baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
          apiKey: 'k1',
          model: 'glm-4.6v-flash',
          enabled: false,
          supportsVision: true,
        },
        {
          id: 'v2',
          name: '百炼备用',
          provider: 'dashscope',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          apiKey: 'k2',
          model: 'qwen3.8-omni-flash',
          enabled: true,
          supportsVision: true,
        },
      ],
      visionAccountId: 'v1',
      coachAccountId: 'v1',
    })

    expect(normalized.visionAccountId).toBe('v2')
    expect(normalized.coachAccountId).toBe('v2')
    expect(normalized.ai.baseUrl).toBe('https://dashscope.aliyuncs.com/compatible-mode/v1')
    expect(normalized.ai.apiKey).toBe('k2')
    expect(normalized.ai.model).toBe('qwen3.8-omni-flash')
  })

  it('preserves selected visionAccountId when all accounts lack API keys after sanitized import', () => {
    const imported = normalizeSettings({
      aiAccounts: [
        {
          id: 'a1',
          name: '账号一',
          provider: 'zhipu',
          baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
          apiKey: '',
          model: 'glm-4.6v-flash',
          enabled: true,
          supportsVision: true,
        },
        {
          id: 'a2',
          name: '账号二',
          provider: 'dashscope',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          apiKey: '',
          model: 'qwen3.8-omni-flash',
          enabled: true,
          supportsVision: true,
        },
      ],
      visionAccountId: 'a2',
    })

    expect(imported.visionAccountId).toBe('a2')
  })

  it('fills preset defaults for partial legacy v0.1.0 ai config and migrates keyless localhost config', () => {
    const partialLegacy = normalizeSettings({
      ai: {
        provider: 'zhipu',
        baseUrl: '',
        model: '',
        apiKey: 'sk-zhipu-only',
      },
    })

    expect(partialLegacy.aiAccounts).toHaveLength(1)
    expect(partialLegacy.aiAccounts?.[0].baseUrl).toBe('https://open.bigmodel.cn/api/paas/v4')
    expect(partialLegacy.aiAccounts?.[0].model).toBe('glm-4.6v-flash')

    const localLegacy = normalizeSettings({
      ai: {
        provider: 'ollama',
        baseUrl: 'http://127.0.0.1:11434/v1',
        model: 'qwen2.5vl:7b',
        apiKey: '',
      },
    })

    expect(localLegacy.aiAccounts).toHaveLength(1)
    expect(localLegacy.aiAccounts?.[0].provider).toBe('ollama')
    expect(localLegacy.visionAccountId).toBe(localLegacy.aiAccounts?.[0].id)
  })
})

describe('active vision & coach account resolution', () => {
  it('respects explicit selection and skips disabled or text-only accounts', () => {
    const settings = normalizeSettings({
      aiAccounts: [
        {
          id: 'ds',
          name: 'DeepSeek',
          provider: 'deepseek',
          baseUrl: 'https://api.deepseek.com/v1',
          apiKey: 'k-ds',
          model: 'deepseek-chat',
          enabled: true,
          supportsVision: false,
        },
        {
          id: 'zhipu-off',
          name: '停用视觉',
          provider: 'zhipu',
          baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
          apiKey: 'k-off',
          model: 'glm-4.6v-flash',
          enabled: false,
          supportsVision: true,
        },
        {
          id: 'dash',
          name: '百炼视觉',
          provider: 'dashscope',
          baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
          apiKey: 'k-dash',
          model: 'qwen3.8-omni-flash',
          enabled: true,
          supportsVision: true,
        },
      ],
      visionAccountId: 'ds',
      coachAccountId: 'ds',
    })

    expect(getActiveVisionAccount(settings)?.id).toBe('dash')
    expect(getActiveCoachAccount(settings)?.id).toBe('ds')
  })
})

describe('recognizeFoodWithAccounts failover', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const acc1: AiAccount = {
    id: 'acc-1',
    name: '一号视觉',
    provider: 'custom',
    baseUrl: 'https://api-one.example.com/v1',
    apiKey: 'k1',
    model: 'm1',
    enabled: true,
    supportsVision: true,
  }
  const acc2: AiAccount = {
    id: 'acc-2',
    name: '二号备用',
    provider: 'custom',
    baseUrl: 'https://api-two.example.com/v1',
    apiKey: 'k2',
    model: 'm2',
    enabled: true,
    supportsVision: true,
  }

  it('automatically fails over to second vision account when first returns 429', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('api-one.example.com')) {
        return new Response(JSON.stringify({ error: { message: 'rate limit' } }), { status: 429 })
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [{ name: '番茄炒蛋', grams: 220, kcal: 280, protein: 14, carbs: 10, fat: 20 }],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = await recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
      autoFallback: true,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.accountId).toBe('acc-2')
    expect(res.usedFallback).toBe(true)
    expect(res.items[0].name).toBe('番茄炒蛋')
  })

  it('does NOT failover when primary account rejects with 401 unauthorized', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: 'invalid token' } }), { status: 401 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
        autoFallback: true,
      }),
    ).rejects.toThrow(/401/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('does NOT call second account when autoFallback is false', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: 'rate limit' } }), { status: 429 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
        autoFallback: false,
      }),
    ).rejects.toThrow(/rate limit/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('aborts immediately when AbortSignal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails over on 5xx and skips disabled, text-only, and missing-key fallback accounts', async () => {
    const disabledAcc: AiAccount = { ...acc2, id: 'acc-off', enabled: false }
    const textOnlyAcc: AiAccount = { ...acc2, id: 'acc-text', supportsVision: false }
    const missingKeyAcc: AiAccount = { ...acc2, id: 'acc-nokey', apiKey: '' }

    const fetchMock = vi.fn(async (url: string) => {
      if (url.includes('api-one.example.com')) {
        return new Response(JSON.stringify({ error: { message: 'upstream busy' } }), { status: 503 })
      }
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  items: [{ name: '牛肉面', grams: 350, kcal: 460, protein: 22, carbs: 58, fat: 14 }],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = await recognizeFoodWithAccounts(
      'data:image/jpeg;base64,abc',
      acc1,
      [acc1, disabledAcc, textOnlyAcc, missingKeyAcc, acc2],
      { autoFallback: true },
    )

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.accountId).toBe('acc-2')
    expect(res.usedFallback).toBe(true)
    expect(res.items[0].name).toBe('牛肉面')
  })

  it('fails over to second account when first attempt exceeds attemptTimeoutMs', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('api-one.example.com')) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener(
            'abort',
            () => reject(Object.assign(new Error('Aborted'), { name: 'AbortError' })),
            { once: true },
          )
        })
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    items: [{ name: '清蒸鲈鱼', grams: 200, kcal: 210, protein: 36, carbs: 1, fat: 6 }],
                  }),
                },
              },
            ],
          }),
          { status: 200 },
        ),
      )
    })
    vi.stubGlobal('fetch', fetchMock)

    const res = await recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
      autoFallback: true,
      attemptTimeoutMs: 25,
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(res.accountId).toBe('acc-2')
    expect(res.usedFallback).toBe(true)
    expect(res.items[0].name).toBe('清蒸鲈鱼')
  })

  it('preserves HTTP 429 in error message when upstream returns localized rate-limit text', async () => {
    const fetchMock = vi.fn(async () => {
      return new Response(JSON.stringify({ error: { message: '并发超限' } }), { status: 429 })
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      recognizeFoodWithAccounts('data:image/jpeg;base64,abc', acc1, [acc1, acc2], {
        autoFallback: false,
      }),
    ).rejects.toThrow(/HTTP 429.*并发超限/)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
