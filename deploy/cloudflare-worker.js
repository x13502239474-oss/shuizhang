/**
 * 随账 · Gemini 反向代理（Cloudflare Worker）
 *
 * 作用：让国内网络不翻墙也能用「AI 识别」。
 *   手机 → 你的域名（Cloudflare 边缘）→ Google Gemini API
 *
 * 部署：
 *   1. Cloudflare 控制台 → Workers & Pages → 创建 Worker，粘贴本文件
 *   2. Settings → Variables：
 *        GEMINI_KEY  你的 Google AI Studio Key（类型选 Secret）
 *        APP_TOKEN   自己随便编一串长随机字符，填到随账「访问密钥」里
 *   3. Settings → Triggers → Custom Domains 绑定你的域名（如 gemini.example.com）
 *   4. 随账「我的 → AI 识别设置」：服务地址填 https://gemini.example.com，密钥填 APP_TOKEN
 *
 * 说明：浏览器端只拿到 APP_TOKEN，真正的 Google Key 永远留在 Worker 里。
 */

const UPSTREAM = 'https://generativelanguage.googleapis.com'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'content-type, x-goog-api-key',
  'Access-Control-Max-Age': '86400',
}

function json(status, obj) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...CORS, 'content-type': 'application/json; charset=utf-8' },
  })
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS })
    }

    const url = new URL(request.url)

    // 只放行模型调用接口，避免被当成万能代理
    if (!/^\/v1beta\/models\/[^/]+:(generateContent|streamGenerateContent)$/.test(url.pathname)) {
      return json(404, { error: { message: 'unsupported path' } })
    }

    const token = request.headers.get('x-goog-api-key') || ''
    if (!env.APP_TOKEN || token !== env.APP_TOKEN) {
      return json(401, { error: { message: 'invalid app token' } })
    }
    if (!env.GEMINI_KEY) {
      return json(500, { error: { message: 'GEMINI_KEY not configured' } })
    }

    const upstreamUrl = UPSTREAM + url.pathname + (url.search || '')

    const headers = new Headers()
    headers.set('content-type', request.headers.get('content-type') || 'application/json')
    headers.set('x-goog-api-key', env.GEMINI_KEY)

    const init = { method: request.method, headers }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      init.body = request.body
    }

    const resp = await fetch(upstreamUrl, init)

    const out = new Headers(resp.headers)
    for (const [k, v] of Object.entries(CORS)) out.set(k, v)
    out.delete('content-encoding')
    out.delete('content-length')

    return new Response(resp.body, { status: resp.status, headers: out })
  },
}
