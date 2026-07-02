import { test } from "node:test";
import assert from "node:assert/strict";
import { createSessionToken, verifySessionToken } from "../src/lib/adminAuth";

test("발급한 토큰은 검증 통과", () => {
  const t = createSessionToken("sec", 1_000_000_000_000);
  assert.ok(verifySessionToken(t, "sec", 1_000_000_000_000 + 1000));
});
test("만료된 토큰 거부", () => {
  const t = createSessionToken("sec", 1_000_000_000_000);
  assert.ok(!verifySessionToken(t, "sec", 1_000_000_000_000 + 8 * 24 * 3600 * 1000));
});
test("시크릿 불일치/변조 거부", () => {
  const t = createSessionToken("sec", Date.now());
  assert.ok(!verifySessionToken(t, "other", Date.now()));
  assert.ok(!verifySessionToken(t.replace(/.$/, "0"), "sec", Date.now()));
  assert.ok(!verifySessionToken("garbage", "sec", Date.now()));
});
