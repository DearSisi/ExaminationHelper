# AI4Examination

Use a lecture deck and an optional syllabus to build an exam review set in your browser. A short study goal changes the emphasis. The five views stay the same for every goal.

[Public workspace](https://exam-slide-review.smart-frost-8889.chatgpt.site) · [Design and code notes](design/exam-review.md) · [Upload mockup](design/exam-workspace.svg) · [Results mockup](design/exam-results.svg) · [Acceptance tests](tests/acceptance.md)

![Upload workspace design](design/exam-workspace.png)

## Try it

From the repository root run `python -m http.server 3000 --bind 127.0.0.1 --directory docs` and visit [localhost](http://127.0.0.1:3000/). This static server supports guest study. For accounts and cloud saves use the public workspace above or run the Worker with D1 attached.

1. Drop a PPT, PPTX, PDF, DOCX, UTF-8 TXT or Markdown file into the empty workspace. Inspect the extracted text by clicking the file name. Mark any syllabus as 课程大纲. At least one lecture file is required.
2. Select 查看复习计划. Check the source ranges, task graph and optional instructions. 导出任务包 saves a JSON plan including extracted text. Keep it private.
3. On a WebGPU device with enough memory, select 启动本地分析. The first run downloads roughly 1 GB of Qwen2.5-1.5B-Instruct resources from Hugging Face and GitHub. Model weights may be cached. Planning and export still work without WebGPU.
4. Review explanations, worked slide examples and generated variations. Try the topic questions, unit papers and comprehensive paper before opening each answer. Click a source badge to inspect the underlying text. 下载全部结果 saves all sections, answers and a source index as JSON.

Guests can analyze and download without signing up. The app keeps guest work in page memory and creates no guest history. Refreshing clears the workspace. To keep a cloud copy, use 登录 / 注册 and enter a username, password and five-digit image code. Saving requires explicit confirmation. 我的存档 lists only your own saved items. Refreshing or closing the page clears the in-memory login token. Sign in again to see saved items.

The original file stays local. Saved outlines contain source labels and counts. Saved review sets can include quoted slide questions, generated explanations and answers. Only save material you have permission to store. No question bank, external course search or cloud inference service is used. Content from the model may be inaccurate even with valid source IDs. Verify each explanation against the slides.

## Limits

Up to 20 files, 40 MB each, 1.5 million UTF-16 units per file and 3 million total. Text extraction omits images, scans, chart interpretation and speaker notes. Legacy PPT is best effort. Use ordinary PPTX or a searchable PDF for unsupported files.

Slide/PDF windows span at most 10 original pages. Blocks also stop at 4,000 UTF-16 units or 32 fragments. Each unit groups at most 10 blocks within one file. These are page-based review units, not detected course chapters. Upload the chapters separately for custom boundaries. A single GPU runs the model roles serially. Long decks can take substantial time. The 8,192-token context can still overflow on dense inputs. Split the upload if necessary.

## GitHub Pages

The [gh-pages branch](https://github.com/DearSisi/ExaminationHelper/tree/gh-pages) contains only the static client. A repository admin can enable it under [Settings → Pages](https://github.com/DearSisi/ExaminationHelper/settings/pages) by selecting **Deploy from a branch**, **gh-pages**, **/ (root)** and **Save**. The expected project address is `https://dearsisi.github.io/ExaminationHelper/`. Keep the existing Worker and D1 service running.

- Run `node pages/build.mjs` in a clean checkout to generate `dist/pages/`. Publish its contents including `.nojekyll` at the root of the gh-pages branch. Keep the project path and all client assets relative.
- Guest study and the model run on the static site. When the user asks to sign in or save, a separate HTTPS account panel handles passwords and session tokens on the existing service. The parent only sends study content after explicit save confirmation. Neither the Worker nor its secrets are included in the static bundle.
- The allowed origins are fixed in `worker/index.mjs`, `docs/panel.js`, `pages/bridge.js` and `pages/build.mjs`. Update them together if the domain changes. Every Pages project under the same GitHub account shares its origin.
- Run `node tests/pages.cjs` after building with jsdom installed. Once Pages is live, try the public URL in a fresh browser, import a text file as a guest, then sign in and confirm a saved outline appears in My Archives.

## Task #2 · Accounts and hosting

- Use Node.js 24 and run `node --test tests/*.test.*`. For DOM checks, install jsdom 26 in development with `npm install --no-save --no-package-lock jsdom@26`, then run `node tests/workspace.cjs` and `node tests/account-ui.cjs`. The tests use synthetic course materials, simulated model outputs and a separate in-memory SQLite database.
- Run `node build.mjs` from the project root to assemble the client, Worker and migrations. Serve `dist/client` via the ASSETS binding and route `/api/*` to `dist/server/index.js` on the same HTTPS origin. Static GitHub Pages alone supports guest mode only.
- Bind a persistent D1 database as DB. Apply the numbered SQL files in `drizzle/` once in order. The second migration leaves existing archives intact. Keep database files, account secrets and deployment-specific metadata outside Git.
- Set AUTH_PEPPER to a stable, randomly generated 32-byte server secret before registration. Losing it invalidates password checks. The optional ARCHIVE_DIGEST is for the pre-existing owner's high-entropy credential only. That name is reserved and has no access to other users' archives. New installations can omit it.
- Usernames are normalized to lowercase. Passwords use PBKDF2-SHA256 with a unique salt and a separate server-side HMAC secret. Session secrets expire after 12 hours and are held only in page memory. Logout revokes the current token. No phone, email or third-party login is required. No password recovery is configured.
- Each signup or login consumes a fresh 3-minute image challenge. The basic CAPTCHA and rate limits mitigate automated requests but cannot prevent all abuse. Security counters and expiring challenges do not contain course data. Each account can save up to 100 items, 900 KB per request.

Client libraries include fflate 0.8.4, SheetJS CFB 1.2.2, Mozilla PDF.js 6.5.438 with worker and CMaps under `docs/vendor/`, and WebLLM in `docs/llm.mjs`. Licenses are included.

Task #2 is on `#2-域名與資料庫部署` and includes the workspace from `#1-Website-Build`. Follow the [CSE404 standards](https://webdev.cse.buffalo.edu/cse404/guidelines/) for task review and a PR into `dev`. Earlier planning and template designs in `design/` are retained for project history.
