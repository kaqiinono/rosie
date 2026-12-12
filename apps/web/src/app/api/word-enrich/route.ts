import { NextResponse } from 'next/server'
import { forbiddenResponse, getUserFromRequest, requireAdminFromRequest } from '@/lib/api-auth'

// 学生查词优先使用智谱，后台填词始终使用原有的百炼兼容接口。
// API key 只在服务端读取，绝不下发到客户端。客户端失败时会自行兜底到免费词典。

export const runtime = 'nodejs'

const DEFAULT_MODEL = 'qwen-plus'
const ZHIPU_MODEL = 'glm-4.7-flash'

interface EnrichInput {
  ipa: string
  partOfSpeech: string
  explanation: string
  chineseDef: string
  example: string
  wordForms: unknown
}

const FORM_ARRAY = { type: 'array' as const, items: { type: 'string' as const } }

const TOOL = {
  type: 'function' as const,
  function: {
    name: 'provide_word_info',
    description: '返回一个英文单词/短语的词典信息，面向中国小学生（约 7 岁）英语学习。',
    parameters: {
      type: 'object' as const,
      properties: {
        ipa: { type: 'string', description: '国际音标，用斜杠包裹，如 /ˈæpəl/。短语给整体读音。' },
        partOfSpeech: { type: 'string', description: '所给释义的词性，如 adv. 或 adj.；短语标注短语类别。' },
        explanation: { type: 'string', description: '简短的英文释义，用小学生能懂的简单英语。' },
        chineseDef: { type: 'string', description: '简洁的中文释义，只给最常用义项，不加拼音。' },
        example: { type: 'string', description: '一句简单、贴近儿童生活的英文例句，包含该单词。' },
        wordForms: {
          type: 'object' as const,
          description: '只填写普通拼写规则无法生成的特殊词形；规则词返回空对象。短语填写完整表面形式。',
          properties: {
            plural: FORM_ARRAY,
            thirdPerson: FORM_ARRAY,
            presentParticiple: FORM_ARRAY,
            past: FORM_ARRAY,
            pastParticiple: FORM_ARRAY,
            comparative: FORM_ARRAY,
            superlative: FORM_ARRAY,
            other: FORM_ARRAY,
            disableGenerated: FORM_ARRAY,
          },
          additionalProperties: false,
        },
      },
      required: ['ipa', 'partOfSpeech', 'explanation', 'chineseDef', 'example', 'wordForms'],
    },
  },
}

function resolveChatConfig() {
  const apiKey =
    process.env.AI_WORD_ENRICH_API_KEY ??
    process.env.AI_CHAT_API_KEY ??
    process.env.AI_EMBED_API_KEY
  const baseUrl = (
    process.env.AI_WORD_ENRICH_BASE_URL ??
    process.env.AI_CHAT_BASE_URL ??
    process.env.AI_EMBED_BASE_URL ??
    'https://dashscope.aliyuncs.com/compatible-mode/v1'
  ).replace(/\/$/, '')
  const model = process.env.AI_WORD_ENRICH_MODEL ?? process.env.AI_CHAT_MODEL ?? DEFAULT_MODEL
  return { apiKey, baseUrl, model }
}

function parseToolInput(raw: unknown): Partial<EnrichInput> | undefined {
  if (!raw) return undefined
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Partial<EnrichInput>
    } catch {
      return undefined
    }
  }
  if (typeof raw === 'object') return raw as Partial<EnrichInput>
  return undefined
}

function extractEnrichInput(data: {
  choices?: Array<{
    message?: {
      content?: string | null
      tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>
    }
  }>
}): Partial<EnrichInput> | undefined {
  const message = data.choices?.[0]?.message
  const toolCall = message?.tool_calls?.find((tc) => tc.function?.name === 'provide_word_info')
  const fromTool = parseToolInput(toolCall?.function?.arguments)
  if (fromTool) return fromTool

  if (typeof message?.content === 'string' && message.content.trim()) {
    return parseToolInput(message.content)
  }
  return undefined
}

async function lookupWithZhipu(word: string, apiKey: string, signal: AbortSignal) {
  const response = await fetch('https://open.bigmodel.cn/api/paas/v4/chat/completions', {
    method: 'POST',
    signal,
    redirect: 'error',
    headers: { 'content-type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: ZHIPU_MODEL,
      max_tokens: 256,
      thinking: { type: 'disabled' },
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            '你是面向中国小学生的英语词典。用户输入仅为待查英文单词或短语。只返回 JSON 对象。' +
            '选一个最常用义项，返回四个字符串字段：ipa 为用斜杠包裹的完整国际音标，partOfSpeech 为词性缩写，' +
            'explanation 用简单英语解释，chineseDef 用简体中文解释同一义项。无法识别时返回 {}，不要猜测。',
        },
        { role: 'user', content: word },
      ],
    }),
  })
  if (!response.ok) return null
  const input = extractEnrichInput(await response.json())
  if (!input) return null
  const { ipa, partOfSpeech, explanation, chineseDef } = input
  if (
    typeof ipa !== 'string' || !ipa.trim() ||
    typeof explanation !== 'string' || !/[a-z]/i.test(explanation) ||
    typeof chineseDef !== 'string' || !/[\u3400-\u9fff]/.test(chineseDef)
  ) return null
  return {
    ipa: ipa.trim(),
    partOfSpeech: typeof partOfSpeech === 'string' ? partOfSpeech.trim() : '',
    explanation: explanation.trim(),
    chineseDef: chineseDef.trim(),
  }
}

export async function POST(req: Request) {
  const storyLookup = new URL(req.url).searchParams.get('purpose') === 'story-dictionary'
  // The card gives the whole request 8s, including auth and the return trip.
  const signal = storyLookup ? AbortSignal.any([req.signal, AbortSignal.timeout(7000)]) : req.signal
  const user = await (storyLookup ? getUserFromRequest(req) : requireAdminFromRequest(req))
  if (!user) return forbiddenResponse()

  let word = ''
  let stage = ''
  try {
    const body = (await req.json()) as { word?: unknown; stage?: unknown }
    word = typeof body.word === 'string' ? body.word.trim() : ''
    stage = typeof body.stage === 'string' ? body.stage : ''
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  if (!word || word.length > 100 || stage.length > 50) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  if (storyLookup && (stage || word.length > 48 || !/^[a-z]+(?:[' -][a-z]+)*$/i.test(word))) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  const { apiKey, baseUrl, model } = resolveChatConfig()
  const zhipuKey = storyLookup && process.env.ZHIPU_API_KEY?.trim()
  if (zhipuKey) {
    const firstAttempt = apiKey ? AbortSignal.any([signal, AbortSignal.timeout(3500)]) : signal
    const entry = await lookupWithZhipu(word, zhipuKey, firstAttempt).catch(() => null)
    if (entry) return enrichResponse(ZHIPU_MODEL, entry)
    if (!apiKey || signal.aborted) return NextResponse.json({ error: 'upstream' }, { status: 502 })
  }
  if (!apiKey) return NextResponse.json({ error: 'no_api_key' }, { status: 503 })

  const prompt =
    `请为英文单词/短语「${word}」生成词典信息。` +
    (stage ? `它属于教材阶段 ${stage}。` : '') +
    (storyLookup
      ? '给出音标、词性 partOfSpeech，以及同一义项的一条英文释义和一条中文释义。无法识别的词不要猜测。wordForms 返回空对象。'
      : '面向中国小学生（约 7 岁）。同时判断词形：climb 等规则词的 wordForms 返回空对象；think、child、have、can 等规则外或需禁用自动生成的词必须填写分类数组。') +
    '务必调用 provide_word_info 工具返回结果。'

  let resp: Response
  try {
    resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 500,
        tools: [TOOL],
        tool_choice: { type: 'function', function: { name: 'provide_word_info' } },
        messages: [
          {
            role: 'system',
            content:
              '你是面向中国小学生的英语词典助手。wordForms 只存规则无法生成的完整表面形式，不重复规则形式；不应自动派生的类别写入 disableGenerated。只通过 provide_word_info 工具返回结构化结果。',
          },
          { role: 'user', content: prompt },
        ],
      }),
    })
  } catch {
    return NextResponse.json({ error: 'network' }, { status: 502 })
  }

  if (!resp.ok) {
    const detail = storyLookup ? '' : await resp.text().catch(() => '')
    return NextResponse.json({ error: 'upstream', status: resp.status, detail }, { status: 502 })
  }

  const input = await resp.json().then(extractEnrichInput).catch(() => undefined)
  if (!input) {
    return NextResponse.json({ error: 'no_tool_use' }, { status: 502 })
  }
  return enrichResponse(model, input)
}

function enrichResponse(model: string, input: Partial<EnrichInput>) {
  return NextResponse.json({
    source: 'ai',
    model,
    ipa: typeof input.ipa === 'string' ? input.ipa : '',
    partOfSpeech: typeof input.partOfSpeech === 'string' ? input.partOfSpeech : '',
    explanation: typeof input.explanation === 'string' ? input.explanation : '',
    chineseDef: typeof input.chineseDef === 'string' ? input.chineseDef : '',
    example: typeof input.example === 'string' ? input.example : '',
    wordForms:
      input.wordForms && typeof input.wordForms === 'object' && !Array.isArray(input.wordForms)
        ? input.wordForms
        : {},
  })
}
