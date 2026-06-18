export function normalizeList(payload, keys = []) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== "object") return [];

  for (const key of keys) {
    if (Array.isArray(payload[key])) return payload[key];
  }

  if (Array.isArray(payload.items)) return payload.items;
  if (Array.isArray(payload.data)) return payload.data;
  return [];
}

export function formatDateTime(value) {
  if (!value) return "Never";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function compactId(value) {
  if (!value) return "unknown";
  const text = String(value);
  return text.length > 14 ? `${text.slice(0, 8)}...${text.slice(-4)}` : text;
}

export function statusClass(status) {
  const normalized = String(status || "unknown").toLowerCase();
  if (["ok", "online", "healthy", "ready", "succeeded", "success"].includes(normalized)) return "good";
  if (["running", "queued", "pending", "starting"].includes(normalized)) return "warn";
  if (["failed", "error", "offline", "unhealthy"].includes(normalized)) return "bad";
  return "unknown";
}

export function summarizeDashboard({ health, nodes, jobs, events }) {
  const nodeList = normalizeList(nodes, ["nodes"]);
  const jobList = normalizeList(jobs, ["jobs"]);
  const eventList = normalizeList(events, ["events"]);
  const runningJobs = jobList.filter((job) => ["running", "queued", "pending"].includes(String(job.status).toLowerCase()));
  const failedJobs = jobList.filter((job) => String(job.status).toLowerCase() === "failed");

  return [
    {
      label: "Coordinator",
      value: health?.status || health?.state || "Unknown",
      tone: statusClass(health?.status || health?.state)
    },
    {
      label: "Nodes online",
      value: nodeList.filter((node) => statusClass(node.status || node.state) === "good").length,
      hint: `${nodeList.length} registered`,
      tone: "good"
    },
    {
      label: "Active jobs",
      value: runningJobs.length,
      hint: `${jobList.length} total`,
      tone: runningJobs.length ? "warn" : "good"
    },
    {
      label: "Failed jobs",
      value: failedJobs.length,
      hint: "Needs review",
      tone: failedJobs.length ? "bad" : "good"
    },
    {
      label: "Audit events",
      value: eventList.length,
      hint: "Loaded from coordinator",
      tone: "unknown"
    }
  ];
}

export function buildAllowlistedJobPayload(formValues) {
  const kind = formValues.kind;
  const base = { kind, payload: {} };

  if (kind === "echo") {
    base.payload = { message: requireString(formValues.message, "Echo message") };
  } else if (kind === "sha256") {
    base.payload = { data: requireString(formValues.input, "SHA-256 input") };
  } else if (kind === "sleep") {
    const seconds = Number(formValues.seconds);
    if (!Number.isFinite(seconds) || seconds < 1 || seconds > 300) {
      throw new Error("Sleep seconds must be between 1 and 300.");
    }
    base.payload = { seconds };
  } else if (kind === "checksum") {
    base.payload = {
      algorithm: formValues.algorithm || "sha256",
      path: requireString(formValues.input, "Checksum path")
    };
  } else {
    throw new Error(`Unsupported job type: ${kind}`);
  }

  return base;
}

function requireString(value, label) {
  const cleaned = cleanOptionalString(value);
  if (!cleaned) throw new Error(`${label} is required.`);
  return cleaned;
}

function cleanOptionalString(value) {
  const cleaned = String(value || "").trim();
  return cleaned || null;
}
