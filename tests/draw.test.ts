import { test } from "node:test";
import assert from "node:assert/strict";
import { pickQuestion } from "../src/lib/draw";

const q = (id: number, category: string) => ({ id, category: category as never, text: `q${id}`, material_tags: [] });

test("excludeIds에 있는 질문은 뽑지 않는다", () => {
  const r = pickQuestion([q(1,"people"), q(2,"place")], [1], null, () => 0);
  assert.equal(r?.id, 2);
});
test("모두 소진하면 null (덱 리셋은 클라이언트 책임)", () => {
  assert.equal(pickQuestion([q(1,"people")], [1], null), null);
});
test("직전 범주와 다른 범주를 우선한다", () => {
  for (let i = 0; i < 20; i++) {
    const r = pickQuestion([q(1,"people"), q(2,"place")], [], "people", Math.random);
    assert.equal(r?.id, 2);
  }
});
test("longing(깊은 질문) 연속 노출을 피한다", () => {
  const r = pickQuestion([q(1,"longing"), q(2,"food")], [], "longing", () => 0);
  assert.equal(r?.id, 2);
});
test("남은 게 직전 범주뿐이면 그 범주라도 뽑는다", () => {
  const r = pickQuestion([q(1,"people")], [], "people", () => 0);
  assert.equal(r?.id, 1);
});
