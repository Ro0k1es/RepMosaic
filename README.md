# RepMosaic

> 个人向的 **健身 + 饮食** Android App：拍一张照片就能算热量，力量/有氧训练随手记，再根据你自己的数据给出该怎么练、怎么吃的建议。
>
> 数据 100% 存在手机本地，不注册、不上传、不联网也能用（除了「拍照识别」这一步要调用你配置的 AI 接口）。

<p align="center">
  <img src="docs/images/icon.png" width="96" alt="RepMosaic" />
</p>

<p align="center">
  <a href="https://github.com/Ro0k1es/RepMosaic/actions/workflows/android.yml"><img src="https://github.com/Ro0k1es/RepMosaic/actions/workflows/android.yml/badge.svg" alt="Build APK" /></a>
  <img src="https://img.shields.io/badge/Android-6.0%2B-3ddc84.svg" alt="Android 6.0+" />
  <img src="https://img.shields.io/badge/license-MIT-blue.svg" alt="MIT" />
</p>

---

## 这是什么

训记、薄荷这类 App 的功能我只需要三块，剩下的全是社交和广告。所以自己写了一个：

| 模块 | 能力 |
|---|---|
| 🍱 **饮食** | 拍照 / 相册识别菜名与份量，按早餐、午餐、晚餐、加餐记录。内置 2,748 条可离线搜索的食物，支持别名、拼音首字母和分类。AI 配餐可结合今日记录和手头食材安排下一餐。 |
| 🏋️ **训练** | 力量训练：101 个动作库、按组记重量×次数、组间自动休息计时、训练容量/PR 统计；有氧：24 个项目的 MET 消耗估算（可填心率做 Keytel 修正）；切页训练不丢失且底栏带运行指示 |
| 🧭 **建议** | Mifflin-St Jeor 算 BMR/TDEE、按目标算宏量；四项评分（饮食/训练/体重/坚持）+ 规则引擎给建议；按「每周几练 + 目标」生成 A/B 不重复周计划；支持关联多个 API 账号的 AI 教练追问 |


## 界面

<p align="center">
  <img src="docs/images/home.jpg" width="24%" alt="首页" />
  <img src="docs/images/food.jpg" width="24%" alt="饮食" />
  <img src="docs/images/training.jpg" width="24%" alt="训练" />
  <img src="docs/images/coach.jpg" width="24%" alt="建议" />
</p>
<p align="center">
  <img src="docs/images/record.jpg" width="24%" alt="记录饮食" />
  <img src="docs/images/picker.jpg" width="24%" alt="选动作" />
  <img src="docs/images/me.jpg" width="24%" alt="我的" />
</p>

## 下载安装

**[下载 RepMosaic 最新正式 APK](https://github.com/Ro0k1es/RepMosaic/releases/latest)**

传到手机点开安装即可（首次需允许「安装未知来源应用」）。更多版本见 [Releases](https://github.com/Ro0k1es/RepMosaic/releases)；本次食物库升级内容见 [CHANGELOG.md](CHANGELOG.md)。

要求 Android 6.0+。从 v0.3.0 开始，GitHub Release 的正式 APK 使用固定签名，后续可直接覆盖更新并保留本机数据。

### 备份与旧版迁移

- v0.3.0 起，在「我的 → 数据管理 → 导出备份」中选「导出 JSON」，再在 Android 系统窗口里选择一个公共位置，例如「内部存储 → Download」。App 提示「备份已保存到你选择的位置」后，可在手机文件管理器中找到 `repmosaic-backup-YYYYMMDD.json`，也可在「数据管理 → 导入备份」中选中同一个文件。
- 从 v0.2.1 或更早的版本迁移时，遇到签名冲突请先保留旧 App，找到并确认已有 JSON 备份，再卸载旧版、安装正式版并导入。早期 Android 版本的导出提示只确认发起了浏览器下载，无法确认文件落盘。
- 找不到已有 JSON 时，可在手机打开旧调试版并授权 USB 调试，然后在安装 ADB、Node.js 22+ 的电脑上执行下面的命令。项目工具链中的 ADB 可通过 `source scripts/env.sh` 加入 Bash 的 PATH。备份默认去掉 API Key，个人迁移需要携带时加上 `--include-api-keys`，并妥善保管文件。

```bash
node scripts/recover-android-backup.mjs ~/Downloads/repmosaic-recovered.json
```

想自己编译见下方 [构建](#构建-apk)。

## 拍照识别与多 API 账号关联

支持在「我的 → AI 账号」里同时关联多个 OpenAI 兼容 API 账号（可自定义别名、测试延迟、自动拉取可用模型列表），并分别为 **「拍照识食」** 和 **「AI 教练」** 指定默认主力账号；当主账号触发 429 限流、5xx 或超时时会自动顺试其余已启用的视觉账号。所有 Key 仅保存在本机 IndexedDB，导出备份默认脱敏（也可在迁机时勾选包含 Key）。

推荐账号搭配：

1. **智谱 GLM-4.6V（默认推荐，永久免费）**
   `https://open.bigmodel.cn` 手机号注册 → 控制台创建 API Key → 关联到 App，模型 `glm-4.6v-flash`，中文识别稳。
2. **阿里云百炼 · 通义 Qwen（有 100 万 token 免费额度）**
   Base URL `https://dashscope.aliyuncs.com/compatible-mode/v1`，模型 `qwen3.8-omni-flash`。中餐/外卖识别更准，一张图约 0.002 元，很适合作为主力或备用号。
3. **更多兼容服务**
   支持硅基流动 SiliconFlow、OpenRouter（支持浏览器 PKCE 一键授权绑定）、火山方舟豆包 Seed、DeepSeek（纯文本专供 AI 教练）、本地 Ollama（免 Key）以及任意中转站 / one-api。

> 没有 Key 也能用：食物库搜索、手动记录、全部训练功能都不依赖 AI。

「我的 → AI 账号 → Qoder 官网 · 企业登录」可打开 Qoder 官方登录页，用学校邮箱进入组织登录流程。RepMosaic 内绑定 Qoder 和设为默认 AI 还需要第三方授权回调与推理权限。 [Qoder 企业单点登录](https://docs.qoder.cn/product-overview/single-point-verification)

## 开发

```bash
npm install
npm test           # 运行单元测试
npm run dev        # 起本地开发服务（默认 http://localhost:5173）
npm run data:food  # 重新生成成分表数据（可选；拼音需 pip install pypinyin）
```

浏览器里能跑全部功能（拍照识别在网页端受 CORS 限制，部分供应商可能被拦；打成 APK 后走原生 HTTP 没有这个问题）。

## 构建 APK

### 方式一：GitHub Actions（推荐）

推送主分支和 PR 会生成调试 APK。推送 `v*` tag 会构建正式 APK，在签名指纹和版本号均匹配时发布到 GitHub Release。

仓库发布者需一次性配置四个 Actions Secrets：`REPMOSAIC_KEYSTORE_BASE64`（签名文件的 Base64）、`REPMOSAIC_KEYSTORE_PASSWORD`、`REPMOSAIC_KEY_ALIAS` 和 `REPMOSAIC_KEY_PASSWORD`。正式证书指纹保存在 `android/release-certificate.sha256`。后续 tag 应继续使用同一把签名密钥。

### 方式二：本地构建

依赖：**JDK 21** + **Android SDK（platform 35 / build-tools 35.0.0）**。

```bash
npm run apk
# 调试包位于 android/app/build/outputs/apk/debug/app-debug.apk
npm run apk -- --release
# 正式包位于 android/app/build/outputs/apk/release/app-release.apk
```

本地正式构建读取环境变量或受 Git 忽略的 `.signing/keystore.properties`。四个变量与上述名称一致，签名文件通过 `REPMOSAIC_KEYSTORE` 指定本地绝对路径。

本仓库作者是在 macOS 上用一套**完全装在项目内 `.toolchain/` 的** JDK + Android SDK 构建的（不污染系统环境），脚本见 `scripts/env.sh`、`scripts/build-apk.sh`。

## 技术栈

- **前端**：React 19 + TypeScript + Vite 8，手写 CSS 设计系统（无 UI 框架、无 Tailwind），lucide 图标
- **数据**：Dexie / IndexedDB，本地优先；`liveQuery` 驱动 UI 自动刷新
- **打包**：Capacitor 7（WebView + 原生 HTTP 插件），minSdk 23 / targetSdk 35
- **AI**：OpenAI 兼容 `/chat/completions`，图片走 base64 data URL，原生环境用 `CapacitorHttp` 绕开 CORS

```
src/
├── lib/            # 数据模型、Dexie 层、营养计算、建议引擎、AI 客户端、导航
├── data/           # 食物库（2,748 条）/ 动作库（101 个 + 24 项有氧 MET）
├── components/     # UI 组件（卡片/弹层/环形进度/图表）
├── pages/
│   ├── home/       # 今日总览
│   ├── food/       # 饮食记录（拍照 → 识别 → 编辑 → 保存）
│   ├── training/   # 力量训练 / 有氧 / 历史
│   ├── coach/      # 评分、建议、周计划、AI 追问
│   └── me/         # 档案、体重、AI 设置、备份
├── styles/         # 设计 token 与全局样式
└── android/        # Capacitor 生成的 Android 工程
```

## 食物库与数据来源

以下食物都能在「饮食 → 记录 → 搜索食物库」里离线查到。

| 来源 | 条数 | 说明 |
|---|---:|---|
| 《中国食物成分表》标准版（第 6 版） | 1,325 | 基础食材与生鲜，按每 100g 可食部；覆盖谷薯、肉蛋、水产、豆类、奶类、蔬果、菌藻、坚果与油脂 |
| 常见食物库（手写） | 339 | 家常菜、外卖/快餐、奶茶饮料，按每 100g 成品估算；含「1 碗 / 1 个」等份量 |
| 每日食光开源食谱 | 1,084 | 家常菜、主食与小吃的成品营养估算，可选食谱份量或输入实际克数 |

- 每日食光自有菜谱与营养数据按 MIT 发布。RepMosaic 提取了菜名和营养字段，导入规则与固定数据版本见[数据来源说明](data/food-composition/README.md#每日食光开源食谱)。[每日食光项目](https://github.com/Jiayu-zheng1/EveryDay_Food)
- 标准库数据快照：[`data/food-composition/fooddb.js`](data/food-composition/fooddb.js)，来自 [Lyylovelove/diet-ai](https://github.com/Lyylovelove/diet-ai)（MIT），其再上游是 [Sanotsu/china-food-composition-data](https://github.com/Sanotsu/china-food-composition-data) 对《中国食物成分表标准版（第 6 版）》的整理。
- 生成脚本：[`scripts/build_food_db.py`](scripts/build_food_db.py)。会剔除原表中的药食同源/其他类、品牌样品与婴幼儿/人乳条目，并把分类映射到 App 的 13 个分类；与手写库重名的条目以手写库为准。
- 数据许可见 [`data/food-composition/LICENSE`](data/food-composition/LICENSE)，来源与局限见 [`data/food-composition/README.md`](data/food-composition/README.md)。原书版权归原作者与出版方；若要商用分发，请先向权利人取得授权。
- 数值会因品种、产地、部位、品牌和烹饪方式而波动；标准库是参考值，不是医疗或营养处方。

## 建议引擎怎么算的

- **BMR**：Mifflin-St Jeor；**TDEE** = BMR × 活动系数（1.2~1.9）
- **目标热量**：减脂 −18%，增肌 +12%，维持 0；下限兜底 `BMR × 1.1`
- **宏量**：蛋白质 1.6~2.0 g/kg（按目标），脂肪 25~27% 热量，碳水吃剩余
- **有氧消耗**：`MET × 3.5 × 体重 / 200 × 分钟`，填了平均心率则用 Keytel 公式并夹到 ±40% 区间
- **力量消耗**：有效训练时长 × MET 5.0
- **建议规则**：热量缺口是否合理、蛋白质是否达标、训练频率 vs 目标、肌群是否偏科、有氧与力量配比、体重变化速率、记录连续性……每条都带「为什么」和具体动作

## 隐私

- 没有账号系统，没有服务器，没有统计 SDK
- 所有记录存在本机 IndexedDB；卸载 App / 清数据即丢失 → **「我的 → 数据管理」可导出 JSON 备份**
- 拍照识别时，图片（压缩到长边 1024px）会发给你自己配置的 AI 服务商，除此之外不上传任何东西

## Roadmap

- [ ] 训练动作自定义、训练模板保存
- [ ] 组间休息语音/震动提醒
- [ ] 周/月报导出为图片
- [ ] 体脂/围度趋势与体态对比图
- [ ] 桌面小组件（今日热量环）

## License

MIT
