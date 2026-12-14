(() => {
  "use strict";

  const MD = window.__MD__ || {};
  const TOKEN = MD.token || "";
  const $ = (id) => document.getElementById(id);

  const ui = {
    sidebar: $("sidebar"),
    sessionList: $("sessionList"),
    sessionSearch: $("sessionSearch"),
    chatCount: $("chatCount"),
    newChat: $("newChat"),
    modelSelect: $("modelSelect"),
    modelDot: $("modelDot"),
    providerPill: $("providerPill"),
    repoPill: $("repoPill"),
    repoName: $("repoName"),
    reposDlg: $("reposDlg"),
    repoPane: $("repoPane"),
    repoPath: $("repoPath"),
    repoAdd: $("repoAdd"),
    repoFoot: $("repoFoot"),
    chatTitle: $("chatTitle"),
    ctxInput: $("ctxInput"),
    ctxInput2: $("ctxInput2"),
    ctxMaxOut: $("ctxMaxOut"),
    ctxChips: $("ctxChips"),
    ctxPill: $("ctxPill"),
    ctxFill: $("ctxFill"),
    ctxText: $("ctxText"),
    messages: $("messages"),
    empty: $("empty"),
    starters: $("starters"),
    jumpBtn: $("jumpBtn"),
    attachments: $("attachments"),
    slashMenu: $("slashMenu"),
    composer: $("composer"),
    input: $("input"),
    sendBtn: $("sendBtn"),
    attachBtn: $("attachBtn"),
    pathBtn: $("pathBtn"),
    runBtn: $("runBtn"),
    fileInput: $("fileInput"),
    toast: $("toast"),
    menuBtn: $("menuBtn"),
    moreBtn: $("moreBtn"),
    moreMenu: $("moreMenu"),
    paletteBtn: $("paletteBtn"),
    palette: $("palette"),
    paletteInput: $("paletteInput"),
    paletteList: $("paletteList"),
    help: $("help"),
    settingsBtn: $("settingsBtn"),
    settingsDlg: $("settingsDlg"),
    systemInput: $("systemInput"),
    tempInput: $("tempInput"),
    tempOut: $("tempOut"),
    themeSelect: $("themeSelect"),
    ctxHint: $("ctxHint"),
    settingsNote: $("settingsNote"),
    cwdLabel: $("cwdLabel"),
    ollamaDot: $("ollamaDot"),
    ollamaLabel: $("ollamaLabel"),
    themeRow: $("themeRow"),
    statusDot: $("statusDot"),
    statusModel: $("statusModel"),
    statusProvider: $("statusProvider"),
    statusCtx: $("statusCtx"),
    statusSpeed: $("statusSpeed"),
    statusCwd: $("statusCwd"),
    agentList: $("agentList"),
    agentCount: $("agentCount"),
    skillsBtn: $("skillsBtn"),
    mcpBtn: $("mcpBtn"),
    skillCount: $("skillCount"),
    mcpCount: $("mcpCount"),
    activeTags: $("activeTags"),
    agentsDlg: $("agentsDlg"),
    agentPane: $("agentPane"),
    agentForm: $("agentForm"),
    agentId: $("agentId"),
    agentName: $("agentName"),
    agentEmoji: $("agentEmoji"),
    agentModel: $("agentModel"),
    agentModelPick: $("agentModelPick"),
    agentSystem: $("agentSystem"),
    agentTemp: $("agentTemp"),
    agentCtx: $("agentCtx"),
    agentSkills: $("agentSkills"),
    agentMcp: $("agentMcp"),
    agentTools: $("agentTools"),
    agentUse: $("agentUse"),
    agentDelete: $("agentDelete"),
    agentNew: $("agentNew"),
    skillsDlg: $("skillsDlg"),
    skillPane: $("skillPane"),
    skillForm: $("skillForm"),
    skillId: $("skillId"),
    skillName: $("skillName"),
    skillDesc: $("skillDesc"),
    skillKeys: $("skillKeys"),
    skillBody: $("skillBody"),
    skillDefault: $("skillDefault"),
    skillAuto: $("skillAuto"),
    skillOn: $("skillOn"),
    skillDelete: $("skillDelete"),
    skillNew: $("skillNew"),
    mcpDlg: $("mcpDlg"),
    mcpPane: $("mcpPane"),
    mcpForm: $("mcpForm"),
    mcpId: $("mcpId"),
    mcpName: $("mcpName"),
    mcpTransport: $("mcpTransport"),
    mcpStdioFields: $("mcpStdioFields"),
    mcpHttpFields: $("mcpHttpFields"),
    mcpCommand: $("mcpCommand"),
    mcpArgs: $("mcpArgs"),
    mcpUrl: $("mcpUrl"),
    mcpEnabled: $("mcpEnabled"),
    mcpOn: $("mcpOn"),
    mcpTest: $("mcpTest"),
    mcpDelete: $("mcpDelete"),
    mcpNew: $("mcpNew"),
    mcpPresets: $("mcpPresets"),
    mcpOut: $("mcpOut"),
    modelIds: $("modelIds")
  };

  const S = {
    models: [],
    providers: {},
    sessions: [],
    session: null,
    streaming: false,
    controller: null,
    attachments: [],
    model: null,
    stick: true,
    filter: "",
    systemDefault: "",
    temperature: 0.3,
    lastSpeed: 0,
    lastElapsed: 0,
    ctxAfter: 0,
    ctxSession: null,
    agents: [],
    skills: [],
    mcp: [],
    skillIds: [],
    mcpIds: [],
    tools: false,
    repos: [],
    repo: null,
    guide: true,
    warming: {},
    agentId: null,
    startedAt: 0,
    speedTimer: null,
    renaming: null
  };

  const THEMES = [
    { id: "tokyo", label: "Tokyo Night", swatch: "#7aa2f7" },
    { id: "catppuccin", label: "Catppuccin", swatch: "#cba6f7" },
    { id: "gruvbox", label: "Gruvbox", swatch: "#fabd2f" },
    { id: "nord", label: "Nord", swatch: "#88c0d0" }
  ];

  let toastTimer = null;

  function toast(message, kind = "") {
    ui.toast.textContent = message;
    ui.toast.className = `toast show ${kind}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 3600);
  }

  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || "GET",
      headers: { "content-type": "application/json", "x-md-token": TOKEN },
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    const raw = await res.text();
    let data = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = { error: raw };
    }
    if (res.status === 401) {
      throw new Error("Session token rejected. Reload the URL printed in the terminal.");
    }
    if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
    return data;
  }

  function download(name, text) {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  }

  /* ---------------- theme ---------------- */

  function applyTheme(id) {
    const theme = THEMES.some((t) => t.id === id) ? id : "tokyo";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("md.theme", theme);
    ui.themeRow.querySelectorAll("[data-theme-pick]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.themePick === theme));
    });
    if (ui.themeSelect) ui.themeSelect.value = theme;
  }

  function renderThemes() {
    ui.themeRow.querySelectorAll("[data-theme-pick]").forEach((n) => n.remove());
    for (const theme of THEMES) {
      const button = document.createElement("button");
      button.className = "theme-swatch";
      button.dataset.themePick = theme.id;
      button.title = theme.label;
      button.setAttribute("aria-label", `Theme: ${theme.label}`);
      button.style.setProperty("--swatch", theme.swatch);
      ui.themeRow.appendChild(button);
    }
    ui.themeSelect.innerHTML = "";
    for (const theme of THEMES) {
      const option = document.createElement("option");
      option.value = theme.id;
      option.textContent = theme.label;
      ui.themeSelect.appendChild(option);
    }
    applyTheme(localStorage.getItem("md.theme") || "tokyo");
  }

  /* ---------------- markdown ---------------- */

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function inlineFmt(text) {
    const codes = [];
    let out = text.replace(/`([^`]+)`/g, (_, code) => {
      codes.push(code);
      return `\u0000${codes.length - 1}\u0000`;
    });
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(
      /\[([^\]]+)\]\((https?:[^)\s]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
    );
    out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
    return out;
  }

  function textBlockHtml(raw) {
    const lines = escapeHtml(raw).split(/\r?\n/);
    let html = "";
    let list = null;
    let para = [];
    let quote = [];

    const flushPara = () => {
      if (para.length) {
        html += `<p>${inlineFmt(para.join(" "))}</p>`;
        para = [];
      }
    };
    const closeList = () => {
      if (list) {
        html += `</${list}>`;
        list = null;
      }
    };
    const flushQuote = () => {
      if (quote.length) {
        html += `<blockquote>${inlineFmt(quote.join(" "))}</blockquote>`;
        quote = [];
      }
    };

    for (const line of lines) {
      if (!line.trim()) {
        flushPara();
        closeList();
        flushQuote();
        continue;
      }
      if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
        flushPara();
        closeList();
        flushQuote();
        html += "<hr />";
        continue;
      }
      const heading = line.match(/^(#{1,4})\s+(.*)$/);
      if (heading) {
        flushPara();
        closeList();
        flushQuote();
        const level = Math.min(heading[1].length, 4);
        html += `<h${level}>${inlineFmt(heading[2])}</h${level}>`;
        continue;
      }
      const quoted = line.match(/^\s*&gt;\s?(.*)$/);
      if (quoted) {
        flushPara();
        closeList();
        quote.push(quoted[1]);
        continue;
      }
      const task = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
      if (task) {
        flushPara();
        flushQuote();
        if (list !== "ul") {
          closeList();
          html += '<ul class="tasks">';
          list = "ul";
        }
        html += `<li class="task"><input type="checkbox" disabled ${
          task[1].toLowerCase() === "x" ? "checked" : ""
        } /> ${inlineFmt(task[2])}</li>`;
        continue;
      }
      const bullet = line.match(/^\s*[-*]\s+(.*)$/);
      if (bullet) {
        flushPara();
        flushQuote();
        if (list !== "ul") {
          closeList();
          html += "<ul>";
          list = "ul";
        }
        html += `<li>${inlineFmt(bullet[1])}</li>`;
        continue;
      }
      const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (numbered) {
        flushPara();
        flushQuote();
        if (list !== "ol") {
          closeList();
          html += "<ol>";
          list = "ol";
        }
        html += `<li>${inlineFmt(numbered[1])}</li>`;
        continue;
      }
      closeList();
      flushQuote();
      para.push(line.trim());
    }
    flushPara();
    closeList();
    flushQuote();
    return html;
  }

  function codeBlockHtml(lang, file, code) {
    const review = file
      ? `<span>${escapeHtml(file)}</span><button class="copy-btn" data-edit="${escapeHtml(file)}">review diff</button>`
      : "";
    return `<div class="codeblock"><div class="codebar"><span>${escapeHtml(
      lang || "text"
    )}</span>${review}<button class="copy-btn" data-copy="1">copy</button></div><pre><code>${escapeHtml(
      code
    )}</code></pre></div>`;
  }

  function mdToHtml(source) {
    const text = String(source ?? "");
    const fence = /```([\w.+#-]*)(?:[ \t]+file=([^\r\n]+))?\r?\n?([\s\S]*?)```/g;
    let html = "";
    let last = 0;
    let match;
    while ((match = fence.exec(text))) {
      if (match.index > last) html += textBlockHtml(text.slice(last, match.index));
      html += codeBlockHtml(match[1], match[2]?.trim(), match[3].replace(/\n$/, ""));
      last = fence.lastIndex;
    }
    if (last < text.length) html += textBlockHtml(text.slice(last));
    return html;
  }

  /* ---------------- models ---------------- */

  function modelLabel(id) {
    return S.models.find((m) => m.id === id)?.label ?? id ?? "model";
  }

  function currentModel() {
    return S.models.find((m) => m.id === S.model) ?? S.models[0] ?? null;
  }

  function providerName(model) {
    if (!model) return "";
    const provider = S.providers?.[model.provider]?.label ?? model.provider;
    return String(provider).toLowerCase();
  }

  function updateModelChrome() {
    const model = currentModel();
    ui.modelDot.className = "dot";
    ui.statusDot.className = "dot";
    if (!model) return;
    if (model.access === "local") {
      ui.modelDot.classList.add("ok");
      ui.statusDot.classList.add("ok");
    } else if (model.access === "no key") {
      ui.modelDot.classList.add("warn");
      ui.statusDot.classList.add("warn");
    } else {
      ui.modelDot.classList.add("cloud");
      ui.statusDot.classList.add("cloud");
    }
    ui.providerPill.textContent = providerName(model);
    ui.statusModel.textContent = model.label;
    ui.statusProvider.textContent = model.access === "local" ? "local" : "cloud";
    const local = model.access === "local";
    ui.ctxInput.hidden = !local;
    ui.ctxInput2.disabled = !local;
    ui.ctxInput.value = String(model.ctx ?? 4096);
    ui.ctxInput2.value = String(model.ctx ?? 4096);
    ui.ctxMaxOut.textContent = local ? `${shortTokens(model.ctx ?? 0)} now` : "";
    ui.ctxHint.textContent = local
      ? "any size; past the model max it spills to RAM or fails"
      : "cloud models use their own window";
    if (S.streaming) ui.statusDot.className = "dot live";
  }

  function renderModelSelect() {
    ui.modelSelect.innerHTML = "";
    const groups = [
      ["Local", S.models.filter((m) => m.access === "local")],
      ["Cloud", S.models.filter((m) => m.access !== "local")]
    ];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const group = document.createElement("optgroup");
      group.label = label;
      for (const model of list) {
        const option = document.createElement("option");
        option.value = model.id;
        option.textContent = model.access === "no key" ? `${model.label} · no key` : model.label;
        group.appendChild(option);
      }
      ui.modelSelect.appendChild(group);
    }
    if (S.model) ui.modelSelect.value = S.model;
    renderModelIds();
    updateModelChrome();
  }

  function renderModelIds() {
    ui.modelIds.innerHTML = "";
    for (const model of S.models) {
      const option = document.createElement("option");
      option.value = model.id;
      ui.modelIds.appendChild(option);
    }
  }

  function selectModel(id, quiet = false) {
    S.model = id;
    S.session && (S.session.model = id);
    localStorage.setItem("md.model", id);
    ui.modelSelect.value = id;
    updateModelChrome();
    updateCtxPill();
    if (!quiet) toast(`Model: ${modelLabel(id)}`, "ok");
    if (!quiet) warmModel(id);
  }

  /* ---------------- repos ---------------- */

  function samePath(a, b) {
    return String(a ?? "").toLowerCase() === String(b ?? "").toLowerCase();
  }

  function activeCwd() {
    return S.repo?.path || S.session?.cwd || MD.cwd || "";
  }

  function shortPath(full) {
    const home = /^([A-Za-z]:\\Users\\[^\\]+)/.exec(full)?.[1];
    return home ? full.replace(home, "~") : full;
  }

  function repoByPath(value) {
    if (!value) return null;
    const found = S.repos.find((repo) => samePath(repo.path, value));
    if (found) return found;
    const name = String(value).split(/[\\/]/).filter(Boolean).pop() || String(value);
    return { id: value, path: value, name, rel: name, hasAgents: false, hasGit: false, exists: true };
  }

  function renderRepoPill() {
    const repo = S.repo;
    ui.repoName.textContent = repo?.name ?? "workspace";
    ui.repoPill.title = `${activeCwd()}${repo?.hasAgents ? `\nAGENTS.md ${S.guide ? "on" : "off"}` : "\nno AGENTS.md"}\nclick to switch`;
    ui.repoPill.classList.toggle("guide", Boolean(repo?.hasAgents && S.guide));
    ui.repoPill.classList.toggle("off", Boolean(repo?.hasAgents && !S.guide));
  }

  function renderRepoPane() {
    ui.repoPane.innerHTML = "";
    if (!S.repos.length) {
      const empty = document.createElement("div");
      empty.className = "pane-empty";
      empty.textContent = "no folders found — add one below";
      ui.repoPane.appendChild(empty);
      return;
    }
    for (const repo of S.repos) {
      const active = samePath(repo.path, activeCwd());
      const row = document.createElement("button");
      row.type = "button";
      row.className = `repo-item${active ? " active" : ""}`;
      row.dataset.path = repo.path;
      row.setAttribute("role", "listitem");
      row.setAttribute("aria-current", String(active));
      const flags = [repo.hasAgents ? "AGENTS.md" : "", repo.hasGit ? "git" : ""].filter(Boolean).join(" · ");
      const where = repo.rel === "." ? shortPath(repo.path) : repo.rel;
      row.innerHTML =
        `<span class="repo-item-main"><span class="repo-item-name">${escapeHtml(repo.name)}</span>` +
        `<span class="repo-item-path">${escapeHtml(where)}</span></span>` +
        `<span class="repo-item-flags">${escapeHtml(flags)}</span>`;
      ui.repoPane.appendChild(row);
    }
  }

  function openRepos() {
    if (S.streaming) return toast("Stop the current reply first");
    renderRepoPane();
    ui.repoFoot.textContent = `${S.repos.length} folder${S.repos.length === 1 ? "" : "s"} · saved in ~/.modeldeck/repos.json`;
    if (!ui.reposDlg.open) ui.reposDlg.showModal();
  }

  function switchRepo(repo) {
    if (!repo?.path) return;
    if (S.streaming) return toast("Stop the current reply first");
    const current = S.session?.cwd || activeCwd();
    const dirty = Boolean(S.session?.messages?.length);
    if (dirty && !samePath(current, repo.path)) {
      const ok = confirm(`Start a new chat in "${repo.name}"?\n\nThis chat stays in ${shortPath(current)}.`);
      if (!ok) return;
      newChat();
    }
    S.repo = repo;
    S.guide = true;
    localStorage.setItem("md.repo", repo.path);
    if (S.session) {
      S.session.cwd = repo.path;
      S.session.guide = true;
      if (S.session.id) persistSession({ cwd: repo.path, guide: true });
    }
    if (ui.reposDlg.open) ui.reposDlg.close();
    renderRepoPill();
    renderActiveTags();
    updateStatusCwd();
    toast(`Repo: ${repo.name}${repo.hasAgents ? " · guide on" : ""}`, "ok");
  }

  async function addRepoFromDialog() {
    const value = ui.repoPath.value.trim();
    if (!value) return ui.repoPath.focus();
    try {
      const result = await api("/api/repos", { method: "POST", body: { path: value } });
      if (result.error) throw new Error(result.error);
      S.repos = result.repos;
      ui.repoPath.value = "";
      const added = S.repos.find((repo) => samePath(repo.path, result.added?.path)) ?? result.added;
      renderRepoPane();
      if (added) switchRepo(added);
      toast(`Added ${added?.name ?? "folder"}`, "ok");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function toggleGuide() {
    if (!S.repo?.hasAgents) return toast("This folder has no AGENTS.md");
    S.guide = !S.guide;
    if (S.session) {
      S.session.guide = S.guide;
      if (S.session.id) persistSession({ guide: S.guide });
    }
    renderRepoPill();
    renderActiveTags();
    toast(S.guide ? `Guide on: ${S.repo.name}/AGENTS.md` : "Repo guide off", S.guide ? "ok" : "");
  }

  async function warmModel(id) {
    const model = S.models.find((m) => m.id === id);
    if (!model || model.access !== "local" || S.warming[id]) return;
    S.warming[id] = true;
    const started = Date.now();
    try {
      const result = await api("/api/warm", { method: "POST", body: { model: id } });
      if (result?.ok && Date.now() - started > 1500) toast(`${model.label} loaded`, "ok");
    } catch {
      // a warm miss is not worth interrupting a chat
    } finally {
      S.warming[id] = false;
    }
  }

  /* ---------------- sessions ---------------- */

  function usedCtx() {
    const local = S.session?.id && S.ctxSession === S.session.id ? S.ctxAfter : 0;
    return Math.max(estimateCtx(), local);
  }

  function estimateCtx() {
    if (!S.session) return 0;
    let chars = 0;
    for (const file of S.session.files ?? []) chars += file.content.length;
    for (const message of S.session.messages ?? []) chars += (message.content ?? "").length;
    return Math.ceil(chars / 4);
  }

  function shortTokens(value) {
    if (!value) return "0";
    if (value >= 1e6) return `${(value / 1e6).toFixed(1)}m`;
    if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
    return String(value);
  }

  function updateCtxPill() {
    const used = usedCtx();
    const max = currentModel()?.ctx ?? 0;
    const ratio = max ? Math.min(used / max, 1) : 0;
    ui.ctxFill.style.width = `${Math.round(ratio * 100)}%`;
    ui.ctxText.textContent = max ? `${shortTokens(used)}/${shortTokens(max)}` : shortTokens(used);
    ui.ctxPill.classList.toggle("warm", ratio > 0.7 && ratio <= 0.9);
    ui.ctxPill.classList.toggle("hot", ratio > 0.9);
    ui.statusCtx.textContent = `ctx ${shortTokens(used)}${max ? `/${shortTokens(max)}` : ""}`;
  }

  function relativeTime(iso) {
    if (!iso) return "";
    const then = new Date(iso).getTime();
    const mins = Math.round((Date.now() - then) / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `${hours}h`;
    return `${Math.round(hours / 24)}d`;
  }

  function dayBucket(iso) {
    if (!iso) return "Older";
    const then = new Date(iso);
    const now = new Date();
    const startOf = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const days = Math.round((startOf(now) - startOf(then)) / 86400000);
    if (days <= 0) return "Today";
    if (days === 1) return "Yesterday";
    if (days < 7) return "This week";
    return "Older";
  }

  function renderSessions() {
    ui.chatTitle.textContent = S.session?.title || "new chat";
    ui.chatTitle.title = S.session?.title || "";
    ui.sessionList.innerHTML = "";
    const query = S.filter.trim().toLowerCase();
    const list = S.sessions.filter(
      (session) =>
        !query ||
        String(session.title ?? "").toLowerCase().includes(query) ||
        String(session.model ?? "").toLowerCase().includes(query)
    );
    ui.chatCount.textContent = String(S.sessions.length);

    if (!list.length) {
      const hint = document.createElement("div");
      hint.className = "session-meta";
      hint.style.padding = "6px 10px";
      hint.textContent = query ? "no matching chats" : "no chats yet";
      ui.sessionList.appendChild(hint);
      return;
    }

    let bucket = null;
    for (const session of list) {
      const label = dayBucket(session.updated);
      if (label !== bucket) {
        bucket = label;
        const head = document.createElement("div");
        head.className = "group-label";
        head.textContent = label;
        ui.sessionList.appendChild(head);
      }

      const item = document.createElement("div");
      item.className = "session-item";
      item.dataset.id = session.id;
      item.setAttribute("role", "listitem");
      item.tabIndex = 0;
      if (S.session?.id === session.id) item.classList.add("active");

      const title = document.createElement("span");
      title.className = "session-title";
      title.textContent = session.title || "(untitled)";
      title.title = session.title || "";

      const meta = document.createElement("span");
      meta.className = "session-meta";
      meta.textContent = `${session.model} · ${relativeTime(session.updated)}`;

      const del = document.createElement("button");
      del.className = "session-del";
      del.title = "Delete chat";
      del.dataset.del = session.id;
      del.textContent = "\u00d7";

      item.append(title, meta, del);
      ui.sessionList.appendChild(item);
    }
  }

  async function refreshSessions() {
    try {
      S.sessions = await api("/api/sessions");
      renderSessions();
    } catch {
      // non-fatal
    }
  }

  function newChat() {
    if (S.streaming) return toast("Stop the current reply first");
    S.session = null;
    S.attachments = [];
    S.ctxAfter = 0;
    S.ctxSession = null;
    S.lastSpeed = 0;
    ui.statusSpeed.textContent = "idle";
    localStorage.removeItem("md.session");
    ui.sessionSearch.value = "";
    S.filter = "";
    renderAttachments();
    renderMessages();
    renderRepoPill();
    updateCtxPill();
    renderSessions();
    closeAll();
    ui.input.focus();
  }

  function renderMessages() {
    ui.messages.innerHTML = "";
    const messages = S.session?.messages ?? [];
    if (!messages.length) {
      ui.empty.style.display = "";
      ui.messages.appendChild(ui.empty);
      S.stick = true;
      ui.jumpBtn.hidden = true;
      return;
    }
    ui.empty.style.display = "none";
    messages.forEach((message, index) => {
      ui.messages.appendChild(messageNode(message, index));
    });
    scrollToBottom(true);
  }

  async function openSession(id) {
    if (S.streaming) return toast("Stop the current reply first");
    try {
      const session = await api(`/api/sessions/${encodeURIComponent(id)}`);
      S.session = session;
      localStorage.setItem("md.session", id);
      S.temperature = Number(session.temperature ?? 0.3);
      S.ctxAfter = Number(session.ctx ?? 0);
      S.ctxSession = session.id;
      S.skillIds = (session.skills ?? []).map(String);
      S.mcpIds = (session.mcp ?? []).map(String);
      S.tools = Boolean(session.tools);
      S.guide = session.guide !== false;
      S.repo = repoByPath(session.cwd) ?? S.repo;
      S.agentId = session.agent ?? null;
      renderRepoPill();
      renderActiveTags();
      renderAgents();
      if (S.models.some((m) => m.id === session.model)) selectModel(session.model, true);
      const lastStat = [...(session.messages ?? [])].reverse().find((m) => m.stats);
      S.lastSpeed = lastStat?.stats?.tokPerSec ?? 0;
      ui.statusSpeed.textContent = S.lastSpeed ? `${S.lastSpeed} tok/s` : "idle";
      renderMessages();
      renderAttachments();
      renderSessions();
      updateCtxPill();
      updateStatusCwd();
      closeSidebar();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function deleteSession(id) {
    try {
      await api(`/api/sessions/${encodeURIComponent(id)}`, { method: "DELETE" });
      if (S.session?.id === id) newChat();
      await refreshSessions();
      toast("Chat deleted");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function renameSession(id, value) {
    const next = String(value ?? "").trim();
    S.renaming = null;
    if (!next) return renderSessions();
    const local = S.sessions.find((s) => s.id === id);
    if (local) local.title = next;
    if (S.session?.id === id) S.session.title = next;
    renderSessions();
    api(`/api/sessions/${encodeURIComponent(id)}`, { method: "PATCH", body: { title: next } }).catch((err) =>
      toast(err.message, "error")
    );
  }

  function startRename(id) {
    const item = ui.sessionList.querySelector(`[data-id="${CSS.escape(id)}"]`);
    if (!item) return;
    const title = item.querySelector(".session-title");
    const current = S.sessions.find((s) => s.id === id)?.title ?? "";
    const input = document.createElement("input");
    input.className = "session-rename";
    input.value = current;
    title.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      if (save) renameSession(id, input.value);
      else {
        S.renaming = null;
        renderSessions();
      }
    };
    input.addEventListener("blur", () => finish(true));
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        finish(true);
      } else if (event.key === "Escape") {
        event.preventDefault();
        finish(false);
      }
    });
  }

  /* ---------------- message rendering ---------------- */

  function initials(label) {
    const words = String(label).replace(/[^A-Za-z ]/g, " ").trim().split(/\s+/);
    return (words[0]?.[0] ?? "?") + (words[1]?.[0] ?? "");
  }

  function toolParts(content) {
    const match = String(content).match(
      /^Shell command: ([\s\S]*?)\nExit code: (-?\d+)\nOutput:\n?([\s\S]*)$/
    );
    if (!match) return { command: "shell", code: 0, output: content };
    return { command: match[1], code: Number(match[2]), output: match[3] };
  }

  function shortToolName(name) {
    const at = String(name).indexOf("__");
    return at > 0 ? String(name).slice(at + 2) : String(name);
  }

  function mcpCard(tool, { live = false } = {}) {
    const card = document.createElement("details");
    card.className = `mcpcard ${live ? "running" : tool.ok === false ? "fail" : "done"}`;
    const summary = document.createElement("summary");
    const dot = document.createElement("span");
    dot.className = "dot";
    const code = document.createElement("code");
    code.textContent = shortToolName(tool.name);
    const state = document.createElement("span");
    state.className = "state";
    state.textContent = live ? "running" : tool.ok === false ? "error" : "done";
    summary.append(dot, code, state);
    const args = document.createElement("pre");
    args.textContent = JSON.stringify(tool.args ?? {}, null, 2);
    const out = document.createElement("pre");
    out.className = "out";
    out.textContent = live ? "running…" : tool.output || "(no output)";
    card.append(summary, args, out);
    if (tool.ok === false) card.open = true;
    return card;
  }

  function actionButton(label, act, index, extra = "") {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.act = act;
    button.dataset.i = String(index);
    if (extra) button.className = extra;
    return button;
  }

  function messageNode(message, index, streaming = false) {
    const isTool = message.kind === "tool";
    const isUser = message.role === "user" && !isTool;
    const node = document.createElement("div");
    node.className = `msg ${isUser ? "user" : "assistant"}`;
    node.dataset.i = String(index);

    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = isTool ? "sh" : isUser ? "you" : initials(message.model || modelLabel(S.session?.model));

    const body = document.createElement("div");
    body.className = "body";

    const meta = document.createElement("div");
    meta.className = "meta";
    const who = document.createElement("span");
    who.className = "who";
    who.textContent = isTool ? "shell" : isUser ? "you" : message.model || modelLabel(S.session?.model);
    meta.appendChild(who);

    const content = document.createElement("div");
    content.className = "prose";

    if (isTool) {
      const parts = toolParts(message.content);
      const card = document.createElement("div");
      card.className = "toolcard";
      card.innerHTML =
        `<div class="toolbar"><span>$ ${escapeHtml(parts.command)}</span>` +
        `<span class="${parts.code === 0 ? "code-ok" : "code-bad"}">exit ${parts.code}</span></div>` +
        `<pre>${escapeHtml(parts.output || "(no output)")}</pre>`;
      body.append(meta, card);
    } else {
      content.innerHTML = mdToHtml(message.content ?? "") + (streaming ? '<span class="typed"></span>' : "");
      if (isUser) {
        const bubble = document.createElement("div");
        bubble.className = "bubble";
        bubble.appendChild(content);
        body.append(meta, bubble);
      } else if (message.tools?.length) {
        const stack = document.createElement("div");
        stack.className = "mcpcards";
        for (const tool of message.tools) stack.appendChild(mcpCard(tool));
        body.append(meta, stack, content);
      } else {
        body.append(meta, content);
      }
    }

    if (!isUser && !isTool && message.stats) {
      const foot = document.createElement("div");
      foot.className = "msg-foot";
      const stats = message.stats;
      const bits = [`${((stats.elapsedMs ?? 0) / 1000).toFixed(1)}s`];
      if (stats.completionTokens) bits.push(`${stats.completionTokens} tok`);
      if (stats.tokPerSec) bits.push(`${stats.tokPerSec} tok/s`);
      if (stats.aborted) bits.push("stopped");
      if (stats.notice) bits.push(escapeHtml(stats.notice));
      foot.innerHTML = bits.map((bit) => `<span>${bit}</span>`).join('<span class="sep">&middot;</span>');
      body.appendChild(foot);
    }

    if (!streaming) {
      const actions = document.createElement("div");
      actions.className = "msg-actions";
      actions.appendChild(actionButton("copy", "copy", index));
      if (isUser) actions.appendChild(actionButton("edit", "edit", index));
      if (!isUser && !isTool) {
        actions.appendChild(actionButton("regenerate", "regen", index));
        actions.appendChild(actionButton("drop", "drop", index, "danger"));
      }
      body.appendChild(actions);
    }

    
    if (isUser) node.append(body);
    else node.append(avatar, body);
    return node;
  }

  function appendMessage(message, streaming = false) {
    ui.empty.style.display = "none";
    const index = (S.session?.messages?.length ?? 1) - 1;
    const node = messageNode(message, Math.max(0, index), streaming);
    ui.messages.appendChild(node);
    scrollToBottom();
    return node;
  }

  function scrollToBottom(force = false) {
    if (force || S.stick) ui.messages.scrollTop = ui.messages.scrollHeight;
    ui.jumpBtn.hidden = S.stick;
  }

  /* ---------------- attachments ---------------- */

  function addAttachment(file) {
    const index = S.attachments.findIndex((a) => a.path === file.path);
    if (index >= 0) S.attachments[index] = file;
    else S.attachments.push(file);
    renderAttachments();
  }

  function renderAttachments() {
    ui.attachments.innerHTML = "";
    S.attachments.forEach((file, index) => {
      const chip = document.createElement("span");
      chip.className = "chip";
      const name = document.createElement("span");
      name.textContent = file.path;
      name.title = file.path;
      const remove = document.createElement("button");
      remove.textContent = "\u00d7";
      remove.dataset.remove = String(index);
      remove.setAttribute("aria-label", `Remove ${file.path}`);
      chip.append(name, remove);
      ui.attachments.appendChild(chip);
    });
    for (const file of S.session?.files ?? []) {
      const chip = document.createElement("span");
      chip.className = "chip in-context";
      const name = document.createElement("span");
      name.textContent = `${file.path} ~${Math.ceil(file.content.length / 4)}t`;
      name.title = file.path;
      const remove = document.createElement("button");
      remove.textContent = "\u00d7";
      remove.dataset.drop = file.path;
      remove.setAttribute("aria-label", `Drop ${file.path} from context`);
      chip.append(name, remove);
      ui.attachments.appendChild(chip);
    }
  }

  async function reviewEdit(path, content) {
    try {
      const body = { sessionId: S.session?.id, path, content };
      const preview = await api("/api/edit", { method: "POST", body });
      const box = document.createElement("dialog");
      box.className = "diff";
      box.innerHTML =
        `<b>${preview.isNew ? "New file" : "Change"}: ${escapeHtml(preview.path)}</b><pre>` +
        preview.diff
          .map(
            (line) =>
              `<span class="${line[0] === "+" ? "add" : line[0] === "-" ? "del" : ""}">${escapeHtml(
                line
              )}</span>`
          )
          .join("\n") +
        `</pre><button class="ghost-btn" value="apply">Apply</button> <button class="ghost-btn" value="no">Cancel</button>`;
      box.addEventListener("click", async (event) => {
        const choice = event.target.value;
        if (!choice) return;
        box.close();
        if (choice !== "apply") return;
        try {
          await api("/api/edit", { method: "POST", body: { ...body, apply: true, hash: preview.hash } });
          toast(`Saved ${path}`, "ok");
        } catch (err) {
          toast(err.message, "error");
        }
      });
      box.addEventListener("close", () => box.remove());
      document.body.appendChild(box);
      box.showModal();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  /* ---------------- transcript helpers ---------------- */

  function transcript() {
    const session = S.session;
    const lines = [`# ${session?.title || "modeldeck chat"}`, ""];
    lines.push(`model: ${session?.modelLabel || modelLabel(S.model)}`);
    lines.push(`saved: ${new Date().toISOString()}`);
    lines.push("");
    for (const message of session?.messages ?? []) {
      if (message.kind === "tool") {
        lines.push("## shell", "", "```", toolParts(message.content).command, "```", "");
        continue;
      }
      lines.push(message.role === "user" ? "## you" : `## ${message.model || "model"}`, "", message.content ?? "", "");
    }
    return lines.join("\n");
  }

  function exportChat() {
    if (!S.session?.messages?.length) return toast("Nothing to export yet");
    const name = `${(S.session.title || "modeldeck").replace(/[^\w\- ]+/g, "").trim().slice(0, 40) || "chat"}.md`;
    download(name, transcript());
    toast("Exported markdown", "ok");
  }

  async function copyTranscript() {
    if (!S.session?.messages?.length) return toast("Nothing to copy yet");
    try {
      await navigator.clipboard.writeText(transcript());
      toast("Transcript copied", "ok");
    } catch {
      toast("Clipboard blocked by the browser", "error");
    }
  }

  /* ---------------- streaming ---------------- */

  function setStreaming(on) {
    S.streaming = on;
    ui.sendBtn.classList.toggle("streaming", on);
    ui.sendBtn.title = on ? "Stop (Esc)" : "Send (Enter)";
    ui.input.placeholder = on ? "streaming — press Stop or Esc to cancel" : "Message modeldeck…";
    if (on) {
      S.startedAt = Date.now();
      ui.statusDot.className = "dot live";
      clearInterval(S.speedTimer);
      S.speedTimer = setInterval(() => {
        const seconds = ((Date.now() - S.startedAt) / 1000).toFixed(1);
        ui.statusSpeed.textContent = `streaming ${seconds}s`;
      }, 250);
      ui.statusSpeed.textContent = "streaming 0.0s";
    } else {
      clearInterval(S.speedTimer);
      S.speedTimer = null;
      ui.statusSpeed.textContent = S.lastSpeed ? `${S.lastSpeed} tok/s` : "idle";
      updateModelChrome();
    }
  }

  function handleEventBlock(block, handlers) {
    let event = "message";
    const dataLines = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return;
    let data = null;
    try {
      data = JSON.parse(dataLines.join("\n"));
    } catch {
      return;
    }
    handlers(event, data);
  }

  async function rewindTo(keep) {
    if (S.session?.id) {
      const data = await api("/api/rewind", {
        method: "POST",
        body: { sessionId: S.session.id, keep }
      });
      S.session.messages = data.messages;
      S.session.files = data.files;
    } else {
      S.session.messages = S.session.messages.slice(0, keep);
    }
    renderMessages();
    renderAttachments();
    updateCtxPill();
  }

  async function send() {
    if (S.streaming) {
      S.controller?.abort();
      return;
    }
    const text = ui.input.value.trim();
    if (!text) {
      toast("Type a message first");
      ui.input.focus();
      return;
    }
    if (!text.startsWith("/")) pushHistory(text);
    const attachments = S.attachments.map((a) => ({ path: a.path, content: a.content }));
    const system = S.session?.system ?? localStorage.getItem("md.system") ?? "";
    await runTurn({ text, attachments, system });
  }

  async function runTurn({ text, attachments = [], keep = null, system }) {
    if (!S.session) {
      S.session = { id: null, model: S.model, cwd: activeCwd(), guide: S.guide, messages: [], files: [], title: null };
    }
    if (S.model) S.session.model = S.model;

    if (keep !== null) {
      try {
        await rewindTo(keep);
      } catch (err) {
        return toast(err.message, "error");
      }
    }

    ui.input.value = "";
    autosize();
    S.attachments = [];
    renderAttachments();
    hideSlash();

    const userMessage = { role: "user", content: text };
    S.session.messages.push(userMessage);
    const userNode = appendMessage(userMessage);

    const assistantMessage = { role: "assistant", content: "", model: modelLabel(S.model) };
    S.session.messages.push(assistantMessage);
    const assistantNode = appendMessage(assistantMessage, true);
    const prose = assistantNode.querySelector(".prose");
    const nodeBody = assistantNode.querySelector(".body");

    let frame = null;
    const paint = () => {
      frame = null;
      prose.innerHTML = mdToHtml(assistantMessage.content) + '<span class="typed"></span>';
      scrollToBottom();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const restore = () => {
      S.session.messages.splice(-2);
      userNode.remove();
      assistantNode.remove();
      ui.input.value = text;
      autosize();
      S.attachments = attachments;
      renderAttachments();
      if (!S.session.messages.length) renderMessages();
    };

    const controller = new AbortController();
    S.controller = controller;
    setStreaming(true);
    ui.jumpBtn.hidden = true;

    const liveTools = [];
    const toolStack = () => {
      let stack = nodeBody.querySelector(".mcpcards");
      if (!stack) {
        stack = document.createElement("div");
        stack.className = "mcpcards";
        const prose = nodeBody.querySelector(".prose");
        nodeBody.insertBefore(stack, prose);
      }
      return stack;
    };

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json", "x-md-token": TOKEN },
        body: JSON.stringify({
          sessionId: S.session.id,
          model: S.model,
          message: text,
          attachments,
          temperature: S.temperature,
          system,
          skills: S.skillIds,
          mcp: S.mcpIds,
          tools: S.tools,
          guide: S.guide,
          cwd: activeCwd(),
          agentId: S.agentId
        }),
        signal: controller.signal
      });

      if (!response.ok || !response.body) {
        const raw = await response.text();
        let message = `HTTP ${response.status}`;
        try {
          message = JSON.parse(raw).error || message;
        } catch {
          // keep status text
        }
        throw new Error(message);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let split;
        while ((split = buffer.indexOf("\n\n")) >= 0) {
          const block = buffer.slice(0, split);
          buffer = buffer.slice(split + 2);
          handleEventBlock(block, (event, data) => {
            if (event === "meta") {
              S.session.id = data.sessionId;
              S.session.title = data.title;
              localStorage.setItem("md.session", data.sessionId);
            } else if (event === "delta") {
              assistantMessage.content += data.text;
              schedule();
            } else if (event === "tool") {
              const stack = toolStack();
              if (data.phase === "start") {
                const tool = { id: data.id, name: data.name, args: data.args ?? {}, output: "", ok: true };
                liveTools.push(tool);
                const card = mcpCard(tool, { live: true });
                card.dataset.id = String(data.id ?? "");
                stack.appendChild(card);
              } else {
                const tool = liveTools.find((t) => String(t.id) === String(data.id)) ?? liveTools.at(-1);
                if (tool) {
                  tool.output = data.output ?? "";
                  tool.ok = data.ok !== false;
                }
                const card = [...stack.querySelectorAll(".mcpcard")].find(
                  (n) => n.dataset.id === String(data.id)
                );
                if (card) {
                  card.classList.remove("running");
                  card.classList.add(tool?.ok === false ? "fail" : "done");
                  if (tool?.ok === false) card.open = true;
                  const state = card.querySelector(".state");
                  if (state) state.textContent = tool?.ok === false ? "error" : "done";
                  const out = card.querySelector("pre.out");
                  if (out) out.textContent = data.output || "(no output)";
                }
              }
              scrollToBottom();
            } else if (event === "done") {
              assistantMessage.streaming = false;
              if (liveTools.length) assistantMessage.tools = liveTools;
              assistantMessage.stats = {
                completionTokens: data.completionTokens,
                tokPerSec: data.tokPerSec,
                elapsedMs: data.elapsedMs,
                notice: data.notice || "",
                aborted: Boolean(data.aborted)
              };
              S.lastSpeed = data.tokPerSec;
              S.lastElapsed = data.elapsedMs;
              S.ctxAfter = data.ctxAfter ?? 0;
              S.ctxSession = S.session.id;
              updateCtxPill();
              if (assistantNode.isConnected && S.session) {
                assistantNode.replaceWith(messageNode(assistantMessage, S.session.messages.length - 1));
                scrollToBottom();
              }
              refreshSessions();
            } else if (event === "aborted") {
              restore();
            } else if (event === "error") {
              restore();
              const box = document.createElement("div");
              box.className = "errorbox";
              box.innerHTML = `${escapeHtml(data.message)}${
                data.hint ? `<div class="hint">${escapeHtml(data.hint)}</div>` : ""
              }`;
              ui.messages.appendChild(box);
              scrollToBottom(true);
              toast(data.message, "error");
            }
          });
        }
      }
    } catch (err) {
      if (err.name === "AbortError") {
        if (!assistantMessage.content) {
          restore();
        } else {
          assistantMessage.streaming = false;
          assistantMessage.stats = {
            completionTokens: Math.ceil(assistantMessage.content.length / 4),
            tokPerSec: 0,
            elapsedMs: Date.now() - S.startedAt,
            aborted: true
          };
          assistantNode.replaceWith(messageNode(assistantMessage, S.session.messages.length - 1));
          scrollToBottom();
        }
      } else {
        restore();
        toast(err.message, "error");
      }
    } finally {
      setStreaming(false);
      S.controller = null;
      await refreshSessions();
      if (S.session?.id) {
        const saved = await api(`/api/sessions/${encodeURIComponent(S.session.id)}`).catch(() => null);
        if (saved) {
          S.session.files = saved.files;
          S.session.title = saved.title;
        }
        renderAttachments();
      }
      updateCtxPill();
      renderSessions();
    }
  }

  async function regenerate(index) {
    if (S.streaming) return toast("Stop the current reply first");
    const messages = S.session?.messages ?? [];
    const assistant = messages[index];
    if (!assistant || assistant.role !== "assistant") return;
    let userIndex = index - 1;
    while (userIndex >= 0 && messages[userIndex].role !== "user") userIndex--;
    if (userIndex < 0) return toast("No prompt to regenerate from");
    const prompt = messages[userIndex];
    if (prompt.kind === "tool") return toast("Can't regenerate a shell result");
    await runTurn({ text: prompt.content, keep: userIndex });
  }

  async function editMessage(index) {
    if (S.streaming) return toast("Stop the current reply first");
    const message = S.session?.messages?.[index];
    if (!message) return;
    const node = ui.messages.querySelector(`.msg[data-i="${index}"]`);
    if (!node || node.querySelector(".edit-box")) return;
    const bubble = node.querySelector(".bubble");
    const original = bubble.innerHTML;

    const box = document.createElement("div");
    box.className = "edit-box";
    const area = document.createElement("textarea");
    area.value = message.content;
    const row = document.createElement("div");
    row.className = "edit-row";
    const cancel = document.createElement("button");
    cancel.className = "mini-btn";
    cancel.textContent = "cancel";
    const save = document.createElement("button");
    save.className = "mini-btn primary";
    save.textContent = "send";
    row.append(cancel, save);
    box.append(area, row);
    bubble.innerHTML = "";
    bubble.appendChild(box);
    area.focus();
    area.selectionStart = area.value.length;
    autosizeArea(area);

    const reset = () => {
      bubble.innerHTML = original;
    };
    area.addEventListener("input", () => autosizeArea(area));
    cancel.addEventListener("click", reset);
    area.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        reset();
      } else if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        save.click();
      }
    });
    save.addEventListener("click", async () => {
      const text = area.value.trim();
      if (!text) return toast("Empty message");
      await runTurn({ text, keep: index });
    });
  }

  async function dropFrom(index) {
    if (S.streaming) return toast("Stop the current reply first");
    if (!S.session) return;
    const count = S.session.messages.length - index;
    if (!confirm(`Drop this reply and everything after it (${count} message${count === 1 ? "" : "s"})?`)) return;
    try {
      await rewindTo(index);
      if (!S.session.messages.length) newChat();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  /* ---------------- misc ui ---------------- */

  function autosize() {
    autosizeArea(ui.input, 220);
  }

  function autosizeArea(area, max = 300) {
    area.style.height = "auto";
    area.style.height = `${Math.min(area.scrollHeight, max)}px`;
  }

  function closeSidebar() {
    ui.sidebar.classList.remove("open");
  }

  function closeAll() {
    ui.moreMenu.hidden = true;
    ui.moreBtn.setAttribute("aria-expanded", "false");
    ui.palette.hidden = true;
    ui.help.hidden = true;
    hideSlash();
  }

  function updateLocal(local) {
    if (local?.up) {
      ui.ollamaDot.className = "dot ok";
      ui.ollamaLabel.textContent = `ollama · ${local.count} models`;
    } else {
      ui.ollamaDot.className = "dot warn";
      ui.ollamaLabel.textContent = "ollama off";
    }
  }

  function updateStatusCwd() {
    const cwd = activeCwd();
    ui.statusCwd.textContent = shortPath(cwd);
    ui.statusCwd.title = cwd;
    ui.cwdLabel.textContent = shortPath(cwd);
  }

  /* ---------------- slash commands ---------------- */

  const SLASH = [
    { cmd: "/run", desc: "run a shell command here", run: () => runCommand() },
    { cmd: "/attach", desc: "attach a file by path", run: () => attachPath() },
    { cmd: "/clear", desc: "clear this chat", run: () => clearChat() },
    { cmd: "/new", desc: "start a new chat", run: () => newChat() },
    { cmd: "/export", desc: "download markdown", run: () => exportChat() },
    { cmd: "/model", desc: "switch model", run: () => openModelPalette() },
    { cmd: "/repo", desc: "switch repo folder", run: () => openRepos() },
    { cmd: "/warm", desc: "load the current model", run: () => warmModel(S.model) },
    { cmd: "/agent", desc: "agents", run: () => openAgents() },
    { cmd: "/skills", desc: "skills", run: () => openSkills() },
    { cmd: "/mcp", desc: "MCP servers", run: () => openMcp() },
    { cmd: "/theme", desc: "next theme", run: () => cycleTheme() },
    { cmd: "/help", desc: "keyboard shortcuts", run: () => openHelp() }
  ];
  let slashIndex = 0;
  let slashMatches = [];

  function updateSlash() {
    const value = ui.input.value;
    const match = /^\/([a-z]*)$/.exec(value);
    if (!match) return hideSlash();
    const query = match[1].toLowerCase();
    slashMatches = SLASH.filter((item) => item.cmd.slice(1).startsWith(query));
    if (!slashMatches.length) return hideSlash();
    slashIndex = Math.min(slashIndex, slashMatches.length - 1);
    ui.slashMenu.innerHTML = "";
    slashMatches.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "slash-item";
      row.setAttribute("aria-selected", String(index === slashIndex));
      row.dataset.cmd = item.cmd;
      row.innerHTML = `<span class="cmd">${item.cmd}</span><span class="desc">${item.desc}</span>`;
      ui.slashMenu.appendChild(row);
    });
    ui.slashMenu.hidden = false;
  }

  function hideSlash() {
    ui.slashMenu.hidden = true;
    ui.slashMenu.innerHTML = "";
    slashMatches = [];
    slashIndex = 0;
  }

  function chooseSlash(index) {
    const item = slashMatches[index];
    if (!item) return;
    hideSlash();
    ui.input.value = "";
    autosize();
    item.run();
  }

  function cycleTheme() {
    const current = document.documentElement.dataset.theme || "tokyo";
    const at = THEMES.findIndex((t) => t.id === current);
    const next = THEMES[(at + 1) % THEMES.length];
    applyTheme(next.id);
    toast(`Theme: ${next.label}`, "ok");
  }

  /* ---------------- palette ---------------- */

  let paletteItems = [];
  let paletteIndex = 0;

  const ACTIONS = [
    { label: "New chat", hint: "ctrl N", ico: "+", run: () => newChat() },
    { label: "Export markdown", hint: "ctrl E", ico: "↓", run: () => exportChat() },
    { label: "Copy transcript", hint: "ctrl shift C", ico: "⧉", run: () => copyTranscript() },
    { label: "Toggle sidebar", hint: "ctrl B", ico: "▤", run: () => ui.sidebar.classList.toggle("open") },
    { label: "Attach file", hint: "browse", ico: "＋", run: () => ui.fileInput.click() },
    { label: "Attach path", hint: "type a path", ico: "⌁", run: () => attachPath() },
    { label: "Run command", hint: "shell", ico: "$", run: () => runCommand() },
    { label: "Agents", hint: "presets: model + system + skills", ico: "◆", run: () => openAgents() },
    { label: "Change repo", hint: "folder + its AGENTS.md", ico: "◈", run: () => openRepos() },
    { label: "Warm current model", hint: "load it into memory now", ico: "◉", run: () => warmModel(S.model) },
    { label: "Skills", hint: "reusable instruction packs", ico: "✦", run: () => openSkills() },
    { label: "MCP servers", hint: "tools from external servers", ico: "⚙", run: () => openMcp() },
    { label: "Session settings", hint: "temp · system", ico: "⚙", run: () => openSettings() },
    { label: "Keyboard shortcuts", hint: "ctrl /", ico: "?", run: () => openHelp() },
    { label: "Cycle theme", hint: "tokyo → catppuccin → gruvbox → nord", ico: "◐", run: () => cycleTheme() },
    { label: "Clear this chat", hint: "delete session", ico: "⌫", run: () => clearChat() },
    { label: "AI off", hint: "stop ollama + lm studio", ico: "⏻", run: () => powerOff() }
  ];

  function score(text, query) {
    if (!query) return 1;
    text = text.toLowerCase();
    query = query.toLowerCase();
    if (text.includes(query)) return 100 - text.indexOf(query);
    let pos = 0;
    let total = 0;
    for (const ch of query) {
      const found = text.indexOf(ch, pos);
      if (found < 0) return 0;
      total += found === pos ? 2 : 1;
      pos = found + 1;
    }
    return total;
  }

  function buildPalette(query) {
    const items = [];
    for (const action of ACTIONS) {
      const s = score(`${action.label} ${action.hint}`, query);
      if (s) items.push({ ...action, group: "actions", score: s });
    }
    for (const model of S.models) {
      const s = score(`${model.label} ${model.id} ${model.access}`, query);
      if (s) {
        items.push({
          group: "models",
          label: model.label,
          hint: `${model.access === "no key" ? "no key · " : ""}${String(model.provider).toLowerCase()}`,
          ico: model.access === "local" ? "▪" : "☁",
          score: s,
          run: () => selectModel(model.id)
        });
      }
    }
    for (const session of S.sessions.slice(0, 20)) {
      const haystack = `${session.title} ${session.model}`.toLowerCase();
      const s = query ? (haystack.includes(query.toLowerCase()) ? 100 : 0) : 1;
      if (s) {
        items.push({
          group: "chats",
          label: session.title || "(untitled)",
          hint: `${session.model} · ${relativeTime(session.updated)}`,
          ico: "›",
          score: s,
          run: () => openSession(session.id)
        });
      }
    }
    if (query) {
      const order = { actions: 0, models: 1, chats: 2 };
      items.sort((a, b) => (order[a.group] ?? 9) - (order[b.group] ?? 9) || b.score - a.score);
    }
    return items.slice(0, 40);
  }

  function renderPalette() {
    ui.paletteList.innerHTML = "";
    if (!paletteItems.length) {
      const empty = document.createElement("div");
      empty.className = "palette-empty";
      empty.textContent = "nothing matches";
      ui.paletteList.appendChild(empty);
      return;
    }
    let group = null;
    paletteItems.forEach((item, index) => {
      if (item.group !== group) {
        group = item.group;
        const head = document.createElement("div");
        head.className = "palette-group";
        head.textContent = group;
        ui.paletteList.appendChild(head);
      }
      const row = document.createElement("div");
      row.className = "palette-item";
      row.setAttribute("aria-selected", String(index === paletteIndex));
      row.dataset.index = String(index);
      row.innerHTML = `<span class="ico">${item.ico ?? "·"}</span><span>${escapeHtml(
        item.label
      )}</span><span class="hint">${escapeHtml(item.hint ?? "")}</span>`;
      ui.paletteList.appendChild(row);
      if (index === paletteIndex) {
        requestAnimationFrame(() => row.scrollIntoView({ block: "nearest" }));
      }
    });
  }

  function openPalette(prefill = "") {
    ui.palette.hidden = false;
    ui.paletteInput.value = prefill;
    paletteIndex = 0;
    paletteItems = buildPalette(prefill);
    renderPalette();
    ui.paletteInput.focus();
    const end = ui.paletteInput.value.length;
    ui.paletteInput.setSelectionRange(end, end);
  }

  function openModelPalette() {
    ui.palette.hidden = false;
    ui.paletteInput.value = "";
    paletteIndex = 0;
    paletteItems = buildPalette("").filter((item) => item.group === "models");
    renderPalette();
    ui.paletteInput.focus();
  }

  function closePalette() {
    ui.palette.hidden = true;
  }

  function runPalette(index) {
    const item = paletteItems[index];
    if (!item) return;
    closePalette();
    item.run();
  }

  function openHelp() {
    ui.help.hidden = false;
  }

  function openSettings() {
    const system = S.session?.system ?? localStorage.getItem("md.system") ?? "";
    ui.systemInput.value = system;
    ui.temperature = S.session?.temperature ?? S.temperature;
    ui.tempInput.value = String(S.temperature);
    ui.tempOut.textContent = Number(S.temperature).toFixed(2);
    ui.themeSelect.value = document.documentElement.dataset.theme || "tokyo";
    const model = currentModel();
    ui.ctxInput2.value = String(model?.ctx ?? 4096);
    ui.ctxMaxOut.textContent = model?.access === "local" ? `${shortTokens(model.ctx ?? 0)} now` : "";
    ui.settingsNote.textContent = S.session?.id ? "applies to this chat" : "applies to new chats";
    if (!ui.settingsDlg.open) ui.settingsDlg.showModal();
  }

  async function saveSettings() {
    S.temperature = Number(ui.tempInput.value);
    const system = ui.systemInput.value;
    const model = currentModel();
    const wantedCtx = Math.round(Number(ui.ctxInput2.value));
    if (model?.access === "local" && wantedCtx && wantedCtx !== Number(model.ctx)) {
      await changeCtx(wantedCtx);
    }
    if (S.session?.id) {
      try {
        await api(`/api/sessions/${encodeURIComponent(S.session.id)}`, {
          method: "PATCH",
          body: { system, temperature: S.temperature }
        });
        S.session.system = system;
        S.session.temperature = S.temperature;
        toast("Session saved", "ok");
      } catch (err) {
        toast(err.message, "error");
      }
    } else {
      localStorage.setItem("md.system", system);
      toast("Defaults saved", "ok");
    }
    applyTheme(ui.themeSelect.value);
  }

  /* ---------------- agents, skills, mcp ---------------- */

  const MCP_PRESETS = [
    {
      name: "Filesystem",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-filesystem", MD.cwd],
      hint: "read + write files in this folder"
    },
    {
      name: "Memory",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-memory"],
      hint: "persistent knowledge graph"
    },
    {
      name: "Sequential thinking",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-sequential-thinking"],
      hint: "step-by-step reasoning tool"
    },
    {
      name: "Everything",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-everything"],
      hint: "demo server, all tool types"
    }
  ];

  function agentOf(id) {
    return S.agents.find((agent) => agent.id === id) ?? null;
  }

  function ensureModelOption(id) {
    if (!id || S.models.some((model) => model.id === id)) return;
    const provider = id.includes("/") ? id.split("/")[0] : "custom";
    const info = S.providers?.[provider];
    const access = info ? (info.kind === "local" ? "local" : info.hasKey ? "ready" : "no key") : "ready";
    S.models.push({
      id,
      label: id,
      provider,
      model: id,
      ctx: 8192,
      aliases: [],
      note: "agent model",
      access
    });
    renderModelSelect();
  }

  function updateExtensionCounts() {
    ui.skillCount.textContent = String(S.skills.length);
    ui.mcpCount.textContent = String(S.mcp.filter((server) => server.enabled !== false).length);
  }

  function renderAgents() {
    ui.agentList.innerHTML = "";
    ui.agentCount.textContent = String(S.agents.length);
    if (!S.agents.length) {
      const empty = document.createElement("span");
      empty.className = "empty";
      empty.textContent = "no agents yet";
      ui.agentList.appendChild(empty);
      return;
    }
    for (const agent of S.agents) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `agent-chip${S.agentId === agent.id ? " active" : ""}`;
      chip.dataset.agent = agent.id;
      chip.title = `${agent.model}${agent.tools ? " · tools" : ""}`;
      const emoji = document.createElement("span");
      emoji.className = "a-emoji";
      emoji.textContent = agent.emoji || "◆";
      const name = document.createElement("span");
      name.textContent = agent.name;
      const model = document.createElement("span");
      model.className = "a-model";
      model.textContent = agent.model;
      chip.append(emoji, name, model);
      ui.agentList.appendChild(chip);
    }
  }

  function tagButton(label, active, run) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `tag${active ? " accent" : ""}`;
    button.textContent = label;
    button.addEventListener("click", run);
    ui.activeTags.appendChild(button);
  }

  function renderActiveTags() {
    ui.activeTags.innerHTML = "";
    const agent = agentOf(S.agentId);
    if (agent) tagButton(`${agent.emoji || "◆"} ${agent.name}`, true, () => openAgents());
    if (S.repo?.hasAgents) {
      tagButton(S.guide ? `repo: ${S.repo.name}` : "repo guide off", S.guide, toggleGuide);
    }
    if (S.skillIds.length) {
      tagButton(`${S.skillIds.length} skill${S.skillIds.length === 1 ? "" : "s"}`, true, () => openSkills());
    }
    if (S.mcpIds.length) tagButton(`${S.mcpIds.length} mcp`, true, () => openMcp());
    tagButton(S.tools ? "tools on" : "tools off", S.tools, () => {
      if (!S.mcp.some((server) => server.enabled !== false)) {
        toast("Add and enable an MCP server first");
        openMcp();
        return;
      }
      S.tools = !S.tools;
      if (S.session) {
        S.session.tools = S.tools;
        persistSession({ tools: S.tools });
      }
      renderActiveTags();
      toast(`Tools ${S.tools ? "on" : "off"}`, "ok");
    });
  }

  async function persistSession(fields) {
    if (!S.session?.id) return;
    try {
      await api(`/api/sessions/${encodeURIComponent(S.session.id)}`, { method: "PATCH", body: fields });
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function applyAgent(agent) {
    S.agentId = agent.id;
    ensureModelOption(agent.model);
    selectModel(agent.model, true);
    S.temperature = Number(agent.temperature ?? 0.3);
    S.skillIds = [...(agent.skills ?? [])];
    S.mcpIds = [...(agent.mcp ?? [])];
    S.tools = Boolean(agent.tools);
    if (S.session) {
      S.session.model = agent.model;
      S.session.system = agent.system;
      S.session.temperature = S.temperature;
      S.session.skills = S.skillIds;
      S.session.mcp = S.mcpIds;
      S.session.tools = S.tools;
      S.session.agent = agent.id;
      await persistSession({
        model: agent.model,
        system: agent.system,
        temperature: S.temperature,
        skills: S.skillIds,
        mcp: S.mcpIds,
        tools: S.tools,
        agent: agent.id
      });
    } else {
      localStorage.setItem("md.system", agent.system ?? "");
    }
    const model = currentModel();
    if (agent.ctx && model?.access === "local" && Number(agent.ctx) !== Number(model.ctx)) {
      await changeCtx(Number(agent.ctx));
    }
    renderAgents();
    renderActiveTags();
    updateModelChrome();
    toast(`Agent: ${agent.name}`, "ok");
  }

  function checkedIds(container) {
    return [...container.querySelectorAll("input[type=checkbox]:checked")].map((box) => box.value);
  }

  function renderChecks(container, items, selected) {
    container.innerHTML = "";
    if (!items.length) {
      const empty = document.createElement("span");
      empty.className = "dim small";
      empty.textContent = "none defined";
      container.appendChild(empty);
      return;
    }
    for (const item of items) {
      const label = document.createElement("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.value = item.id;
      box.checked = selected.includes(item.id);
      label.append(box, document.createTextNode(item.label));
      container.appendChild(label);
    }
  }

  function openAgents() {
    const agent = agentOf(S.agentId) ?? S.agents[0] ?? null;
    renderAgentPane(agent?.id ?? null);
    fillAgentForm(agent);
    if (!ui.agentsDlg.open) ui.agentsDlg.showModal();
  }

  function renderAgentPane(activeId) {
    ui.agentPane.innerHTML = "";
    for (const agent of S.agents) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `pane-item${agent.id === activeId ? " active" : ""}`;
      item.dataset.item = agent.id;
      const emoji = document.createElement("span");
      emoji.className = "a-emoji";
      emoji.textContent = agent.emoji || "◆";
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = agent.name;
      const meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = `${agent.model} · ${agent.temperature} · ${(agent.skills ?? []).length} skills`;
      row.append(name, meta);
      item.append(emoji, row);
      ui.agentPane.appendChild(item);
    }
  }

  function renderAgentModelPick(selectedId) {
    ui.agentModelPick.innerHTML = "";
    const custom = document.createElement("option");
    custom.value = "";
    custom.textContent = "custom id…";
    ui.agentModelPick.appendChild(custom);
    const groups = [
      ["Local", S.models.filter((m) => m.access === "local")],
      ["Cloud", S.models.filter((m) => m.access !== "local")]
    ];
    for (const [label, list] of groups) {
      if (!list.length) continue;
      const group = document.createElement("optgroup");
      group.label = label;
      for (const model of list) {
        const option = document.createElement("option");
        option.value = model.id;
        option.textContent = `${model.label}${model.access === "no key" ? " · no key" : ""}  —  ${model.id}`;
        group.appendChild(option);
      }
      ui.agentModelPick.appendChild(group);
    }
    ui.agentModelPick.value = S.models.some((m) => m.id === selectedId) ? selectedId : "";
  }

  function fillAgentForm(agent) {
    ui.agentId.value = agent?.id ?? "";
    ui.agentName.value = agent?.name ?? "";
    ui.agentEmoji.value = agent?.emoji ?? "";
    const modelId = agent?.model ?? S.model ?? "";
    ui.agentModel.value = modelId;
    renderAgentModelPick(modelId);
    ui.agentSystem.value = agent?.system ?? "";
    ui.agentTemp.value = String(agent?.temperature ?? 0.3);
    ui.agentCtx.value = String(agent?.ctx ?? currentModel()?.ctx ?? 8192);
    renderChecks(ui.agentSkills, S.skills.map((s) => ({ id: s.id, label: s.name })), agent?.skills ?? []);
    renderChecks(ui.agentMcp, S.mcp.map((s) => ({ id: s.id, label: s.name })), agent?.mcp ?? []);
    ui.agentTools.checked = Boolean(agent?.tools);
    ui.agentDelete.hidden = !agent || agent.builtin;
    ui.agentUse.disabled = !agent;
  }

  async function saveAgent(event) {
    if (event) event.preventDefault();
    const id = ui.agentId.value.trim();
    const body = {
      name: ui.agentName.value.trim(),
      emoji: ui.agentEmoji.value.trim(),
      model: ui.agentModel.value.trim(),
      system: ui.agentSystem.value,
      temperature: Number(ui.agentTemp.value),
      ctx: Number(ui.agentCtx.value),
      skills: checkedIds(ui.agentSkills),
      mcp: checkedIds(ui.agentMcp),
      tools: ui.agentTools.checked,
      builtin: agentOf(id)?.builtin ?? false
    };
    if (id) body.id = id;
    if (!body.name) return toast("Agent needs a name", "error");
    if (!body.model) return toast("Agent needs a model", "error");
    try {
      const saved = await api("/api/agents", { method: "POST", body });
      const index = S.agents.findIndex((agent) => agent.id === saved.id);
      if (index >= 0) S.agents[index] = saved;
      else S.agents.push(saved);
      renderAgentPane(saved.id);
      fillAgentForm(saved);
      renderAgents();
      toast(`Agent saved: ${saved.name}`, "ok");
      return saved;
    } catch (err) {
      toast(err.message, "error");
      return null;
    }
  }

  function openSkills() {
    const skill = S.skills.find((s) => S.skillIds.includes(s.id)) ?? S.skills[0] ?? null;
    renderSkillPane(skill?.id ?? null);
    fillSkillForm(skill);
    if (!ui.skillsDlg.open) ui.skillsDlg.showModal();
  }

  function renderSkillPane(activeId) {
    ui.skillPane.innerHTML = "";
    for (const skill of S.skills) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `pane-item${skill.id === activeId ? " active" : ""}`;
      item.dataset.item = skill.id;
      const dot = document.createElement("span");
      dot.className = `dot ${S.skillIds.includes(skill.id) ? "ok" : ""}`;
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = skill.name || skill.id;
      const meta = document.createElement("span");
      meta.className = "meta";
      const flags = [skill.default ? "default" : "", skill.auto ? "auto" : ""].filter(Boolean).join(" · ");
      meta.textContent = skill.description || flags || `${skill.chars} chars`;
      row.append(name, meta);
      item.append(dot, row);
      ui.skillPane.appendChild(item);
    }
  }

  function fillSkillForm(skill) {
    ui.skillId.value = skill?.id ?? "";
    ui.skillName.value = skill?.name ?? "";
    ui.skillDesc.value = skill?.description ?? "";
    ui.skillKeys.value = (skill?.keywords ?? []).join(", ");
    ui.skillBody.value = skill?.body ?? "";
    ui.skillDefault.checked = Boolean(skill?.default);
    ui.skillAuto.checked = Boolean(skill?.auto);
    ui.skillOn.checked = Boolean(skill && S.skillIds.includes(skill.id));
    ui.skillDelete.hidden = !skill;
  }

  async function saveSkill(event) {
    if (event) event.preventDefault();
    const id = ui.skillId.value.trim() || ui.skillName.value.trim();
    const body = {
      name: ui.skillName.value.trim(),
      description: ui.skillDesc.value.trim(),
      keywords: ui.skillKeys.value,
      body: ui.skillBody.value,
      default: ui.skillDefault.checked,
      auto: ui.skillAuto.checked
    };
    if (id) body.id = id;
    if (!body.name) return toast("Skill needs a name", "error");
    if (!body.body.trim()) return toast("Skill needs instructions", "error");
    try {
      const saved = await api("/api/skills", { method: "POST", body });
      const index = S.skills.findIndex((skill) => skill.id === saved.id);
      if (index >= 0) S.skills[index] = saved;
      else S.skills.push(saved);
      S.skills.sort((a, b) => a.name.localeCompare(b.name));
      const set = new Set(S.skillIds);
      if (ui.skillOn.checked) set.add(saved.id);
      else set.delete(saved.id);
      S.skillIds = [...set];
      if (S.session) {
        S.session.skills = S.skillIds;
        persistSession({ skills: S.skillIds });
      }
      renderSkillPane(saved.id);
      fillSkillForm(saved);
      renderActiveTags();
      updateExtensionCounts();
      toast(`Skill saved: ${saved.name}`, "ok");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function openMcp() {
    const server = S.mcp.find((s) => S.mcpIds.includes(s.id)) ?? S.mcp[0] ?? null;
    renderMcpPresets();
    renderMcpPane(server?.id ?? null);
    fillMcpForm(server);
    if (!ui.mcpDlg.open) ui.mcpDlg.showModal();
  }

  function renderMcpPresets() {
    ui.mcpPresets.innerHTML = "";
    for (const preset of MCP_PRESETS) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = preset.name;
      button.title = preset.hint;
      button.addEventListener("click", () => {
        fillMcpForm({
          id: preset.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          name: preset.name,
          transport: "stdio",
          command: preset.command,
          args: preset.args,
          enabled: true,
          status: "idle",
          tools: []
        });
        renderMcpPane("");
      });
      ui.mcpPresets.appendChild(button);
    }
  }

  function renderMcpPane(activeId) {
    ui.mcpPane.innerHTML = "";
    if (!S.mcp.length) {
      const empty = document.createElement("span");
      empty.className = "dim small";
      empty.textContent = "no servers yet";
      ui.mcpPane.appendChild(empty);
      return;
    }
    for (const server of S.mcp) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = `pane-item${server.id === activeId ? " active" : ""}`;
      item.dataset.item = server.id;
      const dot = document.createElement("span");
      dot.className = `dot ${server.status === "connected" ? "ok" : server.status === "error" ? "warn" : ""}`;
      const row = document.createElement("div");
      row.className = "row";
      const name = document.createElement("span");
      name.textContent = server.name || server.id;
      const meta = document.createElement("span");
      meta.className = "meta";
      const state = server.status === "connected" ? `${server.tools.length} tools` : server.status;
      meta.textContent = `${server.transport} · ${server.enabled === false ? "off" : state}`;
      row.append(name, meta);
      item.append(dot, row);
      ui.mcpPane.appendChild(item);
    }
  }

  function mcpTransportChanged() {
    const http = ui.mcpTransport.value === "http";
    ui.mcpStdioFields.hidden = http;
    ui.mcpHttpFields.hidden = !http;
  }

  function fillMcpForm(server) {
    const s = server ?? {};
    ui.mcpId.value = s.id ?? "";
    ui.mcpName.value = s.name ?? "";
    ui.mcpTransport.value = s.transport ?? "stdio";
    ui.mcpCommand.value = s.command || "npx";
    ui.mcpArgs.value = (s.args ?? []).join("\n");
    ui.mcpUrl.value = s.url ?? "";
    ui.mcpEnabled.checked = s.enabled !== false;
    const used = S.mcpIds.length ? S.mcpIds : S.mcp.filter((m) => m.enabled !== false).map((m) => m.id);
    ui.mcpOn.checked = s.id ? used.includes(s.id) : false;
    ui.mcpOut.hidden = true;
    ui.mcpOut.textContent = "";
    ui.mcpDelete.hidden = !s.id;
    mcpTransportChanged();
  }

  async function saveMcp(event) {
    if (event) event.preventDefault();
    const id = ui.mcpId.value.trim() || ui.mcpName.value.trim();
    const transport = ui.mcpTransport.value;
    const body = {
      name: ui.mcpName.value.trim(),
      transport,
      command: ui.mcpCommand.value.trim(),
      args: ui.mcpArgs.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
      url: ui.mcpUrl.value.trim(),
      enabled: ui.mcpEnabled.checked
    };
    if (id) body.id = id;
    if (!body.name) return toast("Server needs a name", "error");
    try {
      const saved = await api("/api/mcp", { method: "POST", body });
      const set = new Set(ui.mcpOn.checked ? [...S.mcpIds, saved.id] : S.mcpIds.filter((x) => x !== saved.id));
      S.mcpIds = [...set];
      if (S.session) {
        S.session.mcp = S.mcpIds;
        persistSession({ mcp: S.mcpIds });
      }
      await refreshExtensions();
      renderMcpPane(saved.id);
      const view = S.mcp.find((server) => server.id === saved.id) ?? saved;
      fillMcpForm(view);
      renderActiveTags();
      toast(`MCP saved: ${saved.name}`, "ok");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function testMcp() {
    const id = ui.mcpId.value.trim();
    if (!id) return toast("Save the server first", "error");
    ui.mcpOut.hidden = false;
    ui.mcpOut.textContent = "connecting… first run may download a package";
    try {
      const result = await api("/api/mcp/test", { method: "POST", body: { id } });
      if (result.ok) {
        ui.mcpOut.textContent =
          result.tools.map((tool) => `• ${tool.name} — ${tool.description || "no description"}`).join("\n") ||
          "connected, but the server exposes no tools";
        await refreshExtensions();
        renderMcpPane(id);
      } else {
        ui.mcpOut.textContent = `error: ${result.error}`;
      }
    } catch (err) {
      ui.mcpOut.textContent = `error: ${err.message}`;
    }
  }

  async function deleteAgentFromForm() {
    const id = ui.agentId.value.trim();
    if (!id) return;
    if (!confirm(`Delete agent "${ui.agentName.value}"?`)) return;
    try {
      await api(`/api/agents/${encodeURIComponent(id)}`, { method: "DELETE" });
      S.agents = S.agents.filter((agent) => agent.id !== id);
      if (S.agentId === id) S.agentId = null;
      const next = S.agents[0] ?? null;
      renderAgentPane(next?.id ?? null);
      fillAgentForm(next);
      renderAgents();
      renderActiveTags();
      toast("Agent deleted");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function deleteSkillFromForm() {
    const id = ui.skillId.value.trim();
    if (!id) return;
    if (!confirm(`Delete skill "${ui.skillName.value}"?`)) return;
    try {
      await api(`/api/skills/${encodeURIComponent(id)}`, { method: "DELETE" });
      S.skills = S.skills.filter((skill) => skill.id !== id);
      S.skillIds = S.skillIds.filter((skill) => skill !== id);
      if (S.session) {
        S.session.skills = S.skillIds;
        persistSession({ skills: S.skillIds });
      }
      const next = S.skills[0] ?? null;
      renderSkillPane(next?.id ?? null);
      fillSkillForm(next);
      renderActiveTags();
      updateExtensionCounts();
      toast("Skill deleted");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function deleteMcpFromForm() {
    const id = ui.mcpId.value.trim();
    if (!id) return;
    if (!confirm(`Delete MCP server "${ui.mcpName.value}"?`)) return;
    try {
      await api(`/api/mcp/${encodeURIComponent(id)}`, { method: "DELETE" });
      S.mcp = S.mcp.filter((server) => server.id !== id);
      S.mcpIds = S.mcpIds.filter((server) => server !== id);
      if (S.session) {
        S.session.mcp = S.mcpIds;
        persistSession({ mcp: S.mcpIds });
      }
      const next = S.mcp[0] ?? null;
      renderMcpPane(next?.id ?? null);
      fillMcpForm(next);
      renderActiveTags();
      updateExtensionCounts();
      toast("MCP server deleted");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function refreshExtensions() {
    try {
      const state = await api("/api/state");
      S.agents = state.agents ?? [];
      S.skills = state.skills ?? [];
      S.mcp = state.mcp ?? [];
      S.skillIds = S.skillIds.filter((id) => S.skills.some((skill) => skill.id === id));
      S.mcpIds = S.mcpIds.filter((id) => S.mcp.some((server) => server.id === id));
      updateExtensionCounts();
      renderAgents();
      renderActiveTags();
    } catch (err) {
      toast(err.message, "error");
    }
  }

  /* ---------------- commands ---------------- */

  async function attachPath() {
    const path = prompt(`Attach a file, relative to:\n${activeCwd()}`);
    if (!path) return;
    try {
      const file = await api("/api/attach", {
        method: "POST",
        body: { path, sessionId: S.session?.id }
      });
      addAttachment(file);
    } catch (err) {
      toast(err.message, "error");
    }
  }

  async function runCommand() {
    if (!S.session?.id) return toast("Send one message first, then run commands");
    const command = prompt(`Run in:\n${activeCwd()}`);
    if (!command) return;
    try {
      const result = await api("/api/run", {
        method: "POST",
        body: { sessionId: S.session.id, command }
      });
      const message = {
        role: "user",
        kind: "tool",
        content: `Shell command: ${result.command}\nExit code: ${result.code}\nOutput:\n${result.output}`
      };
      S.session.messages.push(message);
      renderMessages();
      toast(`exit ${result.code}`, result.code === 0 ? "ok" : "error");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  function clearChat() {
    if (S.streaming) return toast("Stop the current reply first");
    if (!S.session?.id) return newChat();
    if (!confirm("Clear all messages in this chat?")) return;
    api(`/api/sessions/${encodeURIComponent(S.session.id)}`, { method: "DELETE" })
      .then(async () => {
        newChat();
        await refreshSessions();
        toast("Chat cleared");
      })
      .catch((err) => toast(err.message, "error"));
  }

  async function powerOff() {
    if (!confirm("Stop Ollama, LM Studio and modeldeck?")) return;
    try {
      const { left } = await api("/api/power-off", { method: "POST", body: {} });
      if (left.length) return toast(`Still running: ${left.join(", ")}`, "error");
      document.body.innerHTML =
        '<div style="display:grid;place-items:center;height:100vh;font:13px monospace;color:#8b93b8;text-align:center">' +
        "Local AI is off.<br />Double-click <b>Start modeldeck</b> to turn it back on." +
        "</div>";
    } catch (err) {
      toast(err.message, "error");
    }
  }

  /* ---------------- history ---------------- */

  function historyList() {
    try {
      return JSON.parse(localStorage.getItem("md.history") || "[]");
    } catch {
      return [];
    }
  }

  function pushHistory(text) {
    const list = historyList().filter((item) => item !== text);
    list.unshift(text);
    localStorage.setItem("md.history", JSON.stringify(list.slice(0, 60)));
  }

  /* ---------------- events ---------------- */

  ui.modelSelect.addEventListener("change", (event) => selectModel(event.target.value));

  ui.repoPill.addEventListener("click", openRepos);
  ui.repoAdd.addEventListener("click", addRepoFromDialog);
  ui.repoPath.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      addRepoFromDialog();
    }
  });
  ui.repoPane.addEventListener("click", (event) => {
    const row = event.target.closest(".repo-item");
    if (row) switchRepo(repoByPath(row.dataset.path));
  });

  ui.themeRow.addEventListener("click", (event) => {
    const swatch = event.target.closest("[data-theme-pick]");
    if (swatch) applyTheme(swatch.dataset.themePick);
  });

  ui.ctxInput.addEventListener("change", () => changeCtx(Number(ui.ctxInput.value)));
  ui.ctxInput2.addEventListener("change", () => changeCtx(Number(ui.ctxInput2.value)));

  const CTX_PRESETS = [4096, 16384, 32768, 65536, 131072, 262144, 1048576];

  function renderCtxChips() {
    ui.ctxChips.innerHTML = "";
    for (const value of CTX_PRESETS) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = shortTokens(value);
      chip.title = `${value.toLocaleString()} tokens`;
      chip.addEventListener("click", () => {
        ui.ctxInput.value = String(value);
        ui.ctxInput2.value = String(value);
        changeCtx(value);
      });
      ui.ctxChips.appendChild(chip);
    }
  }

  ui.agentList.addEventListener("click", (event) => {
    const chip = event.target.closest("[data-agent]");
    if (!chip) return;
    const agent = agentOf(chip.dataset.agent);
    if (agent) applyAgent(agent);
  });

  ui.skillsBtn.addEventListener("click", openSkills);
  ui.mcpBtn.addEventListener("click", openMcp);

  ui.agentPane.addEventListener("click", (event) => {
    const item = event.target.closest("[data-item]");
    if (!item) return;
    renderAgentPane(item.dataset.item);
    fillAgentForm(agentOf(item.dataset.item));
  });
  ui.agentNew.addEventListener("click", () => {
    renderAgentPane("");
    fillAgentForm(null);
    ui.agentName.focus();
  });
  ui.agentForm.addEventListener("submit", saveAgent);
  ui.agentModelPick.addEventListener("change", () => {
    if (ui.agentModelPick.value) ui.agentModel.value = ui.agentModelPick.value;
    else ui.agentModel.focus();
  });
  ui.agentModel.addEventListener("input", () => {
    const known = S.models.some((model) => model.id === ui.agentModel.value);
    ui.agentModelPick.value = known ? ui.agentModel.value : "";
  });
  ui.agentDelete.addEventListener("click", deleteAgentFromForm);
  ui.agentUse.addEventListener("click", async () => {
    const saved = await saveAgent();
    if (!saved) return;
    await applyAgent(saved);
    ui.agentsDlg.close();
  });

  ui.skillPane.addEventListener("click", (event) => {
    const item = event.target.closest("[data-item]");
    if (!item) return;
    renderSkillPane(item.dataset.item);
    fillSkillForm(S.skills.find((skill) => skill.id === item.dataset.item) ?? null);
  });
  ui.skillNew.addEventListener("click", () => {
    renderSkillPane("");
    fillSkillForm(null);
    ui.skillName.focus();
  });
  ui.skillForm.addEventListener("submit", saveSkill);
  ui.skillDelete.addEventListener("click", deleteSkillFromForm);

  ui.mcpPane.addEventListener("click", (event) => {
    const item = event.target.closest("[data-item]");
    if (!item) return;
    renderMcpPane(item.dataset.item);
    fillMcpForm(S.mcp.find((server) => server.id === item.dataset.item) ?? null);
  });
  ui.mcpNew.addEventListener("click", () => {
    renderMcpPane("");
    fillMcpForm(null);
    ui.mcpName.focus();
  });
  ui.mcpForm.addEventListener("submit", saveMcp);
  ui.mcpTest.addEventListener("click", testMcp);
  ui.mcpDelete.addEventListener("click", deleteMcpFromForm);
  ui.mcpTransport.addEventListener("change", mcpTransportChanged);

  document.addEventListener("click", (event) => {
    const closer = event.target.closest("[data-close]");
    if (!closer) return;
    const dlg = $(closer.dataset.close);
    if (dlg?.open) dlg.close();
  });

  async function changeCtx(ctx) {
    const model = currentModel();
    if (!model) return;
    if (!Number.isFinite(ctx) || ctx < 512) return toast("Context must be 512 or more", "error");
    if (ctx > 1048576) return toast("Context maxes out at 1,048,576", "error");
    try {
      const data = await api("/api/ctx", { method: "POST", body: { model: model.id, ctx } });
      model.ctx = data.ctx;
      const twin = data.id && data.id !== model.id ? S.models.find((m) => m.id === data.id) : null;
      if (twin) twin.ctx = data.ctx;
      ui.ctxInput.value = String(data.ctx);
      ui.ctxInput2.value = String(data.ctx);
      ui.ctxMaxOut.textContent = `${shortTokens(data.ctx)} now`;
      updateCtxPill();
      toast(`Context: ${shortTokens(data.ctx)}`, "ok");
    } catch (err) {
      toast(err.message, "error");
    }
  }

  ui.sendBtn.addEventListener("click", () => send());

  ui.input.addEventListener("keydown", (event) => {
    if (!ui.slashMenu.hidden) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        const step = event.key === "ArrowDown" ? 1 : -1;
        slashIndex = (slashIndex + step + slashMatches.length) % slashMatches.length;
        updateSlash();
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        chooseSlash(slashIndex);
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        hideSlash();
        return;
      }
    }
    if (event.key === "Enter" && !event.shiftKey) {
      if (S.streaming) return;
      event.preventDefault();
      send();
      return;
    }
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      if (S.streaming) return;
      event.preventDefault();
      send();
      return;
    }
    if (event.key === "ArrowUp" && !ui.input.value.trim()) {
      const list = historyList();
      if (list.length) {
        event.preventDefault();
        ui.input.value = list[0];
        autosize();
      }
    }
  });
  ui.input.addEventListener("input", () => {
    autosize();
    updateSlash();
  });

  ui.messages.addEventListener("scroll", () => {
    const gap = ui.messages.scrollHeight - ui.messages.scrollTop - ui.messages.clientHeight;
    S.stick = gap < 100;
    ui.jumpBtn.hidden = S.stick;
  });

  ui.jumpBtn.addEventListener("click", () => {
    S.stick = true;
    scrollToBottom(true);
  });

  ui.messages.addEventListener("click", async (event) => {
    const edit = event.target.closest("[data-edit]");
    if (edit) {
      reviewEdit(edit.dataset.edit, edit.closest(".codeblock").querySelector("pre").textContent);
      return;
    }
    const copy = event.target.closest("[data-copy]");
    if (copy) {
      const code = copy.closest(".codeblock")?.querySelector("pre")?.textContent ?? "";
      try {
        await navigator.clipboard.writeText(code);
        copy.textContent = "copied";
        setTimeout(() => (copy.textContent = "copy"), 1400);
      } catch {
        toast("Clipboard blocked by the browser", "error");
      }
      return;
    }
    const action = event.target.closest("[data-act]");
    if (!action) return;
    const index = Number(action.dataset.i);
    const kind = action.dataset.act;
    if (kind === "copy") {
      const content = S.session?.messages?.[index]?.content ?? "";
      try {
        await navigator.clipboard.writeText(content);
        toast("Message copied", "ok");
      } catch {
        toast("Clipboard blocked by the browser", "error");
      }
    } else if (kind === "edit") {
      editMessage(index);
    } else if (kind === "regen") {
      regenerate(index);
    } else if (kind === "drop") {
      dropFrom(index);
    }
  });

  ui.newChat.addEventListener("click", () => {
    newChat();
    closeSidebar();
  });

  ui.sessionList.addEventListener("click", (event) => {
    const del = event.target.closest("[data-del]");
    if (del) {
      event.stopPropagation();
      deleteSession(del.dataset.del);
      return;
    }
    const item = event.target.closest(".session-item");
    if (item) openSession(item.dataset.id);
  });

  ui.sessionList.addEventListener("dblclick", (event) => {
    const item = event.target.closest(".session-item");
    if (item) startRename(item.dataset.id);
  });

  ui.sessionList.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const item = event.target.closest(".session-item");
    if (item) openSession(item.dataset.id);
  });

  ui.sessionSearch.addEventListener("input", () => {
    S.filter = ui.sessionSearch.value;
    renderSessions();
  });

  ui.attachments.addEventListener("click", (event) => {
    const drop = event.target.closest("[data-drop]");
    if (drop) {
      api("/api/drop", { method: "POST", body: { sessionId: S.session.id, path: drop.dataset.drop } })
        .then((data) => {
          S.session.files = data.files;
          renderAttachments();
          updateCtxPill();
        })
        .catch((err) => toast(err.message, "error"));
      return;
    }
    const remove = event.target.closest("[data-remove]");
    if (!remove) return;
    S.attachments.splice(Number(remove.dataset.remove), 1);
    renderAttachments();
  });

  ui.attachBtn.addEventListener("click", () => ui.fileInput.click());

  ui.fileInput.addEventListener("change", async () => {
    for (const file of ui.fileInput.files ?? []) {
      if (file.size > 400 * 1024) {
        toast(`${file.name} is over 400 KB`, "error");
        continue;
      }
      const content = await file.text();
      if (content.includes("\u0000")) {
        toast(`${file.name} looks binary`, "error");
        continue;
      }
      addAttachment({ path: file.name, content });
    }
    ui.fileInput.value = "";
  });

  ui.pathBtn.addEventListener("click", () => attachPath());
  ui.runBtn.addEventListener("click", () => runCommand());

  ui.starters.addEventListener("click", (event) => {
    const button = event.target.closest("[data-prompt]");
    if (!button) return;
    ui.input.value = button.dataset.prompt;
    autosize();
    ui.input.focus();
    const end = ui.input.value.length;
    ui.input.setSelectionRange(end, end);
  });

  ui.menuBtn.addEventListener("click", () => ui.sidebar.classList.toggle("open"));

  ui.moreBtn.addEventListener("click", (event) => {
    event.stopPropagation();
    const open = ui.moreMenu.hidden;
    ui.moreMenu.hidden = !open;
    ui.moreBtn.setAttribute("aria-expanded", String(open));
  });

  ui.moreMenu.addEventListener("click", (event) => {
    const item = event.target.closest("[data-act]");
    if (!item) return;
    ui.moreMenu.hidden = true;
    ui.moreBtn.setAttribute("aria-expanded", "false");
    const act = item.dataset.act;
    if (act === "export") exportChat();
    else if (act === "copy-all") copyTranscript();
    else if (act === "rename") S.session?.id && startRename(S.session.id);
    else if (act === "agents") openAgents();
    else if (act === "skills") openSkills();
    else if (act === "mcp") openMcp();
    else if (act === "clear") clearChat();
    else if (act === "power") powerOff();
  });

  ui.paletteBtn.addEventListener("click", () => openPalette());

  ui.palette.addEventListener("click", (event) => {
    if (event.target === ui.palette) return closePalette();
    const row = event.target.closest(".palette-item");
    if (row) runPalette(Number(row.dataset.index));
  });

  ui.paletteInput.addEventListener("input", () => {
    paletteIndex = 0;
    paletteItems = buildPalette(ui.paletteInput.value);
    renderPalette();
  });

  ui.paletteInput.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      paletteIndex = (paletteIndex + step + paletteItems.length) % Math.max(paletteItems.length, 1);
      renderPalette();
    } else if (event.key === "Enter" || event.key === "Tab") {
      event.preventDefault();
      runPalette(paletteIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closePalette();
    }
  });

  ui.help.addEventListener("click", (event) => {
    if (event.target === ui.help || event.target.closest("[data-close]")) ui.help.hidden = true;
  });

  ui.settingsBtn.addEventListener("click", () => openSettings());
  ui.tempInput.addEventListener("input", () => {
    ui.tempOut.textContent = Number(ui.tempInput.value).toFixed(2);
  });
  ui.themeSelect.addEventListener("change", () => applyTheme(ui.themeSelect.value));

  ui.settingsDlg.addEventListener("submit", (event) => {
    event.preventDefault();
    const action = event.submitter?.value;
    ui.settingsDlg.close();
    if (action === "save") saveSettings();
    else applyTheme(ui.themeSelect.value);
  });

  document.addEventListener("click", (event) => {
    if (!ui.moreMenu.hidden && !ui.moreMenu.contains(event.target) && !ui.moreBtn.contains(event.target)) {
      ui.moreMenu.hidden = true;
      ui.moreBtn.setAttribute("aria-expanded", "false");
    }
    if (window.innerWidth > 900) return;
    if (!ui.sidebar.contains(event.target) && !ui.menuBtn.contains(event.target)) closeSidebar();
  });

  document.addEventListener("keydown", (event) => {
    const mod = event.ctrlKey || event.metaKey;
    if (mod && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (ui.palette.hidden) openPalette();
      else closePalette();
      return;
    }
    if (mod && event.key.toLowerCase() === "n") {
      event.preventDefault();
      newChat();
      return;
    }
    if (mod && event.key.toLowerCase() === "b") {
      event.preventDefault();
      ui.sidebar.classList.toggle("open");
      return;
    }
    if (mod && event.key === "/") {
      event.preventDefault();
      ui.help.hidden ? openHelp() : (ui.help.hidden = true);
      return;
    }
    if (mod && event.key.toLowerCase() === "e") {
      event.preventDefault();
      exportChat();
      return;
    }
    if (mod && event.shiftKey && event.key.toLowerCase() === "c") {
      event.preventDefault();
      copyTranscript();
      return;
    }
    if (event.key === "Escape") {
      if (!ui.palette.hidden) return closePalette();
      if (!ui.help.hidden) return (ui.help.hidden = true);
      if (!ui.moreMenu.hidden) {
        ui.moreMenu.hidden = true;
        return;
      }
      if (S.streaming) {
        S.controller?.abort();
        return;
      }
      closeSidebar();
    }
  });

  /* drag and drop */

  let dragDepth = 0;
  window.addEventListener("dragenter", (event) => {
    if (!event.dataTransfer?.types?.includes("Files")) return;
    dragDepth++;
    ui.composer.classList.add("drag");
  });
  window.addEventListener("dragover", (event) => {
    if (event.dataTransfer?.types?.includes("Files")) event.preventDefault();
  });
  window.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) ui.composer.classList.remove("drag");
  });
  window.addEventListener("drop", async (event) => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    dragDepth = 0;
    ui.composer.classList.remove("drag");
    for (const file of event.dataTransfer.files) {
      if (file.size > 400 * 1024) {
        toast(`${file.name} is over 400 KB`, "error");
        continue;
      }
      const content = await file.text();
      if (content.includes("\u0000")) {
        toast(`${file.name} looks binary`, "error");
        continue;
      }
      addAttachment({ path: file.name, content });
    }
  });

  /* ---------------- boot ---------------- */

  async function init() {
    renderThemes();
    updateStatusCwd();
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) {
      const hint = ui.paletteBtn.querySelector("span");
      if (hint) hint.textContent = "ctrl K";
    }
    try {
      const state = await api("/api/state");
      S.models = state.models;
      S.providers = state.providers;
      S.sessions = state.sessions;
      S.agents = state.agents ?? [];
      S.skills = state.skills ?? [];
      S.mcp = state.mcp ?? [];
      S.repos = state.repos ?? [];
      const savedRepo = localStorage.getItem("md.repo");
      S.repo =
        S.repos.find((repo) => samePath(repo.path, savedRepo)) ??
        S.repos.find((repo) => samePath(repo.path, state.cwd)) ??
        S.repos[0] ??
        null;
      S.skillIds = S.skills.filter((skill) => skill.default).map((skill) => skill.id);
      const saved = localStorage.getItem("md.model");
      S.model = S.models.some((m) => m.id === saved) ? saved : state.defaultModel;
      renderModelSelect();
      renderSessions();
      renderAgents();
      renderRepoPill();
      updateStatusCwd();
      renderActiveTags();
      renderCtxChips();
      updateExtensionCounts();
      updateLocal(state.local);

      const last = localStorage.getItem("md.session");
      if (last && state.sessions.some((s) => s.id === last)) {
        await openSession(last);
      } else {
        newChat();
      }
      autosize();
      ui.input.focus();
    } catch (err) {
      toast(err.message, "error");
      renderMessages();
      const box = document.createElement("div");
      box.className = "errorbox";
      box.innerHTML = `${escapeHtml(err.message)}<div class="hint">Start the server with: modeldeck web</div>`;
      ui.messages.appendChild(box);
    }

    setInterval(() => {
      if (document.hidden || S.streaming) return;
      api("/api/state")
        .then((state) => {
          updateLocal(state.local);
          S.sessions = state.sessions;
          renderSessions();
        })
        .catch(() => {});
    }, 30000);
  }

  init();
})();
