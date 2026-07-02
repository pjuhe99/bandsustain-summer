export type FilterResult = { ok: true } | { ok: false; rule: string; message: string };

const PROFANITY = ["씨발","시발","씨빨","ㅅㅂ","좆","존나","병신","븅신","개새끼","개새기","새끼야","미친놈","미친년","지랄","니미","엿먹","꺼져라","닥쳐라","ㅄ","18놈"];
// 무공백 인접 조합("다시발견", "무시발언", "역시발")과 혼동할 위험이 있는 항목만 negative lookbehind를 적용한다.
const PROFANITY_LOOKBEHIND: Record<string, string> = { "시발": "(?<![다무역])" };
// 욕설 글자 사이에 허용하는 필러: 기호·숫자·라틴문자만. 한글(가-힣, 자모)과 공백은 제외 —
// 공백 분리("씨 발")를 놓치는 대신 정상 문장 오탐을 막는 의도된 트레이드오프(악용은 신고 플로우가 받는다).
// 필드 경계(\n)도 필러가 아니므로 content+nickname 경계를 넘어 매칭하지 않는다.
const FILLER = "[^\\s가-힣ㄱ-ㅎㅏ-ㅣ]{0,2}";
function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
const PROFANITY_PATTERNS: RegExp[] = PROFANITY.map((w) => {
  const chars = [...w].map(escapeRe);
  const body = chars.join(FILLER);
  const lookbehind = PROFANITY_LOOKBEHIND[w] ?? "";
  return new RegExp(`${lookbehind}${body}`);
});
const AD_PATTERNS: [RegExp, string][] = [
  [/https?:\/\/|www\./i, "링크는 적을 수 없어요"],
  [/오픈\s*채팅|오픈\s*카톡|카톡\s*아이디|텔레그램|라인\s*아이디/i, "연락처 유도 문구는 적을 수 없어요"],
  [/판매합니다|팝니다|삽니다|최저가|공동구매|문의\s*주세요|광고\s*문의|수익\s*보장/i, "광고성 문구는 적을 수 없어요"],
];
const PHONE = /01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/;
const RRN = /\d{6}[-\s]?[1-4]\d{6}/;
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.-]+/;

export function runContentFilter(content: string, nickname: string): FilterResult {
  const text = `${content}\n${nickname}`;
  for (const re of PROFANITY_PATTERNS) {
    if (re.test(text)) return { ok: false, rule: "profanity", message: "욕설이나 비하 표현은 남길 수 없어요. 표현을 바꿔주세요." };
  }
  for (const [re, message] of AD_PATTERNS) {
    if (re.test(text)) return { ok: false, rule: "ad", message: `${message}. 해당 부분을 지워주세요.` };
  }
  if (PHONE.test(text)) return { ok: false, rule: "phone", message: "전화번호로 보이는 숫자가 있어요. 개인정보 보호를 위해 지워주세요." };
  if (RRN.test(text)) return { ok: false, rule: "rrn", message: "주민등록번호로 보이는 숫자가 있어요. 지워주세요." };
  if (EMAIL.test(text)) return { ok: false, rule: "email", message: "이메일 주소는 적을 수 없어요. 지워주세요." };
  return { ok: true };
}
