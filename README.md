# AI4Examination

Use a lecture deck and an optional syllabus to build an exam review set in your browser. A short study goal changes the emphasis. The five views stay the same for every goal.

[Public workspace](https://passmyexam.github.io/) · [Sign in](https://passmyexam.github.io/account.html#login) · [Design and code notes](design/exam-review.md) · [Mobile workspace](design/minimal-mobile.png) · [Review plan](design/minimal-plan.png) · [Acceptance tests](tests/acceptance.md)

![Review workspace](design/minimal-desktop.png)

## English generation

All agents share Qwen3.5-2B in non-thinking mode. The interface, user input and source material retain their original language. Generated study content uses English. Chinese source exercises are marked as translations and linked to their original chunks for checking. English quotations must occur in the source.

The browser caches the [pinned MLC snapshot](https://huggingface.co/mlc-ai/Qwen3.5-2B-q4f32_1-MLC/tree/d835e5c41aa56174d915e8a3940cde599d3f5a30). The separate `qwen3.5-2b` branch of the Pages repository stores a restorable Git copy. Run `python3 restore.py` on that branch to reconstruct the embedding shard and verify the full checkpoint.

## Try it

From the repository root run `python -m http.server 3000 --bind 127.0.0.1 --directory docs` and visit [localhost](http://127.0.0.1:3000/). This static server supports guest study. For accounts and cloud saves use the public workspace above or run the Worker with D1 attached.

1. Drop a PPT, PPTX, PDF, DOCX, UTF-8 TXT or Markdown file into the empty workspace. Inspect the extracted text by clicking the file name. Mark any syllabus as 课程大纲. At least one lecture file is required.
2. Select 查看计划 or press Ctrl/Command + Enter in the optional study goal. Check the source ranges, task graph and optional instructions. 导出任务包 saves a JSON plan including extracted text. Keep it private.
3. On a WebGPU device with enough memory, select 启动本地分析. The first run downloads roughly 1.1 GB of Qwen3.5-2B resources from Hugging Face and GitHub. Model weights may be cached. Planning and export still work without WebGPU.
4. Review explanations, worked slide examples and generated variations. Try the topic questions, unit papers and comprehensive paper before opening each answer. Click a source badge to inspect the underlying text. 下载全部结果 saves all sections, answers and a source index as JSON.

Guests can analyze and download without signing up. Refreshing clears guest work. For cloud saves, choose 登录 / 注册 before adding files. The [account workspace](https://passmyexam.github.io/account.html#login) keeps its own session. If you already started as a guest, your work stays in the first tab. Open the account workspace in a new tab and add your files there. Saving requires explicit confirmation. 我的存档 lists your saved items. Refreshing or closing the page clears the in-memory login token.

The original file stays local. Saved outlines contain source labels and counts. Saved review sets can include quoted slide questions, generated explanations and answers. Only save material you have permission to store. No question bank, external course search or cloud inference service is used. Content from the model may be inaccurate even with valid source IDs. Verify each explanation against the slides.

## Limits

Up to 20 files, 40 MB each, 1.5 million UTF-16 units per file and 3 million total. Text extraction omits images, scans, chart interpretation and speaker notes. Legacy PPT is best effort. Use ordinary PPTX or a searchable PDF for unsupported files.

Slide/PDF windows span at most 10 original pages. Blocks also stop at 4,000 UTF-16 units or 32 fragments. Each unit groups at most 10 blocks within one file. These are page-based review units, not detected course chapters. Upload the chapters separately for custom boundaries. A single GPU runs the model roles serially. Long decks can take substantial time. The 8,192-token context can still overflow on dense inputs. Split the upload if necessary.

## GitHub Pages

Publish changes to the [gh-pages branch](https://github.com/passmyexam/ExaminationHelper/tree/gh-pages). Its `.github/workflows/sync-passmyexam.yml` workflow copies the site to the [organization's publishing branch](https://github.com/passmyexam/passmyexam.github.io/tree/gh-pages). GitHub Pages serves that branch at [passmyexam.github.io](https://passmyexam.github.io/). Preserve the workflow when replacing generated assets.

- The live branch uses `account.html` to open the existing hosted workspace under the organization URL. The hosted workspace handles credentials and archives. Guest files stay in the guest tab.
- This development branch also contains the embedded account panel. Run `node pages/build.mjs` and `node tests/pages.cjs` to test it locally. Its Worker frame policy and `docs/panel.js` message checks both require `https://passmyexam.github.io`.
- Before replacing the live account page with the embedded panel build, deploy the matching Worker and panel to the account service and verify a test save. Keep the current account page in place while the service uses the previous policy. Keep Worker code, credentials and database migrations out of Pages.

## Task #2 · Accounts and hosting

- Use Node.js 24 and run `node --test tests/*.test.*`. For DOM checks, install jsdom 26 in development with `npm install --no-save --no-package-lock jsdom@26`, then run `node tests/workspace.cjs` and `node tests/account-ui.cjs`. The tests use synthetic course materials, simulated model outputs and a separate in-memory SQLite database.
- Run `node build.mjs` from the project root to assemble the client, Worker and migrations. Serve `dist/client` via the ASSETS binding and route `/api/*` to `dist/server/index.js` on the same HTTPS origin. Static GitHub Pages alone supports guest mode only.
- Bind a persistent D1 database as DB. Apply the numbered SQL files in `drizzle/` once in order. The second migration leaves existing archives intact. Keep database files, account secrets and deployment-specific metadata outside Git.
- Set AUTH_PEPPER to a stable, randomly generated 32-byte server secret before registration. Losing it invalidates password checks. The optional ARCHIVE_DIGEST is for the pre-existing owner's high-entropy credential only. That name is reserved and has no access to other users' archives. New installations can omit it.
- Usernames are normalized to lowercase. Passwords use PBKDF2-SHA256 with a unique salt and a separate server-side HMAC secret. Session secrets expire after 12 hours and are held only in page memory. Logout revokes the current token. No phone, email or third-party login is required. No password recovery is configured.
- Each signup or login consumes a fresh 3-minute image challenge. The basic CAPTCHA and rate limits mitigate automated requests but cannot prevent all abuse. Security counters and expiring challenges do not contain course data. Each account can save up to 100 items, 900 KB per request.

Client libraries include fflate 0.8.4, SheetJS CFB 1.2.2, Mozilla PDF.js 6.5.438 with worker and CMaps under `docs/vendor/`, and WebLLM in `docs/llm.mjs`. Licenses are included.

Task #2 is on `#2-域名與資料庫部署` and includes the workspace from `#1-Website-Build`. Follow the [CSE404 standards](https://webdev.cse.buffalo.edu/cse404/guidelines/) for task review and a PR into `dev`. Earlier planning and template designs in `design/` are retained for project history.
