# ExaminationHelper
AI4Examination

## #1 Website Build

ExamHelper is a Chinese-language practice prototype. Pick a subject or try the daily five-question set, check answers, then revisit mistakes until they are resolved. The 20 sample questions and their explanations are bundled. No AI service or account is connected.

[Design notes](design/website-build.md) · [Editable wireframe](design/flow.svg) · [Mobile layout](design/mobile.jpg) · [Answer feedback](design/feedback.jpg) · [Results](design/result.jpg)

![Dashboard after a five-question practice set and one retry](design/progress.jpg)

### Run locally

Open `docs/index.html` directly, or run `python -m http.server 8080 --directory docs` and visit [localhost](http://localhost:8080/). Use HTTP for consistent browser storage. There are no build steps, analytics, third-party assets or API keys.

### Verify

Run `node --test tests/practice.test.cjs` with Node.js 20 or later. Follow the [walkthrough](tests/acceptance.md) in a fresh browser profile. The [progress example](design/progress.jpg) shows two completed sets and six checked answers. Repeated attempts count in the weekly chart, while subject progress counts distinct questions. The last 100 completed sets stay on this browser only.

### Deploy

Publish **only the contents of `docs/`** to a static host. With GitHub Pages enabled, select the approved branch and `/docs` in Settings → Pages → Deploy from a branch. The [owner preview](https://examination-helper-eh1.lrunze649.chatgpt.site) is a separate deployment and does not follow Git pushes. Keep the private repository and site access settings separate.

Changes for this task stay on `#1-Website-Build`. Review against the [CSE404 workflow](https://webdev.cse.buffalo.edu/cse404/guidelines/) before opening a pull request into `dev`.
