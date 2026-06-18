import { CoordinatorApi } from "./api.js";
import {
  buildAllowlistedJobPayload,
  compactId,
  formatDateTime,
  normalizeList,
  statusClass,
  summarizeDashboard
} from "./format.js";

const STORAGE_KEY = "edgepower.coordinatorUrl";
const DEFAULT_URL = "http://localhost:8787";
const POLL_MS = 7000;

const state = {
  api: null,
  coordinatorUrl: localStorage.getItem(STORAGE_KEY) || DEFAULT_URL,
  health: null,
  nodes: [],
  jobs: [],
  events: [],
  selectedJobId: null,
  refreshTimer: null
};

const elements = {
  coordinatorUrl: document.querySelector("#coordinatorUrl"),
  settingsForm: document.querySelector("#settingsForm"),
  refreshButton: document.querySelector("#refreshButton"),
  connectionStatus: document.querySelector("#connectionStatus"),
  lastUpdated: document.querySelector("#lastUpdated"),
  autoRefresh: document.querySelector("#autoRefresh"),
  summaryGrid: document.querySelector("#summaryGrid"),
  nodesTable: document.querySelector("#nodesTable"),
  jobsTable: document.querySelector("#jobsTable"),
  eventsTable: document.querySelector("#eventsTable"),
  recentEvents: document.querySelector("#recentEvents"),
  jobForm: document.querySelector("#jobForm"),
  jobKind: document.querySelector("#jobKind"),
  jobFields: document.querySelector("#jobFields"),
  jobFilter: document.querySelector("#jobFilter"),
  jobDetail: document.querySelector("#jobDetail"),
  pollSelectedJob: document.querySelector("#pollSelectedJob"),
  toast: document.querySelector("#toast"),
  viewTitle: document.querySelector("#viewTitle")
};

init();

function init() {
  elements.coordinatorUrl.value = state.coordinatorUrl;
  setApi(state.coordinatorUrl);
  renderJobFields();
  bindEvents();
  renderEmptyState();
  refreshAll();
  scheduleRefresh();
}

function bindEvents() {
  elements.settingsForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const nextUrl = elements.coordinatorUrl.value;
    try {
      setApi(nextUrl);
      localStorage.setItem(STORAGE_KEY, state.coordinatorUrl);
      showToast("Coordinator URL saved.");
      refreshAll();
    } catch (error) {
      setConnection("bad", error.message);
      showToast(error.message);
    }
  });

  elements.refreshButton.addEventListener("click", refreshAll);
  elements.autoRefresh.addEventListener("change", scheduleRefresh);
  elements.jobKind.addEventListener("change", renderJobFields);
  elements.jobFilter.addEventListener("change", renderJobs);
  elements.pollSelectedJob.addEventListener("click", pollSelectedJob);

  elements.jobForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    await createJob(new FormData(elements.jobForm));
  });

  document.querySelectorAll(".nav-tab").forEach((button) => {
    button.addEventListener("click", () => activateTab(button.dataset.tab));
  });
}

function setApi(url) {
  state.api = new CoordinatorApi(url);
  state.coordinatorUrl = state.api.baseUrl;
  elements.coordinatorUrl.value = state.coordinatorUrl;
}

async function refreshAll() {
  if (!state.api) return;
  setConnection("warn", "Refreshing");

  try {
    const [health, nodes, jobs, events] = await Promise.all([
      state.api.health(),
      state.api.nodes(),
      state.api.jobs(),
      state.api.events()
    ]);

    state.health = health || {};
    state.nodes = normalizeList(nodes, ["nodes"]);
    state.jobs = normalizeList(jobs, ["jobs"]);
    state.events = normalizeList(events, ["events"]);
    renderAll();
    setConnection("good", "Connected");
    elements.lastUpdated.textContent = `Updated ${formatDateTime(new Date().toISOString())}`;
  } catch (error) {
    setConnection("bad", "Offline");
    showToast(error.message);
  }
}

function renderAll() {
  renderSummary();
  renderNodes();
  renderJobs();
  renderEvents();
  renderRecentEvents();
  renderSelectedJob();
}

function renderSummary() {
  const cards = summarizeDashboard({
    health: state.health,
    nodes: state.nodes,
    jobs: state.jobs,
    events: state.events
  });

  elements.summaryGrid.innerHTML = cards
    .map(
      (card) => `
        <article class="summary-card ${card.tone}">
          <span>${escapeHtml(card.label)}</span>
          <strong>${escapeHtml(card.value)}</strong>
          <small>${escapeHtml(card.hint || "Current coordinator report")}</small>
        </article>
      `
    )
    .join("");
}

function renderNodes() {
  if (!state.nodes.length) {
    elements.nodesTable.innerHTML = emptyRow(4, "No nodes returned by coordinator.");
    return;
  }

  elements.nodesTable.innerHTML = state.nodes
    .map((node) => {
      const status = node.status || node.state || "unknown";
      return `
        <tr>
          <td><strong>${escapeHtml(node.name || compactId(node.id))}</strong><small>${escapeHtml(node.id || "")}</small></td>
          <td><span class="status-pill ${statusClass(status)}">${escapeHtml(status)}</span></td>
          <td>${escapeHtml(formatCapacity(node))}</td>
          <td>${escapeHtml(formatDateTime(node.lastSeenAt || node.last_seen_at || node.updatedAt))}</td>
        </tr>
      `;
    })
    .join("");
}

function renderJobs() {
  const filter = elements.jobFilter.value;
  const jobs = filter === "all" ? state.jobs : state.jobs.filter((job) => String(job.status).toLowerCase() === filter);

  if (!jobs.length) {
    elements.jobsTable.innerHTML = emptyRow(5, "No jobs match this view.");
    return;
  }

  elements.jobsTable.innerHTML = jobs
    .map((job) => {
      const id = job.id || job.jobId;
      const status = job.status || "unknown";
      return `
        <tr class="${state.selectedJobId === id ? "selected" : ""}" data-job-id="${escapeAttribute(id)}" tabindex="0">
          <td><button class="link-button" type="button" data-job-id="${escapeAttribute(id)}">${escapeHtml(compactId(id))}</button></td>
          <td>${escapeHtml(job.kind || job.type || "job")}</td>
          <td><span class="status-pill ${statusClass(status)}">${escapeHtml(status)}</span></td>
          <td>${escapeHtml(job.nodeId || job.targetNode || "Any")}</td>
          <td>${escapeHtml(formatDateTime(job.updatedAt || job.updated_at || job.createdAt))}</td>
        </tr>
      `;
    })
    .join("");

  elements.jobsTable.querySelectorAll("[data-job-id]").forEach((row) => {
    row.addEventListener("click", () => selectJob(row.dataset.jobId));
    row.addEventListener("keydown", (event) => {
      if (event.key === "Enter") selectJob(row.dataset.jobId);
    });
  });
}

function renderEvents() {
  if (!state.events.length) {
    elements.eventsTable.innerHTML = emptyRow(5, "No audit events returned by coordinator.");
    return;
  }

  elements.eventsTable.innerHTML = state.events
    .map(
      (event) => `
        <tr>
          <td>${escapeHtml(formatDateTime(event.timestamp || event.createdAt || event.time))}</td>
          <td>${escapeHtml(event.actor || event.user || "system")}</td>
          <td><strong>${escapeHtml(event.action || event.type || "event")}</strong></td>
          <td>${escapeHtml(event.subject || event.jobId || event.nodeId || "-")}</td>
          <td>${escapeHtml(event.message || event.details || summarizeObject(event.meta))}</td>
        </tr>
      `
    )
    .join("");
}

function renderRecentEvents() {
  const recent = state.events.slice(0, 5);
  if (!recent.length) {
    elements.recentEvents.innerHTML = `<p class="empty">No recent audit activity.</p>`;
    return;
  }

  elements.recentEvents.innerHTML = recent
    .map(
      (event) => `
        <article class="event-item">
          <span>${escapeHtml(formatDateTime(event.timestamp || event.createdAt || event.time))}</span>
          <strong>${escapeHtml(event.action || event.type || "event")}</strong>
          <p>${escapeHtml(event.message || event.subject || event.jobId || "Coordinator event")}</p>
        </article>
      `
    )
    .join("");
}

function renderSelectedJob() {
  const job = state.jobs.find((item) => (item.id || item.jobId) === state.selectedJobId);
  elements.jobDetail.textContent = job ? JSON.stringify(job, null, 2) : "Select a job to inspect coordinator status.";
}

function renderJobFields() {
  const kind = elements.jobKind.value;
  const fields = {
    echo: `
      <label for="message">Message</label>
      <input id="message" name="message" type="text" maxlength="500" placeholder="Message to echo" required />
    `,
    sha256: `
      <label for="input">Input</label>
      <textarea id="input" name="input" rows="5" maxlength="2000" placeholder="Text to hash with SHA-256" required></textarea>
    `,
    sleep: `
      <label for="seconds">Seconds</label>
      <input id="seconds" name="seconds" type="number" min="1" max="300" value="5" required />
    `,
    checksum: `
      <label for="algorithm">Algorithm</label>
      <select id="algorithm" name="algorithm">
        <option value="sha256">sha256</option>
        <option value="sha1">sha1</option>
        <option value="md5">md5</option>
      </select>
      <label for="input">Input</label>
      <textarea id="input" name="input" rows="5" maxlength="2000" placeholder="Text to checksum" required></textarea>
    `
  };

  elements.jobFields.innerHTML = fields[kind];
}

async function createJob(formData) {
  try {
    const payload = buildAllowlistedJobPayload(Object.fromEntries(formData.entries()));
    const created = await state.api.createJob(payload);
    showToast(`Created ${payload.kind} job.`);
    elements.jobForm.reset();
    elements.jobKind.value = payload.kind;
    renderJobFields();
    await refreshAll();
    selectJob(created?.id || created?.jobId || state.jobs[0]?.id || state.jobs[0]?.jobId);
  } catch (error) {
    showToast(error.message);
  }
}

async function pollSelectedJob() {
  if (!state.selectedJobId) {
    showToast("Select a job first.");
    return;
  }

  try {
    const job = await state.api.job(state.selectedJobId);
    const index = state.jobs.findIndex((item) => (item.id || item.jobId) === state.selectedJobId);
    if (index >= 0) state.jobs.splice(index, 1, job);
    else state.jobs.unshift(job);
    renderJobs();
    renderSelectedJob();
    showToast("Job status updated.");
  } catch (error) {
    showToast(error.message);
  }
}

function selectJob(jobId) {
  state.selectedJobId = jobId;
  renderJobs();
  renderSelectedJob();
}

function activateTab(tab) {
  document.querySelectorAll(".nav-tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === tab);
  });
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("active", view.id === `${tab}View`);
  });
  elements.viewTitle.textContent = tab.charAt(0).toUpperCase() + tab.slice(1);
}

function scheduleRefresh() {
  clearInterval(state.refreshTimer);
  if (elements.autoRefresh.checked) {
    state.refreshTimer = setInterval(refreshAll, POLL_MS);
  }
}

function renderEmptyState() {
  elements.summaryGrid.innerHTML = "";
  elements.nodesTable.innerHTML = emptyRow(4, "Connect to a coordinator to load nodes.");
  elements.jobsTable.innerHTML = emptyRow(5, "Connect to a coordinator to load jobs.");
  elements.eventsTable.innerHTML = emptyRow(5, "Connect to a coordinator to load events.");
}

function setConnection(tone, label) {
  elements.connectionStatus.className = `status-pill ${tone}`;
  elements.connectionStatus.textContent = label;
}

function formatCapacity(node) {
  if (node.capacity) return node.capacity;
  const running = node.runningJobs ?? node.running_jobs ?? 0;
  const max = node.maxJobs ?? node.max_jobs ?? node.slots;
  return max ? `${running}/${max} jobs` : `${running} running`;
}

function summarizeObject(value) {
  if (!value) return "-";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

function emptyRow(columns, message) {
  return `<tr><td colspan="${columns}" class="empty">${escapeHtml(message)}</td></tr>`;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    elements.toast.hidden = true;
  }, 3500);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttribute(value) {
  return escapeHtml(value ?? "");
}
