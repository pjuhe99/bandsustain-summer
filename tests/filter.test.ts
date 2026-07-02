import { test } from "node:test";
import assert from "node:assert/strict";
import { runContentFilter } from "../src/lib/filter";

test("평범한 추억 문장은 통과", () => {
  assert.deepEqual(runContentFilter("바닷가에서 온 가족이 수박을 먹었다.", "여름이"), { ok: true });
});
test("욕설 차단 (rule=profanity)", () => {
  const r = runContentFilter("그 새끼 진짜 싫었다 씨발", "닉");
  assert.ok(!r.ok && r.rule === "profanity");
});
test("URL/광고 차단 (rule=ad)", () => {
  assert.ok(!runContentFilter("놀러오세요 https://spam.example", "닉").ok);
  assert.ok(!runContentFilter("최저가 판매합니다 문의주세요", "닉").ok);
  assert.ok(!runContentFilter("오픈채팅으로 오세요", "닉").ok);
});
test("전화번호 차단 (rule=phone)", () => {
  const r = runContentFilter("연락주세요 010-1234-5678", "닉");
  assert.ok(!r.ok && r.rule === "phone");
});
test("이메일 차단 (rule=email)", () => { assert.ok(!runContentFilter("메일 abc@def.com 으로", "닉").ok); });
test("주민번호 차단 (rrn)", () => { assert.ok(!runContentFilter("900101-1234567", "닉").ok); });
test("닉네임의 욕설도 차단", () => { assert.ok(!runContentFilter("좋은 추억", "씨발놈").ok); });
test("연도 표기는 오탐하지 않는다", () => {
  assert.equal(runContentFilter("1999년 여름, 010번 버스를 탔다", "닉").ok, true);
  assert.ok(runContentFilter("1999년 여름이었다", "닉").ok);
});
test("욕설 필터 우회 차단 - 구분자 삽입", () => {
  assert.ok(!runContentFilter("시@발 진짜", "닉").ok);
  assert.ok(!runContentFilter("시1발 진짜", "닉").ok);
});
test("욕설 필터 우회 차단 - 자음 축약", () => {
  const r = runContentFilter("이런 ㅄ 같은", "닉");
  assert.ok(!r.ok && r.rule === "profanity");
});
test("닉네임 18놈 차단", () => {
  assert.ok(!runContentFilter("좋은 추억", "18놈").ok);
});
test("오탐 가드 - 다시 발견/발길", () => {
  assert.ok(runContentFilter("다시 발견한 여름이었다", "닉").ok);
  assert.ok(runContentFilter("버스를 다시 타고 발길을 돌렸다", "닉").ok);
});
test("회귀 가드 - 필러가 한글을 흡수해 정상 문장을 차단하지 않는다", () => {
  assert.equal(runContentFilter("시원한 계곡물에 발을 담갔다", "닉").ok, true);
  assert.equal(runContentFilter("도시에서 출발했다", "닉").ok, true);
  assert.equal(runContentFilter("아저씨가 발을 다쳤다", "닉").ok, true);
  assert.equal(runContentFilter("존경하는 할머니와 나눈 대화", "닉").ok, true);
  assert.equal(runContentFilter("물병과 신발을 들고 갔다", "닉").ok, true);
  assert.equal(runContentFilter("무시발언을 들은 여름", "닉").ok, true);
});
test("회귀 가드 - content 끝+nickname 시작 경계를 넘어 매칭하지 않는다", () => {
  assert.equal(runContentFilter("역시", "발랄이").ok, true);
});
test("의도된 트레이드오프 - 공백 분리는 매칭하지 않는다 (오탐 방지 우선, 악용은 신고 3건 비노출 플로우가 받는다)", () => {
  assert.equal(runContentFilter("역시 발이 빨랐다", "닉").ok, true);
  assert.equal(runContentFilter("씨 발", "닉").ok, true);
});
