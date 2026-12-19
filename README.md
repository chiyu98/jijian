<div align="center">
  <img src="docs/banner.png" alt="既见 · 与君初相识，犹如故人归" width="100%">
</div>

<h1 align="center">既见</h1>

<p align="center"><b>与君初相识，犹如故人归。</b><br>为角色扮演而生的 AI 聊天应用 · 安卓 APK + 电脑网页版</p>

<p align="center">
  <a href="https://github.com/chiyu98/jijian/releases/latest"><img src="https://img.shields.io/github/v/release/chiyu98/jijian?style=flat-square&color=f3d492&label=release" alt="release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-6b7cff?style=flat-square" alt="license"></a>
  <img src="https://img.shields.io/badge/Android-5.1%2B-3ddc84?style=flat-square&logo=android&logoColor=white" alt="Android 5.1+">
  <a href="https://chiyu98.github.io/jijian/"><img src="https://img.shields.io/badge/Web-在线体验-6b7cff?style=flat-square" alt="Web"></a>
  <img src="https://img.shields.io/badge/AI-OpenAI%20兼容接口-f3d492?style=flat-square" alt="OpenAI 兼容接口">
</p>

**既见** 不想做又一个"角色扮演平台"，它想成为你手机里的另一位故人。

像聊天软件一样和 TA 一对一聊天，每个角色都住在一张可以拿起的**叶子册**卡牌里 —— 翻开牌面，TA 就在；翻到背面，TA 就安静收起。TA 会记得你喜欢喝什么，也会在一段时间没联系之后，主动发来一条消息。

没有账号，没有云端，没有遥测：**你的 API、你的角色、你的聊天，全部只保存在本机。**

## 立即体验

| 端 | 获取方式 |
| --- | --- |
| **安卓 APK** | [下载最新版 v0.1.1](https://github.com/chiyu98/jijian/releases/latest)（约 10.3 MB · Android 5.1+）<br>覆盖安装即可升级，角色、聊天、记忆与设置都会保留 |
| **电脑 / 手机网页版** | [https://chiyu98.github.io/jijian/](https://chiyu98.github.io/jijian/)<br>纯静态页面，免安装；手机浏览器可「添加到主屏幕」当作 App 使用 |

> 首次进入后，点「我的」→ 右上角齿轮，填入你自己的 OpenAI 兼容接口（Base URL、API Key、模型名），就能开始聊天。

## 界面预览

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/splash.png" alt="开场动画"><br><sub><b>开场</b> · 与君初相识，犹如故人归</sub></td>
    <td align="center" width="33%"><img src="docs/table.png" alt="叶子册角色牌桌"><br><sub><b>叶子册</b> · 一张牌，一个故人</sub></td>
    <td align="center" width="33%"><img src="docs/pick.png" alt="拿起卡牌"><br><sub><b>拿起卡牌</b> · 左右滑动翻面开关角色</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/chat.png" alt="微信式聊天"><br><sub><b>聊天</b> · 微信式气泡与流式回复</sub></td>
    <td align="center"><img src="docs/memories.png" alt="记忆"><br><sub><b>记忆</b> · TA 会记住关于你的事</sub></td>
    <td align="center"><img src="docs/editor.png" alt="角色设定"><br><sub><b>角色设定</b> · AI 整理蒸馏文本 + AI 立绘</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/settings.png" alt="AI 接口设置"><br><sub><b>设置</b> · 自配接口、一键获取模型、温度说明</sub></td>
    <td align="center"><img src="docs/me.png" alt="我的"><br><sub><b>我的</b> · 我的设定、品牌卡与版本号</sub></td>
    <td align="center"><img src="docs/update.png" alt="版本更新"><br><sub><b>版本更新</b> · 发现新版本，一键跳转下载</sub></td>
  </tr>
</table>

## 功能介绍

### 叶子册 · 角色牌桌
- 角色牌桌取名「叶子册」，取自唐宋纸牌古称「叶子戏」。每张牌都有独立的编号、立绘、标签、姓名与口头禅。
- **点一张拿起**：牌面朝上即开启，牌背朝上即收起；按住卡牌左右滑动翻面，收起后从聊天列表隐藏，不会删掉任何数据。
- 卡面视觉可用默认牌、上传自己的立绘，或让 AI 现场生成。

### 微信式 1:1 聊天
- 熟悉的聊天气泡、时间分隔、头像与输入栏，支持流式输出，"认识第 N 天"陪你计算相识的日子。
- 第一次见面可以「让 TA 先开口」，由 AI 生成符合人设的开场白。
- 对话自由：没有体力值、没有剧情锁，想聊多久聊多久。

### 结构化角色卡 + AI 整理 + AI 立绘
- 角色卡包含姓名、身份、性格、说话风格、口头禅、背景经历、示例台词、绝对禁忌、补充设定等字段，编辑时实时预览牌面。
- **AI 整理蒸馏文本**：把任意格式的角色蒸馏文本粘进来，自动整理成结构化角色卡 —— 只整理、不脑补。
- **AI 生成立绘**：配置生图模型后，为角色生成专属卡面立绘（`/images/generations`）。

### 长期记忆
- 聊天时 TA 会自动从对话里沉淀零散记忆（"对方叫阿澈""对方喜欢喝茉莉蜜茶"…），每聊几句批量提取一次，不会每轮都调用 AI；也可以手动添加、删除。
- 零散记忆攒到 20 条会自动整理成「完整记忆」：留下重要的、合并相近的、扔掉琐碎的。记忆不设上限，聊得再久也记得住。
- 记忆会随对话一起发送给模型，聊得越久，TA 越懂你。

### 主动联络
- 在角色的「主动联络」里设置间隔与免打扰时段，TA 会时不时主动发来消息（可立即测试）。
- 安卓端支持本地系统通知，点通知直接回到对应聊天；网页端在页面打开时收到消息提醒。

### 我的设定
- 写下你的名字 / 称呼、身份与关于你的描述，所有角色一开始就知道你是谁；不填也可以，让 TA 一点一点认识你。

### 自带 API · 本地优先
- 支持任意 **OpenAI 兼容**接口：官方 API、各类中转、本地模型都可以，只保存在本机。
- 支持一键「获取模型」列表、测试连接，生图模型可以单独配置接口地址与 Key。
- 设置里有完整的**温度说明**（0–2）：0~0.3 最稳，0.7~0.9 自然（默认 0.8），1.2 以上更跳脱。
- 角色、聊天、记忆、API 配置全部保存在本机浏览器存储（localStorage），没有账号、没有云端同步。

### 应用内版本更新
- 启动后自动检查 GitHub Releases 最新版本（也可以在「我的」→ 品牌卡底部手动点「检查更新」）。
- 有新版本时出现「发现新版本」入口，弹窗展示当前版本、最新版本、安装包大小、更新内容；点「下载并安装」跳转下载，覆盖安装即可升级，数据不丢。

### 高级版（预告）
- 「真人蒸馏」：把对一个人的所有印象、聊天记录蒸馏成一张像 TA 的角色牌 —— 目前仅为占位展示，**待开发**。

## 开始使用

1. 安装安卓 APK，或直接打开[网页版](https://chiyu98.github.io/jijian/)。
2. 进入「我的」→ 右上角齿轮，填写接口配置：
   - **接口地址 Base URL**：如 `https://api.openai.com/v1`（或任意兼容中转地址）
   - **API Key**：`sk-…`
   - **对话模型**：可点「获取模型」从接口拉取列表后点选，也可以直接手填
   - **温度**：默认 0.8，按需调整
   - 可选：**生图模型**（如 `gpt-image-1` / `dall-e-3`），用于 AI 生成角色立绘
3. 点「测试连接」确认可用，保存并完成。
4. 去「角色」牌桌点右上角 **+** 新建第一张牌：手写设定，或者把蒸馏文本交给 AI 整理。

## 版本更新机制

- 客户端请求 `https://api.github.com/repos/chiyu98/jijian/releases/latest`，对比当前版本与 `tag_name` 的语义化版本号。
- 发现新版本后，更新弹窗中的「下载并安装」会打开 Release 中附带的 `.apk` 下载地址；下载完成后点安装包**覆盖安装**即可，WebView 本地数据（角色 / 聊天 / 记忆 / 设置）会完整保留。
- 覆盖安装要求：包名同为 `com.jijian.app`、使用同一把签名密钥、`versionCode` 递增。
- 浏览器首次提示下载时，需要允许「安装未知应用」。

## 构建与发版

```bash
npm install

# 本地开发（网页版）
node dev/serve.mjs        # http://127.0.0.1:8788
node dev/mock-api.mjs     # 模拟 OpenAI 兼容接口 + GitHub Releases（可选）

# 发一个新版本
# 1) 修改 app.js 顶部的 APP_VERSION（唯一版本号来源）
# 2) 同步 dist/，并自动更新 android/app/build.gradle 与 package.json 的版本
node dev/build-web.mjs    # 或 npm run build:web
# 3) 打包安卓 APK
npm run android:sync      # 构建 dist 并 cap sync android
npm run android:apk       # 等价于 cd android && ./gradlew assembleRelease
# 4) 把 android/app/build/outputs/apk/release/app-release.apk 上传到 GitHub Release（tag 形如 v0.1.0）
```

- 版本号规则：`MAJOR.MINOR.PATCH` → `versionCode = MAJOR × 10000 + MINOR × 100 + PATCH`（0.1.0 → 100）。
- 安卓正式签名读取本机的 `android/keystore.properties` 与 `android/keystore/`（已在 `.gitignore` 中忽略，绝不入库）；没有该文件时会产出未签名包。
- 网页版由 GitHub Pages 直接从 `main` 分支根目录发布，推送即更新。

## 测试

```bash
node data/test-core.mjs                 # 核心逻辑单测：44 项
# 先启动 dev/serve.mjs 与 dev/mock-api.mjs，然后：
node dev/ui-test/browser-check.mjs      # 无头 Edge 端到端测试：70 项
node dev/ui-test/promo-shots.mjs        # 重新生成 docs/ 宣传截图与横幅
```

端到端测试覆盖：开场动画、创建角色、未配置 AI 时的引导、获取模型、流式聊天、429 限流自动重试与手动重试、记忆批量提取与满额整理成「完整记忆」、AI 整理与 AI 立绘、卡牌翻面开关、主动消息、设置与温度提示、版本检查与更新弹窗、删除角色、会员占位界面、控制台无报错等完整流程。

## 项目结构

```
jijian/
├─ index.html / style.css      # 页面骨架与深色金色全息主题
├─ core.js                     # 纯逻辑：提示词构建、消息组装、记忆与文本解析
├─ app.js                      # 界面与交互：路由、流式聊天、牌桌、设置、版本更新
├─ assets/                     # 牌背、默认牌面、图标、雕花等素材
├─ manifest.webmanifest        # PWA 清单
├─ data/test-core.mjs          # 核心逻辑单测（44 项）
├─ dev/
│  ├─ serve.mjs                # 本地静态服务器 :8788
│  ├─ mock-api.mjs             # 本地模拟 OpenAI 兼容接口与 Releases :8787
│  ├─ build-web.mjs            # 同步 dist/ 并同步 gradle / package.json 版本号
│  └─ ui-test/
│     ├─ browser-check.mjs     # 无头 Edge 端到端测试（70 项）
│     ├─ promo-shots.mjs       # 生成 docs/ 宣传截图与横幅
│     └─ banner.html
├─ docs/                       # README 宣传图
├─ android/                    # Capacitor 安卓工程（com.jijian.app）
└─ capacitor.config.json
```

## 隐私

- 不收集、不上传任何个人数据；没有统计、没有账号系统。
- 角色、聊天、记忆、API 配置只保存在本机；请求只会发往你自行配置的 AI 接口地址，以及检查更新时的 GitHub Releases 公开接口。
- 请妥善保管自己的 API Key，不要把带有 Key 的截图或备份发给他人。

## License

[MIT](LICENSE) © 2026 chiyu98
