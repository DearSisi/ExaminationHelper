# AI4Examination

Upload your lecture files and syllabus, state a revision goal, and review exactly what each analysis task will receive. The workspace starts empty. All course evidence comes from the current upload.

[Local study preview](https://exam-helper-study.dongdong818.chatgpt.site) · [Interaction mockup](design/local-study.svg) · [Model acceptance tests](design/local-study.md) · [Original private preview](https://examination-helper-eh1.lrunze649.chatgpt.site) · [Design notes](design/website-build.md) · [Editable flow](design/flow.svg) · [Mobile](design/mobile.jpg) · [Review screen](design/plan.jpg) · [Acceptance walkthrough](tests/acceptance.md)

![Course material workspace](design/workspace.jpg)

## What runs today

1. Select or drop PPT, PPTX, PDF, DOCX, UTF-8 TXT or Markdown files. Click a file to check extracted text, and assign its role. File names containing “syllabus” or “课程大纲” default to the syllabus role.
2. Enter an optional goal. Generate a local plan and edit its instruction draft. Without a syllabus, scope extraction is skipped and the instructions prohibit guessing exam scope, format or weighting.
3. Inspect the source index, open each chunk at the original slide, page or paragraph, and expand task dependencies. Export JSON only when ready. The export contains the extracted text, file names and goal. Treat it as course material.

The app keeps uploads in memory. Refreshing or clearing the workspace discards them. It does not send files to a server. Choose 启动本地分析 to run Qwen2.5-1.5B-Instruct with WebGPU. The first run downloads approximately 1 GB of model assets from Hugging Face and GitHub. The browser can cache weights. Without WebGPU the planner remains available. Screenshots with files use temporary test fixtures only.

## Run locally

From the repository root run `python -m http.server 8080 --bind 127.0.0.1 --directory docs` and visit [localhost](http://127.0.0.1:8080/). For the ZIP, run the same command from the extracted project root. Use HTTP for PDF module loading. There is no build step.

## Model handoff

`docs/plan.js` exposes `Planner.build(files, goal)` and `Planner.run(plan, adapter, { signal, onProgress })`. study.js runs the plan through inference.mjs in a dedicated worker. Each role uses a fresh chat context on the same engine. A future backend can use the same module through CommonJS. Do not place keys in static assets. Rebuild and validate any client-supplied task graph on the server before execution.

Each `adapter.generate(request, { signal })` call receives a task ID, role, system instruction, editable instruction, dependency results, optional single source chunk and an output budget. A future adapter can optionally route instruction rewriting to a separate auxiliary model. Return an object with nonempty `text` and a `citations` array of supplied chunk IDs. The runner rejects unknown references, empty results, oversized outputs and missing dependencies. It checks source IDs, not factual accuracy. The tests inject a local stub. No model calls or credentials are required.

The plan uses file boundaries, up to 4,000 UTF-16 code units and 32 fragments per chunk. It groups large merges four at a time and schedules up to three concurrent tasks. These are prototype limits. The service must still enforce provider-specific token budgets and output validation. Model-generated results should be reviewed against cited sources.

## Limits and verification

Text extraction omits images, scans, chart interpretation and speaker notes. Legacy PPT support is best effort. Re-export unsupported or encrypted documents as ordinary PPTX or text PDF. The workspace accepts at most 20 files, 40 MB each, 1.5 million text units per file and 3 million total. Large files can be slow on mobile.

Run `node --test tests/*.test.cjs` with Node.js 22 or later. Local browser checks cover importing a two-slide PPTX with a DOCX syllabus and a PDF, following citations, editing and downloading a plan, removing scope, clearing state, invalid files and mobile sizing.

## Hosting and dependencies

Publish the contents of `docs/` on a static host serving JavaScript modules with the correct MIME type. On GitHub Pages the source directory can be `/docs` if enabled for this repository. The private preview is deployed separately. Only upload code, never a student's exported task bundle.

Browser libraries are served locally with their licenses under `docs/vendor/` — fflate 0.8.4 (Office ZIP), SheetJS CFB 1.2.2 (legacy compound files), and Mozilla PDF.js 6.5.438 with its worker and CMaps. No CDN is required.

Keep #1 changes on `#1-Website-Build`. Follow the [CSE404 development workflow](https://webdev.cse.buffalo.edu/cse404/guidelines/) for review before a PR to `dev`.
