# AI 识别 · 反向代理部署说明

## 已部署实例（当前随账在用）

| 项 | 值 |
|---|---|
| Worker 名 | `shuizhang-gemini` |
| 国内访问地址 | `https://gemini.xiaguowei.xyz` |
| 账号 | `x13502239474@gmail.com`（Account `81c4ef2adb0d29902af41fbaeacdc6f1`） |
| 密钥 | `GEMINI_KEY`（Google Key）、`APP_TOKEN`（前端携带的令牌）都放在 Worker Secret 里 |

常用维护命令（在 `deploy/` 目录执行）：

```bash
npx wrangler deploy                        # 改完 worker 代码后重新部署
npx wrangler secret put APP_TOKEN          # 换令牌（前端 aiOcr.ts 里的 RELAY_TOKEN 同步改）
npx wrangler tail                          # 看实时日志
npx wrangler deployments list              # 部署历史
```

> `APP_TOKEN` 写在公开仓库的前端代码里，等于公开。它只用来挡掉随手盗用，
> 真正的 Google Key 不在前端。如果发现额度被异常消耗，换一个 `APP_TOKEN` 即可。



> **先看这里：如果你只是想让 AI 识别在国内能用，不需要部署任何东西。**
> 在「我的 → AI 识别设置」把服务商换成 **智谱 GLM** 或 **阿里通义千问**，
> 这两个都在国内可直连，注册即有免费额度，填个 Key 就能用。
>
> 下面这套反代方案只适用于「一定要用 Google Gemini」的情况。

随账的「AI 识别」调用 Google Gemini。**国内网络直连 `generativelanguage.googleapis.com` 一定失败**，
必须走一个能出海的中间层。这里给三种方案，按推荐度排序。

---

## 先回答一个常见疑问：域名放在阿里云，能不能用 Cloudflare 代理？

能，而且这是最省钱的方案。要点是：

- **域名只是门牌号，不决定线路。** 阿里云注册的域名，把 NS 记录改成 Cloudflare 的，
  解析和 CDN 就都归 Cloudflare 管了，与注册商无关。
- **决定成败的是「落地节点」。** Cloudflare 免费版在大陆没有节点（China Network 要企业版 + 备案），
  请求会被调度到香港、新加坡、东京或美西。实测延迟 100–300ms，晚高峰偶有丢包，但**能通**。
- **不需要 ICP 备案**，因为服务器不在大陆。

如果只是自己一个人用、每天几十次识别，Cloudflare Worker 完全够。要更稳，见方案 B。

| 方案 | 成本 | 大陆延迟 | 稳定性 | 适合 |
|---|---|---|---|---|
| A. Cloudflare Worker | 免费（10 万次/天） | 100–300ms | 一般，晚高峰抖动 | 个人自用 ✅ |
| B. 阿里云香港轻量 + Nginx | 约 ¥24/月起 | 30–80ms | 好 | 天天用、多人用 |
| C. 阿里云函数计算（香港/新加坡） | 按量，几乎免费 | 40–100ms | 好 | 不想维护服务器 |

---

## 方案 A：Cloudflare Worker（推荐先试）

1. Cloudflare 控制台 → **Workers & Pages** → 创建 Worker，把 [`cloudflare-worker.js`](./cloudflare-worker.js) 全量粘贴进去，部署。
2. **Settings → Variables and Secrets** 添加两个变量：
   - `GEMINI_KEY`：你的 Google AI Studio Key，类型选 **Secret**
   - `APP_TOKEN`：自己编一串长随机字符（例如 `openssl rand -hex 24` 的输出），类型选 Secret
3. **Settings → Triggers → Custom Domains** 绑定域名，例如 `gemini.example.com`
   （域名需已托管在 Cloudflare；阿里云注册的域名把 NS 改到 Cloudflare 即可）
4. 回到随账：**我的 → AI 识别设置**
   - 服务地址：`https://gemini.example.com`
   - 访问密钥：填 `APP_TOKEN`（**不是** Google Key）
   - 点「测试连接」

这样浏览器里只有 `APP_TOKEN`，真正的 Google Key 永远留在 Worker 里；
即使有人拿到你的 APP_TOKEN，也只能调这一个接口，随时可在 Cloudflare 改掉。

> Worker 只放行 `/v1beta/models/*:generateContent`，不会变成万能代理。

---

## 方案 B：阿里云香港轻量服务器 + Nginx

```nginx
server {
    listen 443 ssl http2;
    server_name gemini.example.com;

    ssl_certificate     /etc/letsencrypt/live/gemini.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/gemini.example.com/privkey.pem;

    # 只允许随账调用，token 自己换
    if ($http_x_goog_api_key != "你的APP_TOKEN") {
        return 401;
    }

    location ~ ^/v1beta/models/[^/]+:(generateContent|streamGenerateContent)$ {
        proxy_pass https://generativelanguage.googleapis.com;
        proxy_set_header Host generativelanguage.googleapis.com;
        proxy_set_header x-goog-api-key "你的GEMINI_KEY";
        proxy_ssl_server_name on;
        proxy_read_timeout 120s;
        client_max_body_size 20m;

        # CORS，浏览器才能直连
        add_header Access-Control-Allow-Origin  * always;
        add_header Access-Control-Allow-Headers "content-type, x-goog-api-key" always;
        add_header Access-Control-Allow-Methods "POST, GET, OPTIONS" always;
        if ($request_method = OPTIONS) { return 204; }
    }
}
```

阿里云香港/新加坡的机器访问 Google 不受限，`curl` 直连即可验证。

---

## 方案 C：阿里云函数计算 FC

选香港或新加坡地域，运行时 Node.js，HTTP 触发器 + 自定义域名，逻辑与 Worker 相同
（读环境变量 `GEMINI_KEY` / `APP_TOKEN`，转发并补 CORS 头）。按调用计费，个人用量基本为 0。

---

## 自测命令

部署完先绕开浏览器验一遍：

```bash
curl -s https://gemini.example.com/v1beta/models/gemini-3.5-flash-lite:generateContent \
  -H "content-type: application/json" \
  -H "x-goog-api-key: 你的APP_TOKEN" \
  -d '{"contents":[{"parts":[{"text":"回复一个字：好"}]}]}'
```

返回带 `candidates` 就是通的。再回随账点「测试连接」。

---

## 安全提醒

- **不要把 `GEMINI_KEY` 写进前端代码或仓库**，它只能存在于 Worker / 服务器环境变量里。
- 随账里填的「访问密钥」只存本机 `localStorage`，不进 IndexedDB，因此**不会出现在 JSON 备份里**。
- 如果发现额度异常消耗，直接换 `APP_TOKEN` 即可，无需改 Google Key。
