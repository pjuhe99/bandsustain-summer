# 우리의 여름 (summer.bandsustain.com) — 설계 문서

- 상태: 사용자 승인 완료 (2026-07-02)
- 기획 원본: 사용자 제공 「우리의 여름 서비스 기획서」(기획 확정, 2026-07-02) — 본 문서는 그 기획서의 구현 설계이며, 기획서의 모든 요구사항(1~19절)을 준수한다.

## 1. 서비스 요약

누구나 특정 연도의 여름 추억을 한 문장으로 남기고, 같은 시대를 살아간 사람들의 기억을 함께 발견하는 참여형 아카이브. 로그인 없음, 1분 안에 작성 완료, 인기 경쟁 없음.

대표 문구: **당신은 몇 년의 여름을 기억하나요?**

## 2. 인프라 결정

| 항목 | 결정 |
|------|------|
| 도메인 | `summer.bandsustain.com` (m 2개 — DNS 이미 서버 IP 3.37.213.224 연결 확인. 기획서의 "summmer"는 오타로 확인됨) |
| 디렉토리 | `/var/www/html/_______site_BANDSUSTAIN_SUMMER/public_html/summer` (심볼릭 링크 `/root/bandsustain-summer`) |
| 스택 | Next.js 16 (App Router) + TypeScript + Tailwind CSS v4 + mysql2 + sharp + zod |
| 프로세스 | PM2 `summer-bandsustain`, 포트 **3102**, ec2-user 소유 |
| 웹서버 | Apache vhost (80→443 리다이렉트, 443→127.0.0.1:3102 리버스 프록시), Let's Encrypt 인증서 |
| DB | MariaDB 신규 데이터베이스 `BANDSUSTAIN_SUMMER`, credentials는 사이트 루트 `.db_credentials` (bandsustain 패턴) |
| 환경 | 단일 환경(prod)으로 시작. 정식 오픈 후 필요 시 dev 분리 |
| Git | 로컬 git(main 브랜치)으로 시작. GitHub 레포 생성은 push 시점에 사용자 확인 |

## 3. 데이터 모델

### questions
| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | INT PK AI | |
| category | ENUM | 8범주: people, place, food, weather, vacation, era, first, longing |
| text | VARCHAR(200) | 질문 문장 |
| material_tags | JSON | 소재 태그 배열 (운영자 지정, 기록에 자동 연결) |
| is_active | TINYINT(1) | 비활성화 시 덱에서 제외 |
| created_at / updated_at | DATETIME | |

초기 시드 120개: 기획서 예시 24개 + 질문 작성 원칙(구체적 장면 1개, 평가/감정 강요 없음, 복수 사건 금지, 세대 한정 표현은 시대상 범주 한정, 사적 고백 연속 노출 금지)에 맞춰 96개 신규 작성. 8범주 × 15개.

### memories
| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | INT PK AI | |
| question_id | INT FK | 작성 시 선택한 질문 |
| year | SMALLINT | 1900 ~ 현재 연도, 필수 |
| content | VARCHAR(120) | 한 문장, 최대 120자 (서버에서도 검증) |
| nickname | VARCHAR(20) | 필수 |
| emotion | ENUM | 설렘 excitement, 즐거움 joy, 평온함 calm, 뭉클함 touched, 그리움 longing, 아쉬움 regret |
| photo_path | VARCHAR(255) NULL | 처리된 웹용 이미지 경로 |
| status | ENUM | `public` / `hidden`(신고 3건 자동 비노출) / `deleted`(관리자 영구 제거) |
| manage_token | CHAR(43) UNIQUE | 비밀 관리 링크 토큰 (crypto 랜덤 32바이트 base64url) |
| report_cycle | INT DEFAULT 0 | 재노출 시 +1 — 이전 신고와 분리해 새 3건 집계 |
| client_key | CHAR(36) UNIQUE | 제출 멱등키(UUID) — 네트워크 오류 재시도 시 중복 등록 방지 |
| created_at / updated_at | DATETIME | |

인덱스: (status, year, created_at), (status, emotion), manage_token UNIQUE.

### reactions
| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | INT PK AI | |
| memory_id | INT FK | |
| emoji | ENUM | sun ☀️, wave 🌊, heart 💙, sparkle ✨ |
| ip_hash | CHAR(64) | HMAC-SHA256(서비스 비밀값, IP) — 원본 IP 미저장 |
| created_at | DATETIME | |

`UNIQUE(memory_id, ip_hash)` — 한 IP당 게시물 하나에 반응 1개. 다른 이모지 선택 시 UPDATE(변경).

### reports
| 컬럼 | 타입 | 비고 |
|------|------|------|
| id | INT PK AI | |
| memory_id | INT FK | |
| ip_hash | CHAR(64) | HMAC |
| cycle | INT | 신고 당시 memories.report_cycle |
| created_at | DATETIME | |

`UNIQUE(memory_id, ip_hash, cycle)`. INSERT 후 같은 (memory_id, cycle) COUNT ≥ 3이면 status→hidden (트랜잭션).

### filter_blocks
게시 전 필터 차단 기록: id, content 스냅샷, nickname, matched_rule(걸린 규칙명), created_at. 관리자 오탐 검토용.

### question_events
질문/작성 퍼널 이벤트 로그: id, question_id, event ENUM(`view` 노출 / `skip` 다른질문 / `start` 작성진입 / `complete` 게시완료), created_at. 통계 화면의 원천(노출·변경·작성 완료율, 시작 대비 완료율, 변경 후 전환율).

### admin 인증
테이블 없음 — 환경변수의 bcrypt 해시 비밀번호 1개 + httpOnly 세션 쿠키(서명 토큰). 관리자 1인 운영 전제.

## 4. 라우트 구성

### 공개 페이지
| 경로 | 내용 |
|------|------|
| `/` | 첫 화면: 서비스명, 대표 질문 카드(최상위 시각 위계), [다른 질문] [내 추억 남기기], 하단에 연도별 보기·감정/소재별 보기·무작위 추억 진입점 |
| `/write` | 작성 폼: 선택된 질문 표시, 연도(4자리 필수), 추억(0/120 카운터, 하드리밋), 닉네임, 감정 태그 1개, 사진 1장(선택) |
| `/done/[token]` | 게시 완료: 추억 카드 + 비밀 관리 링크(자동 localStorage 저장 + 복사) + "같은 해의 여름 보기" |
| `/year/[year]` | 연도별 타임라인: 최근 등록순, 연도 이동 UI, 빈 연도면 첫 기록 작성 제안 |
| `/explore` | 감정·소재 태그 조합 필터 (연도 항상 표시) |
| `/random` | 무작위 추억 1편 (세션 내 기시청 제외), 해당 연도/태그로 이동 링크 |
| `/m/[token]` | 관리 링크: 본인 추억 수정/삭제. hidden이면 "검토 중" 안내, deleted면 삭제 안내만(내용 재노출 금지) |

### API (App Router route handlers)
| 경로 | 동작 |
|------|------|
| `GET /api/questions/draw` | 무작위 질문 1개 (클라이언트가 본 질문 ID 제외 목록 전달, 범주 로테이션으로 가벼움/깊음 치우침 방지), view/skip 이벤트 기록 |
| `POST /api/memories` | 게시: zod 검증 → 게시 전 필터 → 사진 처리 → INSERT → manage_token 반환. 중복 등록 방지(클라이언트 제출 UUID 멱등키) |
| `PUT/DELETE /api/memories/manage/[token]` | 작성자 수정/삭제 |
| `POST /api/memories/[id]/react` | 이모지 반응 (INSERT … ON DUPLICATE KEY UPDATE) |
| `POST /api/memories/[id]/report` | 신고 → 3건 시 자동 hidden |
| `/api/admin/*` | 로그인, 게시물 관리(검색/필터/재노출/삭제), 질문 CRUD, 통계, 필터 차단 기록 |

### 관리자 페이지 `/admin`
- 로그인(비밀번호) → 게시물 관리 / 질문 관리 / 통계 3개 탭
- 게시물: 신고 비노출 검토 목록, 재노출(report_cycle+1)·삭제, 연도/닉네임/문구/태그 검색, 상태 필터, 필터 차단 기록. 문장 편집 기능 없음(기획서 명시)
- 질문: 추가/수정/비활성화, 범주·소재 태그 지정, 노출/작성완료 수 표시
- 통계: 일별·누적 작성 수, 시작 대비 완료율, 연도별 분포, 질문별 노출/변경/완료율, 사진 첨부율, 감정·소재 분포, 신고·처리 현황

## 5. 핵심 동작 상세

- **질문 덱 세션 관리**: sessionStorage에 본 질문 ID 배열 보관 → draw API에 전달 → 전부 소진 시 "덱 다시 섞기" 제공(배열 리셋).
- **사진 파이프라인**: 클라이언트 10MB/형식 검증 → 서버 재검증(매직바이트) → sharp 재인코딩(장변 1600px, JPEG/WebP 품질 82) — 재인코딩으로 EXIF(위치·기기정보) 자연 제거 → `uploads/YYYY/MM/{random}.webp` 저장(레포 밖 사이트 루트 `asset/uploads`, Next route로 서빙). 색상 필터 미적용. 업로드 실패 시 글 유지 + 사진만 제거/재선택.
- **게시 전 필터**: (a) 한국어 욕설 워드리스트 (b) 광고 패턴(URL 반복, 오픈채팅/텔레그램 유도 등) (c) 개인정보 정규식(전화번호, 이메일, 주민번호). 차단 시 어떤 항목인지 명확 안내 + 입력 유지, filter_blocks에 기록. 외부 API 없음.
- **신고 사이클**: 재노출 시 report_cycle+1이므로 이전 cycle 신고는 자동 무효. UNIQUE 제약으로 IP당 1회.
- **반응/신고 IP**: `HMAC_SHA256(SECRET, ip)`만 저장. 프록시 뒤이므로 Apache가 넘기는 X-Forwarded-For 첫 값 사용.
- **네트워크 오류 시 중복 방지**: 작성 폼이 제출 UUID를 생성해 재시도에도 동일 UUID 전송, 서버는 memories에 client_key UNIQUE로 멱등 처리.

## 6. 시각·문체

기획서 15절 적용: 화이트+맑은 하늘색 베이스, 노랑·여름빨강 포인트, 산세리프, 질문 영역이 첫 화면 최상위 위계, 카드 가독성 우선, 사진 무필터. 문구: "다른 질문" "내 추억 남기기" "같은 해의 여름 보기" "무작위 추억" "0 / 120". 담백하고 다정한 문체, 과한 시적 표현 금지. bandsustain 본체 디자인 시스템(블랙/화이트 에디토리얼)은 적용하지 않음 — 독립 앱.

## 7. 예외 처리 (기획서 16절)

빈 연도 → 첫 기록 제안 / 사진 없음 → 문장 중심 기본 카드 / 업로드 실패 → 글 유지 / 네트워크 오류 → 멱등 재시도 / hidden 글의 관리 링크 → 검토 중 안내 / deleted 글의 관리 링크 → 삭제 안내만.

## 8. 테스트

- 순수 로직 단위 테스트(node:test + tsx, bandsustain 패턴): 검증 스키마, 게시 전 필터, 신고 사이클 판정, 질문 draw 로직
- 통합 스모크: 주요 페이지/엔드포인트 HTTP 상태 + 작성→게시→열람 플로우
- 기획서 19절 완료 기준 10항목을 최종 검증 체크리스트로 사용

## 9. 구축 순서

1. 스캐폴드(Next.js) + DB 스키마 + 질문 120개 시드
2. 코어 플로우: 첫 화면 → 작성 → 게시 → 같은 연도 보기
3. 탐색: 연도 타임라인 / 감정·소재 필터 / 무작위
4. 반응·신고·관리 링크
5. 관리자 화면(게시물/질문/통계)
6. 배포: vhost + certbot + PM2 + 스모크 검증

## 10. 초기 범위 제외 (기획서 17절)

회원가입/프로필, 댓글, 팔로우, 개인 메시지, 인기 순위, 사진 여러 장, 연도 미상 추억, 여름 외 계절, 비공개 일기.
