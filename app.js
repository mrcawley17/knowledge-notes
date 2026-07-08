const STORAGE_KEY = "codex-knowledge-notes-v1";
const timeTags = ["清晨", "上午", "午后", "傍晚", "夜间"];

let state = {
  notes: loadNotes(),
  activeTag: "",
  search: "",
};

const els = {
  todayPill: document.querySelector("#todayPill"),
  noteForm: document.querySelector("#noteForm"),
  noteId: document.querySelector("#noteId"),
  titleInput: document.querySelector("#titleInput"),
  bodyInput: document.querySelector("#bodyInput"),
  dateInput: document.querySelector("#dateInput"),
  timeInput: document.querySelector("#timeInput"),
  timeTagInput: document.querySelector("#timeTagInput"),
  tagsInput: document.querySelector("#tagsInput"),
  saveBtn: document.querySelector("#saveBtn"),
  resetBtn: document.querySelector("#resetBtn"),
  searchInput: document.querySelector("#searchInput"),
  tagChips: document.querySelector("#tagChips"),
  noteList: document.querySelector("#noteList"),
  countText: document.querySelector("#countText"),
  fromDateInput: document.querySelector("#fromDateInput"),
  toDateInput: document.querySelector("#toDateInput"),
  exportTimeTagInput: document.querySelector("#exportTimeTagInput"),
  exportTagInput: document.querySelector("#exportTagInput"),
  exportPreview: document.querySelector("#exportPreview"),
  clearFiltersBtn: document.querySelector("#clearFiltersBtn"),
  downloadBtn: document.querySelector("#downloadBtn"),
  copyBtn: document.querySelector("#copyBtn"),
};

init();

function init() {
  resetForm();
  bindEvents();
  render();
}

function bindEvents() {
  els.noteForm.addEventListener("submit", saveNote);
  els.resetBtn.addEventListener("click", resetForm);
  els.searchInput.addEventListener("input", () => {
    state.search = els.searchInput.value.trim().toLowerCase();
    renderNotes();
  });

  [els.fromDateInput, els.toDateInput, els.exportTimeTagInput, els.exportTagInput].forEach((input) => {
    input.addEventListener("input", renderExport);
  });

  els.clearFiltersBtn.addEventListener("click", clearExportFilters);
  els.downloadBtn.addEventListener("click", downloadExport);
  els.copyBtn.addEventListener("click", copyExport);
}

function loadNotes() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(saved) ? saved.map(normalizeNote).filter(Boolean) : [];
  } catch {
    return [];
  }
}

function normalizeNote(note) {
  if (!note || !note.createdAt || !note.body) return null;
  return {
    id: note.id || crypto.randomUUID(),
    title: note.title || "未命名记录",
    body: note.body,
    tags: Array.isArray(note.tags) ? note.tags : [],
    timeTag: timeTags.includes(note.timeTag) ? note.timeTag : getTimeTag(new Date(note.createdAt)),
    createdAt: note.createdAt,
    updatedAt: note.updatedAt || note.createdAt,
  };
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.notes));
}

function saveNote(event) {
  event.preventDefault();
  const title = els.titleInput.value.trim() || "未命名记录";
  const body = els.bodyInput.value.trim();
  if (!body) {
    els.bodyInput.focus();
    return;
  }

  const createdAt = combineDateTime(els.dateInput.value, els.timeInput.value);
  const note = {
    id: els.noteId.value || crypto.randomUUID(),
    title,
    body,
    tags: parseTags(els.tagsInput.value),
    timeTag: els.timeTagInput.value,
    createdAt,
    updatedAt: new Date().toISOString(),
  };

  const existingIndex = state.notes.findIndex((item) => item.id === note.id);
  if (existingIndex >= 0) {
    state.notes[existingIndex] = note;
  } else {
    state.notes.unshift(note);
  }

  sortNotes();
  persist();
  resetForm();
  render();
}

function editNote(id) {
  const note = state.notes.find((item) => item.id === id);
  if (!note) return;
  const date = new Date(note.createdAt);
  els.noteId.value = note.id;
  els.titleInput.value = note.title;
  els.bodyInput.value = note.body;
  els.dateInput.value = toDateValue(date);
  els.timeInput.value = toTimeValue(date);
  els.timeTagInput.value = note.timeTag;
  els.tagsInput.value = note.tags.join(", ");
  els.saveBtn.textContent = "更新记录";
  els.bodyInput.focus();
}

function deleteNote(id) {
  state.notes = state.notes.filter((note) => note.id !== id);
  persist();
  render();
}

function resetForm() {
  const now = new Date();
  els.noteId.value = "";
  els.titleInput.value = "";
  els.bodyInput.value = "";
  els.dateInput.value = toDateValue(now);
  els.timeInput.value = toTimeValue(now);
  els.timeTagInput.value = getTimeTag(now);
  els.tagsInput.value = "";
  els.saveBtn.textContent = "保存记录";
}

function clearExportFilters() {
  els.fromDateInput.value = "";
  els.toDateInput.value = "";
  els.exportTimeTagInput.value = "";
  els.exportTagInput.value = "";
  renderExport();
}

function render() {
  renderToday();
  renderTags();
  renderNotes();
  renderExport();
}

function renderToday() {
  const now = new Date();
  els.todayPill.innerHTML = `${now.getMonth() + 1}/${now.getDate()}<br>${state.notes.length} 条`;
}

function renderTags() {
  const tags = [...new Set(state.notes.flatMap((note) => note.tags))].sort((a, b) =>
    a.localeCompare(b, "zh-CN"),
  );
  els.tagChips.innerHTML = "";

  const all = document.createElement("button");
  all.type = "button";
  all.className = `chip${state.activeTag ? "" : " active"}`;
  all.textContent = "全部";
  all.addEventListener("click", () => {
    state.activeTag = "";
    renderTags();
    renderNotes();
  });
  els.tagChips.append(all);

  tags.forEach((tag) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `chip${state.activeTag === tag ? " active" : ""}`;
    button.textContent = tag;
    button.addEventListener("click", () => {
      state.activeTag = state.activeTag === tag ? "" : tag;
      renderTags();
      renderNotes();
    });
    els.tagChips.append(button);
  });
}

function renderNotes() {
  const notes = getVisibleNotes();
  els.countText.textContent = `${notes.length} 条记录`;
  els.noteList.innerHTML = "";

  if (!notes.length) {
    els.noteList.innerHTML = '<div class="empty">暂无记录</div>';
    return;
  }

  const groups = groupByDate(notes);
  Object.entries(groups).forEach(([date, items]) => {
    const group = document.createElement("section");
    group.className = "day-group";

    const header = document.createElement("div");
    header.className = "day-header";
    header.textContent = `${formatDateLabel(date)} · ${items.length} 条`;
    group.append(header);

    items.forEach((note) => group.append(createNoteCard(note)));
    els.noteList.append(group);
  });
}

function createNoteCard(note) {
  const card = document.createElement("article");
  card.className = "note-card";
  card.dataset.timeTag = note.timeTag;

  const head = document.createElement("div");
  head.className = "note-head";

  const title = document.createElement("h3");
  title.className = "note-title";
  title.textContent = note.title;

  const actions = document.createElement("div");
  actions.className = "note-actions";
  const editButton = document.createElement("button");
  editButton.type = "button";
  editButton.className = "note-action";
  editButton.textContent = "编辑";
  editButton.addEventListener("click", () => editNote(note.id));
  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "note-action danger";
  deleteButton.textContent = "删除";
  deleteButton.addEventListener("click", () => deleteNote(note.id));
  actions.append(editButton, deleteButton);

  head.append(title, actions);

  const body = document.createElement("p");
  body.className = "note-body";
  body.textContent = note.body;

  const meta = document.createElement("div");
  meta.className = "note-meta";
  meta.append(createTag(note.timeTag, "time-tag"));
  const time = document.createElement("span");
  time.textContent = formatTime(new Date(note.createdAt));
  meta.append(time);
  note.tags.forEach((tag) => meta.append(createTag(tag)));

  card.append(head, body, meta);
  return card;
}

function createTag(text, extraClass = "") {
  const tag = document.createElement("span");
  tag.className = `tag ${extraClass}`.trim();
  tag.textContent = text;
  return tag;
}

function renderExport() {
  els.exportPreview.value = buildExportText(getExportNotes());
}

function getVisibleNotes() {
  return state.notes.filter((note) => {
    const matchesTag = !state.activeTag || note.tags.includes(state.activeTag);
    const haystack = `${note.title} ${note.body} ${note.tags.join(" ")} ${note.timeTag}`.toLowerCase();
    const matchesSearch = !state.search || haystack.includes(state.search);
    return matchesTag && matchesSearch;
  });
}

function getExportNotes() {
  const from = els.fromDateInput.value;
  const to = els.toDateInput.value;
  const timeTag = els.exportTimeTagInput.value;
  const tag = els.exportTagInput.value.trim().toLowerCase();

  return state.notes.filter((note) => {
    const date = toDateValue(new Date(note.createdAt));
    const inDateRange = (!from || date >= from) && (!to || date <= to);
    const matchesTimeTag = !timeTag || note.timeTag === timeTag;
    const matchesTag = !tag || note.tags.some((item) => item.toLowerCase() === tag);
    return inDateRange && matchesTimeTag && matchesTag;
  });
}

function buildExportText(notes) {
  if (!notes.length) return "没有符合条件的记录。";
  const lines = ["知识碎片导出", `生成时间：${formatDateTime(new Date())}`, ""];
  const groups = groupByDate(notes);

  Object.entries(groups).forEach(([date, items]) => {
    lines.push(`# ${formatDateLabel(date)}`);
    items.forEach((note) => {
      lines.push("");
      lines.push(`## ${formatTime(new Date(note.createdAt))} · ${note.timeTag} · ${note.title}`);
      if (note.tags.length) lines.push(`标签：${note.tags.join("，")}`);
      lines.push(note.body);
    });
    lines.push("");
  });

  return lines.join("\n").trim();
}

function downloadExport() {
  const text = els.exportPreview.value;
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `knowledge-notes-${toDateValue(new Date())}.txt`;
  anchor.click();
  URL.revokeObjectURL(url);
}

async function copyExport() {
  await navigator.clipboard.writeText(els.exportPreview.value);
  els.copyBtn.textContent = "已复制";
  window.setTimeout(() => {
    els.copyBtn.textContent = "复制";
  }, 1400);
}

function sortNotes() {
  state.notes.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function groupByDate(notes) {
  return notes.reduce((groups, note) => {
    const key = toDateValue(new Date(note.createdAt));
    groups[key] ||= [];
    groups[key].push(note);
    return groups;
  }, {});
}

function parseTags(value) {
  return [
    ...new Set(
      value
        .split(/[,，\s]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  ];
}

function combineDateTime(date, time) {
  const safeDate = date || toDateValue(new Date());
  const safeTime = time || toTimeValue(new Date());
  return new Date(`${safeDate}T${safeTime}:00`).toISOString();
}

function getTimeTag(date) {
  const hour = date.getHours();
  if (hour < 8) return "清晨";
  if (hour < 12) return "上午";
  if (hour < 17) return "午后";
  if (hour < 21) return "傍晚";
  return "夜间";
}

function toDateValue(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function toTimeValue(date) {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function formatDateLabel(dateValue) {
  const date = new Date(`${dateValue}T00:00:00`);
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

function formatTime(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDateTime(date) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
