# Task #1 • Browser-local study session

[Editable review mockup](local-study.svg) · [CSE404 standards](https://webdev.cse.buffalo.edu/cse404/guidelines/)

As a student, I want to open a citation in my revision template so that I can read the corresponding slide before studying it.

## Design and implementation

The document index stays alongside the editable instruction and results. On narrow screens the index moves above them. No seed content, retrieval service or question bank. The user decides when to load the model. This increment supersedes the planning-only description in the original README.

Serve docs/ over HTTPS or localhost. The existing planner hands a dependency graph to study.js. A dedicated module worker serializes calls to WebLLM 0.2.89 (llm.mjs, Apache license included). Qwen2.5-1.5B-Instruct uses one GPU engine, separate chat contexts and role-specific instructions. Cited IDs must agree with inline labels and be allowed by the dependency graph. A valid citation may still misrepresent the text. The 8192-token context is finite. Review originals and retry with smaller inputs if needed. Only model assets are fetched on demand. No cloud inference fallback. Stopping terminates the worker. Browser model caches can persist.

## Acceptance • Open an uploaded source

1. Create a one-slide deck named Water.pptx containing “Water evaporates.” Create syllabus.txt containing “Explain evaporation.”
2. Upload both files, enter “解释蒸发” and choose 生成分析计划. Expect two source blocks and five planned tasks.
3. On a WebGPU desktop with sufficient memory, choose 启动本地分析. Expect download progress on first use, then task progress. After a successful run select the lecture citation. Expect Water.pptx and the original slide text. If the model gives an invalid reference expect a visible error and no template.
4. Edit the draft. The previous answer disappears. Return to the workspace, remove syllabus.txt and regenerate. The syllabus step reads 已跳过.

## Acceptance • Stop or use planning only

1. With Water.pptx loaded, start analysis and choose 停止分析 before completion. Expect 已停止 and no new answer.
2. In a browser without WebGPU, generate the same plan. The local start button is disabled. Export still downloads AI4Examination-plan.json including the source text.

Run node --test tests/study.test.cjs for graph and failure checks. Review this task on its branch before a PR into dev.
