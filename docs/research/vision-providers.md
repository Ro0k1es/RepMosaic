# 拍照识别食物热量 · 多模态 API 选型（2026-12 核实版）

场景：Android App（Capacitor WebView，前端 `fetch` 或 `CapacitorHttp`）拍照识别中餐食物，返回结构化营养数据。
核实时间：2026-12-02。**价格与模型名会变，上线前以各控制台为准**；链接均为本次实际抓取的页面。
标记：✅ 官方文档明确 ｜ ⚠️ 需以控制台为准/部分验证 ｜ 未验证 = 本次没拿到一手证据

**结论**：默认预设用**智谱 `glm-4.6v-flash`**（永久免费、支持 Base64 data URL、支持结构化输出）；第二选择**阿里云 `qwen3.8-omni-flash`**（本机实测 CORS 放行 `*`，纯 `fetch` 能跑，约 0.8/2.7 元每百万 token）。两家都建议走 `CapacitorHttp` 规避 WebView 的 CORS 不确定性。

## 1. 总览对比

| # | Provider | baseUrl（OpenAI 兼容前缀） | 推荐 model | 价格（输入/输出，每 1M tokens） | 免费额度 | 浏览器 fetch（CORS 实测） |
|---|---|---|---|---|---|---|
| 1 | 阿里云百炼 | `https://dashscope.aliyuncs.com/compatible-mode/v1` | `qwen3.8-omni-flash` | 0.8 元 / 2.7 元 | 新用户 100 万 token / 90 天 | ✅ 放行（`allow-origin: *`） |
| 2 | 智谱 AI | `https://open.bigmodel.cn/api/paas/v4` | `glm-4.6v-flash` | **免费** | 该模型永久免费 | ⚠️ 预检不稳（见 §2.2） |
| 3 | 月之暗面 Kimi | `https://api.moonshot.cn/v1` | `kimi-k3` | ¥20 / ¥100 | 无 | ✅ 放行（回显 Origin） |
| 4 | 火山方舟（豆包） | `https://ark.cn-beijing.volces.com/api/v3` | `doubao-seed-2.0-mini` | 0.2 元 / 2.0 元 | 未验证 | ✅ 放行（回显 Origin） |
| 5 | Google Gemini | `https://generativelanguage.googleapis.com/v1beta/openai/` | `gemini-3.5-flash-lite` | $0.30 / $2.50 | ✅ 有 Free Tier | ✅ 放行（回显 Origin） |
| 6 | OpenAI | `https://api.openai.com/v1` | `gpt-6.1-terra` | $1 / $1.25 | 无 | ✅ 放行（回显 Origin） |

鉴权六家统一：`Authorization: Bearer <KEY>`（Gemini 兼容层同样用 Bearer，不用 `?key=`）。
CORS 实测方法：本机 `curl -X OPTIONS <url>/chat/completions -H "Origin: http://localhost:5173" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: authorization,content-type"`，看 `access-control-*` 响应头（本机出口经 HTTP 代理，但响应头来自源站）。**打包 APK 后 Origin 变为 `https://localhost`/`capacitor://localhost`，需真机复验。**

## 2. 逐家详情

### 2.1 阿里云百炼 / DashScope（Qwen VL）
- **baseUrl**：`https://dashscope.aliyuncs.com/compatible-mode/v1` ✅ 旧域名「仍可正常使用」；新版推荐 `https://{WorkspaceId}.cn-beijing.maas.aliyuncs.com/compatible-mode/v1`（WorkspaceId 在控制台「业务空间详情」）。**API Key 按地域绑定**，北京 Key 调新加坡端点会 401 `invalid_api_key`。
- **模型 / 价格**（[价格页](https://help.aliyun.com/zh/model-studio/model-pricing)，元/1M token，中国内地）：`qwen3.8-omni-flash` 文本/图片/视频 → **0.8 输入（缓存命中 0.1）/ 2.7 输出**；`qwen3.7-plus` 0–256K → **2 / 8**（限时 8 折）；`qwen3-vl-plus` 0–32K → **1 / 10**（32K–128K: 1.5/15）；`qwen4-max` 旗舰多模态，价格查控制台（未验证）。
- ⚠️ **`qwen-vl-max` / `qwen-vl-plus` / `qwen3-vl-flash` 已不在当前价格表**，别照抄老代码。
- **图片输入**：✅ URL 与 **Base64 data URL 都支持**，官方给出 `data:image/png;base64,...` / `data:image/jpeg;base64,...` / webp 写法（[视觉理解文档](https://help.aliyun.com/zh/model-studio/vision)）。
- **结构化输出**：兼容参数表未明确列出 `response_format` → **未验证**，建议靠 prompt + §5 容错。
- **免费额度**：新用户各模型赠送额度，**有效期 90 天**、仅华北2（北京）、需实名（[新人免费额度](https://help.aliyun.com/zh/model-studio/new-free-quota)）。
- **注册**：[百炼控制台](https://bailian.console.aliyun.com/)，国内直连。**CORS**：✅ 实测 `allow-origin: *`、`allow-methods: POST,GET`。
```bash
curl -s https://dashscope.aliyuncs.com/compatible-mode/v1/chat/completions \
 -H "Authorization: Bearer $DASHSCOPE_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"qwen3.8-omni-flash","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```
来源：[OpenAI 兼容-视觉](https://www.alibabacloud.com/help/en/model-studio/qwen-vl-compatible-with-openai)、[OpenAI Chat 兼容](https://help.aliyun.com/zh/model-studio/compatibility-of-openai-with-dashscope)

### 2.2 智谱 AI（GLM-V）— 唯一「永久免费」视觉模型
- **baseUrl**：`https://open.bigmodel.cn/api/paas/v4` ✅
- **模型 / 价格**（[API 定价](https://docs.bigmodel.cn/cn/guide/start/pricing)，元/1M token）：**`glm-4.6v-flash` 免费/免费** ✅ 128K 上下文，图片+视频+文件（[模型页](https://docs.bigmodel.cn/cn/guide/models/free/glm-4.6v-flash)）；`glm-4.6v-flashx` 0.15/1.5（9B 高速）；`glm-4.6v` 1/3（106B）；`glm-5v-turbo` 5/22（≥32K: 7/26）；`glm-5.3-flash` 0.8/2.8（1M 上下文，**原生多模态**，[模型页](https://docs.bigmodel.cn/cn/guide/models/vlm/glm-5.3-flash)）。
- **图片输入**：✅ 官方原文「在 `messages[].content[]` 添加 `type: image_url`，通过 `image_url.url` 传图片 URL（推荐）或 **Base64 Data URL**」。
- **结构化输出**：✅ 支持，有专章（[结构化输出](https://docs.bigmodel.cn/cn/guide/capabilities/struct-output)），可用 `response_format:{"type":"json_object"}`。
- **免费额度**：glm-4.6v-flash 本身免费、无需充值；社区反馈有 429 限流，建议降级链 `glm-4.6v-flash` → `glm-4.1v-thinking-flash` → `glm-4v-flash`。
- **注册**：[open.bigmodel.cn](https://open.bigmodel.cn)，手机号即可，国内直连。
- **CORS**：⚠️ **部分验证**。实测 `POST /chat/completions` 响应带 `allow-origin: http://localhost:5173` + `allow-credentials: true`，`/models` 预检正常；但 `OPTIONS /chat/completions` 返回 200 且**未带** `allow-methods`/`allow-headers`，浏览器可能因此拦掉带 `Authorization` 的跨域请求 → **用 `CapacitorHttp` 或代理，别赌裸 fetch**。
```bash
curl -s https://open.bigmodel.cn/api/paas/v4/chat/completions \
 -H "Authorization: Bearer $ZHIPU_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"glm-4.6v-flash","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```

### 2.3 月之暗面 Kimi / Moonshot
- **baseUrl**：`https://api.moonshot.cn/v1` ✅（文档域名迁到 `platform.kimi.com`）。
- **有视觉** ✅ 官方原文「**Kimi K3.1 Pro 和 Kimi K3 均支持文本、图片与视频输入**」。
- **模型 / 价格**（[模型推理价格说明](https://platform.moonshot.cn/docs/pricing/chat)，¥/1 MTok）：`kimi-k3.1-pro` 13/68（1M 上下文，缓存命中 1.30）；`kimi-k3.1-pro-highspeed` 26/136；`kimi-k3` 20/100。⚠️ K2 系列（`kimi-k2.6`/`kimi-k2.7-code`）2026-10-31 起对新用户关闭、计划 12 月底下线，别选。
- **图片输入**：✅ `image_url` 支持 Base64 或 file id（[Chat API](https://platform.moonshot.cn/docs/api/chat)：「用于传输图片…使用 base64 编码或通过 file id 指定的图片内容」）。**结构化输出**：未验证。**免费额度**：无。
- **注册**：[platform.kimi.com](https://platform.kimi.com/)，国内直连。**CORS**：✅ 回显 Origin + `allow-methods: POST`。
```bash
curl -s https://api.moonshot.cn/v1/chat/completions \
 -H "Authorization: Bearer $MOONSHOT_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"kimi-k3","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```
> 评：单价六家最高（¥13–20/百万输入），**不宜做默认**，仅备选。

### 2.4 火山方舟 / 豆包（Doubao Seed 视觉）
- **baseUrl**：`https://ark.cn-beijing.volces.com/api/v3` ✅（Coding Plan 另有 `/api/coding/v3`，别混用）。
- **模型 / 价格**（[模型价格](https://docs.volcengine.com/docs/ark/model-pricing)，元/1M token，在线推理常规档）：`doubao-seed-2.0-mini` **0.2/2.0**（0–32K，最便宜）；`doubao-seed-2.0-lite` 0.6/3.6（32K–128K: 0.9/5.4）；`doubao-seed-2.1-lite` 0.8/2.7（0–1024K）；`doubao-seed-2.1-turbo` 3.00/15.00；`doubao-seed-2.1-pro` 6.00/30.00。全系「多模态/深度思考/视觉理解」，支持文本+图片+语音+视频（[模型详情](https://console.volcengine.com/ark/region:cn-beijing/model/detail?Id=doubao-seed-2-0-lite)）。
- ⚠️ **`doubao-vision-pro`/`doubao-1.5-vision-pro` 等老名已不在价格表**；也可用带日期版本号（如 `doubao-seed-2-0-lite-260428`）。
- **图片输入**：公网 URL 支持；**Base64 data URL 本次未拿到一手文档证据（文档站 JS 渲染抓不到正文）→ 未验证**，接入前先用下面的 curl 换 data URL 试一次。**结构化输出**：未验证。
- **免费额度**：未验证（控制台「开通管理」看赠送额度）。**注册**：[方舟控制台](https://console.volcengine.com/ark)，国内直连、需实名。**CORS**：✅ 回显 Origin + `allow-credentials: true`。
```bash
curl -s https://ark.cn-beijing.volces.com/api/v3/chat/completions \
 -H "Authorization: Bearer $ARK_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"doubao-seed-2.0-mini","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```

### 2.5 Google Gemini（OpenAI 兼容层）
- **baseUrl**：✅ `https://generativelanguage.googleapis.com/v1beta/openai/`（官方给出，完整路径 `/v1beta/openai/chat/completions`）。
- **模型 / 价格**（[定价页](https://ai.google.dev/gemini-api/docs/pricing)，$/1M token，Standard）：`gemini-3.1-flash-lite` **$0.25/$1.50**（Free Tier ✅）；`gemini-3.5-flash-lite` $0.30/$2.50（✅）；`gemini-3.8-flash`/`gemini-3.6-flash` $0.75/$3.75（**2026-12-31 前**，2027-01-01 起 $1.50/$7.50，Free Tier ✅）；`gemini-4-hydrogen` $1.50/$7.50（✅）；`gemini-4-neon` $3/$15（**无 Free Tier**）。⚠️ 当前主力已是 Gemini 4 / 3.8 代，**`gemini-2.x` 已过代**。
- **图片输入**：✅ 兼容层支持 `type: image_url` 内容块（[OpenAI 兼容文档](https://ai.google.dev/gemini-api/docs/openai) 有示例）。**结构化输出**：✅ 文档有以 Pydantic 模型作 `response_format` 的示例；`json_object` 行为未逐一验证。
- **免费额度**：✅ 有 Free Tier，但 **RPM/RPD 不再公开**，只在 AI Studio 控制台按项目显示；免费层输入可能被 Google 用于改进产品。
- **注册**：[Google AI Studio](https://aistudio.google.com/apikey)。⚠️ **需可访问 Google 的网络**，大陆无法直连 —— 对国内用户是硬伤。**CORS**：✅ 回显 Origin + `max-age: 3600`。
```bash
curl -s https://generativelanguage.googleapis.com/v1beta/openai/chat/completions \
 -H "Authorization: Bearer $GEMINI_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"gemini-3.5-flash-lite","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```

### 2.6 OpenAI
- **baseUrl**：`https://api.openai.com/v1`。**模型 / 价格**（[定价页](https://platform.openai.com/docs/pricing)，$/1M token：输入／缓存输入／输出）：`gpt-6.1-terra` **$1 / $0.05 / $1.25** —— 官方定位「fast, efficient model for **visual reasoning**」✅ 视觉首选；`gpt-6-luna` $0.10/$0.01/$0.125（最便宜，但模型页只说「most efficient」，**视觉能力未明示 → 未验证**）；`gpt-6.2-sol` $2/$0.1/$2.5；`gpt-6.2-astra` $8/$0.4/$10。
- ⚠️ **`gpt-4o-mini`、`gpt-4.1-mini`、`gpt-5-mini`、`gpt-5.4-nano`、`gpt-5.1` 官方已标 deprecated**，新项目别用。
- **图片输入**：✅ 标准 `image_url`，data URL 与公网 URL 均支持（OpenAI 规范原点）。**结构化输出**：✅ `json_object` 与 `json_schema` 严格模式均支持。**免费额度**：无。
- **注册**：[platform.openai.com](https://platform.openai.com/)，⚠️ 国内无法直连/注册，仅作对照基线。**CORS**：✅ 回显 Origin + `max-age: 86400`。
```bash
curl -s https://api.openai.com/v1/chat/completions \
 -H "Authorization: Bearer $OPENAI_API_KEY" -H "Content-Type: application/json" \
 -d '{"model":"gpt-6.1-terra","messages":[{"role":"user","content":[
  {"type":"image_url","image_url":{"url":"data:image/jpeg;base64,'"$(base64 -i food.jpg | tr -d '\n')"'"}},
  {"type":"text","text":"这是什么食物？只回一句话。"}]}]}'
```

## 3. 推荐组合

排序依据：国内可注册可直连 > 免费/极低价 > 中文食物识别准确度 > 接入成本。

| 角色 | 组合 | 理由 |
|---|---|---|
| **默认预设（首选）** | 智谱 `glm-4.6v-flash`（免费）+ `CapacitorHttp` | 唯一**永久免费**且支持 Base64 data URL 的视觉模型；128K 上下文；原生中文；有结构化输出。CORS 预检不稳，用 CapacitorHttp 绕过 |
| **第二选择（生产更稳）** | 阿里云 `qwen3.8-omni-flash`（0.8/2.7 元），精度不够换 `qwen3.7-plus`（2/8 元） | CORS 实测 `*` 放行，纯 `fetch` 也能跑；中餐识别强项；新用户 100 万 token（90 天）；一张食物图约 1.5K 输入 token ≈ **0.001–0.002 元/次** |
| 兜底/降级 | 火山方舟 `doubao-seed-2.0-mini`（0.2/2.0 元） | 国内直连、CORS 放行、最便宜档；需先验证 data URL 是否被接受 |
| 不推荐默认 | Kimi `kimi-k3`（¥20/¥100） | 单价过高，拍照识别浪费 |
| 仅作对照 | Gemini / OpenAI | 国内不可直连，OpenAI 无免费额度 |

工程建议（必做）：① **走 `CapacitorHttp`**，原生 HTTP 完全绕过 CORS 与预检，六家通吃，`fetch` 只留作 Web 调试态；② **Provider 可切换**：把 `baseUrl / model / apiKey` 做成设置项（三家同构，切家只改这三个字段）；③ **降级链** `glm-4.6v-flash` →（429/5xx）`glm-4.6v-flashx` →（失败）`qwen3.8-omni-flash`；④ **图片压缩**：长边 1024px、JPEG q=0.8，单图 100–200KB。

## 4. 通用食物识别 Prompt 模板（中文，严格 JSON）

```text
你是营养师。先判断这张图是否包含可食用的食物；若不是食物，只返回 {"error":"not_food"}。

若是食物，识别画面中每一道菜/食物，估算可食部分重量（克），并按中国食物成分表给出营养值。要求：
1) 只输出一个 JSON 对象，不要 markdown 代码块、不要解释文字。
2) 数值一律为数字，不要带单位字符串。
3) grams 为可食部分估计重量；kcal/protein/carbs/fat 是该份食物的总量（不是每 100g）。
4) confidence 为 0~1 小数，表示对该项的把握。
5) total 为所有 items 的合计。
6) 无法识别时宁可给低 confidence，也不要编造菜名。

输出结构（严格照此字段名）：
{"items":[{"name":"菜名（中文）","grams":0,"kcal":0,"protein":0,"carbs":0,"fat":0,"confidence":0.0}],
 "total":{"grams":0,"kcal":0,"protein":0,"carbs":0,"fat":0},
 "note":"可选：一句话说明估算依据（如烹饪方式、油脂量）"}

补充信息（用户可填，没有就忽略）：{USER_HINT}
```

调用参数建议：`temperature: 0.1~0.2`、`max_tokens: 800`；模型支持 `response_format` 时优先 `{"type":"json_object"}`（智谱 / OpenAI 已验证）。

## 5. JSON 解析容错策略（逐级降级，任一步成功即返回）

```js
export function parseFoodJSON(raw) {
  if (!raw || typeof raw !== 'string') throw new Error('EMPTY_RESPONSE');
  let s = raw.trim();

  // 1) 去掉 markdown 围栏 ```json ... ``` 
  s = s.replace(/^\s*```[a-zA-Z]*\s*/, '').replace(/\s*```\s*$/, '').trim();
  // 2) 直接解析
  let obj = tryParse(s);
  // 3) 截取第一个 { 到最后一个 }（前后有废话时）
  if (!obj) { const a = s.indexOf('{'), b = s.lastIndexOf('}');
    if (a >= 0 && b > a) obj = tryParse(s.slice(a, b + 1)); }
  // 4) 修坏味道：中文引号、尾逗号、单引号 key
  if (!obj) obj = tryParse(s.replace(/[\u201c\u201d]/g, '"').replace(/[\u2018\u2019]/g, "'")
    .replace(/,\s*([}\]])/g, '$1').replace(/([{,]\s*)'([^']+)'\s*:/g, '$1"$2":'));
  // 5) 正则抢救 items 数组
  if (!obj) { const m = s.match(/\[[\s\S]*\]/); if (m) obj = { items: tryParse(m[0]) }; }
  if (!obj) throw new Error('PARSE_FAILED');
  return normalize(obj);
}
const tryParse = t => { try { return JSON.parse(t); } catch { return null; } };
const num = v => { const n = Number(String(v ?? '').replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : 0; };

function normalize(o) {
  const items = (Array.isArray(o.items) ? o.items : []).map(it => ({
    name: String(it.name ?? it.菜名 ?? '未知食物').trim().slice(0, 40),
    grams: Math.max(0, num(it.grams ?? it.weight ?? it.克数)),
    kcal: Math.max(0, num(it.kcal ?? it.calories ?? it.热量)),
    protein: Math.max(0, num(it.protein ?? it.蛋白质)),
    carbs: Math.max(0, num(it.carbs ?? it.碳水)),
    fat: Math.max(0, num(it.fat ?? it.脂肪)),
    confidence: Math.min(1, Math.max(0, Number(it.confidence ?? 0.5))),
  })).filter(it => it.name && it.grams > 0);
  // 关键：total 一律本地重算，不信模型给的合计
  const t = { grams: 0, kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (const it of items) for (const k of Object.keys(t)) t[k] += it[k];
  for (const k of Object.keys(t)) t[k] = Math.round(t[k] * 10) / 10;
  return { items, total: t, note: String(o.note ?? '').slice(0, 120) };
}
```

附加防线：模型返回 `{"error":"not_food"}` 时上面的 `normalize()` 会得到 `items: []`，调用方判断空数组即提示「没识别到食物，请重拍」；`kcal` 夹取到 0–3000/项，`confidence < 0.4` 的项在 UI 标「请确认份量」；解析失败先换更强模型重试 1 次，再落「手工输入」入口，不要白屏；把 `raw` 存本地日志（不上传）便于调 prompt。

## 6. 本次未验证 / 上线前必测

1. 火山方舟 `doubao-seed-*` 是否接受 **Base64 data URL**（文档站 JS 渲染抓不到正文）→ 用 §2.4 curl 换 data URL 实测。
2. 阿里云 OpenAI 兼容层 `response_format: json_object` 的实际行为 → 实测。
3. `glm-4.6v-flash` 真实限流档位（社区反馈有 429）→ 压测。
4. 真机 WebView 的 Origin（`https://localhost` / `capacitor://localhost`）下各家的 CORS 预检结果 → 真机抓包。
5. 各控制台**实时价格与免费额度**（阿里云限时折扣、Gemini 2027-01-01 调价）→ 上线前复核。
