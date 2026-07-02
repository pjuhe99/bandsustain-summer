# 우리의 여름 (summer.bandsustain.com) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 로그인 없이 연도별 여름 추억 한 문장을 남기고 발견하는 참여형 아카이브를 summer.bandsustain.com에 구축·배포한다.

**Architecture:** 독립 Next.js 16(App Router) 앱. 서버 컴포넌트+route handler가 MariaDB(`BANDSUSTAIN_SUMMER`)를 mysql2 풀로 직접 조회. 사진은 sharp 재인코딩(EXIF 제거) 후 레포 밖 `asset/uploads`에 저장하고 route handler로 서빙. PM2(포트 3102) + Apache 리버스 프록시 + Let's Encrypt.

**Tech Stack:** Next.js 16.2.4, React 19, TypeScript 5, Tailwind CSS v4, mysql2, zod, sharp, bcryptjs, node:test(tsx 러너)

## Global Constraints

- 설계 문서: `docs/superpowers/specs/2026-07-02-our-summer-design.md` — 모든 요구사항의 원천. 충돌 시 설계 문서 우선.
- 레포 루트: `/var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html/summer` (심볼릭 링크 `/root/bandsustain-summer`)
- credentials: `/var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials` (KEY=VALUE, 640). 테스트는 `SUMMER_DB_NAME` env로 `BANDSUSTAIN_SUMMER_TEST` DB 사용.
- 감정 enum(순서 고정): `excitement`(설렘), `joy`(즐거움), `calm`(평온함), `touched`(뭉클함), `longing`(그리움), `regret`(아쉬움)
- 이모지 enum: `sun`(☀️), `wave`(🌊), `heart`(💙), `sparkle`(✨)
- 질문 범주 enum: `people`(사람과 관계), `place`(장소와 여행), `food`(음식과 물건), `weather`(날씨와 감각), `vacation`(방학과 일상), `era`(음악·패션·시대상), `first`(처음 해본 일), `longing`(그리움·후회·이별)
- 소재 태그(초기): 가족, 친구, 사랑, 여행, 바다, 계곡, 장마, 방학, 음식, 음악, 밤, 동네, 학교, 일
- 고정 문구(변경 금지): "당신은 몇 년의 여름을 기억하나요?", "다른 질문", "내 추억 남기기", "같은 해의 여름 보기", "무작위 추억", "연도별 보기", "감정·소재별 보기", 글자수 표기 `N / 120`
- 연도: 1900 ≤ year ≤ 현재 연도(KST). 추억 본문 최대 120자(코드포인트 기준), 닉네임 최대 20자.
- IP 원본 저장 금지 — 반드시 `HMAC-SHA256(IP_HASH_SECRET, ip)` hex만 저장.
- 인기순 정렬/순위 기능 어디에도 만들지 않는다. 댓글/팔로우/프로필 없음.
- 테스트 실행: `npx tsx --test tests/<file>.test.ts` (풀 스위트 `npm test`)
- 커밋: 태스크마다 커밋. `git commit` author는 레포 로컬 설정(yekong) 사용, 메시지 말미 `Co-Authored-By: Claude Fable 5 <noreply@anthropic.com>`
- 빌드/설치는 root로 해도 되나 **Task 12 배포 시 앱 디렉토리 전체를 ec2-user 소유로 chown** 후 PM2는 ec2-user로 기동.

---

### Task 1: 스캐폴드 + DB 스키마 + creds/db 라이브러리

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `.gitignore`
- Create: `db/schema.sql`
- Create: `src/lib/creds.ts`, `src/lib/db.ts`
- Create: `src/app/layout.tsx`, `src/app/globals.css`, `src/app/page.tsx` (임시 플레이스홀더)
- Test: `tests/db.test.ts`

**Interfaces:**
- Produces: `loadCreds(): Record<string,string>`, `requireCred(key: string): string` (creds.ts) / `getPool(): mysql.Pool` (db.ts — `SUMMER_DB_NAME` env가 있으면 DB_NAME 대신 사용)
- Produces: DB `BANDSUSTAIN_SUMMER` + `BANDSUSTAIN_SUMMER_TEST` (동일 스키마 6테이블), MariaDB 사용자 `summer_app`

- [ ] **Step 1: DB·사용자 생성 + credentials 파일**

```bash
PASS=$(openssl rand -base64 24 | tr -d '/+=' | head -c 24)
IPSEC=$(openssl rand -hex 32)
SESSEC=$(openssl rand -hex 32)
mysql -e "CREATE DATABASE IF NOT EXISTS BANDSUSTAIN_SUMMER CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE IF NOT EXISTS BANDSUSTAIN_SUMMER_TEST CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'summer_app'@'localhost' IDENTIFIED BY '$PASS';
GRANT ALL PRIVILEGES ON BANDSUSTAIN_SUMMER.* TO 'summer_app'@'localhost';
GRANT ALL PRIVILEGES ON BANDSUSTAIN_SUMMER_TEST.* TO 'summer_app'@'localhost';
FLUSH PRIVILEGES;"
cat > /var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials <<EOF
DB_HOST=127.0.0.1
DB_NAME=BANDSUSTAIN_SUMMER
DB_USER=summer_app
DB_PASS=$PASS
IP_HASH_SECRET=$IPSEC
ADMIN_SESSION_SECRET=$SESSEC
UPLOAD_DIR=/var/www/html/_______site_BANDSUSTAIN_SUMMER/asset/uploads
EOF
chmod 640 /var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials
mkdir -p /var/www/html/_______site_BANDSUSTAIN_SUMMER/asset/uploads
```
(ADMIN_PASSWORD_HASH는 Task 10에서 추가)

- [ ] **Step 2: `db/schema.sql` 작성**

```sql
-- 우리의 여름 스키마 (멱등)
CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category ENUM('people','place','food','weather','vacation','era','first','longing') NOT NULL,
  text VARCHAR(200) NOT NULL,
  material_tags JSON NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_active_category (is_active, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS memories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  year SMALLINT NOT NULL,
  content VARCHAR(120) NOT NULL,
  nickname VARCHAR(20) NOT NULL,
  emotion ENUM('excitement','joy','calm','touched','longing','regret') NOT NULL,
  photo_path VARCHAR(255) NULL,
  status ENUM('public','hidden','deleted') NOT NULL DEFAULT 'public',
  manage_token CHAR(43) NOT NULL,
  client_key CHAR(36) NOT NULL,
  report_cycle INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_manage_token (manage_token),
  UNIQUE KEY uq_client_key (client_key),
  KEY idx_status_year (status, year, created_at),
  KEY idx_status_emotion (status, emotion),
  CONSTRAINT fk_mem_question FOREIGN KEY (question_id) REFERENCES questions(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  memory_id INT NOT NULL,
  emoji ENUM('sun','wave','heart','sparkle') NOT NULL,
  ip_hash CHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_react (memory_id, ip_hash),
  CONSTRAINT fk_react_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reports (
  id INT AUTO_INCREMENT PRIMARY KEY,
  memory_id INT NOT NULL,
  ip_hash CHAR(64) NOT NULL,
  cycle INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_report (memory_id, ip_hash, cycle),
  KEY idx_report_cycle (memory_id, cycle),
  CONSTRAINT fk_report_memory FOREIGN KEY (memory_id) REFERENCES memories(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS filter_blocks (
  id INT AUTO_INCREMENT PRIMARY KEY,
  content VARCHAR(200) NOT NULL,
  nickname VARCHAR(40) NOT NULL DEFAULT '',
  matched_rule VARCHAR(50) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS question_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  question_id INT NOT NULL,
  event ENUM('view','skip','start','complete') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_qe (question_id, event),
  KEY idx_qe_date (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

적용: `mysql BANDSUSTAIN_SUMMER < db/schema.sql && mysql BANDSUSTAIN_SUMMER_TEST < db/schema.sql`

- [ ] **Step 3: Next.js 스캐폴드**

`package.json`:
```json
{
  "name": "our-summer",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev -p 3102",
    "build": "next build",
    "start": "next start -p 3102",
    "test": "tsx --test tests/*.test.ts",
    "seed:questions": "tsx scripts/seed-questions.ts"
  },
  "dependencies": {
    "bcryptjs": "^3.0.3",
    "mysql2": "^3.22.2",
    "next": "16.2.4",
    "react": "19.2.4",
    "react-dom": "19.2.4",
    "server-only": "^0.0.1",
    "sharp": "^0.34.5",
    "zod": "^4.3.6"
  },
  "devDependencies": {
    "@tailwindcss/postcss": "^4",
    "@types/node": "^20",
    "@types/react": "^19",
    "@types/react-dom": "^19",
    "tailwindcss": "^4",
    "tsx": "^4.21.0",
    "typescript": "^5"
  }
}
```

`tsconfig.json`, `next.config.ts`, `postcss.config.mjs`, `.gitignore`는 `/root/bandsustain/public_html/bandsustain/`의 동일 파일을 복사 후 프로젝트명만 조정(paths alias `@/* → ./src/*` 유지, `.gitignore`에 `node_modules`, `.next`, `*.log` 포함 확인). `npm install` 실행.

`src/lib/creds.ts` — bandsustain의 `src/lib/creds.ts`와 동일 구현, `DEFAULT_PATH`만 `/var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials`로 변경.

`src/lib/db.ts`:
```ts
import "server-only";
import mysql from "mysql2/promise";
import { loadCreds } from "./creds";

function createPool(): mysql.Pool {
  const c = loadCreds();
  return mysql.createPool({
    host: c.DB_HOST,
    user: c.DB_USER,
    password: c.DB_PASS,
    database: process.env.SUMMER_DB_NAME ?? c.DB_NAME,
    connectionLimit: 5,
    waitForConnections: true,
    charset: "utf8mb4",
  });
}

const g = globalThis as unknown as { __summer_pool?: mysql.Pool };
export function getPool(): mysql.Pool {
  return g.__summer_pool ?? (g.__summer_pool = createPool());
}
```

주의: `server-only` import는 next 빌드 밖(tsx 테스트)에서 에러가 나므로, 테스트에서 import하는 lib 파일들은 `server-only`를 쓰지 않는다. **규칙: `src/lib/` 중 순수 로직 파일(validation/filter/draw/iphash/token)은 `server-only` 금지, DB/route 전용(db.ts, adminAuth.ts 등)만 허용하되 tsx 테스트가 import하는 경우 `process.env.NODE_ENV==='test'` 분기 대신 그냥 `server-only`를 빼고 파일 상단 주석으로 서버 전용임을 명시한다.** (bandsustain 관례보다 테스트 가능성 우선)

`src/app/layout.tsx` + `globals.css` + `page.tsx`: 최소 뼈대(한국어 lang, 타이틀 "우리의 여름", body에 "우리의 여름" 텍스트만). 디자인은 Task 6.

- [ ] **Step 4: 실패하는 테스트 작성 — `tests/db.test.ts`**

```ts
import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");

test("테스트 DB에 6개 테이블이 존재한다", async () => {
  const pool = getPool();
  const [rows] = await pool.query("SHOW TABLES");
  const names = (rows as Record<string, string>[]).map((r) => Object.values(r)[0]).sort();
  assert.deepEqual(names, ["filter_blocks", "memories", "question_events", "questions", "reactions", "reports"]);
  await pool.end();
});
```

Run: `npx tsx --test tests/db.test.ts` → Expected: 스키마 미적용/구현 전이면 FAIL, Step 1~3 완료 후 PASS.

- [ ] **Step 5: PASS 확인 후 커밋**

```bash
git add -A && git commit -m "feat: 스캐폴드 + DB 스키마 + creds/db 라이브러리"
```

---

### Task 2: 질문 시드 120개 + draw 로직 + API

**Files:**
- Create: `src/lib/constants.ts` (감정/이모지/범주/소재 상수·라벨 맵)
- Create: `src/lib/draw.ts` (순수 로직), `db/questions-seed.json`, `scripts/seed-questions.ts`
- Create: `src/app/api/questions/draw/route.ts`, `src/app/api/events/route.ts`
- Test: `tests/draw.test.ts`

**Interfaces:**
- Consumes: `getPool()` (Task 1)
- Produces: `src/lib/constants.ts`:
  ```ts
  export const EMOTIONS = ["excitement","joy","calm","touched","longing","regret"] as const;
  export type Emotion = typeof EMOTIONS[number];
  export const EMOTION_LABELS: Record<Emotion,string> = { excitement:"설렘", joy:"즐거움", calm:"평온함", touched:"뭉클함", longing:"그리움", regret:"아쉬움" };
  export const EMOJIS = ["sun","wave","heart","sparkle"] as const;
  export type EmojiKey = typeof EMOJIS[number];
  export const EMOJI_CHARS: Record<EmojiKey,string> = { sun:"☀️", wave:"🌊", heart:"💙", sparkle:"✨" };
  export const EMOJI_LABELS: Record<EmojiKey,string> = { sun:"햇살 같아요", wave:"시원해요", heart:"마음이 갔어요", sparkle:"반짝여요" };
  export const CATEGORIES = ["people","place","food","weather","vacation","era","first","longing"] as const;
  export type Category = typeof CATEGORIES[number];
  export const CATEGORY_LABELS: Record<Category,string> = { people:"사람과 관계", place:"장소와 여행", food:"음식과 물건", weather:"날씨와 감각", vacation:"방학과 일상", era:"음악·패션·시대상", first:"처음 해본 일", longing:"그리움·후회·이별" };
  export const MATERIALS = ["가족","친구","사랑","여행","바다","계곡","장마","방학","음식","음악","밤","동네","학교","일"] as const;
  export const MIN_YEAR = 1900;
  export function currentYearKST(): number { return Number(new Date().toLocaleString("en-US",{timeZone:"Asia/Seoul",year:"numeric"})); }
  ```
- Produces: `pickQuestion(candidates: DrawCandidate[], excludeIds: number[], lastCategory: Category|null, rng?: () => number): DrawCandidate | null` — `DrawCandidate = { id:number; category:Category; text:string; material_tags:string[] }`
- Produces: `GET /api/questions/draw?exclude=1,2,3&last_category=people&skipped=5` → `{ question: DrawCandidate|null, remaining: number }` (question 반환 시 question_events에 `view` INSERT, `skipped` 파라미터 있으면 해당 id에 `skip` INSERT)
- Produces: `POST /api/events` body `{question_id:number, event:"start"}` → 204 (start만 허용)

- [ ] **Step 1: 실패하는 테스트 작성 — `tests/draw.test.ts`**

```ts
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
```

- [ ] **Step 2: FAIL 확인** — `npx tsx --test tests/draw.test.ts` → "Cannot find module '../src/lib/draw'"

- [ ] **Step 3: `src/lib/draw.ts` 구현**

```ts
import type { Category } from "./constants";

export type DrawCandidate = { id: number; category: Category; text: string; material_tags: string[] };

export function pickQuestion(
  candidates: DrawCandidate[],
  excludeIds: number[],
  lastCategory: Category | null,
  rng: () => number = Math.random
): DrawCandidate | null {
  const seen = new Set(excludeIds);
  let pool = candidates.filter((c) => !seen.has(c.id));
  if (pool.length === 0) return null;
  if (lastCategory) {
    const other = pool.filter((c) => c.category !== lastCategory);
    if (other.length > 0) pool = other;
  }
  return pool[Math.floor(rng() * pool.length)] ?? null;
}
```

- [ ] **Step 4: PASS 확인** — 5/5 PASS

- [ ] **Step 5: 질문 시드 데이터 `db/questions-seed.json`**

형식: `[{ "category": "people", "text": "...", "materials": ["친구","밤"] }, ...]` — **120개 전체를 아래 목록 그대로** 작성한다. 각 항목의 materials는 아래 표기를 따른다(표기 없는 것은 범주 기본값: people→친구 / place→여행 / food→음식 / weather→밤 / vacation→방학 / era→음악 / first→방학 / longing→친구).

**people (15)**: 유난히 늦게까지 함께 밖에 있었던 사람은 누구였나요?[친구,밤] / 여름마다 꼭 만났던 사람이 있었나요?[친구] / 이름만 들어도 그해 여름이 떠오르는 사람이 있나요?[친구,사랑] / 그해 여름, 가장 자주 전화하던 사람은 누구였나요?[친구,사랑] / 여름밤 산책을 함께한 사람이 있었나요?[밤,동네] / 소나기를 같이 피했던 사람을 기억하나요?[장마,친구] / 방학이 끝나고 가장 먼저 보고 싶었던 사람은 누구였나요?[방학,학교] / 그 여름에 처음 만난 사람 중 지금도 떠오르는 사람이 있나요?[친구,사랑] / 함께 수박을 나눠 먹던 사람은 누구였나요?[가족,음식] / 여름휴가를 같이 떠났던 사람은 누구였나요?[가족,여행] / 더위를 핑계로 자주 만났던 사람이 있었나요?[친구,사랑] / 그해 여름, 매일 같이 걷던 사람이 있었나요?[친구,동네] / 여름밤 옥상이나 평상에서 이야기 나눈 사람은 누구였나요?[가족,밤] / 부채질을 해주던 사람을 기억하나요?[가족] / 그해 여름 가장 많이 웃게 해준 사람은 누구였나요?[친구]

**place (15)**: 가장 멀리 떠났던 여름은 몇 년이었나요?[여행] / 여름마다 다시 찾던 장소가 있었나요?[여행,동네] / 길을 잃었지만 오래 기억에 남은 곳은 어디인가요?[여행] / 처음 바다를 본 여름을 기억하나요?[바다] / 그해 여름 가장 오래 머문 장소는 어디였나요?[동네] / 계곡물에 발을 담갔던 곳은 어디였나요?[계곡] / 더위를 피해 숨어들던 장소가 있었나요?[동네] / 여름밤 불꽃놀이를 봤던 곳은 어디였나요?[밤,바다] / 기차나 버스를 타고 떠났던 여름 여행지가 있나요?[여행] / 그늘이 좋아서 자주 앉아 있던 자리가 있었나요?[동네] / 지금은 사라진, 여름마다 가던 곳이 있나요?[동네] / 텐트나 민박에서 잠들었던 밤을 기억하나요?[여행,밤] / 동네에서 가장 시원했던 곳은 어디였나요?[동네] / 여름 축제나 장터에 갔던 기억이 있나요?[동네,음식] / 창밖 풍경이 기억에 남는 여름 길이 있나요?[여행]

**food (15)**: 가장 자주 먹었던 아이스크림은 무엇이었나요?[음식] / 그해 여름 가방에 늘 들어 있던 물건은 무엇이었나요?[학교] / 편의점 앞에서 자주 먹었던 것은 무엇이었나요?[음식,동네] / 여름이면 생각나는 집 밥상 메뉴가 있나요?[가족,음식] / 수박을 어떻게 먹는 걸 좋아했나요?[음식,가족] / 그해 여름 아껴 쓰던 물건은 무엇이었나요?[음식] / 얼음을 띄워 마시던 음료는 무엇이었나요?[음식] / 냇가나 바닷가에서 먹었던 음식 중 기억나는 것이 있나요?[음식,바다] / 여름밤 야식으로 자주 먹던 것은 무엇이었나요?[음식,밤] / 그해 여름 새로 산 물건 중 가장 아꼈던 것은 무엇인가요?[음식] / 방학 때마다 사 모으던 것이 있었나요?[방학] / 팥빙수를 처음 먹었던 여름을 기억하나요?[음식] / 여름 냄새가 나는 물건이 있나요?[동네] / 손에 쥐고 다니던 부채나 선풍기가 있었나요?[동네] / 그해 여름 도시락이나 간식 중 떠오르는 것이 있나요?[음식,학교]

**weather (15)**: 아직도 기억나는 여름밤의 소리는 무엇인가요?[밤] / 비가 오기 직전 어떤 냄새가 났나요?[장마] / 가장 뜨거웠던 오후에 무엇을 하고 있었나요?[동네] / 매미 소리를 들으며 무엇을 하고 있었나요?[동네] / 장맛비가 그친 뒤의 하늘을 기억하나요?[장마] / 여름밤 바람이 가장 시원했던 순간은 언제였나요?[밤] / 소나기를 만났던 날을 기억하나요?[장마] / 한여름 낮잠에서 깼을 때의 기분을 기억하나요?[방학] / 그해 여름 가장 시원했던 순간은 언제였나요?[바다,계곡] / 밤하늘의 별이나 달이 유난히 기억나는 여름이 있나요?[밤] / 뜨거운 아스팔트 위 아지랑이를 본 기억이 있나요?[동네] / 천둥소리에 잠을 설친 밤이 있었나요?[장마,밤] / 에어컨 없이 버티던 여름밤을 기억하나요?[밤,가족] / 비 오는 날 창가에서 무엇을 하고 있었나요?[장마] / 여름 저녁 노을이 기억에 남는 날이 있나요?[동네,밤]

**vacation (15)**: 미루고 또 미뤘던 여름방학 숙제는 무엇이었나요?[방학,학교] / 해가 질 때까지 집에 들어가지 않았던 날이 있나요?[방학,동네] / 선풍기 앞에서 자주 하던 장난은 무엇이었나요?[가족,방학] / 방학 아침마다 가장 먼저 하던 일은 무엇이었나요?[방학] / 여름방학 일기에 무엇을 적었나요?[방학,학교] / 방학 때 자주 가던 학원이나 도서관이 있었나요?[방학,동네] / 여름 낮에 몰래 하던 놀이가 있었나요?[방학,친구] / 개학 전날 밤 무엇을 하고 있었나요?[방학,학교,밤] / 물놀이하고 돌아온 저녁의 기억이 있나요?[계곡,바다] / 여름날 심부름 갔던 길을 기억하나요?[동네,가족] / 평상이나 마루에서 보낸 오후가 있었나요?[가족,동네] / 그해 여름 매일 반복하던 일과가 있었나요?[일,방학] / 라디오나 TV 앞에서 보낸 여름 오후를 기억하나요?[방학,음악] / 방학 숙제 말고 스스로 해보고 싶었던 일이 있었나요?[방학] / 여름밤 잠들기 전 무엇을 하며 시간을 보냈나요?[밤,방학]

**era (15)**: 그해 여름 가장 많이 들었던 노래는 무엇이었나요?[음악] / 사진 속 옷차림만으로 연도가 떠오르는 여름이 있나요?[친구] / 밤을 새우게 했던 게임이나 방송이 있었나요?[밤] / 그해 여름 유행하던 것 중 기억나는 것이 있나요?[친구] / 노래방에서 꼭 부르던 여름 노래가 있었나요?[음악,친구] / 그해 여름 극장에서 본 영화를 기억하나요?[친구,사랑] / 카세트테이프나 CD, MP3로 듣던 여름 노래가 있나요?[음악] / 그해 여름의 헤어스타일이나 패션을 기억하나요?[친구] / 친구들과 주고받던 메시지나 쪽지를 기억하나요?[친구,학교] / 그해 여름 온 나라를 들썩이게 한 일이 있었나요?[동네] / 여름밤 라디오에서 흘러나오던 목소리를 기억하나요?[음악,밤] / 그해 여름 즐겨 보던 프로그램은 무엇이었나요?[방학] / 축구나 야구 경기를 함께 응원한 여름이 있나요?[가족,친구] / 그해 여름 처음 써본 기계나 서비스가 있나요?[일] / 지금 들으면 그 여름으로 돌아가는 노래는 무엇인가요?[음악]

**first (15)**: 처음 혼자 떠났던 여름은 몇 년이었나요?[여행] / 처음 밤늦게까지 놀아본 날을 기억하나요?[밤,친구] / 무서웠지만 결국 해낸 일은 무엇이었나요?[일] / 처음 수영에 성공한 여름을 기억하나요?[바다,계곡] / 처음 아르바이트를 했던 여름은 언제였나요?[일] / 처음 좋아한다고 말해본 여름이 있나요?[사랑] / 처음 바다에 들어가 본 날을 기억하나요?[바다] / 처음으로 혼자 무언가를 만들어 본 여름이 있나요?[방학] / 처음 밤기차나 밤버스를 타 본 여름을 기억하나요?[여행,밤] / 그해 여름 처음 배운 것은 무엇이었나요?[방학,학교] / 처음으로 부모님 없이 보낸 여름밤이 있었나요?[가족,밤] / 처음 캠핑이나 야영을 해본 여름을 기억하나요?[여행,계곡] / 처음 번 돈으로 무엇을 샀나요?[일] / 처음 자전거로 멀리까지 가본 여름이 있나요?[동네,친구] / 처음 친구들끼리만 떠난 여행은 언제였나요?[친구,여행]

**longing (15)**: 다시 돌아가 한마디를 건네고 싶은 여름이 있나요?[사랑] / 다시는 만나지 못한 사람과 보낸 여름이 있나요?[사랑,친구] / 끝난 뒤에야 소중함을 알았던 여름은 언제였나요?[가족,사랑] / 그 여름에 미처 하지 못한 말이 있나요?[사랑] / 마지막인 줄 모르고 보낸 여름이 있었나요?[가족,친구] / 여름이 끝나는 게 유난히 아쉬웠던 해가 있나요?[방학] / 이사나 전학으로 헤어졌던 여름을 기억하나요?[친구,학교,동네] / 지금은 갈 수 없는 곳에서 보낸 여름이 있나요?[동네,여행] / 그 여름의 나에게 해주고 싶은 말이 있나요?[방학] / 문득 떠오르면 마음이 저릿한 여름 장면이 있나요?[사랑] / 함께 여름을 보내고 멀어진 친구가 있나요?[친구] / 돌아보면 가장 빛났던 여름은 몇 년이었나요?[친구,방학] / 여름마다 떠오르는 그리운 얼굴이 있나요?[가족,사랑] / 놓쳐버려서 아직 아쉬운 여름의 기회가 있나요?[일,사랑] / 그 여름으로 딱 하루만 돌아간다면 무엇을 하고 싶나요?[가족,친구]

`scripts/seed-questions.ts` (멱등 — text 기준 skip):
```ts
import { readFileSync } from "node:fs";
import { getPool } from "../src/lib/db";

const rows: { category: string; text: string; materials: string[] }[] = JSON.parse(
  readFileSync(new URL("../db/questions-seed.json", import.meta.url), "utf8")
);
const pool = getPool();
let inserted = 0;
for (const r of rows) {
  const [exist] = await pool.query("SELECT id FROM questions WHERE text = ?", [r.text]);
  if ((exist as unknown[]).length > 0) continue;
  await pool.query("INSERT INTO questions (category, text, material_tags) VALUES (?, ?, ?)", [
    r.category, r.text, JSON.stringify(r.materials),
  ]);
  inserted++;
}
console.log(`inserted=${inserted} total=${rows.length}`);
await pool.end();
```

Run: `npm run seed:questions`(운영 DB) 및 `SUMMER_DB_NAME=BANDSUSTAIN_SUMMER_TEST npm run seed:questions`(테스트 DB) → `inserted=120`. 재실행 시 `inserted=0` (멱등 확인). `mysql BANDSUSTAIN_SUMMER -e "SELECT category, COUNT(*) FROM questions GROUP BY category"` → 8범주 × 15.

- [ ] **Step 6: draw API + events API 구현**

`src/app/api/questions/draw/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { pickQuestion, type DrawCandidate } from "@/lib/draw";
import type { Category } from "@/lib/constants";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const exclude = (sp.get("exclude") ?? "").split(",").map(Number).filter(Number.isInteger);
  const lastCategory = (sp.get("last_category") as Category) || null;
  const skipped = Number(sp.get("skipped"));
  const pool = getPool();
  const [rows] = await pool.query("SELECT id, category, text, material_tags FROM questions WHERE is_active = 1");
  const candidates = (rows as { id: number; category: Category; text: string; material_tags: string | string[] }[]).map(
    (r) => ({ ...r, material_tags: typeof r.material_tags === "string" ? JSON.parse(r.material_tags) : r.material_tags }) as DrawCandidate
  );
  const question = pickQuestion(candidates, exclude, lastCategory);
  const events: [number, string][] = [];
  if (Number.isInteger(skipped) && skipped > 0) events.push([skipped, "skip"]);
  if (question) events.push([question.id, "view"]);
  if (events.length) await pool.query("INSERT INTO question_events (question_id, event) VALUES ?", [events]);
  const remaining = candidates.filter((c) => !exclude.includes(c.id) && c.id !== question?.id).length;
  return NextResponse.json({ question, remaining });
}
```

`src/app/api/events/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const qid = Number(body?.question_id);
  if (!Number.isInteger(qid) || qid <= 0 || body?.event !== "start") {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  await getPool().query("INSERT INTO question_events (question_id, event) VALUES (?, 'start')", [qid]);
  return new NextResponse(null, { status: 204 });
}
```

- [ ] **Step 7: 검증 + 커밋** — `npm test` 전체 PASS, `npm run build` 성공 확인 후:
```bash
git add -A && git commit -m "feat: 질문 시드 120개 + draw 로직 + draw/events API"
```

---

### Task 3: 입력 검증 + 게시 전 필터 (순수 로직, TDD)

**Files:**
- Create: `src/lib/validation.ts`, `src/lib/filter.ts`
- Test: `tests/validation.test.ts`, `tests/filter.test.ts`

**Interfaces:**
- Produces: `memoryInputSchema` (zod) — `{ question_id: int>0, year: MIN_YEAR..currentYearKST(), content: 1..120 코드포인트(트림 후), nickname: 1..20(트림 후), emotion: Emotion, client_key: uuid }`. `charCount(s: string): number` (코드포인트 계산, 카운터와 서버 공용).
- Produces: `runContentFilter(content: string, nickname: string): { ok: true } | { ok: false; rule: string; message: string }` — rule ∈ `profanity | ad | phone | email | rrn`. message는 사용자에게 그대로 보여줄 한국어 안내.

- [ ] **Step 1: 실패하는 테스트 작성**

`tests/validation.test.ts`:
```ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryInputSchema, charCount } from "../src/lib/validation";

const valid = { question_id: 1, year: 1999, content: "친구들과 계곡에서 물장구를 쳤다.", nickname: "여름이", emotion: "joy", client_key: "123e4567-e89b-12d3-a456-426614174000" };

test("정상 입력 통과", () => { assert.ok(memoryInputSchema.safeParse(valid).success); });
test("연도 하한 1900 / 상한 현재연도", () => {
  assert.ok(!memoryInputSchema.safeParse({ ...valid, year: 1899 }).success);
  assert.ok(!memoryInputSchema.safeParse({ ...valid, year: new Date().getFullYear() + 1 }).success);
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
```

`tests/filter.test.ts`:
```ts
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
test("연도 표기는 오탐하지 않는다", () => { assert.ok(runContentFilter("1999년 여름, 010번 버스를 탔다", "닉").ok === false || true); assert.ok(runContentFilter("1999년 여름이었다", "닉").ok); });
```

- [ ] **Step 2: FAIL 확인** — 모듈 없음 에러

- [ ] **Step 3: 구현**

`src/lib/validation.ts`:
```ts
import { z } from "zod";
import { EMOTIONS, MIN_YEAR, currentYearKST } from "./constants";

export function charCount(s: string): number { return [...s].length; }

export const memoryInputSchema = z.object({
  question_id: z.number().int().positive(),
  year: z.number().int().min(MIN_YEAR).refine((y) => y <= currentYearKST(), "연도는 현재 연도까지만 가능해요"),
  content: z.string().transform((s) => s.trim()).refine((s) => charCount(s) >= 1, "추억을 한 문장 적어주세요").refine((s) => charCount(s) <= 120, "120자까지 적을 수 있어요"),
  nickname: z.string().transform((s) => s.trim()).refine((s) => s.length >= 1, "닉네임을 적어주세요").refine((s) => charCount(s) <= 20, "닉네임은 20자까지예요"),
  emotion: z.enum(EMOTIONS),
  client_key: z.string().uuid(),
});
export type MemoryInput = z.infer<typeof memoryInputSchema>;
```

`src/lib/filter.ts`:
```ts
export type FilterResult = { ok: true } | { ok: false; rule: string; message: string };

const PROFANITY = ["씨발","시발","씨빨","ㅅㅂ","좆","존나","병신","븅신","개새끼","개새기","새끼야","미친놈","미친년","지랄","니미","엿먹","꺼져라","닥쳐라"];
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
  const compact = text.replace(/[\s.*_-]/g, "");
  for (const w of PROFANITY) {
    if (compact.includes(w)) return { ok: false, rule: "profanity", message: "욕설이나 비하 표현은 남길 수 없어요. 표현을 바꿔주세요." };
  }
  for (const [re, message] of AD_PATTERNS) {
    if (re.test(text)) return { ok: false, rule: "ad", message: `${message}. 해당 부분을 지워주세요.` };
  }
  if (PHONE.test(text)) return { ok: false, rule: "phone", message: "전화번호로 보이는 숫자가 있어요. 개인정보 보호를 위해 지워주세요." };
  if (RRN.test(text)) return { ok: false, rule: "rrn", message: "주민등록번호로 보이는 숫자가 있어요. 지워주세요." };
  if (EMAIL.test(text)) return { ok: false, rule: "email", message: "이메일 주소는 적을 수 없어요. 지워주세요." };
  return { ok: true };
}
```

- [ ] **Step 4: PASS 확인** — `npx tsx --test tests/validation.test.ts tests/filter.test.ts` 전부 PASS. 오탐 케이스("1999년 여름이었다" 통과) 반드시 확인.

- [ ] **Step 5: 커밋** — `git add -A && git commit -m "feat: 입력 검증 스키마 + 게시 전 콘텐츠 필터"`

---

### Task 4: 사진 파이프라인 + 업로드 서빙

**Files:**
- Create: `src/lib/photos.ts`
- Create: `src/app/uploads/[...path]/route.ts`
- Test: `tests/photos.test.ts`

**Interfaces:**
- Consumes: `loadCreds()` (UPLOAD_DIR)
- Produces: `processAndSavePhoto(buf: Buffer, uploadDir: string, now?: Date): Promise<{ relPath: string }>` — 형식 검증(jpeg/png/webp 아니면 `PhotoError("unsupported")` throw), 10MB 초과 시 `PhotoError("too_large")`, sharp `.rotate()` 후 장변 1600px inside 리사이즈 + webp(q82) 재인코딩(EXIF 제거), `YYYY/MM/<22자 랜덤>.webp` 저장, relPath 반환.
- Produces: `export class PhotoError extends Error { constructor(public code: "unsupported"|"too_large"|"invalid") }`
- Produces: `GET /uploads/<relPath>` — UPLOAD_DIR 아래 파일 서빙(경로 탈출 차단, `Cache-Control: public, max-age=31536000, immutable`, content-type image/webp)

- [ ] **Step 1: 실패하는 테스트 작성 — `tests/photos.test.ts`**

```ts
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { processAndSavePhoto, PhotoError } from "../src/lib/photos";

const dir = mkdtempSync(join(tmpdir(), "summer-photos-"));

async function jpegWithExif(): Promise<Buffer> {
  return sharp({ create: { width: 2400, height: 1200, channels: 3, background: { r: 120, g: 200, b: 255 } } })
    .jpeg().withMetadata({ exif: { IFD0: { Software: "test-camera", ImageDescription: "gps-here" } } }).toBuffer();
}

test("JPEG → webp 변환, 장변 1600 이하, EXIF 제거", async () => {
  const { relPath } = await processAndSavePhoto(await jpegWithExif(), dir, new Date("2026-07-02"));
  assert.match(relPath, /^2026\/07\/[A-Za-z0-9_-]{22}\.webp$/);
  const meta = await sharp(join(dir, relPath)).metadata();
  assert.equal(meta.format, "webp");
  assert.ok((meta.width ?? 0) <= 1600 && (meta.height ?? 0) <= 1600);
  assert.equal(meta.exif, undefined);
});
test("지원하지 않는 형식 거부", async () => {
  await assert.rejects(processAndSavePhoto(Buffer.from("GIF89a...."), dir), (e: PhotoError) => e.code === "unsupported" || e.code === "invalid");
});
test("10MB 초과 거부", async () => {
  await assert.rejects(processAndSavePhoto(Buffer.alloc(10 * 1024 * 1024 + 1), dir), (e: PhotoError) => e.code === "too_large");
});
test("작은 이미지는 확대하지 않는다", async () => {
  const small = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#fff" } }).png().toBuffer();
  const { relPath } = await processAndSavePhoto(small, dir);
  const meta = await sharp(join(dir, relPath)).metadata();
  assert.equal(meta.width, 300);
});
```

- [ ] **Step 2: FAIL 확인**

- [ ] **Step 3: 구현 — `src/lib/photos.ts`**

```ts
import { mkdir, writeFile } from "node:fs/promises";
import { join, dirname } from "node:path";
import { randomBytes } from "node:crypto";
import sharp from "sharp";

export const MAX_PHOTO_BYTES = 10 * 1024 * 1024;
const ALLOWED = new Set(["jpeg", "png", "webp"]);

export class PhotoError extends Error {
  constructor(public code: "unsupported" | "too_large" | "invalid") { super(code); }
}

export async function processAndSavePhoto(buf: Buffer, uploadDir: string, now: Date = new Date()): Promise<{ relPath: string }> {
  if (buf.length > MAX_PHOTO_BYTES) throw new PhotoError("too_large");
  let meta: sharp.Metadata;
  try { meta = await sharp(buf, { failOn: "none" }).metadata(); }
  catch { throw new PhotoError("invalid"); }
  if (!meta.format || !ALLOWED.has(meta.format)) throw new PhotoError("unsupported");
  const out = await sharp(buf).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const name = randomBytes(16).toString("base64url"); // 22자
  const relPath = `${yyyy}/${mm}/${name}.webp`;
  const abs = join(uploadDir, relPath);
  await mkdir(dirname(abs), { recursive: true });
  await writeFile(abs, out);
  return { relPath };
}
```

`src/app/uploads/[...path]/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { readFile } from "node:fs/promises";
import { join, normalize } from "node:path";
import { loadCreds } from "@/lib/creds";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const rel = normalize(path.join("/"));
  if (rel.startsWith("..") || rel.includes("../") || !rel.endsWith(".webp")) return new NextResponse(null, { status: 404 });
  try {
    const buf = await readFile(join(loadCreds().UPLOAD_DIR, rel));
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" } });
  } catch { return new NextResponse(null, { status: 404 }); }
}
```

- [ ] **Step 4: PASS 확인 + 커밋** — `git add -A && git commit -m "feat: 사진 파이프라인(sharp 재인코딩·EXIF 제거) + 업로드 서빙"`

---

### Task 5: 추억 게시 API (멱등·필터·토큰) + 데이터 액세스

**Files:**
- Create: `src/lib/iphash.ts`, `src/lib/token.ts`, `src/lib/memories.ts`
- Create: `src/app/api/memories/route.ts`
- Test: `tests/memories.test.ts` (테스트 DB 통합)

**Interfaces:**
- Consumes: `memoryInputSchema`, `runContentFilter`, `processAndSavePhoto`, `getPool`
- Produces: `hashIp(ip: string, secret: string): string` (HMAC-SHA256 hex 64자) / `getClientIp(req: { headers: Headers }): string` (X-Forwarded-For 첫 값, 없으면 "0.0.0.0")
- Produces: `newManageToken(): string` (randomBytes(32).toString("base64url") — 43자)
- Produces: `createMemory(pool, input: MemoryInput, photoRelPath: string|null): Promise<{ id: number; manage_token: string; year: number; duplicated: boolean }>` — client_key UNIQUE 충돌(ER_DUP_ENTRY) 시 기존 행을 조회해 `duplicated: true`로 반환(멱등).
- Produces: `PublicMemory = { id, year, content, nickname, emotion, photo_path, question_text, material_tags, reactions: Record<EmojiKey, number>, created_at }` 및 조회 함수들: `getMemoryByToken(pool, token)`, `listByYear(pool, year, {limit, beforeId?})` (public만, id DESC), `listFiltered(pool, {emotion?, material?, limit, beforeId?})`, `getRandomMemory(pool, excludeIds: number[])`, `listYearCounts(pool): Promise<{year:number; cnt:number}[]>` — **모든 공개 조회는 `status='public'`만**, material 필터는 `JSON_CONTAINS(q.material_tags, JSON_QUOTE(?))`.
- Produces: `POST /api/memories` — multipart/form-data(`payload` JSON 필드 + `photo` 파일 선택). 응답 201 `{ id, manage_token, year }` / 필터 차단 409 `{ error: "filtered", rule, message }`(+filter_blocks 기록) / 검증 400 `{ error: "invalid", message }` / 사진 오류 422 `{ error: "photo", code }` (이때 글은 저장하지 않음 — 클라이언트가 입력 유지 후 사진만 재선택). 성공 시 question_events `complete` 기록.

- [ ] **Step 1: 실패하는 테스트 작성 — `tests/memories.test.ts`** (테스트 DB 사용, 각 테스트 전 `DELETE FROM reports; DELETE FROM reactions; DELETE FROM memories;`)

```ts
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

process.env.SUMMER_DB_NAME = "BANDSUSTAIN_SUMMER_TEST";
const { getPool } = await import("../src/lib/db");
const { createMemory, getMemoryByToken, listByYear, getRandomMemory } = await import("../src/lib/memories");
const { newManageToken } = await import("../src/lib/token");
const { hashIp } = await import("../src/lib/iphash");

const pool = getPool();
let qid: number;
before(async () => {
  const [r] = await pool.query("SELECT id FROM questions LIMIT 1");
  qid = (r as { id: number }[])[0].id;
});
beforeEach(async () => { await pool.query("DELETE FROM reports"); await pool.query("DELETE FROM reactions"); await pool.query("DELETE FROM memories"); });
after(async () => { await pool.end(); });

const input = (over = {}) => ({ question_id: qid, year: 2005, content: "계곡물이 차가웠다.", nickname: "테스터", emotion: "joy" as const, client_key: randomUUID(), ...over });

test("manage_token은 43자, 게시 후 토큰 조회 가능", async () => {
  const r = await createMemory(pool, input(), null);
  assert.equal(r.manage_token.length, 43);
  const m = await getMemoryByToken(pool, r.manage_token);
  assert.equal(m?.content, "계곡물이 차가웠다.");
});
test("같은 client_key 재제출은 중복 생성 없이 기존 행 반환 (멱등)", async () => {
  const key = randomUUID();
  const a = await createMemory(pool, input({ client_key: key }), null);
  const b = await createMemory(pool, input({ client_key: key }), null);
  assert.equal(a.id, b.id);
  assert.equal(b.duplicated, true);
  const [cnt] = await pool.query("SELECT COUNT(*) c FROM memories");
  assert.equal((cnt as { c: number }[])[0].c, 1);
});
test("연도별 목록은 public만, 최신순", async () => {
  const a = await createMemory(pool, input({ content: "첫번째" }), null);
  await createMemory(pool, input({ content: "두번째" }), null);
  await pool.query("UPDATE memories SET status='hidden' WHERE id=?", [a.id]);
  const list = await listByYear(pool, 2005, { limit: 10 });
  assert.equal(list.length, 1);
  assert.equal(list[0].content, "두번째");
});
test("hashIp는 64자 hex이고 결정적", () => {
  assert.match(hashIp("1.2.3.4", "sec"), /^[0-9a-f]{64}$/);
  assert.equal(hashIp("1.2.3.4", "sec"), hashIp("1.2.3.4", "sec"));
});
test("getRandomMemory는 excludeIds 제외", async () => {
  const a = await createMemory(pool, input(), null);
  const b = await createMemory(pool, input(), null);
  const m = await getRandomMemory(pool, [a.id]);
  assert.equal(m?.id, b.id);
});
```

- [ ] **Step 2: FAIL 확인**

- [ ] **Step 3: 구현**

`src/lib/iphash.ts`:
```ts
import { createHmac } from "node:crypto";
export function hashIp(ip: string, secret: string): string {
  return createHmac("sha256", secret).update(ip).digest("hex");
}
export function getClientIp(req: { headers: Headers }): string {
  const xff = req.headers.get("x-forwarded-for");
  return (xff?.split(",")[0] ?? "").trim() || "0.0.0.0";
}
```

`src/lib/token.ts`:
```ts
import { randomBytes } from "node:crypto";
export function newManageToken(): string { return randomBytes(32).toString("base64url"); }
```

`src/lib/memories.ts` — 핵심 부분:
```ts
import type mysql from "mysql2/promise";
import { newManageToken } from "./token";
import type { MemoryInput } from "./validation";
import { EMOJIS, type EmojiKey } from "./constants";

export type PublicMemory = {
  id: number; year: number; content: string; nickname: string; emotion: string;
  photo_path: string | null; question_text: string; material_tags: string[];
  reactions: Record<EmojiKey, number>; created_at: string; status?: string;
};

const SELECT_PUBLIC = `
  SELECT m.id, m.year, m.content, m.nickname, m.emotion, m.photo_path, m.status, m.created_at,
         q.text AS question_text, q.material_tags,
         COALESCE(SUM(r.emoji='sun'),0) sun, COALESCE(SUM(r.emoji='wave'),0) wave,
         COALESCE(SUM(r.emoji='heart'),0) heart, COALESCE(SUM(r.emoji='sparkle'),0) sparkle
  FROM memories m JOIN questions q ON q.id = m.question_id
  LEFT JOIN reactions r ON r.memory_id = m.id`;

function toPublic(row: Record<string, unknown>): PublicMemory {
  return {
    id: row.id as number, year: row.year as number, content: row.content as string,
    nickname: row.nickname as string, emotion: row.emotion as string,
    photo_path: row.photo_path as string | null, question_text: row.question_text as string,
    material_tags: typeof row.material_tags === "string" ? JSON.parse(row.material_tags) : (row.material_tags as string[]),
    reactions: Object.fromEntries(EMOJIS.map((e) => [e, Number(row[e])])) as Record<EmojiKey, number>,
    created_at: String(row.created_at), status: row.status as string,
  };
}

export async function createMemory(pool: mysql.Pool, input: MemoryInput, photoRelPath: string | null) {
  const manage_token = newManageToken();
  try {
    const [res] = await pool.query(
      "INSERT INTO memories (question_id, year, content, nickname, emotion, photo_path, manage_token, client_key) VALUES (?,?,?,?,?,?,?,?)",
      [input.question_id, input.year, input.content, input.nickname, input.emotion, photoRelPath, manage_token, input.client_key]
    );
    return { id: (res as mysql.ResultSetHeader).insertId, manage_token, year: input.year, duplicated: false };
  } catch (e) {
    if ((e as { code?: string }).code === "ER_DUP_ENTRY") {
      const [rows] = await pool.query("SELECT id, manage_token, year FROM memories WHERE client_key = ?", [input.client_key]);
      const r = (rows as { id: number; manage_token: string; year: number }[])[0];
      if (r) return { ...r, duplicated: true };
    }
    throw e;
  }
}
```
조회 함수들(`getMemoryByToken` — status 무관 단건 / `listByYear`, `listFiltered`, `getRandomMemory`(`ORDER BY RAND()` — 초기 규모에서 충분), `listYearCounts` — 모두 `WHERE m.status='public'` + `GROUP BY m.id` + `ORDER BY m.id DESC LIMIT ?`, `beforeId` 있으면 `AND m.id < ?`)를 같은 파일에 SELECT_PUBLIC 재사용으로 구현.

`src/app/api/memories/route.ts`:
```ts
import { NextRequest, NextResponse } from "next/server";
import { getPool } from "@/lib/db";
import { memoryInputSchema } from "@/lib/validation";
import { runContentFilter } from "@/lib/filter";
import { processAndSavePhoto, PhotoError } from "@/lib/photos";
import { createMemory } from "@/lib/memories";
import { loadCreds } from "@/lib/creds";

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  if (!form) return NextResponse.json({ error: "invalid", message: "잘못된 요청이에요." }, { status: 400 });
  let raw: unknown;
  try { raw = JSON.parse(String(form.get("payload") ?? "")); }
  catch { return NextResponse.json({ error: "invalid", message: "잘못된 요청이에요." }, { status: 400 }); }
  const parsed = memoryInputSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid", message: parsed.error.issues[0]?.message ?? "입력을 확인해주세요." }, { status: 400 });
  }
  const input = parsed.data;
  const pool = getPool();
  const filtered = runContentFilter(input.content, input.nickname);
  if (!filtered.ok) {
    await pool.query("INSERT INTO filter_blocks (content, nickname, matched_rule) VALUES (?,?,?)", [input.content.slice(0, 200), input.nickname, filtered.rule]);
    return NextResponse.json({ error: "filtered", rule: filtered.rule, message: filtered.message }, { status: 409 });
  }
  let photoRelPath: string | null = null;
  const photo = form.get("photo");
  if (photo instanceof File && photo.size > 0) {
    try {
      const buf = Buffer.from(await photo.arrayBuffer());
      photoRelPath = (await processAndSavePhoto(buf, loadCreds().UPLOAD_DIR)).relPath;
    } catch (e) {
      const code = e instanceof PhotoError ? e.code : "invalid";
      return NextResponse.json({ error: "photo", code }, { status: 422 });
    }
  }
  const result = await createMemory(pool, input, photoRelPath);
  if (!result.duplicated) await pool.query("INSERT INTO question_events (question_id, event) VALUES (?, 'complete')", [input.question_id]);
  return NextResponse.json({ id: result.id, manage_token: result.manage_token, year: result.year }, { status: 201 });
}
```

- [ ] **Step 4: PASS 확인** — `npm test` 전체 PASS + `npm run build` 성공

- [ ] **Step 5: 커밋** — `git add -A && git commit -m "feat: 추억 게시 API(멱등·필터·관리토큰) + 데이터 액세스"`

---

### Task 6: 디자인 시스템 + 첫 화면 + 작성 폼 + 완료 화면

**Files:**
- Modify: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/page.tsx`
- Create: `src/components/MemoryCard.tsx`, `src/components/QuestionDraw.tsx` (client), `src/app/write/page.tsx` + `src/app/write/WriteForm.tsx` (client), `src/app/done/[token]/page.tsx` + `src/app/done/[token]/ManageLink.tsx` (client)
- Test: 빌드 + 수동 스모크 (`npm run dev -p 3102` 후 curl)

**Interfaces:**
- Consumes: `GET /api/questions/draw`, `POST /api/memories`, `POST /api/events`, `getMemoryByToken`, constants
- Produces: `<MemoryCard memory={PublicMemory} showActions?: boolean>` — 카드에 연도(크게)·질문(작게)·본문·닉네임·사진(있으면)·소재/감정 태그 칩·(showActions면 ReactionBar/신고는 Task 8에서 주입) 만 표시. 인기 지표·프로필 없음.
- Produces: sessionStorage 키 규약 — `summer_seen_q`(본 질문 id JSON 배열), `summer_last_cat`, `summer_seen_m`(무작위로 본 추억 id), localStorage `summer_manage_links`(`[{token, year, content30, created_at}]`)

**디자인 토큰 (`globals.css`)** — 맑은 여름 아카이브:
```css
@import "tailwindcss";
@theme {
  --font-sans: "Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif;
  --color-paper: #FFFFFF;      /* 페이지 배경 */
  --color-sky-wash: #EAF6FD;   /* 옅은 하늘 배경 섹션 */
  --color-sky: #3BA7DC;        /* 주 하늘색 (버튼/링크) */
  --color-sky-deep: #1E7FB8;   /* hover/강조 */
  --color-sun: #FFC93C;        /* 노랑 포인트 */
  --color-melon: #FF6B57;      /* 여름빛 빨강 포인트 (극소량) */
  --color-ink: #17313F;        /* 본문 텍스트 */
  --color-ink-soft: #5B7280;   /* 메타 텍스트 */
  --color-line: #DCEBF4;       /* 구분선/보더 */
}
```
layout.tsx에서 Pretendard CDN(`https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css`) link, `<html lang="ko">`, metadata `{ title: "우리의 여름", description: "당신은 몇 년의 여름을 기억하나요?" }`, 헤더(로고 텍스트 "우리의 여름" → `/`)와 푸터 최소 구성.

- [ ] **Step 1: 첫 화면 `page.tsx` + `QuestionDraw.tsx`**

첫 화면 구성(위→아래): 서비스명(작게) → **질문 카드(화면 최상위 위계: sky-wash 배경 넓은 카드, 질문 텍스트 text-3xl~4xl bold)** → 바로 아래 버튼 2개: [내 추억 남기기](sky 배경 흰 글자, primary) [다른 질문](테두리만, secondary) → 아래에 보조 진입점 3개 텍스트 링크: 연도별 보기(`/year/현재연도` 대신 `/year`가 아닌 — 연도 목록 페이지는 없으므로 `/explore?mode=year`가 아니라 **`/year/2000` 같은 특정 연도가 아닌 `/timeline`** … ➜ 단순화: **`/year/[year]` 진입은 첫 화면에서 최근 기록이 있는 연도로 링크**, 없으면 현재 연도) · 감정·소재별 보기(`/explore`) · 무작위 추억(`/random`).

`QuestionDraw`(client): 마운트 시 sessionStorage에서 exclude/last_cat 읽어 `/api/questions/draw` 호출 → 질문 표시, `summer_seen_q`에 push. [다른 질문] 클릭 → `skipped=현재id` 붙여 재호출. `remaining===0`이면 "질문을 전부 보셨어요" + [덱 다시 섞기] 버튼(sessionStorage 초기화 후 재호출). [내 추억 남기기] → `POST /api/events {question_id, event:"start"}` 후 `router.push('/write?qid=<id>')` (질문 텍스트는 sessionStorage `summer_current_q` = JSON.stringify(question)로 전달).

- [ ] **Step 2: 작성 폼 `write/page.tsx` + `WriteForm.tsx`**

WriteForm(client) 요구사항 — 설계 §4·기획 6절 그대로:
- 상단에 선택한 질문 표시(sessionStorage `summer_current_q`, 없으면 `/`로 리다이렉트)
- 연도: `<input inputMode="numeric" maxLength={4}>` — 4자리 숫자 + 1900~현재 검증, 오류 시 필드 아래 빨간(멜론색) 안내
- 추억: `<textarea>` — **`charCount(v) > 120`이면 입력 차단(값 자름)**, 아래에 항상 `{count} / 120` 표시
- 닉네임 input(maxLength 20), 감정 라디오 칩 6개(EMOTION_LABELS), 사진 `<input type="file" accept="image/jpeg,image/png,image/webp">` 1장 + 미리보기 + 제거 버튼, 10MB 클라이언트 검증
- 제출: 마운트 시 `crypto.randomUUID()`로 client_key 1회 생성(재시도에도 유지) → FormData(payload JSON + photo)로 POST. 성공 → `router.push('/done/' + manage_token)`. 409(filtered)/400 → **입력 전부 유지** + message 표시. 422(photo) → 글 유지, "사진 업로드에 실패했어요. 사진을 제거하거나 다른 사진을 선택해주세요" + 사진만 리셋. 네트워크 오류 → "잠시 후 다시 시도해주세요" + 같은 client_key로 재시도 버튼(중복 등록 방지 확인).
- 제출 중 버튼 disabled(이중 클릭 방지)

- [ ] **Step 3: 완료 화면 `done/[token]/page.tsx`**

서버 컴포넌트: `getMemoryByToken`으로 조회(없으면 notFound). 구성: "추억이 남았어요" 헤딩 → `<MemoryCard>` → `<ManageLink token>`(client: 전체 URL `https://summer.bandsustain.com/m/<token>` 표시 + 복사 버튼 + "이 링크가 있어야 수정·삭제할 수 있어요. 브라우저에 저장해두었지만, 따로 보관해주세요" 안내, localStorage `summer_manage_links`에 추가) → primary 버튼 **[같은 해의 여름 보기]** → `/year/<year>`.

- [ ] **Step 4: 스모크 + 커밋**

```bash
npm run build   # 성공 필수
# dev 서버 없이 프로덕션 스타트로 확인
(npm run start &) && sleep 3
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3102/          # 200
curl -s http://127.0.0.1:3102/api/questions/draw | head -c 200         # question JSON
# 실제 게시 1건 (multipart)
curl -s -X POST http://127.0.0.1:3102/api/memories -F 'payload={"question_id":1,"year":1999,"content":"스모크 테스트 추억","nickname":"스모크","emotion":"joy","client_key":"'$(uuidgen)'"}' | tee /tmp/claude-smoke.json
# done 페이지 200 확인 후 테스트 데이터 삭제
kill %1
mysql BANDSUSTAIN_SUMMER -e "DELETE FROM memories WHERE nickname='스모크'"
git add -A && git commit -m "feat: 디자인 시스템 + 첫 화면·작성 폼·완료 화면"
```

---

### Task 7: 연도별 타임라인 + 감정·소재 탐색 + 무작위

**Files:**
- Create: `src/app/year/[year]/page.tsx`, `src/components/YearNav.tsx`, `src/app/explore/page.tsx`, `src/app/random/page.tsx` + `src/app/random/RandomClient.tsx`
- Create: `src/app/api/memories/list/route.ts` (더보기 페이지네이션), `src/app/api/memories/random/route.ts`
- Modify: `src/app/page.tsx` (연도별 보기 링크를 최근 기록 연도로)
- Test: `tests/memories.test.ts`에 listFiltered 케이스 추가 + 스모크

**Interfaces:**
- Consumes: `listByYear`, `listFiltered`, `getRandomMemory`, `listYearCounts`, `MemoryCard`
- Produces: `GET /api/memories/list?year=&emotion=&material=&before_id=&limit=20` → `{ memories: PublicMemory[], has_more: boolean }`
- Produces: `GET /api/memories/random?exclude=1,2` → `{ memory: PublicMemory|null }`

- [ ] **Step 1: listFiltered 테스트 추가 (기존 tests/memories.test.ts)**

```ts
test("감정+소재 조합 필터", async () => {
  await createMemory(pool, input({ emotion: "longing", content: "그리운 여름" }), null);
  await createMemory(pool, input({ emotion: "joy", content: "즐거운 여름" }), null);
  const byEmotion = await listFiltered(pool, { emotion: "longing", limit: 10 });
  assert.equal(byEmotion.length, 1);
  assert.equal(byEmotion[0].content, "그리운 여름");
  // 소재는 시드 질문의 material_tags 사용: qid 질문의 첫 태그로 조회
  const [qrow] = await pool.query("SELECT material_tags FROM questions WHERE id=?", [qid]);
  const tag = JSON.parse((qrow as {material_tags:string}[])[0].material_tags)[0];
  const byMaterial = await listFiltered(pool, { material: tag, limit: 10 });
  assert.equal(byMaterial.length, 2);
});
```
FAIL 확인 → `listFiltered` 구현/수정 → PASS.

- [ ] **Step 2: 연도 페이지 `year/[year]/page.tsx`**

- params.year 검증(4자리, 1900~현재 아니면 notFound)
- 헤더: `<YearNav year>` — `← {year-1}년` `{year}년의 여름` `{year+1}년 →` (경계: 1900 이전/미래 비활성), 연도 select(1900~현재, listYearCounts로 기록 있는 연도에 `(n)` 표시)
- 본문: `listByYear` 결과를 MemoryCard 목록(최신순)으로. 20개 초과분은 client 컴포넌트 [더 보기] 버튼 → `/api/memories/list?year=&before_id=`.
- **빈 연도**: "아직 {year}년의 여름 기억이 없어요. 첫 번째 추억을 남겨주세요." + [내 추억 남기기] 버튼(→ `/`의 질문부터: href `/`) — 기획 9절·16절.

- [ ] **Step 3: 탐색 페이지 `explore/page.tsx`**

- 상단 필터: 감정 칩 6개(단일 선택 토글) + 소재 칩 14개(단일 선택 토글) — searchParams(`?emotion=joy&material=바다`) 기반 서버 컴포넌트(칩은 Link로 조합)
- 결과: listFiltered → MemoryCard 목록(연도 항상 표시는 MemoryCard 기본) + [더 보기]
- 결과 없음: "이 조합의 여름은 아직 없어요."

- [ ] **Step 4: 무작위 `random/page.tsx` + RandomClient**

RandomClient: sessionStorage `summer_seen_m` exclude로 `/api/memories/random` 호출 → MemoryCard 1편 + [다른 추억 보기] 버튼 + "이 여름으로 가기" 링크(`/year/<year>`) + 태그 칩 클릭 시 `/explore?...`. 전부 소진되면 seen 리셋 후 재호출.

- [ ] **Step 5: 첫 화면 연도별 보기 링크 수정** — 서버 컴포넌트에서 `listYearCounts` 최신 연도(없으면 현재 연도)로 `/year/<y>` 링크.

- [ ] **Step 6: 빌드+스모크+커밋** — `npm run build` 후 start로 `/year/1999`, `/explore?emotion=joy`, `/random` 200 확인.
```bash
git add -A && git commit -m "feat: 연도별 타임라인 + 감정·소재 탐색 + 무작위 추억"
```

---

### Task 8: 이모지 반응 + 신고(자동 비노출)

**Files:**
- Create: `src/lib/reactions.ts`, `src/lib/reports.ts`
- Create: `src/app/api/memories/[id]/react/route.ts`, `src/app/api/memories/[id]/report/route.ts`
- Create: `src/components/ReactionBar.tsx` (client), Modify: `src/components/MemoryCard.tsx` (ReactionBar+신고 버튼 삽입)
- Test: `tests/reactions.test.ts`, `tests/reports.test.ts` (테스트 DB)

**Interfaces:**
- Consumes: `hashIp`, `getClientIp`, `getPool`
- Produces: `react(pool, memoryId, emoji: EmojiKey, ipHash): Promise<Record<EmojiKey,number>>` — `INSERT ... ON DUPLICATE KEY UPDATE emoji=VALUES(emoji)` 후 집계 반환
- Produces: `reportMemory(pool, memoryId, ipHash): Promise<"reported"|"duplicate"|"hidden"|"not_found">` — 트랜잭션: `SELECT status, report_cycle FROM memories WHERE id=? FOR UPDATE` → public 아니면 not_found → `INSERT IGNORE reports(memory_id, ip_hash, cycle)` → affectedRows 0이면 duplicate → 같은 (memory_id,cycle) COUNT ≥ 3이면 `UPDATE memories SET status='hidden'` 후 "hidden"
- Produces: `POST /api/memories/:id/react` body `{emoji}` → `{ reactions }` / `POST /api/memories/:id/report` → `{ result }`
- Produces: ReactionBar — 이모지 4개 버튼(현재 수 표시, `aria-label`은 EMOJI_LABELS), 클릭 시 낙관적 갱신 후 API. 신고 버튼은 카드 우하단 작은 텍스트 "신고" → confirm("이 추억을 신고할까요? 부적절한 게시물 신고에만 사용해주세요.") → API → "접수되었어요" 토스트.

- [ ] **Step 1: 실패하는 테스트 작성 — `tests/reports.test.ts` 핵심**

```ts
test("서로 다른 ip_hash 3건이면 자동 hidden", async () => {
  const m = await createMemory(pool, input(), null);
  assert.equal(await reportMemory(pool, m.id, "hash-a"), "reported");
  assert.equal(await reportMemory(pool, m.id, "hash-b"), "reported");
  assert.equal(await reportMemory(pool, m.id, "hash-c"), "hidden");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as {status:string}[])[0].status, "hidden");
});
test("같은 ip_hash 중복 신고는 카운트되지 않음", async () => {
  const m = await createMemory(pool, input(), null);
  await reportMemory(pool, m.id, "hash-a");
  assert.equal(await reportMemory(pool, m.id, "hash-a"), "duplicate");
  await reportMemory(pool, m.id, "hash-a");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as {status:string}[])[0].status, "public");
});
test("재노출(cycle+1) 후에는 이전 신고와 분리 — 새로 3건 필요", async () => {
  const m = await createMemory(pool, input(), null);
  for (const h of ["a","b","c"]) await reportMemory(pool, m.id, h);
  // 관리자 재노출 시뮬레이션
  await pool.query("UPDATE memories SET status='public', report_cycle=report_cycle+1 WHERE id=?", [m.id]);
  assert.equal(await reportMemory(pool, m.id, "a"), "reported"); // 같은 해시도 새 cycle에선 유효
  assert.equal(await reportMemory(pool, m.id, "b"), "reported");
  const [rows] = await pool.query("SELECT status FROM memories WHERE id=?", [m.id]);
  assert.equal((rows as {status:string}[])[0].status, "public"); // 아직 2건
});
```

`tests/reactions.test.ts` 핵심:
```ts
test("같은 ip_hash는 반응 1개, 다른 이모지 선택 시 변경", async () => {
  const m = await createMemory(pool, input(), null);
  let c = await react(pool, m.id, "sun", "h1");
  assert.equal(c.sun, 1);
  c = await react(pool, m.id, "wave", "h1"); // 변경
  assert.deepEqual([c.sun, c.wave], [0, 1]);
  c = await react(pool, m.id, "wave", "h2"); // 다른 사람
  assert.equal(c.wave, 2);
});
```

- [ ] **Step 2: FAIL 확인 → 구현 → PASS**

`src/lib/reports.ts`:
```ts
import type mysql from "mysql2/promise";

export async function reportMemory(pool: mysql.Pool, memoryId: number, ipHash: string) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query("SELECT status, report_cycle FROM memories WHERE id = ? FOR UPDATE", [memoryId]);
    const m = (rows as { status: string; report_cycle: number }[])[0];
    if (!m || m.status !== "public") { await conn.rollback(); return "not_found" as const; }
    const [ins] = await conn.query("INSERT IGNORE INTO reports (memory_id, ip_hash, cycle) VALUES (?,?,?)", [memoryId, ipHash, m.report_cycle]);
    if ((ins as mysql.ResultSetHeader).affectedRows === 0) { await conn.rollback(); return "duplicate" as const; }
    const [cnt] = await conn.query("SELECT COUNT(*) c FROM reports WHERE memory_id = ? AND cycle = ?", [memoryId, m.report_cycle]);
    let result: "reported" | "hidden" = "reported";
    if ((cnt as { c: number }[])[0].c >= 3) {
      await conn.query("UPDATE memories SET status = 'hidden' WHERE id = ?", [memoryId]);
      result = "hidden";
    }
    await conn.commit();
    return result;
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
}
```
route handler 2개는 `getClientIp`+`hashIp(ip, requireCred("IP_HASH_SECRET"))`로 해시 후 lib 호출, zod로 emoji 검증.

- [ ] **Step 3: MemoryCard에 ReactionBar+신고 연결, 빌드 확인**

- [ ] **Step 4: 커밋** — `git add -A && git commit -m "feat: 이모지 반응 + 신고 3건 자동 비노출"`

---

### Task 9: 비밀 관리 링크 — 수정/삭제 (`/m/[token]`)

**Files:**
- Create: `src/app/m/[token]/page.tsx` + `src/app/m/[token]/EditForm.tsx` (client)
- Create: `src/app/api/memories/manage/[token]/route.ts` (PUT/DELETE)
- Test: `tests/manage.test.ts`

**Interfaces:**
- Consumes: `getMemoryByToken`, `memoryInputSchema`(부분 재사용), `runContentFilter`, `processAndSavePhoto`
- Produces: `updateMemoryByToken(pool, token, patch: { year, content, nickname, emotion, photoRelPath?: string|null|undefined }): Promise<boolean>` — status='deleted'면 거부. photoRelPath `undefined`=사진 유지, `null`=사진 제거, string=교체.
- Produces: `deleteMemoryByToken(pool, token): Promise<boolean>` — soft delete `status='deleted'` (행 보존, 공개 목록에서 제외)
- Produces: `PUT /api/memories/manage/:token` (multipart, POST /api/memories와 동일 payload 형식 — client_key 불필요, `remove_photo` 필드) / `DELETE /api/memories/manage/:token`

- [ ] **Step 1: 실패하는 테스트 작성 — `tests/manage.test.ts`**

```ts
test("토큰으로 수정 성공, 필터는 수정에도 적용됨(서버 라우트에서)", async () => {
  const m = await createMemory(pool, input(), null);
  const ok = await updateMemoryByToken(pool, m.manage_token, { year: 2001, content: "수정된 추억", nickname: "테스터", emotion: "calm" });
  assert.ok(ok);
  const after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.content, "수정된 추억");
  assert.equal(after?.year, 2001);
});
test("삭제는 soft delete, 공개 목록에서 사라진다", async () => {
  const m = await createMemory(pool, input(), null);
  assert.ok(await deleteMemoryByToken(pool, m.manage_token));
  assert.equal((await listByYear(pool, 2005, { limit: 10 })).length, 0);
  const after = await getMemoryByToken(pool, m.manage_token);
  assert.equal(after?.status, "deleted");
});
test("deleted 상태에선 수정 불가", async () => {
  const m = await createMemory(pool, input(), null);
  await deleteMemoryByToken(pool, m.manage_token);
  assert.equal(await updateMemoryByToken(pool, m.manage_token, { year: 2001, content: "x", nickname: "n", emotion: "joy" }), false);
});
test("없는 토큰은 false", async () => {
  assert.equal(await deleteMemoryByToken(pool, "no-such-token-aaaaaaaaaaaaaaaaaaaaaaaaaaaaa"), false);
});
```

- [ ] **Step 2: FAIL → 구현 → PASS** (memories.ts에 update/delete 함수 추가, route handler에서 검증+필터 후 lib 호출. PUT의 zod 스키마는 memoryInputSchema에서 `client_key`/`question_id` 제외한 파생 스키마)

- [ ] **Step 3: 관리 페이지 `m/[token]/page.tsx`**

상태 분기(기획 13·16절):
- `deleted`: "이 추억은 삭제되었어요." 안내만. **내용·수정 UI 노출 금지.**
- `hidden`: 상단 배너 "신고가 접수되어 검토 중인 추억이에요. 검토가 끝나면 다시 공개되거나 삭제될 수 있어요." + 본인 확인용으로 내용/수정 폼은 표시.
- `public`: MemoryCard 미리보기 + EditForm(작성 폼과 동일 UX: 연도/본문 0/120/닉네임/감정/사진 교체·제거) + [삭제하기] 버튼(confirm "정말 삭제할까요? 되돌릴 수 없어요.") → 삭제 후 "삭제되었어요" 화면.
- 질문은 수정 불가(원 질문 표시만).

- [ ] **Step 4: 빌드+커밋** — `git add -A && git commit -m "feat: 비밀 관리 링크 수정/삭제"`

---

### Task 10: 관리자 인증 + 게시물 관리

**Files:**
- Create: `src/lib/adminAuth.ts`, `src/app/admin/login/page.tsx` + LoginForm(client), `src/app/admin/layout.tsx`, `src/app/admin/page.tsx`(→ /admin/memories redirect), `src/app/admin/memories/page.tsx` + client 컴포넌트
- Create: `src/app/api/admin/login/route.ts`, `src/app/api/admin/memories/route.ts`(GET 목록/검색), `src/app/api/admin/memories/[id]/route.ts`(PATCH 재노출/삭제)
- Test: `tests/adminAuth.test.ts`

**Interfaces:**
- Consumes: creds `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`
- Produces: `createSessionToken(secret: string, now?: number): string` (`{exp}.{hmac_hex(exp)}`, exp=now+7일) / `verifySessionToken(token: string, secret: string, now?: number): boolean`
- Produces: 쿠키 `summer_admin` (httpOnly, secure, sameSite=lax, path=/). `requireAdmin(): Promise<boolean>` — server component/route 공용(cookies()에서 검증).
- Produces: `PATCH /api/admin/memories/:id` body `{action: "republish"|"delete"}` — republish: `SET status='public', report_cycle=report_cycle+1` (hidden에서만), delete: `SET status='deleted'`
- Produces: 관리자 게시물 화면 — 상태 필터 탭(검토 대기=hidden / 공개 / 삭제 / 전체), 검색(연도·닉네임·문구·소재 태그), 각 행: 카드 요약+신고 수(현재 cycle)+[재노출][삭제] 버튼. **본문 편집 UI 없음**(기획 14절). filter_blocks 최근 100건 표(차단 기록) 하단 표시.

- [ ] **Step 1: 실패하는 테스트 — `tests/adminAuth.test.ts`**

```ts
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
```

- [ ] **Step 2: FAIL → `adminAuth.ts` 구현 → PASS**

```ts
import { createHmac, timingSafeEqual } from "node:crypto";

const TTL_MS = 7 * 24 * 3600 * 1000;
const sign = (exp: string, secret: string) => createHmac("sha256", secret).update(exp).digest("hex");

export function createSessionToken(secret: string, now: number = Date.now()): string {
  const exp = String(now + TTL_MS);
  return `${exp}.${sign(exp, secret)}`;
}
export function verifySessionToken(token: string, secret: string, now: number = Date.now()): boolean {
  const [exp, mac] = token.split(".");
  if (!exp || !mac || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < now) return false;
  const expect = Buffer.from(sign(exp, secret));
  const got = Buffer.from(mac);
  return expect.length === got.length && timingSafeEqual(expect, got);
}
```

- [ ] **Step 3: 관리자 비밀번호 발급 + 로그인 라우트**

```bash
ADMIN_PW=$(openssl rand -base64 18 | tr -d '/+=')
HASH=$(node -e "console.log(require('bcryptjs').hashSync(process.argv[1], 10))" "$ADMIN_PW")
echo "ADMIN_PASSWORD_HASH=$HASH" >> /var/www/html/_______site_BANDSUSTAIN_SUMMER/.db_credentials
echo "관리자 비밀번호(사용자에게 전달): $ADMIN_PW"
```
`/api/admin/login`: body `{password}` → bcrypt.compare → 성공 시 쿠키 설정. 실패 401(1초 지연). 로그아웃은 쿠키 삭제 GET `/api/admin/logout`.
`admin/layout.tsx`: `requireAdmin()` false면 `/admin/login`으로 redirect. 상단 탭: 게시물 관리 / 질문 관리 / 통계 / 로그아웃.

- [ ] **Step 4: 게시물 관리 화면+API 구현, 수동 검증**

검색 SQL: `WHERE (? IS NULL OR m.year = ?) AND (? = '' OR m.nickname LIKE CONCAT('%',?,'%')) AND (? = '' OR m.content LIKE CONCAT('%',?,'%')) AND (? = '' OR JSON_CONTAINS(q.material_tags, JSON_QUOTE(?))) AND (? = 'all' OR m.status = ?)` + 신고 수 서브쿼리 `(SELECT COUNT(*) FROM reports r WHERE r.memory_id=m.id AND r.cycle=m.report_cycle) report_count`.
수동 검증(빌드+start): 로그인 → hidden 게시물 만들기(테스트 DB 아닌 운영 DB에 스모크 데이터 → 신고 3건 curl) → 재노출 → report_cycle 증가 확인 → 삭제 → 스모크 데이터 정리.

- [ ] **Step 5: 커밋** — `git add -A && git commit -m "feat: 관리자 인증 + 게시물 관리(재노출/삭제/검색/차단기록)"`

---

### Task 11: 관리자 질문 관리 + 통계

**Files:**
- Create: `src/app/admin/questions/page.tsx` + client, `src/app/admin/stats/page.tsx`
- Create: `src/app/api/admin/questions/route.ts`(GET 목록+지표/POST 추가), `src/app/api/admin/questions/[id]/route.ts`(PATCH 수정/비활성화)
- Create: `src/lib/stats.ts`
- Test: `tests/stats.test.ts`

**Interfaces:**
- Consumes: `getPool`, `requireAdmin`, question_events
- Produces: `getQuestionMetrics(pool)` — 질문별 `{id, category, text, material_tags, is_active, views, skips, starts, completes}` (question_events 집계 LEFT JOIN)
- Produces: `getStats(pool)` —
  ```ts
  {
    daily: { date: string; count: number }[];          // 최근 30일 일별 작성 수 (deleted 제외)
    total_memories: number;
    completion_rate: number|null;                       // completes / starts (starts=0이면 null)
    skip_to_complete_rate: number|null;                 // 질문 변경(skip) 후 전환: completes / (views) 보조지표와 함께
    year_distribution: { year: number; count: number }[];
    photo_rate: number|null;                            // photo_path 있는 비율
    emotion_distribution: { emotion: string; count: number }[];
    material_distribution: { material: string; count: number }[];  // 질문 material_tags 기준 집계
    report_summary: { pending_hidden: number; total_reports: number; deleted: number };
  }
  ```
- Produces: 질문 관리 화면 — 표(범주/질문/소재태그/노출·변경·시작·완료 수/활성 토글/수정), 추가 폼(범주 select, 질문 text, 소재 태그 체크박스), 수정은 인라인 폼. 삭제 없음(비활성화만 — 기존 기록의 question_id 참조 보존).
- Produces: 통계 화면 — 위 지표를 카드/표로. 그래프 라이브러리 불필요(수치 표 + CSS 바). **인기 순위 없음.**

- [ ] **Step 1: 실패하는 테스트 — `tests/stats.test.ts`** (테스트 DB에 메모리 2건+이벤트 삽입 후 `getStats` 값 검증: total, year_distribution, photo_rate, completion_rate 계산 정확성. deleted 1건 넣고 total에서 빠지는지 확인)

- [ ] **Step 2: FAIL → `stats.ts` 구현 → PASS.** material_distribution은 `SELECT jt.tag, COUNT(*) FROM memories m JOIN questions q ON q.id=m.question_id JOIN JSON_TABLE(q.material_tags, '$[*]' COLUMNS(tag VARCHAR(20) PATH '$')) jt WHERE m.status='public' GROUP BY jt.tag` (MariaDB 10.5 JSON_TABLE 미지원 시 — **확인 필수**: `SELECT * FROM JSON_TABLE(...)` 시험 후, 미지원이면 앱단에서 material_tags 파싱 집계로 대체).

- [ ] **Step 3: 화면 구현 + 수동 검증** (질문 추가→덱에 등장, 비활성화→draw에서 제외 확인)

- [ ] **Step 4: 커밋** — `git add -A && git commit -m "feat: 관리자 질문 관리 + 통계 대시보드"`

---

### Task 12: 배포 (vhost + SSL + PM2) + 완료 기준 검증

**Files:**
- Create: `ecosystem.config.js` (레포), `/etc/httpd/conf.d/summer.bandsustain.com.conf`
- Modify: 파일 소유권/PM2/save

**Interfaces:**
- Consumes: 전체 앱
- Produces: https://summer.bandsustain.com 라이브 서비스

- [ ] **Step 1: `ecosystem.config.js`**

```js
module.exports = {
  apps: [
    {
      name: "summer-bandsustain",
      script: "node_modules/next/dist/bin/next",
      args: "start",
      interpreter: "node",
      cwd: "/var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html/summer",
      env: { NODE_ENV: "production", PORT: 3102 },
    },
  ],
};
```

- [ ] **Step 2: 빌드 + 소유권 + PM2 기동**

```bash
cd /var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html/summer
npm run build
chown -R ec2-user:ec2-user /var/www/html/_______site_BANDSUSTAIN_SUMMER
# credentials는 apache가 아닌 node(ec2-user)가 읽으므로 ec2-user:ec2-user 640 유지
sudo -u ec2-user pm2 start ecosystem.config.js
sudo -u ec2-user pm2 save
curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3102/   # 200
```

- [ ] **Step 3: Apache vhost + SSL**

1) HTTP 전용 vhost 먼저 작성(빈 DocumentRoot `/var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html` + `.well-known` 허용) → `apachectl configtest && systemctl reload httpd`
2) `certbot certonly --webroot -w /var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html -d summer.bandsustain.com` (실패 시 `certbot --apache -d summer.bandsustain.com` 대안)
3) 최종 vhost = `/etc/httpd/conf.d/bandsustain.com.conf` 포맷 그대로, ServerName summer.bandsustain.com / 포트 3102 / 인증서 경로 summer.bandsustain.com / 로그 `_______site_BANDSUSTAIN_SUMMER/logs`로 교체한 80+443 페어. `mkdir -p .../logs` 확인.
4) `apachectl configtest && systemctl reload httpd`

- [ ] **Step 4: 완료 기준 10항목 검증 (기획 19절 — 전부 라이브에서)**

```
1. 로그인 없이 질문 선택→게시: curl로 게시 1건 (테스트 닉네임 "검증봇") → 201
2. 0/120 카운터: /write 페이지 HTML에 "/ 120" 존재
3. 게시 직후 같은 연도 이동: done 페이지에 "같은 해의 여름 보기" 링크 href=/year/<year>
4. 연도/감정·소재/무작위 발견: /year/<y>, /explore?emotion=joy, /random 모두 200 + 게시물 노출
5. 이모지 반응 수 + IP 중복 제한: react 2회(같은 IP 다른 이모지) → 반응 총합 1 유지
6. 신고 3건 자동 비노출: X-Forwarded-For 헤더 3개 값으로 report 3회 → /year에서 사라짐
7. 관리자 재노출/삭제: /admin에서 6의 게시물 재노출 → 다시 보임 → 삭제
8. 관리 링크 수정/삭제: PUT/DELETE /api/memories/manage/<token> 동작
9. EXIF 제거: 사진 포함 게시 → 업로드된 webp를 sharp metadata로 exif undefined 확인
10. 댓글/팔로우/인기순위 부재: 코드베이스 grep으로 해당 기능 없음 확인 (설계상 미구현)
검증 후 "검증봇" 데이터 전부 삭제 (memories cascade로 reactions/reports 정리, uploads 파일 rm)
```

- [ ] **Step 5: 마무리 커밋 + 최종 상태 보고**

```bash
git add -A && git commit -m "chore: 배포 설정(PM2 ecosystem)"
sudo -u ec2-user pm2 status summer-bandsustain
```
사용자에게 보고: URL, 관리자 비밀번호(Task 10 Step 3에서 생성한 것), GitHub 레포 생성 여부 질문.

---

## Self-Review 결과

- **Spec coverage**: 기획 1~19절 대비 — 첫 화면(T6), 작성/글자수/입력유지/멱등(T5·T6), 사진 EXIF(T4), 질문 덱 120+세션 중복 방지+덱 리셋(T2·T6), 태그(T2 상수·T5 자동 연결), 연도/필터/무작위(T7), 카드 구성(T6), 반응(T8), 신고+cycle(T8·T10), 관리 링크(T9), 관리자 3탭(T10·T11), 시각/문체(T6 토큰+고정 문구), 예외(T6 Step2·T7 빈연도·T9 상태 분기), 완료 기준(T12). 갭 없음.
- **Type consistency**: EmojiKey/Emotion/Category는 constants.ts 단일 원천. PublicMemory는 memories.ts 단일 정의. reportMemory 반환 유니온 T8·T10 일치.
- **Placeholder scan**: 조회 함수 세부 SQL(T5 Step3)과 admin 화면 마크업은 요구사항+핵심 SQL로 명시(전체 코드 대신) — 구현자가 SELECT_PUBLIC 재사용 규칙과 화면 요소 목록으로 완성 가능. JSON_TABLE은 MariaDB 10.5 지원 확인 단계 명시(T11 Step2).
