# AI4Examination

Use a lecture deck and an optional syllabus to build an exam review set in your browser. A short study goal changes the emphasis. The five views stay the same for every goal.

[Private deployment](https://exam-slide-review.smart-frost-8889.chatgpt.site) · [Design and code notes](design/exam-review.md) · [Upload mockup](design/exam-workspace.svg) · [Results mockup](design/exam-results.svg) · [Acceptance tests](tests/acceptance.md)

![Upload workspace design](design/exam-workspace.png)

## Try it

From the repository root run `python -m http.server 3000 --bind 127.0.0.1 --directory docs` and visit [localhost](http://127.0.0.1:3000/). No build or API key is necessary.

1. Drop a PPT, PPTX, PDF, DOCX, UTF-8 TXT or Markdown file into the empty workspace. Inspect the extracted text by clicking the file name. Mark any syllabus as 课程大纲. At least one lecture file is required.
2. Select 查看复习计划. Check the source ranges, task graph and optional instructions. 导出任务包 saves a JSON plan including extracted text. Keep it private.
3. On a WebGPU device with enough memory, select 启动本地分析. The first run downloads roughly 1 GB of Qwen2.5-1.5B-Instruct resources from Hugging Face and GitHub. Model weights may be cached. Planning and export still work without WebGPU.
4. Review explanations, worked slide examples and generated variations. Try the topic questions, unit papers and comprehensive paper before opening each answer. Click a source badge to inspect the underlying text. 下载全部结果 saves all sections, answers and a source index as JSON.

Course content stays in page memory. Refreshing clears it. No question bank, external course search or cloud inference service is used. Content from the model may be inaccurate even with valid source IDs. Verify each explanation against the slides.

## Limits

Up to 20 files, 40 MB each, 1.5 million UTF-16 units per file and 3 million total. Text extraction omits images, scans, chart interpretation and speaker notes. Legacy PPT is best effort. Use ordinary PPTX or a searchable PDF for unsupported files.

Slide/PDF windows span at most 10 original pages. Blocks also stop at 4,000 UTF-16 units or 32 fragments. Each unit groups at most 10 blocks within one file. These are page-based review units, not detected course chapters. Upload the chapters separately for custom boundaries. A single GPU runs the model roles serially. Long decks can take substantial time. The 8,192-token context can still overflow on dense inputs. Split the upload if necessary.

## Verify and deploy

Run `node --test tests/*.test.cjs` with Node.js 22+. For the optional DOM integration test install jsdom 26 in a development environment with `npm install --no-save --no-package-lock jsdom@26`, then run `node tests/workspace.cjs`. Tests inject synthetic inputs and simulated model outputs. No credentials required. Verify actual WebGPU generation separately.

Publish only `docs/` to a static host with HTTPS and module MIME support. For a public GitHub repository, choose **Settings → Pages → Deploy from a branch**, the approved branch, and **/docs**. All assets use relative URLs. Keep student files and exports outside deployment. The private deployment above is restricted to the deployment account.

Client libraries include fflate 0.8.4, SheetJS CFB 1.2.2, Mozilla PDF.js 6.5.438 with worker and CMaps under `docs/vendor/`, and WebLLM in `docs/llm.mjs`. Licenses are included.

Keep task #1 on `#1-Website-Build`. Follow the [CSE404 standards](https://webdev.cse.buffalo.edu/cse404/guidelines/) for task review and a PR into `dev`. Earlier planning and template designs in `design/` are retained for project history.
