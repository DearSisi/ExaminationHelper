(() => {
  const run = $("#run"),
    state = $("#state"),
    output = $("#answer"),
    meter = $("#meter");
  let active = null;
  const names = {
    instruction: "改写指令",
    scope: "提取大纲",
    scopeSummary: "核对范围",
    study: "分析课件",
    merge: "合并证据",
    template: "整理答题模板",
  };
  function clear() {
    active?.abort();
    output.replaceChildren();
    meter.hidden = true;
    state.textContent = "尚未运行";
    run.textContent = "启动本地分析";
  }
  document.addEventListener("click", (e) => {
    if (
      e.target.closest(
        '[data-act="back"],[data-act="restore"],[data-act="confirm"]',
      )
    )
      clear();
  });
  $("#instruction").addEventListener("input", clear);
  if (!navigator.gpu) {
    $("#device").textContent = "仅计划模式";
    $("#requirements").textContent =
      "当前浏览器没有 WebGPU。请用支持 WebGPU 的桌面浏览器打开 HTTPS 页面，或导出任务包。";
    run.disabled = true;
  }
  function validate(r, a) {
    if (!a || typeof a.text !== "string" || !Array.isArray(a.citations))
      throw Error("模型输出格式有误，请重试。");
    const inline = [...a.text.matchAll(/\[(C\d+)\]/g)].map((m) => m[1]);
    if (
      inline.some((id) => !a.citations.includes(id)) ||
      a.citations.some((id) => !inline.includes(id)) ||
      (r.source && !a.citations.includes(r.source.id))
    )
      throw Error("来源与正文不一致，已停止。请缩短指令后重试。");
    return a;
  }
  function render(a) {
    const body = document.createElement("div");
    body.className = "studyText";
    for (const part of a.text.split(/(\[C\d+\])/g)) {
      const id = part.slice(1, -1);
      if (!/^\[C\d+\]$/.test(part)) {
        body.append(part);
        continue;
      }
      const i = plan.chunks.findIndex((c) => c.id === id),
        c = plan.chunks[i];
      const b = document.createElement("button");
      b.className = "tag";
      b.textContent = id;
      b.title = c.name + " · " + span(c);
      b.setAttribute("aria-label", "查看 " + b.title);
      b.onclick = () => openChunk(i);
      body.append(b);
    }
    output.append(body);
    const note = document.createElement("small");
    note.textContent = "点击来源编号核对原文。模型可能误读课件，请以原文为准。";
    output.append(note);
  }
  run.onclick = async () => {
    if (active) {
      active.abort();
      return;
    }
    if (!plan?.instruction.trim()) {
      say("请先填写指令。");
      return;
    }
    clear();
    const controller = (active = new AbortController()),
      { signal } = controller;
    run.textContent = "停止分析";
    $("#instruction").readOnly = true;
    action("restore").disabled = true;
    const p = plan;
    meter.hidden = false;
    meter.max = p.tasks.length;
    meter.value = 0;
    let worker,
      queue = Promise.resolve();
    const request = (r) =>
      new Promise((resolve, reject) => {
        signal.throwIfAborted();
        const cancel = () => reject(signal.reason);
        signal.addEventListener("abort", cancel, { once: true });
        const label =
          names[r.role] + " · " + (meter.value + 1) + " / " + meter.max;
        state.textContent = label;
        worker.onerror = () =>
          reject(Error("模型组件启动失败，请检查网络和浏览器支持。"));
        worker.onmessage = ({ data }) => {
          if ("progress" in data) {
            state.textContent =
              data.progress >= 100
                ? label
                : "准备模型 · " + data.progress + "%";
            return;
          }
          signal.removeEventListener("abort", cancel);
          if (data.error) return reject(Error(data.error));
          try {
            resolve(validate(r, data.answer));
          } catch (e) {
            reject(e);
          }
        };
        worker.postMessage(r);
      });
    try {
      worker = new Worker("./inference.mjs", { type: "module" });
      signal.addEventListener("abort", () => worker.terminate(), {
        once: true,
      });
      // Planner may submit three jobs at once. A single GPU engine runs them serially.
      const answer = await Planner.run(
        p,
        { generate: (r) => (queue = queue.then(() => request(r))) },
        { signal, onProgress: () => meter.value++ },
      );
      signal.throwIfAborted();
      render(answer);
      state.textContent = "已完成 · " + meter.max + " 个任务";
      run.textContent = "重新分析";
    } catch (e) {
      if (signal.aborted) {
        if (!$("#review").hidden) state.textContent = "已停止";
      } else state.textContent = e.message;
      run.textContent = "重新分析";
    } finally {
      worker?.terminate();
      active = null;
      $("#instruction").readOnly = false;
      action("restore").disabled = false;
    }
  };
})();
