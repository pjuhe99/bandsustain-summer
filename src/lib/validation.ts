import { z } from "zod";
import { EMOTIONS, MIN_YEAR, currentYearKST, CATEGORIES, MATERIALS } from "./constants";

export function charCount(s: string): number { return [...s].length; }

export const memoryInputSchema = z.object({
  question_id: z.number().int().positive(),
  year: z.number().int().min(MIN_YEAR, `연도는 ${MIN_YEAR}년부터 적을 수 있어요`).refine((y) => y <= currentYearKST(), "연도는 현재 연도까지만 가능해요"),
  content: z.string().transform((s) => s.trim()).refine((s) => charCount(s) >= 1, "추억을 한 문장 적어주세요").refine((s) => charCount(s) <= 120, "120자까지 적을 수 있어요"),
  nickname: z.string().transform((s) => s.trim()).refine((s) => charCount(s) >= 1, "닉네임을 적어주세요").refine((s) => charCount(s) <= 20, "닉네임은 20자까지예요"),
  emotion: z.enum(EMOTIONS),
  client_key: z.string().uuid(),
});
export type MemoryInput = z.infer<typeof memoryInputSchema>;

export const memoryManageSchema = memoryInputSchema.omit({ client_key: true, question_id: true });
export type MemoryManageInput = z.infer<typeof memoryManageSchema>;

const questionText = z
  .string()
  .transform((s) => s.trim())
  .refine((s) => s.length >= 1, "질문을 입력해주세요")
  .refine((s) => s.length <= 200, "질문은 200자까지예요");

// 소재 태그는 중복을 제거해 저장한다(["바다","바다"] → ["바다"]).
const materialTags = z
  .array(z.enum(MATERIALS))
  .max(MATERIALS.length)
  .transform((a) => [...new Set(a)]);

export const questionInputSchema = z.object({
  category: z.enum(CATEGORIES),
  text: questionText,
  material_tags: materialTags,
});
export type QuestionInput = z.infer<typeof questionInputSchema>;

export const questionPatchSchema = z.object({
  category: z.enum(CATEGORIES).optional(),
  text: questionText.optional(),
  material_tags: materialTags.optional(),
  is_active: z.boolean().optional(),
});
export type QuestionPatchInput = z.infer<typeof questionPatchSchema>;
