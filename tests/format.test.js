import assert from "node:assert/strict";
import test from "node:test";
import {
  buildAllowlistedJobPayload,
  compactId,
  normalizeList,
  statusClass,
  summarizeDashboard
} from "../src/format.js";

test("normalizeList accepts arrays and common envelope keys", () => {
  assert.deepEqual(normalizeList([{ id: 1 }]), [{ id: 1 }]);
  assert.deepEqual(normalizeList({ jobs: [{ id: 2 }] }, ["jobs"]), [{ id: 2 }]);
  assert.deepEqual(normalizeList({ data: [{ id: 3 }] }), [{ id: 3 }]);
  assert.deepEqual(normalizeList(null), []);
});

test("buildAllowlistedJobPayload creates structured safe job payloads", () => {
  assert.deepEqual(
    buildAllowlistedJobPayload({ kind: "echo", message: " hello ", targetNode: "node-a" }),
    { kind: "echo", payload: { message: "hello" } }
  );

  assert.deepEqual(buildAllowlistedJobPayload({ kind: "sleep", seconds: "10" }), {
    kind: "sleep",
    payload: { seconds: 10 }
  });

  assert.deepEqual(buildAllowlistedJobPayload({ kind: "sha256", input: "hello" }), {
    kind: "sha256",
    payload: { data: "hello" }
  });
});

test("buildAllowlistedJobPayload rejects unsupported or invalid jobs", () => {
  assert.throws(() => buildAllowlistedJobPayload({ kind: "shell", command: "rm -rf /" }), /Unsupported/);
  assert.throws(() => buildAllowlistedJobPayload({ kind: "sleep", seconds: "500" }), /between 1 and 300/);
  assert.throws(() => buildAllowlistedJobPayload({ kind: "sha256", input: "" }), /required/);
});

test("dashboard summary and visual status helpers stay stable", () => {
  assert.equal(compactId("abcdefghijklmnopqrstuvwxyz"), "abcdefgh...wxyz");
  assert.equal(statusClass("succeeded"), "good");
  assert.equal(statusClass("queued"), "warn");
  assert.equal(statusClass("failed"), "bad");

  const summary = summarizeDashboard({
    health: { status: "healthy" },
    nodes: { nodes: [{ status: "online" }, { status: "offline" }] },
    jobs: { jobs: [{ status: "running" }, { status: "failed" }] },
    events: { events: [{ id: 1 }] }
  });

  assert.equal(summary[0].value, "healthy");
  assert.equal(summary[1].value, 1);
  assert.equal(summary[2].value, 1);
  assert.equal(summary[3].value, 1);
});
