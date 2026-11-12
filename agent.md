# Ariadne — 改进记录

以后每次改进都追加在这个文件里。新决定或已经成立的想法写进仓库根 `cursor.md`，不要写进这里。
本文件不是仓库根 `AGENTS.md`。编码时仍以任务书、`AGENTS.md`、`docs/frontend-aesthetics.md` 为准。

## 2026-11-07 — 课文页

主人批准的计划是：下一阶段先做一章课文，不重做整站，不先做积分或全书自动分章。计划文件不在仓库里，而在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/lesson_page_first_02e75e2c.plan.md`。

做了这些：

- 新地址 `/lesson`。第五章是 `/lesson?book=immunology-3rd&chapter=ch05`。`/desk` 的章页阅读没有被换掉。
- 侧栏「在读书目」下增加本书章节。没有 blocks 的章只显示「这一章还没有解析」，不能点进去。
- 课文是单栏：配置里的章名、该章第一张教材原图、已抽出的知识点。第五章是「免疫细胞（第五章）」，136 个知识点，页码仍是原来的引用；未核验的保持琥珀，点开到 `/desk?book=&page=`。
- 原图由 `pdftoppm` 按 120 dpi 渲染指定物理页，经 `/api/lesson/page` 给出。只接受这一章 blocks 里已经出现的物理页。打开时是印刷页 p.48（物理页 64）。下一页 p.49 是书上的图 5-1。向第五章要物理页 10 或 40 会拒绝。
- 「这一章写下的事实」可展开。第五章写的是：物理页 64–79，pageOffset 16，blocks 698 条，实体卡 136 张，原图文件 `data/raw/immunology-3rd.pdf`。没有秒数。
- 追问仍用右侧 Clew。没有新的聊天框，没有模型选择器。

新文件：

- `apps/web/app/(desk)/lesson/page.tsx`
- `apps/web/app/api/lesson/page/route.ts`
- `apps/web/lib/lesson-chapter.ts`
- `apps/web/components/desk/SidebarLessonChapters.tsx`

改过的已有文件：`apps/web/app/(desk)/layout.tsx`、`apps/web/components/desk/Sidebar.tsx`。`Sidebar.tsx` 里还留着更早一次未提交的核页入口删除，这次只加了章节列表。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。浏览器点选被本机钩子拦住，所以用 `next start -p 3001` 核对了课文页、书桌 p.48、学习页的「认识 / 不熟」、Clew，以及 `/review` 回到书桌。核对完服务已停。没有在页面上逐个点击。仓库没有提交。

## 2026-11-07 — 一个知识点一屏

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/one_point_reading_6d2bfba8.plan.md`。没有改 `cursor.md`。

做了这些：

- 章入口仍是 `/lesson?book=immunology-3rd&chapter=ch05`。章名、当前原图、上一页 / 下一页、「这一章写下的事实」和 136 条名单都留着。名单里的名字链到 `point=<卡片 id>`。
- 点进去只留这一个点。标题用原来的中文名，正文用原来的一句话。页顶可以回到这一章。没有上一个或下一个就不放那个链接。第一个「免疫细胞」只有下一个，最后一个「T细胞按功能分类」只有上一个。
- 原图跟这条引用走，而且这一页必须已经在本章 blocks 里。树突状细胞是印刷页 p.48（物理页 64），下一个「单核细胞」是 p.49（物理页 65）。页码芯片仍是琥珀，点开到书桌该页。
- 引用对不上本章已解析页时不配图，也不拿章首页顶上。现有各章知识点的引用页都落在该章已解析页里，页面上没有现成的空图例子。选择函数对一条印刷页 10 的点断言结果是没有原图。不存在的 `point` 显示「这一章没有这个知识点。」，也没有原图。
- 知识点屏不再翻章页。`point` 和 `page` 同时出现时，以这个知识点为准。向第五章要物理页 10 或 40 仍拒绝。

改过的文件：`apps/web/lib/lesson-chapter.ts`、`apps/web/app/(desk)/lesson/page.tsx`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。浏览器点选仍被本机钩子拦住，所以用 `next start -p 3001` 核对了章入口、树突状细胞到单核细胞的原图、不存在的知识点、书桌 p.48、学习页上的「认识 / 不熟」文案、Clew 栏还在，以及 `/review` 回到书桌。没有在页面上逐个点击。核对完服务已停。仓库没有提交。

## 2026-11-07 — 书桌改成选章

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/desk_as_home_dff4256d.plan.md`。决定写进了 `cursor.md`。

做了这些：

- `/desk` 和 `/desk?book=immunology-3rd` 不再打开章页和卡轨。中栏是这本书的名字和「选择一章。」六章都能进课文，第五章链到 `/lesson?book=immunology-3rd&chapter=ch05`。这本书注册的章都已经有 blocks，所以「这一章还没有解析」这次没有出现在页面上；没有 blocks 的章仍只显示这句话，不能点。
- 侧栏「书桌」的说明改成「选书 · 选章」。
- 课文里的页码芯片，落在本章时打开课文该页。树突状细胞的 p.48 链到 `/lesson?book=immunology-3rd&chapter=ch05&page=48`，原图仍是物理页 64。芯片仍是琥珀。
- `/desk?book=immunology-3rd&page=48` 仍是原来的章页阅读。

改过的文件：`apps/web/app/(desk)/desk/page.tsx`、`apps/web/app/(desk)/lesson/page.tsx`、`apps/web/components/CiteChip.tsx`、`apps/web/components/desk/Sidebar.tsx`、`cursor.md`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。浏览器点选被本机钩子拦住，所以用 `next start -p 3001` 核对了选章页、课文对页和带 `page` 的旧书桌。没有在页面上逐个点击。核对完服务已停。仓库没有提交。

## 2026-11-07 — 识别目录

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/detect_contents_pages_849db9f6.plan.md`。决定写进了 `cursor.md`。

做了这些：

- 新脚本 `scripts/detect_toc.py` 用现有的 `pdftoppm` 和 Apple Vision，dpi 200、语言 `zh-Hans`，读种子 PDF 物理页 1–16。没有改 OCR 阈值，也没有在打开书桌时现算。
- 结果写在 `data/toc/immunology-3rd.toc.json`。认出 19 条：第二章 p.10 到第二十章 p.299。每一条的原文都在对应物理页的 OCR 行里。第一篇、第二篇、第一章的那一行没有行尾印刷页码，所以没有收。节没有收。
- 书桌选章页增加可展开的「目录识别」，写「共 19 条。」和这 19 条标题与印刷页码。下面仍是配置里的六章，第五章仍进课文。`config/chapter.json` 里 ch05 仍是物理页 64–79。
- 文件没有时写「还没有识别目录。」失败时写「目录没有识别出来。」这次文件是成功的，页面上没有这两句。

改过的文件：`scripts/detect_toc.py`、`apps/web/lib/toc.ts`、`apps/web/app/(desk)/desk/page.tsx`、`data/toc/immunology-3rd.toc.json`、`cursor.md`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。`config/chapter.json`、`config/books.json`、`data/chapters`、`data/cards` 没改。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。浏览器点选被本机钩子拦住，所以用 `next start -p 3001` 核对了目录识别的 19 条、第五章课文原图，以及 `/desk?page=48` 仍是原来的章页。没有在页面上逐个点击。核对完服务已停。仓库没有提交。

## 2026-11-07 — 选章名单改跟目录走

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/toc_chapter_list_b1b1a2ea.plan.md`。决定写进了 `cursor.md`。

做了这些：

- `scripts/detect_toc.py` 再跑了一次。没有印刷页码的篇和章也收进来，`printed` 为空。现在 `data/toc/immunology-3rd.toc.json` 是 22 条：第一篇、第一章、第二篇，然后第二章 p.10 到第二十章 p.299。节没有收。
- 书桌和侧栏的章名单在目录成功时改跟这 22 条走。第二章进 `ch01`，第三章进 `ch03`，第四章进 `ch04`，第五章进 `ch05`，第六章进 `ch06`，第七章进 `ch07`。第八章 p.90 起写「这一章还没有解析」，不能点。第一篇、第一章、第二篇写「这一行没有印刷页码」，不能点。
- 「目录识别」只写「来自物理页 1–16 的 OCR。共 22 条。」不再把标题列第二遍。
- `config/chapter.json` 里 ch05 仍是物理页 64–79。第五章课文原图仍是物理页 64。`/desk?page=48` 仍是原来的章页。

改过的文件：`scripts/detect_toc.py`、`data/toc/immunology-3rd.toc.json`、`apps/web/lib/toc.ts`、`apps/web/lib/lesson-chapter.ts`、`apps/web/app/(desk)/desk/page.tsx`、`apps/web/components/desk/Sidebar.tsx`、`apps/web/components/desk/SidebarLessonChapters.tsx`、`cursor.md`。`HeYeSession.tsx`、`StudySession.tsx`、`config/chapter.json`、`data/chapters`、`data/cards` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。浏览器点选被本机钩子拦住，所以用 `next start -p 3001` 核对了名单、第五章链接和第八章的不能点。没有在页面上逐个点击。核对完服务已停。仓库没有提交。

## 2026-11-07 — 章名单离开侧栏底部

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/sidebar_chapter_overflow_a05ca782.plan.md`。决定写进了 `cursor.md`。

侧栏「在读书目」不再列 22 条目录。书名、一行摘要和「学习 →」留着。章节组件 `SidebarLessonChapters.tsx` 删了。书桌中栏仍从第一篇排到第二十章，第五章仍进 `ch05`，第八章仍不能点。

改过的文件：`apps/web/components/desk/Sidebar.tsx`、`apps/web/app/(desk)/layout.tsx`，删了 `apps/web/components/desk/SidebarLessonChapters.tsx`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 核对了侧栏 HTML 里没有章名，中栏仍有第五章链接和第八章的「这一章还没有解析」。浏览器点选被本机钩子拦住，没有逐个点击。核对完服务已停。仓库没有提交。

## 2026-11-07 — 一个知识点的课文和练习

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/point_lesson_practice_7f7ac6ff.plan.md`。决定写进了 `cursor.md`。

做了这些：

- 知识点带上卡上的分栏、易错和题目。原文不改写，不调用模型。
- `/lesson?book=immunology-3rd&chapter=ch05&point=immune-cell` 写出「定义」「分类」，文字与 JSON 一致，并有「易错」。原图仍是物理页 64。
- 加上 `part=practice` 后看到两条已有题目和两个「揭晓」。答案不在初次页面正文里。揭晓是这一页里的开关，不写入学习进度。
- 顶上是「课程」「练习」，当前项用朱砂。

改过的文件：`apps/web/lib/lesson-chapter.ts`、`apps/web/app/(desk)/lesson/page.tsx`、`apps/web/components/lesson/LessonPracticeList.tsx`、`cursor.md`。`HeYeSession.tsx`、`StudySession.tsx`、目录 JSON 和章配置没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 把课文和练习的正文对过 JSON。浏览器点选被本机钩子拦住，没有点「揭晓」。核对完服务已停。仓库没有提交。

## 2026-11-07 — 免疫细胞的一页讲义

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/grounded_point_lecture_d9537d82.plan.md`。决定写进了 `cursor.md`。

做了这些：

- 新脚本 `scripts/write_point_lecture.mjs` 只读第五章印刷页 48 的 OCR 和「免疫细胞」的一句话。模型档位与抽取脚本相同。没有 `DEEPSEEK_API_KEY` 或 `GLM_API_KEY`，所以没有调用模型，也没有换一家再试。
- `data/lessons/immune-cell.lesson.json` 的状态是失败，原因是「没有模型档位。」句子是空的。没有 `verified: true`。
- 课程页在分栏之上读这份文件。失败时写「这一页没有写出讲义。」「定义」「分类」、原图物理页 64 和两条练习题仍在。别的知识点没有这份文件，不提讲义。

改过的文件：`scripts/write_point_lecture.mjs`、`apps/web/lib/lesson-lecture.ts`、`apps/web/app/(desk)/lesson/page.tsx`、`data/lessons/immune-cell.lesson.json`、`cursor.md`。`data/cards/ch05.entities.json`、`HeYeSession.tsx`、`StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 核对了失败句、分栏还在，以及树突状细胞那页不提讲义。核对完服务已停。仓库没有提交。

## 2026-11-08 — MiniMax 写出免疫细胞讲义

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/minimax_grounded_lecture_ef5e1f39.plan.md`。决定写进了 `cursor.md`。密钥没有写入仓库。

做了这些：

- 讲义脚本在有 `MINIMAX_API_KEY` 时只用 MiniMax，调用失败不换 DeepSeek 或 GLM。抽取脚本仍先 DeepSeek、再 GLM，只有单独设置 MiniMax 时才用它。
- 国际地址 `https://api.minimax.io/v1` 返回 invalid api key。这次改用国内地址 `https://api.minimaxi.com/v1`，模型 `MiniMax-M3.1-Flash`，写出 6 句。每句引文去掉空白后都能在印刷页 48 的 OCR 正文里找到。
- 课程页在分栏之上显示这 6 句，页码芯片仍是琥珀 p.48。「定义」「分类」和两条练习题仍与卡片 JSON 一致。讲义文件里没有 `verified: true`。

改过的文件：`scripts/write_point_lecture.mjs`、`scripts/extract_cards.mjs`、`data/lessons/immune-cell.lesson.json`、`cursor.md`。`data/cards/ch05.entities.json`、`HeYeSession.tsx`、`StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 核对了 6 句都在课程页上，分栏还在。核对完服务已停。仓库没有提交。请到 MiniMax 把对话里出现过的密钥作废并换一把。

## 2026-11-08 — 旧链、讲义入口、目录章界

按已经排好的顺序做了三刀。没有 commit。

刀 A：书架「续开 p.N」、继续上次、侧栏和书桌里的换书、卡片上的「对页」和页码芯片，印刷页落在已解析章里时打开 `/lesson?book=&chapter=&page=`。对不上的仍是原来的琥珀或旧章页。`/desk?book=&page=` 仍是旧章页。`StudySession.tsx` 和 `HeYeSession.tsx` 没改，学习会话里自己拼的「回书桌本页」仍去旧章页。

刀 B：`scripts/write_point_lecture.mjs` 可以写 `node scripts/write_point_lecture.mjs <章 id> <知识点 id>`。印刷页取这张卡上第一条能在该章 OCR 里找到的引用。环境里没有 MiniMax、DeepSeek、GLM 的档位，所以没有写第二篇，也没有把失败文件写到别的知识点上。「免疫细胞」的 6 句还在。

刀 C：`scripts/apply_toc_bounds.py` 把 19 条有印刷页码的目录写回章配置。`ch05` 仍是物理页 64–79。`ch01` 改成物理页 26–33，并重跑了 OCR。`ch08`–`ch20` 新写了章界并跑完 OCR。第二十章 p.318 是空页，覆盖率 96%。没有模型档位，卡片没有重抽。这些新章能进课文，知识点是 0。`ch01` 原来的卡片还在；引用落在印刷页 10 以前的，课文里不再配原图。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 对过书桌：19 条有页码的章链到课文，第一篇、第一章、第二篇写「这一行没有印刷页码」。第八章课文写实体卡 0 张、印刷页 p.90。第二章课文是 p.10、40 张卡。「免疫细胞」卡片上的对页链到课文 p.48，6 句讲义还在。核对完服务已停。仓库没有提交。

## 2026-11-08 — 临时积分流水

计划在 Cursor 自己的计划目录：`/Users/nukeab/.cursor/plans/learning_product_surface_94e6da29.plan.md`。决定写进了 `cursor.md`。这一项没有调用模型。

做了这些：

- `AGENTS.md` 里的云额度墙改为允许按 `config/credits.json` 和 `data/credits/<userId>.jsonl` 流水扣点。钥匙、价目和 `NEXT_PUBLIC_*` 仍不进客户端。会员价格和档位仍不做。
- 用量返回时，积分 = 向上取整（输入 token + 输出 token × 4）÷ 1000，至少 1。没有用量时用配置里的保底分。本机 OCR 记 0。失败且没有可用结果记 0，仍写一条。余额不够就拒绝。同一幂等键再提交返回原记录。删书没有退款动作。开户赠送默认 0。
- 用临时目录对过：赠送 100 后同一讲义键扣 5 分只发生一次；换一套用量再提交仍是原来的 −5。失败、OCR 不减余额。40 页抽取在余额不够时拒绝，短差 31，流水不增加。坏行不会被当成 0 分继续记。

改过的文件：`AGENTS.md`、`cursor.md`、`.gitignore`、`config/credits.json`、`apps/web/lib/credits-ledger.ts`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。账本核对通过。后面的账号和模型菜单停在核对请求 id：当前环境没有 DeepSeek、GLM、MiniMax 的钥匙，没有向供应商发请求，也没有把旧的 `deepseek-chat` 或 `glm-4.6` 写成新档。仓库没有提交。

## 2026-11-08 — 首页、图鉴、顶栏、课文六件

钥匙放在 `apps/web/.env.local`。向供应商拉了模型列表，没有把钥匙写进仓库。

- MiniMax 列表里有 `MiniMax-M3.1-Flash`。智谱列表里有 `glm-5.3-flash`，用的是已填写的 `ZHIPU_API_KEY`。`GLM_API_KEY` 和 `DEEPSEEK_API_KEY` 仍是注释。DeepSeek v4.1 没有标成可用，也没有改用 `deepseek-chat` 或 `glm-4.6`。
- 账号用 Node `scrypt` 和 HttpOnly cookie。首页 `/` 是公告、教材和课题。原来的书架工具改到 `/library`。图鉴按目录槽位。顶栏有临时余额、邀请链接和学习计数。
- 课文页可以选已核对的模型和三档风格，导出已有讲义，笔记本只收讲义里的句子。打开页面不调用模型。没有指定模型时，讲义脚本不会覆写「免疫细胞」那 6 句，`model` 仍是 `MiniMax-M3.1-Flash`。临床开头和对照在这页还没有，页面写没有。

检查：`tsc` 通过。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。仓库没有提交。

## 2026-11-09 — DeepSeek v4.1 核对

`DEEPSEEK_API_KEY` 已填写。向 `https://api.deepseek.com/models` 核对，这把钥匙能看见 `deepseek-flash` 和 `deepseek-v4-pro`。DeepSeek v4.1 用 `deepseek-flash`。没有改成 `deepseek-v4-pro`，也没有改成 `deepseek-chat`。`config/models.json` 里这一档标成已核对。没有调用模型，没有改「免疫细胞」讲义。仓库没有提交。

## 2026-11-09 — 登录门

按 `docs/superpowers/specs/2026-11-09-login-gate-design.md` 做。决定写进了 `cursor.md`。没有调用模型。

做了这些：

- 新地址 `/login`。没有侧栏、Clew、顶栏和公告。字标、标题、说明、名字、密码、实心朱砂按钮和切换行按说明排列。按钮色是现有朱砂 `#b23a2a`。已经登录的人打开 `/login`，去首页。
- 没有会话时，首页、书桌、课文、书架、图鉴、导入、实体卡、阅读器和同壳的 `/study`、`/review` 先到 `/login`。渲染前就转走，响应正文里不带公告或教材。`/invite` 仍可打开，未登录仍写「先登录，再打开这个邀请。」`/api` 这次没有加会话检查。
- 首页拿掉登录表。课题创建和「短材料路径」留在原处。不再写「当前是某某」。
- 书桌顶栏在名字右侧放「退出」。退出后回到 `/login`。
- 登录失败写「账号或密码不对。」名字留下，密码清空。名字占用、长度不够和「没有完成。」按说明出现。切换登录和注册时清掉错误。

改过的文件：`apps/web/proxy.ts`、`apps/web/lib/current-user.ts`、`apps/web/components/desk/DeskShell.tsx`、`apps/web/components/login/LoginForm.tsx`、`apps/web/app/login/page.tsx`、`apps/web/app/(desk)/layout.tsx`、`apps/web/app/(shell)/layout.tsx`、`apps/web/app/(desk)/page.tsx`、`apps/web/components/home/HomeAccount.tsx`、`apps/web/components/desk/DeskAccountBar.tsx`、`apps/web/app/(visit)/layout.tsx`、`apps/web/app/(visit)/invite/[token]/page.tsx`、`cursor.md`、`agent.md`、`docs/superpowers/specs/2026-11-09-login-gate-design.md`。邀请页从书桌门里移出，地址仍是 `/invite/[token]`。`HeYeSession.tsx`、`StudySession.tsx`、模型菜单和「免疫细胞」讲义没改。账号存储没改。

检查：`tsc` 退出码 0。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。Cursor 浏览器被本机钩子拦住，所以用 `next start -p 3001` 和本机 headless Chrome 核对了未登录跳转、错误文案、名字留下、密码清空、注册占用、登录进首页、退出回 `/login`、已登录再打开 `/login` 回首页，以及「免疫细胞」讲义和三档风格还在。核对用的临时账号已经从本机账号文件里删掉。核对完服务已停。仓库没有提交。

## 2026-11-09 — 课题回答说明

学习产品计划五项和登录门都已落地。计划里留下的下一句是：课题不要只停在标题和路径上。说明先写在 `docs/superpowers/specs/2026-11-09-topic-answer-design.md`。随后按这份说明做完，见下一节。

## 2026-11-09 — 课题回答

按 `docs/superpowers/specs/2026-11-09-topic-answer-design.md` 做。决定写进了 `cursor.md`。

做了这些：

- 首页课题标题链到 `/topic/<课题 id>`。路径仍写在标题下。别人的课题写「没有这个课题。」
- 课题页写出短材料，以及已经落盘的回答。没有回答文件时写「还没有写出回答。」引文对不上第五章 OCR，或文件里写了 `verified: true`，页面写「回答对不上这一章。」对得上的句子用琥珀页码链到课文该页。
- 脚本 `node scripts/write_topic_answer.mjs <课题 id> --model <目录 id>` 只读第五章原文和卡片。没有核对过的模型写成「没有模型档位。」，不换另一家。可用回答按讲义的保底分记一笔；同一课题、同一模型、同一份短材料不扣第二次。失败且没有可用回答记 0。余额不够不调用模型。
- 回答写在 `data/topics/<id>.answer.json`。课题记录本身不改。文件里没有 `verified`。

改过的文件：`scripts/write_topic_answer.mjs`、`apps/web/lib/topic-answer.ts`、`apps/web/lib/topics.ts`、`apps/web/app/(desk)/topic/[id]/page.tsx`、`apps/web/app/(desk)/page.tsx`、`cursor.md`、`agent.md`、`docs/superpowers/specs/2026-11-09-topic-answer-design.md`。`HeYeSession.tsx`、`StudySession.tsx` 和 Clew 建议接口没改。这次核对没有调用模型。

检查：`tsc` 退出码 0。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。`pnpm --filter web build` 通过。用 `next start -p 3001` 对过空回答、对不上的引文、对得上的 p.48，以及另一个账号看不到这条课题。核对用的临时账号和课题文件已删。核对完服务已停。仓库没有提交。

## 2026-11-10 — 短材料改为贴正文

首页创建课题不再要仓库路径。学生贴一段短材料，记录写成 `material`。名单只留标题。课题页显示这段正文。回答脚本对这段正文做哈希和引用核对；旧记录如果只有 `materialPath`，仍按那个相对路径读文件。超过 64 KiB 写「短材料太长，这次没有读完。」打开页面不调用模型。第五章、积分和 Clew 没改。

改过的文件：`apps/web/lib/topics.ts`、`apps/web/app/api/topics/route.ts`、`apps/web/components/home/HomeAccount.tsx`、`apps/web/app/(desk)/page.tsx`、`apps/web/lib/topic-answer.ts`、`apps/web/app/(desk)/topic/[id]/page.tsx`、`scripts/write_topic_answer.mjs`、`cursor.md`、`agent.md`。`HeYeSession.tsx` 和 `StudySession.tsx` 没动。

检查：`tsc` 退出码 0。`pnpm --filter web lint` 仍是 2 个错误、0 个警告。用临时课题对过：贴上的正文能被脚本读到「没有模型档位。」，旧路径记录也能读出原文。核对用的临时课题已删。仓库没有提交。
