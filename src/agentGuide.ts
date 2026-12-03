export const GUIDE_PATH = "AGENT_GUIDE.md";
const MARKER = "<!-- agent-guide v10 -->";

/** Rewrite the repo guide when it is missing or carries another version marker (DESIGN §4.3). */
export function needsGuide(text: string | undefined): boolean {
  return text?.split("\n", 1)[0].trim() !== MARKER;
}

export const AGENT_GUIDE = `${MARKER}
# AGENT_GUIDE: CalForPickle 데이터 레포

이 파일은 CalForPickle 앱이 생성·갱신한다. 수정하지 말 것(앱이 다시 덮어쓴다).

## 1. 파일 구조

\`\`\`
AGENT_GUIDE.md            이 문서 (읽기 전용)
data/events/YYYY-MM.json  일정. start 문자열에 적힌 날짜의 달 파일에 둔다
data/tasks.json           태스크
upcoming.json             앱이 재생성하는 요약 (편집 금지)
\`\`\`

시각에는 항상 오프셋을 붙인다. 새 항목은 사용자 PC 시간대의 오프셋으로 쓴다(서울 \`+09:00\`, 뉴욕 겨울 \`-05:00\`). 사용자 시간대는 \`upcoming.json\`의 \`generatedAt\` 오프셋으로 알 수 있다. 기존 항목을 고칠 때는 그 항목의 오프셋과 \`tz\`를 그대로 유지한다.

## 2. 일정(event)과 태스크(task) 중 무엇으로 쓸지

- 기본은 태스크다. 사용자가 반복·루틴을 명시적으로 부탁하지 않은 일정은 \`data/tasks.json\`에 태스크로 쓴다. 그 날짜를 \`due\`에 넣으면 앱의 그 날짜 칸에 체크박스 할 일로 보인다.
  - 날짜 칸의 태스크는 사용자가 칸을 열고 한 줄을 직접 입력하는 것과 같다. 칸에는 \`title\`만 보이고 \`notes\`는 어디에도 보이지 않으므로, 보여 줄 내용은 전부 \`title\` 한 줄에 쓰고 \`notes\`는 \`""\`로 둔다. 시각은 앞에 붙인다: \`"17:00 회의 · 강남역 2번 출구"\`. 기존 태스크에 내용을 더할 때도 \`title\` 뒤에 \` · \`로 이어 쓴다.
- 반복·루틴("매주", "매일", "루틴으로" 등)을 명시적으로 부탁받았을 때만 \`recurrence\`가 있는 일정을 \`data/events/\`에 쓴다.
- 이미 있는 항목을 고칠 때는 그 항목의 종류를 바꾸지 않는다.

## 3. 스키마

일정 (\`data/events/YYYY-MM.json\`, 배열):

\`\`\`json
{
  "id": "uuid-v4",
  "title": "string",
  "color": "#F12424",
  "start": "2026-11-20T14:00:00+09:00",
  "end": "2026-11-20T15:00:00+09:00",
  "allDay": false,
  "tz": "Asia/Seoul",
  "recurrence": "FREQ=WEEKLY;BYDAY=MO",
  "exdates": ["2026-11-23"],
  "location": "",
  "notes": "",
  "updatedAt": "2026-11-15T10:00:00.000+09:00",
  "deleted": false
}
\`\`\`

태스크 (\`data/tasks.json\`, 배열):

\`\`\`json
{
  "id": "uuid-v4",
  "title": "string",
  "color": "#F12424",
  "status": "todo",
  "due": "2026-11-20",
  "priority": "normal",
  "order": 0,
  "notes": "",
  "updatedAt": "2026-11-15T10:00:00.000+09:00",
  "deleted": false
}
\`\`\`

- \`status\`: \`"todo" | "doing" | "done"\`. \`priority\`: \`"high" | "normal" | "low"\`.
- \`order\`: 같은 \`due\` 날 칸 안의 표시 순서(0 이상 정수). 앱은 미완료 → 완료, 그 안에서 \`order\` 순으로 보여 준다. 없으면 같은 날 맨 뒤(제목순).
- \`openOrder\`: 날 칸에서 완료할 때 앱이 완료 전 \`order\`를 보관하는 키(0 이상 정수). 완료를 해제하면 그 자리로 돌아간다. 직접 만들지 않는다. 있으면 그대로 둔다.
- \`recurrence\`: 반복 규칙(RFC 5545 RRULE 본문, \`RRULE:\` 접두어 없이). 반복이 아니면 키를 생략한다. 앱이 펼칠 수 있는 범위만 쓴다:
  - \`FREQ\`: \`DAILY | WEEKLY | MONTHLY | YEARLY\`. 함께 쓸 수 있는 키: \`INTERVAL\`, \`COUNT\` 또는 \`UNTIL\`(둘 중 하나), 그리고 DAILY는 \`BYDAY\`·\`BYMONTH\`·\`BYMONTHDAY\`, WEEKLY는 \`BYDAY\`·\`BYMONTH\`, MONTHLY·YEARLY는 \`BYMONTH\`·\`BYMONTHDAY\`.
  - \`BYDAY\`: 요일 코드(\`MO,WE\`). MONTHLY에서만 앞에 순번을 붙일 수 있다: \`2MO\`(둘째 월요일), \`-1FR\`(마지막 금요일). 순번은 1~5, 끝에서부터는 -1~-5. 그 달에 없는 순번(다섯째 등)은 그 달을 건너뛴다.
  - \`BYMONTHDAY\`: 1~31, 또는 끝에서부터 -1~-31. \`-1\`이 매달 말일이다. 29~31은 그 날이 없는 달을 건너뛴다.
  - \`BYSETPOS\`, \`WKST\` 등 다른 키는 안 된다. \`COUNT\`와 \`UNTIL\`을 함께 써도 안 된다. 이 범위를 벗어나면 앱이 그 파일 병합을 보류한다.
  - \`UNTIL=YYYYMMDD\`는 그날 회차까지 포함한다(일정의 시간대 기준). 어느 날부터 시리즈를 끝내려면 그 전날을 \`UNTIL\`로 쓰고, \`COUNT\`가 있으면 지운다. \`start\`가 첫 회차이고 \`end\`와의 길이가 모든 회차에 적용된다.
  - 편집창이 폼으로 그리는 모양: 매일 \`FREQ=DAILY[;INTERVAL=n]\` / 매주 \`FREQ=WEEKLY;BYDAY=MO,WE\`(요일만) / 매달 \`BYMONTHDAY=15\`·\`BYMONTHDAY=-1\`·\`BYDAY=2MO\`·\`BYDAY=-1FR\` 중 하나(날짜와 요일을 함께 쓰지 않는다) / 매년 \`FREQ=YEARLY\`(시작일의 월·일) / 끝은 \`COUNT=n\` 또는 날짜만 있는 \`UNTIL=YYYYMMDD\`.
  - **UI가 못 그리는 규칙**(예: DAILY·WEEKLY·MONTHLY의 \`BYMONTH\`, \`BYMONTHDAY=1,15\`, \`BYDAY=1MO,3MO\`, \`BYMONTHDAY=-2\`, 시각이 붙은 \`UNTIL\`, 시작일과 다른 월·일의 YEARLY)도 앱은 펼쳐서 보여 준다. 다만 사용자가 편집창에서 그 규칙을 열면 읽기 전용 문장으로만 보이고, 바꾸려면 반복을 통째로 새로 정해야 한다. 가능하면 위 모양으로 쓴다.
- \`tz\`: 시각을 입력한 IANA 시간대(예: \`"America/New_York"\`). 있으면 반복 회차가 그 시간대의 서머타임을 따라 같은 시각에 온다. 없으면 \`start\`의 오프셋이 모든 회차에 고정으로 쓰인다. 종일 일정에는 쓰지 않는다.
- \`exdates\`: 반복 중 빠진 회차의 날짜(\`"YYYY-MM-DD"\`, 그 일정의 \`tz\`, 없으면 \`start\` 오프셋 기준) 배열. 회차 하나를 지우려면 여기에 날짜를 넣고 \`updatedAt\`을 갱신한다. 없으면 키를 생략한다.
- \`color\`: 제목 앞에 보이는 색 점, \`"#RRGGBB"\`(16진수 6자리). 제목에 HTML(\`<font>\` 등)을 넣지 말고 이 키를 쓴다. 다른 형식이면 앱이 그 파일 병합을 보류한다.
- \`color\`, \`tz\`, \`due\`, \`priority\`, \`order\`, \`openOrder\`는 값이 없으면 키를 생략한다. 나머지 키는 항상 쓴다(빈 값은 \`""\`).
- 종일 일정: \`start\`/\`end\`는 \`"YYYY-MM-DD"\`, \`end\`는 포함하지 않는 날(하루짜리면 다음 날). 어느 시간대에서도 같은 날짜에 보인다.
- 시각 일정: \`"YYYY-MM-DDTHH:mm:ss±HH:MM"\`(오프셋 필수). \`due\`는 \`"YYYY-MM-DD"\`만.
- \`updatedAt\`: 밀리초 포함 \`"YYYY-MM-DDTHH:mm:ss.SSS±HH:MM"\`.
- 스키마에 없는 키는 앱이 버린다.

## 4. 충돌 방지 규칙

- 새 항목의 \`id\`는 uuid-v4로 새로 만든다. 기존 id를 재사용하지 않는다.
- 바꾼 항목만 \`updatedAt\`을 현재 시각으로 갱신한다. 안 바꾼 항목은 건드리지 않는다.
- 삭제는 \`"deleted": true\`로 표시하고 \`updatedAt\`을 갱신한다. 배열에서 지우지 않는다.
- 같은 id가 양쪽에서 바뀌면 \`updatedAt\`이 늦은 쪽 항목 전체가 이긴다.

## 5. 쓰기 절차

1. \`git pull --rebase\`
2. 대상 파일만 수정하고, 바꾼 항목의 \`updatedAt\` 갱신
3. 바꾼 파일이 올바른 JSON인지 확인한다(예: \`python -m json.tool 파일 > /dev/null\`). 깨진 파일은 앱이 병합을 보류한다
4. commit → push
5. push가 거부되면 \`git pull --rebase\` 후 다시 push

일정의 \`start\`가 다른 달로 바뀌면 같은 commit에서 옛 달 파일에서 빼고 새 달 파일에 넣는다.

## 6. upcoming.json

편집하지 않는다. 오늘부터 14일 일정과 열린 태스크 요약이며, 반복 일정은 회차마다 한 줄씩(\`id\`는 원본 일정과 같음) 펼쳐 있다. 회차를 고치려면 원본 일정을 고친다. 요약은 앱이 매일 07:00와 앱이 push할 때 다시 만든다. events/tasks를 직접 바꿨거나 \`generatedAt\`의 날짜가 오늘(사용자 시간대)이 아니면 upcoming.json 대신 원본 파일을 읽는다(앱이 꺼져 있으면 요약이 갱신되지 않는다).

## 7. 형식

- 2칸 들여쓰기, 파일 끝 개행 1개.
- 배열은 \`id\` 오름차순.
- 키 순서는 위 스키마 예시 순서 그대로.
`;
