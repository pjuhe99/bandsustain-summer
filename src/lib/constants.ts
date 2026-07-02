export const EMOTIONS = ["excitement", "joy", "calm", "touched", "longing", "regret"] as const;
export type Emotion = (typeof EMOTIONS)[number];
export const EMOTION_LABELS: Record<Emotion, string> = {
  excitement: "설렘",
  joy: "즐거움",
  calm: "평온함",
  touched: "뭉클함",
  longing: "그리움",
  regret: "아쉬움",
};

export const EMOJIS = ["sun", "wave", "heart", "sparkle"] as const;
export type EmojiKey = (typeof EMOJIS)[number];
export const EMOJI_CHARS: Record<EmojiKey, string> = { sun: "☀️", wave: "🌊", heart: "💙", sparkle: "✨" };
export const EMOJI_LABELS: Record<EmojiKey, string> = {
  sun: "햇살 같아요",
  wave: "시원해요",
  heart: "마음이 갔어요",
  sparkle: "반짝여요",
};

export const CATEGORIES = ["people", "place", "food", "weather", "vacation", "era", "first", "longing"] as const;
export type Category = (typeof CATEGORIES)[number];
export const CATEGORY_LABELS: Record<Category, string> = {
  people: "사람과 관계",
  place: "장소와 여행",
  food: "음식과 물건",
  weather: "날씨와 감각",
  vacation: "방학과 일상",
  era: "음악·패션·시대상",
  first: "처음 해본 일",
  longing: "그리움·후회·이별",
};

export const MATERIALS = [
  "가족",
  "친구",
  "사랑",
  "여행",
  "바다",
  "계곡",
  "장마",
  "방학",
  "음식",
  "음악",
  "밤",
  "동네",
  "학교",
  "일",
] as const;

export const MIN_YEAR = 1900;

export function currentYearKST(): number {
  return Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Seoul", year: "numeric" }));
}
