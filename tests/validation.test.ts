import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryInputSchema, charCount } from "../src/lib/validation";

const valid = { question_id: 1, year: 1999, content: "친구들과 계곡에서 물장구를 쳤다.", nickname: "여름이", emotion: "joy", client_key: "123e4567-e89b-12d3-a456-426614174000" };

test("정상 입력 통과", () => { assert.ok(memoryInputSchema.safeParse(valid).success); });
test("연도 하한 1900 / 상한 현재연도", () => {
  assert.ok(!memoryInputSchema.safeParse({ ...valid, year: 1899 }).success);
  assert.ok(!memoryInputSchema.safeParse({ ...valid, year: new Date().getFullYear() + 1 }).success);
});
test("연도 하한 미달 시 한국어 오류 메시지", () => {
  const result = memoryInputSchema.safeParse({ ...valid, year: 1899 });
  assert.ok(!result.success);
  const message = result.error?.issues[0]?.message ?? "";
  assert.ok(message.includes("1900"), `expected message to include "1900", got: ${message}`);
});
test("본문 120자 초과 거부, 정확히 120자는 허용", () => {
  assert.ok(memoryInputSchema.safeParse({ ...valid, content: "가".repeat(120) }).success);
  assert.ok(!memoryInputSchema.safeParse({ ...valid, content: "가".repeat(121) }).success);
});
test("charCount는 이모지(서로게이트 쌍)를 1자로 센다", () => { assert.equal(charCount("☀️a"), 3); assert.equal(charCount("𝄞"), 1); });
test("빈 본문/공백만 본문 거부", () => { assert.ok(!memoryInputSchema.safeParse({ ...valid, content: "   " }).success); });
test("닉네임 20자 초과/빈 값 거부", () => {
  assert.ok(!memoryInputSchema.safeParse({ ...valid, nickname: "가".repeat(21) }).success);
  assert.ok(!memoryInputSchema.safeParse({ ...valid, nickname: "" }).success);
});
test("허용되지 않은 감정 거부", () => { assert.ok(!memoryInputSchema.safeParse({ ...valid, emotion: "anger" }).success); });
