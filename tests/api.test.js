import assert from "node:assert/strict";
import test from "node:test";
import { CoordinatorApi, normalizeBaseUrl } from "../src/api.js";

test("normalizeBaseUrl requires http or https coordinator URLs", () => {
  assert.equal(normalizeBaseUrl("http://localhost:8787/api"), "http://localhost:8787/api/");
  assert.equal(normalizeBaseUrl(" https://edgepower.example.com "), "https://edgepower.example.com/");
  assert.throws(() => normalizeBaseUrl("file:///tmp/data.json"), /http/);
});

test("CoordinatorApi issues JSON requests against configured base URL", async () => {
  const calls = [];
  const api = new CoordinatorApi("http://coordinator.test", {
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
  });

  const response = await api.createJob({ kind: "echo", args: { message: "hi" } });

  assert.deepEqual(response, { ok: true });
  assert.equal(calls[0].url, "http://coordinator.test/jobs");
  assert.equal(calls[0].options.method, "POST");
  assert.equal(calls[0].options.headers["Content-Type"], "application/json");
});

test("CoordinatorApi surfaces coordinator error messages", async () => {
  const api = new CoordinatorApi("http://coordinator.test", {
    fetchImpl: async () => new Response(JSON.stringify({ error: "job denied" }), { status: 403 })
  });

  await assert.rejects(() => api.jobs(), /job denied/);
});
