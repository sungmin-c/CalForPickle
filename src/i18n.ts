// Screen text in Korean and English. No library: one table per language, same keys (tests/i18n.test.ts).
// Not translated: AGENT_GUIDE.md (repo file for agents), user content, the tray before the page loads.

export type Lang = "ko" | "en";

/** Parts of a repeat rule, already read in the series' zone (src/recur.ts describeRule). */
export interface RuleParts {
  freq: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY";
  interval: number;
  days: number[]; // 0 = Sunday
  nth: [number, number][]; // [ordinal, weekday]: [2, 1] = second Monday, [-1, 5] = last Friday
  months: number[];
  monthDays: number[]; // negative counts from the month end: -1 = last day
  count?: number;
  until?: string; // "YYYY-MM-DD"
  zone?: string; // set when the series runs on another zone than the PC's
}

/** Header title, the same shape in every view; `short` replaces `main` in a narrow header (its CSS hides the year then).
 *  `year` carries its separator, so the whole title is year + main (yearFirst) or main + year. */
export interface Title {
  main: string;
  year: string;
  short?: string;
}

const n = (d: string) => d.split("-").map(Number) as [number, number, number];
const utc = (d: string) => new Date(`${d}T00:00:00Z`);

const KO_DOW = ["일", "월", "화", "수", "목", "금", "토"];
const koMd = (d: string) => `${n(d)[1]}월 ${n(d)[2]}일`;
const KO_ORD = ["첫째", "둘째", "셋째", "넷째", "다섯째"];
/** "1·15일", "말일", "끝에서 2번째 날". */
const koMonthDays = (v: number[]) => {
  const pos = v.filter((x) => x > 0);
  return [pos.length ? `${pos.join("·")}일` : "", ...v.filter((x) => x < 0).map((x) => (x === -1 ? "말일" : `끝에서 ${-x}번째 날`))]
    .filter(Boolean).join("·");
};

const ko = {
  dow: KO_DOW,
  md: koMd,
  /** "2026년 2월 1일 (일)". */
  longDate: (d: string) => `${n(d)[0]}년 ${n(d)[1]}월 ${n(d)[2]}일 (${KO_DOW[utc(d).getUTCDay()]})`,
  /** Memo heading: "11월 15일 일요일". */
  dayHeading: (d: string) => `${koMd(d)} ${KO_DOW[utc(d).getUTCDay()]}요일`,
  monthTitle: (d: string): Title => ({ main: `${n(d)[1]}월`, year: `${n(d)[0]}년 `, short: `${n(d)[0]}.${n(d)[1]}` }),
  /** Year before the rest. */
  yearFirst: true,
  rule: (r: RuleParts) => {
    const unit = { DAILY: "일", WEEKLY: "주", MONTHLY: "월", YEARLY: "년" }[r.freq];
    const head = r.interval > 1 ? `${r.interval}${r.freq === "MONTHLY" ? "개월" : unit}마다` : `매${unit}`;
    const days = r.days.map((i) => KO_DOW[i]).join("·");
    const md = koMonthDays(r.monthDays);
    const nth = r.nth.map(([k, w]) => `${k > 0 ? KO_ORD[k - 1] : k === -1 ? "마지막" : `끝에서 ${KO_ORD[-k - 1]}`} ${KO_DOW[w]}요일`).join("·");
    const detail = {
      DAILY: days ? `${days}요일` : "",
      WEEKLY: `${days}요일`,
      MONTHLY: [md, days && `${days}요일`, nth].filter(Boolean).join(" "),
      YEARLY: `${r.months.join("·")}월 ${md}`,
    }[r.freq];
    const tail = r.count ? `, ${r.count}회` : r.until ? `, ${r.until}까지` : "";
    return `${head}${detail ? ` ${detail}` : ""}${tail}${r.zone ? ` (${r.zone} 기준)` : ""}`;
  },

  // Header
  prevMonth: "이전 달", prevWeek: "이전 주", nextMonth: "다음 달", nextWeek: "다음 주", today: "오늘",
  view: "보기", month: "월", week: "주", monthAbbr: "월", weekAbbr: "주", rolling: "5주", rollingAbbr: "5주", routine: "루틴",
  syncState: "동기화 상태: ", notConnected: "연결 안 됨", syncing: "동기화 중…", syncNow: "지금 동기화",
  pin: "바탕화면에 고정",
  pinnedTitle: "고정됨: 바탕화면 아이콘 뒤에 놓여 있고, 아이콘이 없는 자리는 그대로 누를 수 있습니다. 누르면 풀려서 옮기거나 크기를 바꿀 수 있습니다",
  unpinnedTitle: "바탕화면에 고정 (아이콘 뒤에 놓고, 자리와 크기를 잠급니다)",
  settings: "설정", close: "닫기 (트레이로 숨김)", memoPanel: "메모 패널",
  states: {
    done: ["완료", "모든 변경이 GitHub에 올라갔습니다"],
    pending: ["대기", "올릴 변경이 있습니다. 마지막 편집 15초 뒤에 올립니다"],
    offline: ["오프라인", "GitHub에 닿지 못했습니다. 변경은 이 PC에 저장돼 있습니다"],
    merged: ["병합됨", "GitHub에 있던 변경을 합쳤습니다"],
    auth: ["다시 연결", "GitHub가 저장된 토큰을 거부했습니다. 변경은 이 PC에 저장돼 있습니다"],
  } as Record<"done" | "pending" | "offline" | "merged" | "auth", [string, string]>,

  // App notices
  fatal: "시작하지 못했습니다: ", loading: "불러오는 중…",
  offScreen: "창이 화면 밖으로 나가 있어 고정할 수 없습니다. 화면 안으로 옮기거나 크기를 줄여 주세요",
  moveMode: "자리를 정한 뒤 핀을 누르면 편집할 수 있습니다",
  introLabel: "처음 안내",
  intro: "Windows를 켤 때 자동으로 실행되게 하려면 설정에서 \"Windows 시작 시 실행\"을 켜세요. 지금은 꺼져 있습니다.",
  openSettings: "설정 열기", ok: "확인",
  held: (files: string) => `GitHub의 ${files} 을(를) 읽지 못해 병합을 보류했습니다. 레포에서 JSON을 고친 뒤 지금 동기화를 누르세요.`,
  clockSkew: "받은 항목의 수정 시각이 이 PC 시계보다 10분 넘게 앞섭니다. 이 PC와 Pickle 쪽 시계를 확인하세요.",
  unreachable: (e: string) => `GitHub에 닿지 못했습니다: ${e}`,
  reauth: "GitHub 로그인이 만료되었거나 취소되었습니다. 설정에서 다시 연결하세요.",
  publicNow: "연결한 저장소가 공개(public)로 바뀌었습니다. 일정이 노출되지 않도록 올리기를 멈췄습니다. 저장소를 private로 되돌린 뒤 지금 동기화를 누르세요.",
  publicRepo: "공개(public) 저장소에는 연결할 수 없습니다. 누구나 일정을 볼 수 있게 됩니다. private 저장소를 만들어 쓰세요.",

  // Calendar
  calendar: (title: string) => `달력, ${title}`,
  untitled: "(제목 없음)",
  doneLabel: (title: string) => `${title || "제목 없음"} 완료`,
  blankLine: "빈 줄",
  dayLabel: (d: string, today: boolean, holiday: string | undefined, events: number, tasks: number) =>
    `${koMd(d)} ${KO_DOW[utc(d).getUTCDay()]}요일${today ? ", 오늘" : ""}${holiday ? `, ${holiday}` : ""}, 일정 ${events ? `${events}개` : "없음"}${tasks ? `, 할 일 ${tasks}개` : ""}`,
  moreLabel: (d: string, k: number) => `${koMd(d)} 일정·할 일 ${k}개 더 보기 (메모 열기)`,
  more: (k: number) => `+${k}개`,
  lineLabel: (d: string, i: number) => `${koMd(d)} 할 일 ${i}번째 줄`,

  // Event dialog
  newRoutine: "새 루틴", editRoutine: "루틴 편집", title: "제목",
  repeats: (rule: string) => `반복: ${rule}. 시작 날짜는 첫 회차이며, 바꾸면 모든 회차가 함께 옮겨집니다.`,
  allDay: "종일", startDate: "시작 날짜", startTime: "시작 시각", lastDate: "마지막 날짜", endDate: "끝 날짜", endTime: "끝 시각",
  location: "장소", notes: "메모",
  color: "색", noColor: "색 없음", colorNames: ["빨강", "주황", "노랑", "초록", "청록", "파랑", "보라", "분홍"],
  confirmDeleteRoutine: (title: string) => `'${title}' 루틴을 모든 회차와 함께 삭제할까요?`,
  delete: "삭제", cancel: "취소", save: "저장", deleteAll: "전체 삭제",
  deleteWhich: (title: string) => `'${title}' 루틴에서 무엇을 삭제할까요?`,
  deleteFromDay: (d: string) => `${d}부터 이후 전부`,
  hide: "루틴 숨기기", unhide: "숨긴 루틴 다시 보이기", hidden: "숨김 · ", skipThis: (d: string) => `${d}만 건너뛰기`,
  skipDay: "제외할 날", skipAdd: "추가", skipNone: "이 날은 루틴이 없습니다.", skipAlready: "이미 제외한 날입니다.",
  skippedDays: (k: number) => `제외한 날 ${k}개`, restoreDay: (d: string) => `${d} 되살리기`, restoreHint: "날짜를 누르면 되살립니다. 저장을 눌러야 반영됩니다.",
  selfOverlap: "한 번의 일정이 다음 반복과 겹쳐서 같은 날에 여러 번 표시됩니다. '한 번이 하루 넘게 이어짐'을 끄거나 마지막 날짜를 앞당기세요. 루틴을 멈출 날은 '반복 종료'에서 고릅니다.",
  routines: (k: number) => `반복 루틴 ${k}개`,
  ended: "끝남 · ",
  noRoutines: "아직 반복 루틴이 없습니다. 새 루틴에서 반복을 고르거나, Pickle에게 \"매주 월요일 ...\"처럼 부탁해 만들 수 있습니다.",
  // Repeat section of the routine dialog
  repeat: "반복",
  freqNames: { NONE: "반복 안 함", DAILY: "매일", WEEKLY: "매주", MONTHLY: "매달", YEARLY: "매년" } as Record<"NONE" | "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY", string>,
  /** Text before and after the interval box: "[3] 주마다". */
  every: (f: "DAILY" | "WEEKLY" | "MONTHLY" | "YEARLY"): [string, string] => ["", { DAILY: "일마다", WEEKLY: "주마다", MONTHLY: "개월마다", YEARLY: "년마다" }[f]],
  interval: "간격", weekdays: "요일",
  quickPick: "빠른 선택", presetWeekdays: "근무일 (월~금)", presetQuarter: "분기별 (3개월마다)",
  monthModeLabel: "매달 기준",
  monthModes: { date: "날짜", nth: "N번째 요일", last: "말일" } as Record<"date" | "nth" | "last", string>,
  dayOfMonth: (d: number) => `${d}일`,
  ordNames: ["첫째", "둘째", "셋째", "넷째", "다섯째", "마지막"],
  ordinal: "몇째", weekday: "요일",
  endLabel: "반복 종료", multiDay: "한 번이 하루 넘게 이어짐", endNames: { never: "계속", count: "횟수", until: "날짜" } as Record<"never" | "count" | "until", string>,
  countLabel: "반복 횟수", countUnit: "회", untilLabel: "종료 날짜",
  skipMonthly: "29~31일은 그 날짜가 없는 달을 건너뜁니다. 매달 마지막 날에 하려면 '말일'을 고르세요.",
  skipLeap: "2월 29일은 윤년에만 있어서 다른 해는 건너뜁니다.",
  advancedRule: (rule: string) => `고급 규칙: ${rule}. 이 창에서 고를 수 없는 모양이라 읽기 전용입니다. 반복을 바꾸지 않고 저장하면 원문 그대로 남습니다.`,
  replaceRule: "새 반복으로 바꾸기",
  replaceWarn: "저장하면 지금의 고급 규칙이 위 설정으로 바뀝니다.",
  removeRepeat: "저장하면 반복이 없어지고 한 번짜리 일정이 됩니다.",
  noWeekday: "요일을 하나 이상 고르세요.",
  badInterval: "간격은 1~999 사이로 입력하세요.",
  badCount: "반복 횟수는 1~100000 사이로 입력하세요.",
  noUntil: "종료 날짜를 입력하세요.",
  untilBeforeStart: "종료 날짜가 시작 날짜보다 빠릅니다.",
  missingDateTime: "날짜와 시간을 모두 입력하세요.",
  endBeforeStart: "끝이 시작보다 빠릅니다.",

  // Task dialog and panel
  editTask: "할 일 편집", status: "상태", priority: "중요도", due: "마감일 (비워 두면 없음)",
  statusNames: { todo: "할 일", doing: "진행 중", done: "완료" } as Record<"todo" | "doing" | "done", string>,
  priorityNames: { "": "없음", high: "높음", normal: "보통", low: "낮음" } as Record<"" | "high" | "normal" | "low", string>,
  memo: "메모", newMemo: "새 메모", memoPlaceholder: "적고 Enter", noTasks: "날짜 없는 할 일이 없습니다.",
  doneCount: (k: number) => `완료 ${k}개`,
  doneSelect: "선택", doneSelectAll: "전체 선택", doneSelectNone: "전체 해제",
  doneDeleteN: (k: number) => `${k}개 삭제`,
  confirmDeleteMemo: (title: string) => `'${title}' 항목을 삭제할까요? 앱에서는 되돌릴 수 없어요.`,
  doneDeleteQ: (k: number) => `선택한 ${k}개를 삭제할까요? 앱에서는 되돌릴 수 없어요.`,
  donePick: (title: string) => `${title || "제목 없음"} 삭제할 항목으로 선택`,
  cardColor: (title: string) => `${title || "제목 없음"} 색 바꾸기`,
  dueBy: (d: string, late: boolean) => `${koMd(d)}까지${late ? " (지남)" : ""}`,
  doing: "진행 중", highPriority: "중요도 높음", lowPriority: "중요도 낮음",

  // Settings
  language: "언어 / Language",
  theme: "화면 테마", themeSystem: "시스템 따라", themeLight: "밝게", themeDark: "어둡게",
  github: "GitHub 연결",
  connected: (repo: string) => `연결됨: ${repo}`,
  localOnly: "연결 안 됨. 변경은 이 PC에만 저장됩니다.",
  unpushedOnConnect: (k: number) => ` 아직 올리지 않은 파일 ${k}개는 연결하면 올립니다.`,
  token: "GitHub 토큰 (PAT)", tokenSaved: ", 저장됨", tokenPlaceholder: "바꿀 때만 입력",
  tokenHint: "fine-grained 토큰, 이 레포 하나만, Contents 읽기·쓰기 권한이면 됩니다. Windows 자격 증명 관리자에 저장하고 다시 표시하지 않습니다.",
  disconnect: "연결 해제", connect: "저장하고 연결",
  githubLogin: "GitHub로 연결", manualToken: "고급: 토큰 직접 입력",
  oauthHint: "내 계정의 비공개 저장소 calforpickle-data에 동기화하고, 없으면 새로 만듭니다. GitHub가 요청하는 repo 권한은 이 저장소뿐 아니라 내 모든 저장소에 대한 읽기·쓰기 권한입니다. 토큰은 Windows 자격 증명 관리자에만 저장합니다.",
  deviceStep: "GitHub 페이지에서 로그인하고 아래 코드를 입력하세요. 승인하면 자동으로 연결됩니다.",
  copyCode: "코드 복사", openGithub: "GitHub 열기", codeCopied: "코드를 복사했습니다.",
  codeExpired: "코드가 만료되었습니다. 다시 연결하세요.", loginDenied: "GitHub에서 승인을 거절했습니다.",
  badName: "owner와 repo에는 영문, 숫자, . _ - 만 쓸 수 있습니다.",
  needToken: "GitHub 토큰을 입력하세요.",
  connectedMsg: "저장했습니다. 지금 GitHub에서 받아옵니다.",
  disconnectedMsg: "연결을 해제했습니다. 저장된 토큰을 지웠습니다.",
  failed: (e: string) => `실패했습니다: ${e}`,
  look: "화면", window: "시작과 종료", autostart: "Windows 시작 시 실행", devNoAutostart: " (개발 모드에서는 등록 안 됨)",
  opacity: (v: number) => `배경 불투명도 ${v}%`,
  calColors: "달력 테마",
  calThemes: { default: "기본", white: "하양", cream: "크림", blossom: "벚꽃", sprout: "새싹", sky: "하늘", ink: "먹", night: "밤바다", forest: "숲" } as Record<string, string>,
  cellMemo: "칸 메모 수정 방식", cellMemoDialog: "대화상자", cellMemoPopover: "칸 위 팝오버",
  cellMemoHint: "대화상자는 가운데에 떠서 아이콘 위에 보입니다. 팝오버는 해당 날짜 칸 위에서 바로 고치지만 바탕화면 아이콘 뒤에 놓일 수 있습니다.",
  diary: "일기", diaryDates: "일기 날짜",
  diaryConnect: "설정에서 GitHub에 연결하면 일기를 볼 수 있습니다.",
  diaryWrite: "일기 쓰기", diaryWriteHere: "여기에 쓰세요. 쓰는 대로 저장됩니다.", diaryWriteMore: "이어서 쓰기",
  diaryEdit: "고치기", diaryEditDone: "다 고침", diaryEditTitle: "쓴 글 고치기", diaryEditNote: "이미 저장된 글을 고치려면 비밀번호를 입력하세요.",
  diarySaving: "저장 중…", diarySaved: "저장됨", diarySaveFailed: (e: string) => `저장하지 못했습니다. ${e}`,
  diaryConflict: "다른 곳에서 이 일기를 고쳤습니다. 아직 저장 안 된 내 글은 화면에 그대로 있습니다.",
  diaryTakeTheirs: "그쪽 글 불러오기 (내 글 버림)", diaryKeepMine: "내 글로 덮어쓰기",
  diarySearch: "일기 검색", diarySearchPlaceholder: "날짜나 단어",
  diaryPhotoAdd: "사진 넣기", diaryPhotoLabel: (n: number) => `사진 ${n}`, diaryPhotoDelete: "사진 지우기",
  diaryPhotoDeleteAsk: "이 사진을 지울까요? GitHub 저장소에서도 지워집니다.", diaryPhotoResize: "끌어서 크기 바꾸기",
  diaryPhotoSaving: "사진 저장 중…", diaryPhotoBad: "이 사진은 열 수 없습니다. JPEG나 PNG로 바꿔서 넣어 보세요.",
  diaryPhotoFailed: (e: string) => `사진을 저장하지 못했습니다. ${e}`,
  diaryNoMatch: (q: string) => `"${q}"와 맞는 일기가 없습니다. 다른 날짜나 단어로 찾아 보세요.`,
  diaryTexts: (n: number, all: number) => `단어를 찾으려고 본문을 불러오는 중 ${n}/${all}`,
  diaryTextsFailed: (n: number) => `일기 ${n}개는 불러오지 못해 단어 검색에서 빠졌습니다.`,
  lockPassword: "비밀번호", unlock: "열기", lockChecking: "확인 중…", lockWrong: "비밀번호가 맞지 않습니다.",
  lockForgot: "비밀번호를 잊었어요",
  lockDeviceStep: (owner: string) => `GitHub 페이지에서 ${owner} 계정으로 로그인하고 아래 코드를 입력하세요. 승인하면 비밀번호가 지워집니다.`,
  lockNoOwner: "GitHub에 연결된 뒤에 비밀번호를 지울 수 있습니다. 설정에서 먼저 연결하세요.",
  lockOtherAccount: (owner: string) => `다른 계정으로 로그인했습니다. 일기 저장소 주인인 ${owner} 계정으로 다시 시도하세요.`,
  lockExpired: "코드가 만료되었습니다. 다시 시도하세요.",
  lockCleared: "비밀번호를 지웠습니다. 새 비밀번호는 일기 창 오른쪽 위 일기 설정에서 정할 수 있습니다.", openDiary: "일기 보기",
  diaryLock: "일기 비밀번호", lockOn: (daily: boolean): string => (daily ? "켜짐: 하루에 처음 열 때 한 번 묻습니다." : "켜짐: 일기 창을 열 때마다 묻습니다."), lockOff: "꺼짐: 일기 창이 바로 열립니다.",
  lockCurrent: "현재 비밀번호", lockNew: "새 비밀번호", lockConfirm: "새 비밀번호 확인",
  lockSet: "비밀번호 정하기", lockSave: "저장", lockRemove: "비밀번호 끄기",
  lockShort: (n: number) => `새 비밀번호는 ${n}자 이상으로 정해 주세요.`, lockMismatch: "새 비밀번호 두 칸이 서로 다릅니다.",
  lockSaved: "비밀번호를 정했습니다.", lockAskSaved: "저장했습니다.",
  diarySettings: "일기 설정", diaryClose: "닫기", lockAsk: "비밀번호를 묻는 때", lockAskAlways: "열 때마다", lockAskDaily: "하루에 한 번",
  lockNewHint: "비밀번호를 바꿀 때만 새 비밀번호 두 칸을 채우세요.",
  lockGone: "그사이 비밀번호가 꺼졌습니다. 새 비밀번호를 정해 주세요.", lockChanged: "비밀번호를 바꿨습니다.", lockRemoved: "비밀번호를 껐습니다.",
  lockNote: "일기 파일은 AI agent가 읽고 써야 해서 암호화하지 않습니다. 비밀번호는 이 PC에서 일기 창을 여는 것만 막습니다.",
  lockForgotNote: "잊었다면 일기 창에서 GitHub에 다시 로그인해 지울 수 있습니다.",
  retry: "다시 시도",
  agents: "AI agent", diaryWriter: "일기 담당 agent", diaryWriterOther: "직접 입력",
  diaryWriterHint: "매일 밤 이 agent만 일기를 씁니다. 저장소의 AGENT_GUIDE.md에 적혀서 다른 agent도 알게 됩니다.",
  badWriter: "이름에는 글자, 숫자, 공백, . _ - 만 40자까지 쓸 수 있습니다.",
  setupPrompt: "시작 prompt",
  setupPromptHint: "PC나 휴대폰의 AI agent에 붙여 넣으세요. 그 agent에게는 이 저장소 하나만 접근을 허용하세요.",
  setupNeedsRepo: "GitHub에 연결하면 시작 prompt가 나타납니다.",
  copyPrompt: "prompt 복사", promptCopied: "prompt를 복사했습니다.",
  agentPrompt: (repo: string) =>
    `내 일정은 비공개 GitHub 저장소 ${repo}에 있어. 일정, 할 일, 일기를 읽거나 고치기 전에 그 저장소의 AGENT_GUIDE.md를 먼저 읽고 그대로 따라 줘. ` +
    `commit 메시지는 네 이름으로 시작해 줘 (예: "Pickle: add 치과 예약"). ` +
    `가이드의 일기 담당 agent가 너라면, 매일 00:00(내 시간대)에 가이드 8장대로 방금 끝난 어제의 일기를 쓰는 루틴을 만들어 줘. ` +
    `휴대폰 앱의 agent라면 매일 20:00(내 시간대)에 가이드 9장대로 오늘 일정 체크리스트를 보내서 내가 한 일을 체크하거나 고치거나 더할 수 있게 하는 루틴도 만들어 줘. 삭제는 내가 분명히 말할 때만 해.`,
  opacityHint: "100%보다 낮으면 흐린 글자와 경고색을 진하게 바꿉니다. 바탕화면 때문에 글자가 잘 안 보이면 값을 올리세요.",
  trayNote: "창을 닫으면 트레이로 내려갑니다. 끝내려면 트레이 아이콘 메뉴에서 종료를 누르세요.",
  localCopy: "이 PC의 사본",
  localCopyNote: "%APPDATA%\\CalForPickle 의 일정·할 일 사본과 동기화 기록을 지웁니다. 연결 설정은 남깁니다.",
  clearLocal: "로컬 사본 삭제",
  clearLive: "올리지 않은 변경을 먼저 GitHub에 올린 뒤 지우고, GitHub에서 다시 받습니다.",
  clearOffline: "GitHub에 연결돼 있지 않아 지운 일정과 할 일은 되살릴 수 없습니다.",
  clearUnsynced: " 지금 올리지 못한 변경이 있습니다. 올리기에 실패하면 그 변경은 사라집니다.",
  clearedMsg: "로컬 사본을 지웠습니다.",
  keyboard: "키보드 사용법",
  keys: [
    ["방향키", "날짜 이동 (달력의 날짜에 포커스가 있을 때)"],
    ["PageUp / PageDown", "이전 / 다음 달 (주·5주 보기에서는 주)"],
    ["Home", "오늘로"],
    ["Enter", "선택한 날짜 메모 열기(더블클릭과 같음). 메모 안에서는 다음 줄"],
    ["↑ / ↓", "칸 안에서 윗줄 / 아랫줄"],
    ["Backspace", "칸 안의 빈 줄 지우기"],
    ["Tab", "그날 일정, 할 일 목록으로 이동 (칸 안에서는 저장하고 나가기)"],
    ["Space", "할 일·반복 일정 완료 체크"],
    ["Esc", "대화상자 닫기, 칸 안에서는 저장하고 나가기"],
  ] as [string, string][],
  closeButton: "저장",

  // Tray menu (lib.rs set_tray_labels)
  trayOpen: "열기", trayQuit: "종료",
};

const en_ = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...o });
const EN_DOW = Array.from({ length: 7 }, (_, i) => en_({ weekday: "short" }).format(Date.UTC(2026, 10, 15 + i)));
const enMon = en_({ month: "short" });
const enMd = (d: string) => `${enMon.format(utc(d))} ${n(d)[2]}`;
const enList = (xs: (string | number)[]) => xs.join(", ");
const EN_ORD = ["first", "second", "third", "fourth", "fifth"];
/** "day 1, 15", "the last day", "day 2 from the end". */
const enMonthDays = (v: number[]) => {
  const pos = v.filter((x) => x > 0);
  return enList([pos.length ? `day ${enList(pos)}` : "", ...v.filter((x) => x < 0).map((x) => (x === -1 ? "the last day" : `day ${-x} from the end`))]
    .filter(Boolean));
};

const en: typeof ko = {
  dow: EN_DOW,
  md: enMd,
  longDate: (d: string) => en_({ weekday: "short", month: "short", day: "numeric", year: "numeric" }).format(utc(d)),
  dayHeading: (d: string) => en_({ weekday: "long", month: "short", day: "numeric" }).format(utc(d)),
  monthTitle: (d: string): Title => ({
    main: en_({ month: "long" }).format(utc(d)),
    year: ` ${n(d)[0]}`,
    short: `${enMon.format(utc(d))} ${n(d)[0]}`,
  }),
  yearFirst: false,
  rule: (r: RuleParts) => {
    const unit = { DAILY: "day", WEEKLY: "week", MONTHLY: "month", YEARLY: "year" }[r.freq];
    const head = r.interval > 1 ? `Every ${r.interval} ${unit}s` : { DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", YEARLY: "Yearly" }[r.freq];
    const days = enList(r.days.map((i) => EN_DOW[i]));
    const nth = enList(r.nth.map(([k, w]) => `the ${k > 0 ? EN_ORD[k - 1] : k === -1 ? "last" : `${EN_ORD[-k - 1]}-to-last`} ${EN_DOW[w]}`));
    const months = enList(r.months.map((m) => enMon.format(Date.UTC(2026, m - 1, 1))));
    const detail = {
      DAILY: days ? `on ${days}` : "",
      WEEKLY: `on ${days}`,
      MONTHLY: `on ${enList([enMonthDays(r.monthDays), days, nth].filter(Boolean))}`,
      YEARLY: r.monthDays.every((x) => x > 0) ? `on ${months} ${enList(r.monthDays)}` : `on ${enMonthDays(r.monthDays)} of ${months}`,
    }[r.freq];
    const tail = r.count ? `, ${r.count} times` : r.until ? `, until ${r.until}` : "";
    return `${head}${detail ? ` ${detail}` : ""}${tail}${r.zone ? ` (${r.zone} time)` : ""}`;
  },

  prevMonth: "Previous month", prevWeek: "Previous week", nextMonth: "Next month", nextWeek: "Next week", today: "Today",
  view: "View", month: "Month", week: "Week", monthAbbr: "M", weekAbbr: "W", rolling: "5 weeks", rollingAbbr: "5W", routine: "Routine",
  syncState: "Sync status: ", notConnected: "Not connected", syncing: "Syncing…", syncNow: "Sync now",
  pin: "Pin to desktop",
  pinnedTitle: "Pinned: sits behind the desktop icons; wherever no icon covers it, you can click it as usual. Click to unpin and move or resize it",
  unpinnedTitle: "Pin to desktop (puts it behind the icons and locks its place and size)",
  settings: "Settings", close: "Close (hide to tray)", memoPanel: "Memo panel",
  states: {
    done: ["Synced", "All changes are on GitHub"],
    pending: ["Waiting", "Changes to upload. They go up 15 seconds after the last edit"],
    offline: ["Offline", "Couldn't reach GitHub. Your changes are saved on this PC"],
    merged: ["Merged", "Changes from GitHub were merged in"],
    auth: ["Reconnect", "GitHub rejected the saved token. Your changes are saved on this PC"],
  },

  fatal: "Couldn't start: ", loading: "Loading…",
  offScreen: "The window is partly off screen, so it can't be pinned. Move it onto the screen or make it smaller",
  moveMode: "Place the window, then click the pin to edit",
  introLabel: "First-run note",
  intro: "To start the app with Windows, turn on \"Start with Windows\" in Settings. It's off now.",
  openSettings: "Open settings", ok: "OK",
  held: (files: string) => `Couldn't read ${files} on GitHub, so it wasn't merged. Fix the JSON in the repo, then click Sync now.`,
  clockSkew: "Some received items were edited more than 10 minutes ahead of this PC's clock. Check the clocks on this PC and on Pickle's side.",
  unreachable: (e: string) => `Couldn't reach GitHub: ${e}`,
  reauth: "Your GitHub login expired or was revoked. Connect again in Settings.",
  publicNow: "The connected repository is now public. Pushing is paused so your calendar is not exposed. Make it private again, then press Sync now.",
  publicRepo: "Can't connect to a public repository: anyone could read your calendar. Use a private repository.",

  calendar: (title: string) => `Calendar, ${title}`,
  untitled: "(Untitled)",
  doneLabel: (title: string) => `${title || "Untitled"} done`,
  blankLine: "Blank line",
  dayLabel: (d: string, today: boolean, holiday: string | undefined, events: number, tasks: number) =>
    `${en_({ weekday: "long", month: "long", day: "numeric" }).format(utc(d))}${today ? ", today" : ""}${holiday ? `, ${holiday}` : ""}, ${events ? `${events} event${events > 1 ? "s" : ""}` : "no events"}${tasks ? `, ${tasks} task${tasks > 1 ? "s" : ""}` : ""}`,
  moreLabel: (d: string, k: number) => `${k} more on ${enMd(d)} (open memo)`,
  more: (k: number) => `+${k} more`,
  lineLabel: (d: string, i: number) => `${enMd(d)} task, line ${i}`,

  newRoutine: "New routine", editRoutine: "Edit routine", title: "Title",
  repeats: (rule: string) => `Repeats: ${rule}. The start date is the first occurrence; changing it moves every occurrence.`,
  allDay: "All day", startDate: "Start date", startTime: "Start time", lastDate: "Last day", endDate: "End date", endTime: "End time",
  location: "Location", notes: "Notes",
  color: "Color", noColor: "No color", colorNames: ["Red", "Orange", "Yellow", "Green", "Teal", "Blue", "Purple", "Pink"],
  confirmDeleteRoutine: (title: string) => `Delete the routine '${title}' and all its occurrences?`,
  delete: "Delete", cancel: "Cancel", save: "Save", deleteAll: "Delete all",
  deleteWhich: (title: string) => `What should be deleted from '${title}'?`,
  deleteFromDay: (d: string) => `This and all after (from ${d})`,
  hide: "Hide routine", unhide: "Show hidden routine", hidden: "Hidden · ", skipThis: (d: string) => `Skip ${d} only`,
  skipDay: "Day to skip", skipAdd: "Add", skipNone: "The routine isn't on this day.", skipAlready: "This day is already skipped.",
  skippedDays: (k: number) => `${k} skipped day${k === 1 ? "" : "s"}`, restoreDay: (d: string) => `Restore ${d}`, restoreHint: "Press a date to restore it. Changes apply when you save.",
  selfOverlap: "Each occurrence runs into the next, so the routine shows several times on one day. Turn off 'lasts more than one day' or bring the last day closer. Set when the routine stops under 'Repeat ends'.",
  routines: (k: number) => `${k} repeating routine${k === 1 ? "" : "s"}`,
  ended: "Ended · ",
  noRoutines: "No repeating routines yet. Pick a repeat in a new routine, or ask Pickle for one, like \"every Monday ...\".",
  repeat: "Repeat",
  freqNames: { NONE: "Does not repeat", DAILY: "Daily", WEEKLY: "Weekly", MONTHLY: "Monthly", YEARLY: "Yearly" },
  every: (f): [string, string] => ["Every", { DAILY: "day(s)", WEEKLY: "week(s)", MONTHLY: "month(s)", YEARLY: "year(s)" }[f]],
  interval: "Interval", weekdays: "Days",
  quickPick: "Quick pick", presetWeekdays: "Weekdays (Mon–Fri)", presetQuarter: "Quarterly (every 3 months)",
  monthModeLabel: "Monthly on",
  monthModes: { date: "Date", nth: "Nth weekday", last: "Last day" },
  dayOfMonth: (d: number) => `Day ${d}`,
  ordNames: ["First", "Second", "Third", "Fourth", "Fifth", "Last"],
  ordinal: "Which", weekday: "Weekday",
  endLabel: "Repeat ends", multiDay: "Each occurrence lasts more than one day", endNames: { never: "Never", count: "After", until: "On date" },
  countLabel: "Number of times", countUnit: "times", untilLabel: "End date",
  skipMonthly: "Days 29-31 are skipped in months that don't have them. To repeat on the last day of every month, choose 'Last day'.",
  skipLeap: "Feb 29 exists only in leap years, so other years are skipped.",
  advancedRule: (rule: string) => `Advanced rule: ${rule}. This dialog can't edit its shape, so it is read-only. Saving without changing the repeat keeps it exactly as written.`,
  replaceRule: "Replace with a new repeat",
  replaceWarn: "Saving replaces the current advanced rule with the settings above.",
  removeRepeat: "Saving removes the repeat and leaves a one-time event.",
  noWeekday: "Pick at least one day.",
  badInterval: "Enter an interval from 1 to 999.",
  badCount: "Enter a number of times from 1 to 100000.",
  noUntil: "Enter an end date.",
  untilBeforeStart: "The end date is before the start date.",
  missingDateTime: "Enter both the date and the time.",
  endBeforeStart: "The end is before the start.",

  editTask: "Edit task", status: "Status", priority: "Priority", due: "Due date (leave empty for none)",
  statusNames: { todo: "To do", doing: "In progress", done: "Done" },
  priorityNames: { "": "None", high: "High", normal: "Normal", low: "Low" },
  memo: "Memo", newMemo: "New memo", memoPlaceholder: "Type and press Enter", noTasks: "No undated tasks.",
  doneCount: (k: number) => `${k} done`,
  doneSelect: "Select", doneSelectAll: "Select all", doneSelectNone: "Select none",
  doneDeleteN: (k: number) => `Delete ${k}`,
  confirmDeleteMemo: (title: string) => `Delete '${title}'? This can't be undone in the app.`,
  doneDeleteQ: (k: number) => `Delete the ${k} selected? This can't be undone in the app.`,
  donePick: (title: string) => `${title || "Untitled"} select to delete`,
  cardColor: (title: string) => `Change color of ${title || "Untitled"}`,
  dueBy: (d: string, late: boolean) => `Due ${enMd(d)}${late ? " (overdue)" : ""}`,
  doing: "In progress", highPriority: "High priority", lowPriority: "Low priority",

  language: "언어 / Language",
  theme: "Theme", themeSystem: "System", themeLight: "Light", themeDark: "Dark",
  github: "GitHub connection",
  connected: (repo: string) => `Connected: ${repo}`,
  localOnly: "Not connected. Changes are saved on this PC only.",
  unpushedOnConnect: (k: number) => ` ${k} file${k === 1 ? "" : "s"} not uploaded yet will go up once you connect.`,
  token: "GitHub token (PAT)", tokenSaved: ", saved", tokenPlaceholder: "Only to change it",
  tokenHint: "A fine-grained token for this one repository with Contents read and write is enough. It's stored in Windows Credential Manager and never shown again.",
  disconnect: "Disconnect", connect: "Save and connect",
  githubLogin: "Connect with GitHub", manualToken: "Advanced: enter a token",
  oauthHint: "Syncs with the private repository calforpickle-data in your account and creates it if missing. The repo permission GitHub asks for gives read and write access to all your repositories, not just this one. The token is stored only in Windows Credential Manager.",
  deviceStep: "Sign in on the GitHub page and enter the code below. The app connects as soon as you approve.",
  copyCode: "Copy code", openGithub: "Open GitHub", codeCopied: "Code copied.",
  codeExpired: "The code expired. Connect again.", loginDenied: "The request was denied on GitHub.",
  badName: "owner and repo may only use letters, digits, . _ -",
  needToken: "Enter a GitHub token.",
  connectedMsg: "Saved. Fetching from GitHub now.",
  disconnectedMsg: "Disconnected. The saved token was deleted.",
  failed: (e: string) => `Failed: ${e}`,
  look: "Display", window: "Start and quit", autostart: "Start with Windows", devNoAutostart: " (not registered in dev mode)",
  opacity: (v: number) => `Background opacity ${v}%`,
  calColors: "Calendar theme",
  calThemes: { default: "Default", white: "White", cream: "Cream", blossom: "Blossom", sprout: "Sprout", sky: "Sky", ink: "Ink", night: "Night sea", forest: "Forest" },
  cellMemo: "Day memo editing", cellMemoDialog: "Dialog", cellMemoPopover: "Popover on the cell",
  cellMemoHint: "The dialog opens in the middle, above desktop icons. The popover edits on the day cell itself but may sit behind desktop icons.",
  diary: "Diary", diaryDates: "Diary dates",
  diaryConnect: "Connect GitHub in Settings to read your diary.",
  diaryWrite: "Write", diaryWriteHere: "Write here. It saves as you type.", diaryWriteMore: "Keep writing",
  diaryEdit: "Edit", diaryEditDone: "Done", diaryEditTitle: "Edit what you wrote", diaryEditNote: "Enter the password to change text already saved.",
  diarySaving: "Saving…", diarySaved: "Saved", diarySaveFailed: (e: string) => `Couldn't save. ${e}`,
  diaryConflict: "This entry was changed somewhere else. Your unsaved words are still on screen.",
  diaryTakeTheirs: "Load theirs (drop mine)", diaryKeepMine: "Save mine over it",
  diarySearch: "Search diary", diarySearchPlaceholder: "Date or word",
  diaryPhotoAdd: "Add photo", diaryPhotoLabel: (n: number) => `Photo ${n}`, diaryPhotoDelete: "Delete photo",
  diaryPhotoDeleteAsk: "Delete this photo? It is removed from the GitHub repo too.", diaryPhotoResize: "Drag to resize",
  diaryPhotoSaving: "Saving photo…", diaryPhotoBad: "This photo can't be opened. Try it as a JPEG or PNG.",
  diaryPhotoFailed: (e: string) => `Couldn't save the photo. ${e}`,
  diaryNoMatch: (q: string) => `No entry matches "${q}". Try another date or word.`,
  diaryTexts: (n: number, all: number) => `Loading entries to search words ${n}/${all}`,
  diaryTextsFailed: (n: number) => `${n} ${n === 1 ? "entry" : "entries"} couldn't load and are left out of the word search.`,
  lockPassword: "Password", unlock: "Open", lockChecking: "Checking…", lockWrong: "Wrong password.",
  lockForgot: "Forgot password",
  lockDeviceStep: (owner: string) => `Sign in on the GitHub page as ${owner} and enter the code below. Approving removes the password.`,
  lockNoOwner: "The password can be removed once GitHub is connected. Connect in Settings first.",
  lockOtherAccount: (owner: string) => `That was another account. Try again as ${owner}, who owns the diary repo.`,
  lockExpired: "The code expired. Try again.",
  lockCleared: "Password removed. You can set a new one in Diary settings, top right of the diary window.", openDiary: "Show diary",
  diaryLock: "Diary password", lockOn: (daily: boolean) => (daily ? "On: asked once a day, the first time the diary opens." : "On: asked each time the diary window opens."), lockOff: "Off: the diary window opens right away.",
  lockCurrent: "Current password", lockNew: "New password", lockConfirm: "Confirm new password",
  lockSet: "Set password", lockSave: "Save", lockRemove: "Turn off password",
  lockShort: (n: number) => `Use at least ${n} characters for the new password.`, lockMismatch: "The two new password fields differ.",
  lockSaved: "Password set.", lockAskSaved: "Saved.",
  diarySettings: "Diary settings", diaryClose: "Close", lockAsk: "Ask for the password", lockAskAlways: "Every time", lockAskDaily: "Once a day",
  lockNewHint: "Fill in both new password fields only to change the password.",
  lockGone: "The password was turned off meanwhile. Set a new one.", lockChanged: "Password changed.", lockRemoved: "Password turned off.",
  lockNote: "Diary files stay unencrypted so AI agents can read and write them. The password only keeps the diary window shut on this PC.",
  lockForgotNote: "If you forget it, sign in to GitHub again from the diary window to remove it.",
  retry: "Try again",
  agents: "AI agents", diaryWriter: "Diary writer", diaryWriterOther: "Other",
  diaryWriterHint: "Only this agent writes the diary each night. It is named in AGENT_GUIDE.md in the repo, so every agent knows.",
  badWriter: "Use letters, digits, spaces and . _ - only, up to 40 characters.",
  setupPrompt: "Setup prompt",
  setupPromptHint: "Paste it into an AI agent on your PC or phone. Give that agent access to this repo only.",
  setupNeedsRepo: "Connect GitHub to get the setup prompt.",
  copyPrompt: "Copy prompt", promptCopied: "Prompt copied.",
  agentPrompt: (repo: string) =>
    `My calendar lives in the private GitHub repo ${repo}. Before reading or changing any event, task or diary, read AGENT_GUIDE.md in that repo and follow it exactly. ` +
    `Start every commit message with your name (e.g. "Pickle: add dentist appointment"). ` +
    `If the guide names you as the diary writer, set up a routine that writes the diary of the day that just ended (yesterday) every day at 00:00 in my timezone, as section 8 of the guide says. ` +
    `If you run in a phone app, also set up a routine at 20:00 in my timezone that sends today's checklist so I can check off, change or add items, as section 9 of the guide says. Delete only when I explicitly ask.`,
  opacityHint: "Below 100%, faint text and warning colors turn darker. If the wallpaper makes text hard to read, raise the value.",
  trayNote: "Closing the window sends it to the tray. To quit, choose Quit from the tray icon's menu.",
  localCopy: "Copy on this PC",
  localCopyNote: "Deletes the copy of events and tasks and the sync record in %APPDATA%\\CalForPickle. The connection settings stay.",
  clearLocal: "Delete local copy",
  clearLive: "Uploads changes not yet on GitHub, deletes the copy, then downloads it again from GitHub.",
  clearOffline: "Not connected to GitHub, so deleted events and tasks can't be recovered.",
  clearUnsynced: " Some changes couldn't be uploaded. If the upload fails, they are lost.",
  clearedMsg: "Local copy deleted.",
  keyboard: "Keyboard shortcuts",
  keys: [
    ["Arrow keys", "Move between days (when a day has focus)"],
    ["PageUp / PageDown", "Previous / next month (week in week and 5-week views)"],
    ["Home", "Go to today"],
    ["Enter", "Open the selected day's memo (same as double-click). In the memo: new line"],
    ["↑ / ↓", "Line above / below in a cell"],
    ["Backspace", "Delete an empty line in a cell"],
    ["Tab", "Move to that day's events and tasks (in a cell: save and leave)"],
    ["Space", "Check a task or repeating event done"],
    ["Esc", "Close a dialog; in a cell: save and leave"],
  ],
  closeButton: "Save",

  trayOpen: "Open", trayQuit: "Quit",
};

export const TEXT = { ko, en };
export let lang: Lang = "ko";
/** Current table; a live binding, so components read the new language on their next render. */
export let tr = ko;

export function setLang(l: Lang) {
  lang = l;
  tr = TEXT[l];
  if (typeof document !== "undefined") document.documentElement.lang = l;
}
