import { test } from "node:test";
import assert from "node:assert/strict";
import { rateLimit, type Bucket } from "../src/lib/ratelimit";

test("창 안에서 limit까지 허용하고 그 다음은 거부한다", () => {
  const store = new Map<string, Bucket>();
  const now = 1_000_000;
  const r1 = rateLimit("k", 3, 60_000, now, store);
  const r2 = rateLimit("k", 3, 60_000, now, store);
  const r3 = rateLimit("k", 3, 60_000, now, store);
  const r4 = rateLimit("k", 3, 60_000, now, store);
  assert.equal(r1.ok, true);
  assert.equal(r2.ok, true);
  assert.equal(r3.ok, true);
  assert.equal(r4.ok, false);
  assert.ok(r4.retryAfterSec >= 1);
});

test("창이 지나면 카운터가 리셋된다", () => {
  const store = new Map<string, Bucket>();
  const start = 1_000_000;
  rateLimit("k", 1, 60_000, start, store);
  const blocked = rateLimit("k", 1, 60_000, start + 30_000, store);
  assert.equal(blocked.ok, false);
  const afterWindow = rateLimit("k", 1, 60_000, start + 60_001, store);
  assert.equal(afterWindow.ok, true);
});

test("키가 다르면 독립적으로 카운트한다", () => {
  const store = new Map<string, Bucket>();
  const now = 1_000_000;
  assert.equal(rateLimit("a", 1, 60_000, now, store).ok, true);
  assert.equal(rateLimit("a", 1, 60_000, now, store).ok, false);
  assert.equal(rateLimit("b", 1, 60_000, now, store).ok, true);
});
