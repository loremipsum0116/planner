import React, { useEffect, useMemo, useRef, useState } from "react";

/**
 * Germany Masters Planner (CBNU CSE daytime edition)
 *
 * Refactor goals:
 * - safer local date handling for deadlines
 * - browser-friendly single file for Vite / React static hosting
 * - clearer distinction between live progress vs. graduation projection
 * - export / import progress so hosted usage is easier across browsers
 * - cleaner data model and more consistent school metadata
 *
 * NOTE:
 * This remains a planning / self-audit tool.
 * Final recognition is always decided by each admission committee.
 */

const STORAGE_VERSION = 4;
const STORAGE_KEY = "cbnu-germany-planner-v4";

const CBNU_TOTAL_DEGREE_CREDITS = 140;
const FULL_TIME_4Y_ECTS = 240;
const ECTS_PER_CBNU_CREDIT = FULL_TIME_4Y_ECTS / CBNU_TOTAL_DEGREE_CREDITS;

const APP_INFO = {
  title: "독일 석사 통합 플래너",
  subtitle: "플랜 A/B 진행표 · 학교별 요건 · CBNU 주간 컴퓨터공학과 과목 기준 ECTS 체크",
  storageLabel: "브라우저 로컬 저장(localStorage)",
};

const SCHOOL_META = {
  "H-BRS": {
    color: "#3b82f6",
    note: "CS 90 ECTS 이상 + 영어 B2+ + qualification list 기반.",
    detail:
      "CS 90 ECTS는 주간 컴퓨터공학과 전공과목 다수를 누적해야 넘는 broad-content 트래커로 보는 것이 안전합니다.",
    tracked: true,
  },
  FAU: {
    color: "#06b6d4",
    note: "과목구성 5버킷 + thesis-equivalent 12 ECTS + screening test + non-EU GRE/GATE.",
    detail:
      "추천 번들: C/C++프로그래밍, 데이터구조, 알고리즘, 프로그래밍언어론, 이산수학, 오토마타이론, 논리회로및설계, 선형대수학, 응용수학, 머신러닝수학, 데이터베이스시스템, 소프트웨어공학, 산학프로젝트, 캡스톤디자인, 창업파일럿프로젝트. 단, 일부 버킷은 같은 과목이 중복 설명에 쓰일 수 있어 실제 심사에서는 별도 설명이 필요할 수 있습니다.",
    tracked: true,
  },
  DIT: {
    color: "#e11d48",
    note: "AI/DS 18 ECTS + admission test. German A1 타이밍은 공식 문서 상충 가능성 전제.",
    detail:
      "추천 번들: 인공지능, 머신러닝, 인공신경망, 자연언어처리, 데이터마이닝, 머신러닝수학.",
    tracked: true,
  },
  "TH Köln": {
    color: "#8b5cf6",
    note: "관련 80 ECTS + 2단계 선발 + 지원 그룹별 창구 분리.",
    detail: "관련 80 ECTS도 broad-content 트래커로 보는 것이 안전합니다.",
    tracked: true,
  },
  Hof: {
    color: "#f97316",
    note: "총 210 ECTS 또는 equivalent 라인 + TOEFL 90/IELTS 6.5 + German A1.",
    detail:
      "Hof는 총 210 ECTS 또는 equivalent 라인이 핵심입니다. 다만 planner 환산값은 졸업 가정 기반 self-audit용이고, 공식 equivalence 확정은 학교 최종 판단입니다.",
    tracked: true,
  },
  BTU: {
    color: "#22c55e",
    note: "현재 이 앱에서는 세부 ECTS 카드 없이 서류/영어 트랙용 메모만 유지.",
    detail:
      "플랜 아이템에는 포함돼 있지만, 학교별 상세 requirement card는 아직 구현되지 않았습니다.",
    tracked: false,
  },
  Fulda: {
    color: "#f59e0b",
    note: "현재 이 앱에서는 세부 ECTS 카드 없이 서류/언어 트랙용 메모만 유지.",
    detail:
      "플랜 아이템에는 포함돼 있지만, 학교별 상세 requirement card는 아직 구현되지 않았습니다.",
    tracked: false,
  },
  "FH Dortmund": {
    color: "#a855f7",
    note: "현재 이 앱에서는 세부 ECTS 카드 없이 영어/지원 일정 메모만 유지.",
    detail:
      "플랜 아이템에는 포함돼 있지만, 학교별 상세 requirement card는 아직 구현되지 않았습니다.",
    tracked: false,
  },
};

const CBNU_COURSES = [
  { id: "dm", code: "5110005", name: "이산수학", credits: 3, format: "3-3-0", bucket: ["fau-theory", "fau-math"] },
  { id: "cpp", code: "5110007", name: "C/C++프로그래밍", credits: 3, format: "3-2-2", bucket: ["fau-prog", "hbrs-cs", "thk-cs"] },
  { id: "ds", code: "5110014", name: "데이터구조", credits: 3, format: "3-3-0", bucket: ["fau-prog", "hbrs-cs", "thk-cs"] },
  { id: "net", code: "5110032", name: "컴퓨터네트워크", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "automata", code: "5110127", name: "오토마타이론", credits: 3, format: "3-3-0", bucket: ["fau-theory"] },
  { id: "logic", code: "5110128", name: "논리회로및설계", credits: 3, format: "3-2-2", bucket: ["fau-theory"], confidence: "borderline" },
  { id: "linear", code: "5110013", name: "선형대수학", credits: 3, format: "3-3-0", bucket: ["fau-math"] },
  { id: "arch", code: "5110011", name: "컴퓨터구조", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "os", code: "5110016", name: "운영체제", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "pl", code: "5110018", name: "프로그래밍언어론", credits: 3, format: "3-3-0", bucket: ["fau-prog"] },
  { id: "mlmath", code: "5110168", name: "머신러닝수학", credits: 3, format: "3-3-0", bucket: ["fau-math", "dit-aids"] },
  { id: "appliedmath", code: "5110109", name: "응용수학", credits: 3, format: "3-3-0", bucket: ["fau-math"] },
  { id: "algo", code: "5110099", name: "알고리즘", credits: 3, format: "3-3-0", bucket: ["fau-prog", "hbrs-cs", "thk-cs"] },
  { id: "micro", code: "5110107", name: "마이크로프로세서", credits: 3, format: "3-2-2", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "infosec", code: "5110108", name: "정보보호", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "se", code: "5110085", name: "소프트웨어공학", credits: 3, format: "3-3-0", bucket: ["fau-se", "hbrs-cs", "thk-cs"] },
  { id: "db", code: "5110025", name: "데이터베이스시스템", credits: 3, format: "3-3-0", bucket: ["fau-db", "hbrs-cs", "thk-cs"] },
  { id: "ai", code: "5110134", name: "인공지능", credits: 3, format: "3-3-0", bucket: ["dit-aids", "hbrs-cs", "thk-cs"] },
  { id: "interlink", code: "5110133", name: "산학프로젝트(종합설계)", credits: 3, format: "3-2-2", bucket: ["fau-se", "fau-thesis"] },
  { id: "capstone", code: "5110135", name: "캡스톤디자인", credits: 2, format: "2-0-4", bucket: ["fau-thesis"] },
  { id: "ml", code: "5110136", name: "머신러닝", credits: 3, format: "3-3-0", bucket: ["dit-aids"] },
  { id: "cps", code: "5110137", name: "사이버물리시스템", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "dist", code: "5110089", name: "분산컴퓨팅시스템", credits: 3, format: "3-3-0", bucket: ["hbrs-cs", "thk-cs"] },
  { id: "ann", code: "5110140", name: "인공신경망", credits: 3, format: "3-3-0", bucket: ["dit-aids"] },
  { id: "nlp", code: "5110141", name: "자연언어처리", credits: 3, format: "3-3-0", bucket: ["dit-aids"] },
  { id: "dmine", code: "5110142", name: "데이터마이닝", credits: 3, format: "3-3-0", bucket: ["dit-aids"] },
  { id: "pilot", code: "5110165", name: "창업파일럿프로젝트(캡스톤디자인)", credits: 2, format: "2-0-4", bucket: ["fau-thesis"] },
];

const BROAD_CS_IDS = CBNU_COURSES.filter((course) => !["capstone", "pilot"].includes(course.id)).map((course) => course.id);

const REQUIREMENTS = [
  {
    id: "hbrs-cs90",
    uni: "H-BRS",
    title: "CS content 90 ECTS 이상",
    shortTitle: "CS 90 ECTS",
    target: 90,
    courseIds: BROAD_CS_IDS,
    type: "sum",
    confidence: "high",
    note: "주간 컴퓨터공학과 전공과목만 합산한 보수적 트래커입니다. 실제 심사는 committee가 내용 적합성을 함께 봅니다.",
  },
  {
    id: "thk-cs80",
    uni: "TH Köln",
    title: "관련 informatics / information-science 80 ECTS 이상",
    shortTitle: "관련 80 ECTS",
    target: 80,
    courseIds: BROAD_CS_IDS,
    type: "sum",
    confidence: "high",
    note: "주간 컴퓨터공학과 전공과목만 합산한 보수적 트래커입니다.",
  },
  {
    id: "dit-aids18",
    uni: "DIT",
    title: "AI / Data Science 18 ECTS 이상",
    shortTitle: "AI/DS 18 ECTS",
    target: 18,
    courseIds: ["ai", "ml", "ann", "nlp", "dmine", "mlmath"],
    type: "sum",
    confidence: "high",
    note: "AID는 AI/DS 18 ECTS를 요구하므로, 관련 전공과목 묶음으로 계산합니다.",
  },
  {
    id: "fau-prog",
    uni: "FAU",
    title: "Programming & Algorithmics 20 ECTS",
    shortTitle: "Prog 20",
    target: 20,
    courseIds: ["cpp", "ds", "algo", "pl"],
    type: "sum",
    confidence: "high",
    note: "3학점 과목 4개 = 약 20.57 ECTS.",
  },
  {
    id: "fau-theory",
    uni: "FAU",
    title: "Theoretical CS & Logic 15 ECTS",
    shortTitle: "Theory 15",
    target: 15,
    courseIds: ["dm", "automata", "logic"],
    type: "sum",
    confidence: "medium",
    caution: "동일 과목을 다른 FAU 버킷 설명에도 재사용하고 있어 실제 심사에서는 별도 소명이 필요할 수 있습니다.",
    note: "논리회로및설계는 'logic' 쪽에 넣은 planner 해석입니다. 최종 인정은 FAU 심사 재량이라 수동 설명이 필요할 수 있습니다.",
  },
  {
    id: "fau-db",
    uni: "FAU",
    title: "Databases & Conceptual Modelling 5 ECTS",
    shortTitle: "DB 5",
    target: 5,
    courseIds: ["db"],
    type: "sum",
    confidence: "high",
    note: "데이터베이스시스템 1과목만으로 약 5.14 ECTS.",
  },
  {
    id: "fau-math",
    uni: "FAU",
    title: "Mathematics of CS 20 ECTS",
    shortTitle: "Math 20",
    target: 20,
    courseIds: ["linear", "appliedmath", "mlmath", "dm"],
    type: "sum",
    confidence: "medium",
    caution: "이산수학은 이론 영역 설명과도 겹칠 수 있어 실제 서류에서는 수학/이론 분류 근거를 따로 준비하는 편이 안전합니다.",
    note: "이산수학을 수학 영역에 배치한 planner 해석입니다.",
  },
  {
    id: "fau-se",
    uni: "FAU",
    title: "Software Engineering 10 ECTS",
    shortTitle: "SE 10",
    target: 10,
    courseIds: ["se", "interlink"],
    type: "sum",
    confidence: "high",
    caution: "산학프로젝트는 thesis-equivalent 설명에도 같이 쓰이므로 실제 심사에서는 중복 인정이 제한될 수 있습니다.",
    note: "소프트웨어공학 + 산학프로젝트로 약 10.29 ECTS.",
  },
  {
    id: "fau-thesis",
    uni: "FAU",
    title: "Bachelor's thesis 또는 동등 12 ECTS",
    shortTitle: "Thesis 12",
    target: 12,
    courseIds: ["interlink", "capstone", "pilot"],
    type: "sum",
    confidence: "medium",
    caution: "동등 논문 인정 자체는 학교 재량이며, 같은 과목을 다른 버킷과 동시에 충분히 받아줄지는 별도 판단입니다.",
    note: "산학프로젝트(3) + 캡스톤디자인(2) + 창업파일럿프로젝트(2) = 7 CBNU credits ≈ 12.00 ECTS. thesis-equivalent 인정은 FAU의 최종 판단입니다.",
  },
  {
    id: "hof-total",
    uni: "Hof",
    title: "총 210 ECTS 또는 equivalent 라인",
    shortTitle: "210 line",
    fixedValue: ectsFromCredits(CBNU_TOTAL_DEGREE_CREDITS),
    target: 210,
    type: "fixed",
    confidence: "medium",
    projection: true,
    note: "주간 컴퓨터공학과 표준 졸업 140학점 기준 planner 환산값은 약 240 ECTS입니다. 이 값은 현재 진도율이 아니라 졸업 가정 기반 self-audit 값입니다.",
  },
];

const PLAN_A_ITEMS = [
  {
    id: "a-toefl-reg",
    cat: "영어",
    label: "TOEFL iBT 첫 응시 등록",
    deadline: "2026-07-15",
    detail: "H-BRS 7월, DIT/Hof 10~11월 전에 영어 트랙을 여는 핵심 선행조건.",
    satisfies: ["H-BRS 영어", "Hof 영어", "FAU 영어", "BTU 영어", "TH Köln 영어", "Fulda 영어"],
  },
  {
    id: "a-toefl-score",
    cat: "영어",
    label: "TOEFL 90+ 확보",
    deadline: "2026-09-30",
    detail: "Hof 90, H-BRS B2+, FAU 80, BTU 79, TH Köln 80, Fulda 85를 한 번에 커버하는 통합 기준선.",
    satisfies: ["Hof", "H-BRS", "FAU", "BTU", "TH Köln", "Fulda", "FH Dortmund"],
  },
  {
    id: "a-a1-start",
    cat: "독일어",
    label: "German A1 학습 시작",
    deadline: "2026-06-30",
    detail: "Hof 때문에 실전 요구조건. DIT는 A1 타이밍이 문서별로 다르게 읽힐 수 있어 병행 준비가 안전.",
    satisfies: ["Hof A1", "DIT A1 대비"],
  },
  {
    id: "a-a1-cert",
    cat: "독일어",
    label: "German A1 취득",
    deadline: "2026-10-31",
    detail: "Hof 지원용 직접 충족. DIT 문서 상충 대응용 버퍼.",
    satisfies: ["Hof A1", "DIT A1 대비", "Fulda A1"],
  },
  {
    id: "a-cv-ml",
    cat: "서류",
    label: "CV + Motivation Letter 완료",
    deadline: "2026-06-30",
    detail: "H-BRS를 포함한 다수 학교의 공통 기본서류.",
    satisfies: ["H-BRS 서류", "FAU 기본서류", "Hof 기본서류"],
  },
  {
    id: "a-cbnu-bundles",
    cat: "CBNU 과목",
    label: "CBNU ECTS 번들 점검 완료",
    deadline: "2026-08-31",
    detail: "CBNU 주간 컴퓨터공학과 과목 기준으로 H-BRS / TH Köln / DIT / FAU의 ECTS 번들 충족 여부를 점검.",
    requirementIds: ["hbrs-cs90", "dit-aids18", "fau-prog", "fau-theory", "fau-db", "fau-math", "fau-se", "fau-thesis", "hof-total"],
    satisfies: ["H-BRS ECTS", "DIT ECTS", "FAU ECTS", "Hof 총량"],
  },
  {
    id: "a-hbrs-apply",
    cat: "H-BRS",
    label: "H-BRS SS 지원 완료",
    deadline: "2026-07-15",
    detail: "비자 필요 + 해외 학위 지원자는 uni-assist 5/15–7/15.",
    satisfies: ["H-BRS 실제 지원"],
  },
  {
    id: "a-dit-apply",
    cat: "DIT",
    label: "DIT 3월 시작 트랙 지원",
    deadline: "2026-11-01",
    detail: "AID는 DIT 시작 경로 10/1–11/1. A1은 문서 상충 가능성을 감안해 미리 준비.",
    satisfies: ["DIT 실제 지원"],
  },
  {
    id: "a-hof-apply",
    cat: "Hof",
    label: "Hof SS 지원",
    deadline: "2026-11-30",
    detail: "non-EU-category 11/5–11/30. TOEFL 90 + German A1 + 210 ECTS/equivalent 라인을 함께 점검.",
    satisfies: ["Hof 실제 지원"],
  },
];

const PLAN_B_ITEMS = [
  {
    id: "b-toefl-score",
    cat: "영어",
    label: "TOEFL 90+ 확정",
    deadline: "2027-01-31",
    detail: "플랜 B 다학교 병렬 지원의 통합 기준선.",
    satisfies: ["FAU", "H-BRS", "BTU", "TH Köln", "Fulda", "FH Dortmund", "Hof"],
  },
  {
    id: "b-a1-cert",
    cat: "독일어",
    label: "German A1 취득",
    deadline: "2027-01-31",
    detail: "Hof / Fulda 대비. DIT 문서 상충 대응용 버퍼.",
    satisfies: ["Hof A1", "Fulda A1", "DIT A1 대비"],
  },
  {
    id: "b-cbnu-bundles",
    cat: "CBNU 과목",
    label: "CBNU ECTS 번들 점검 완료",
    deadline: "2026-10-31",
    detail: "FAU / H-BRS / TH Köln / DIT 기준으로 주간 컴퓨터공학과 과목 번들을 채웠는지 확인.",
    requirementIds: ["hbrs-cs90", "thk-cs80", "dit-aids18", "fau-prog", "fau-theory", "fau-db", "fau-math", "fau-se", "fau-thesis", "hof-total"],
    satisfies: ["FAU ECTS", "H-BRS ECTS", "TH Köln ECTS", "DIT ECTS", "Hof 총량"],
  },
  {
    id: "b-fau-screen",
    cat: "FAU",
    label: "FAU screening test 준비",
    deadline: "2027-04-14",
    tentative: true,
    detail: "과목구성 최소요건 + thesis-equivalent 설명문과 함께 준비. 날짜는 planner용 예상선이며, 실제 2027/28 일정은 공식 공지로 재확인 필요.",
    satisfies: ["FAU screening"],
  },
  {
    id: "b-gre",
    cat: "FAU",
    label: "GRE/GATE 완료",
    deadline: "2027-03-31",
    tentative: true,
    detail: "WS 2026/27부터 non-EU는 GRE 또는 comparable test가 요구됨. 시점은 planner 버퍼용 목표일입니다.",
    satisfies: ["FAU standardized test"],
  },
  {
    id: "b-fau-apply",
    cat: "FAU",
    label: "FAU 지원 완료",
    deadline: "2027-05-31",
    tentative: true,
    detail: "Campo, hard copy 불요. 현재 공개된 최근 cycle을 바탕으로 둔 planner용 예상 마감선이며, 실제 2027/28 창구는 공식 공지 재확인 필요.",
    satisfies: ["FAU 실제 지원"],
  },
  {
    id: "b-hbrs-ws",
    cat: "H-BRS",
    label: "H-BRS WS 지원 완료",
    deadline: "2027-02-15",
    tentative: true,
    detail: "최근 cycle 패턴 기반 planner용 예상선이므로 실제 공지 재확인 필요.",
    satisfies: ["H-BRS 실제 지원"],
  },
  {
    id: "b-thk-apply",
    cat: "TH Köln",
    label: "TH Köln 지원 완료",
    deadline: "2027-04-30",
    tentative: true,
    detail: "비EU/비EEA + HZB·1st degree 모두 EU/EEA 밖인 그룹 기준의 최근 cycle 흐름을 반영한 planner용 예상선입니다.",
    satisfies: ["TH Köln 실제 지원"],
  },
  {
    id: "b-dit-usb",
    cat: "DIT USB",
    label: "DIT USB 9월 시작 경로 지원",
    deadline: "2027-01-19",
    tentative: true,
    detail: "USB 시작 경로는 별도 기준과 시험구성을 다시 확인해야 합니다. 날짜도 planner용 예상선입니다.",
    satisfies: ["DIT USB 실제 지원"],
  },
];

const SUMMARY_ITEMS = [
  "CBNU 주간 컴퓨터공학과 표준 졸업 140학점을 4년 ECTS 240 기준으로 환산해 1학점≈1.714 ECTS로 계산합니다.",
  "2학점 과목≈3.43 ECTS, 3학점 과목≈5.14 ECTS, 15학점 인턴십≈25.71 ECTS입니다.",
  "소프트웨어학과 / 소프트웨어학부 / 야간과정 과목은 제외했습니다.",
  "FAU 일부 버킷은 같은 과목을 설명에 재사용하므로 실제 서류에서는 과목분류 근거를 따로 준비하는 편이 안전합니다.",
  "FAU thesis-equivalent 12 ECTS는 산학프로젝트(3) + 캡스톤디자인(2) + 창업파일럿프로젝트(2) = 12.00 ECTS가 되도록 구성했습니다.",
  "Hof 210 ECTS 라인은 현재 진척이 아니라 졸업 가정 기반 self-audit projection입니다.",
  "배포 후에도 사용 데이터는 기본적으로 현재 브라우저 localStorage에 저장됩니다. 다른 브라우저나 기기로 옮기려면 내보내기/가져오기를 사용하세요.",
  "2027 지원 마감일 일부는 planner용 예상선이므로 실제 intake 공지는 지원 직전에 다시 확인해야 합니다.",
];

const S = {
  page: {
    minHeight: "100vh",
    background: "#090b10",
    color: "#cbd5e1",
    fontFamily:
      "Inter, Pretendard, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
    padding: 16,
    boxSizing: "border-box",
  },
  max: { maxWidth: 1160, margin: "0 auto" },
  mono: {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', monospace",
  },
  card: {
    background: "#10131c",
    border: "1px solid #1b2130",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    boxShadow: "0 10px 30px rgba(0,0,0,0.18)",
  },
};

function ectsFromCredits(credits) {
  return credits * ECTS_PER_CBNU_CREDIT;
}

function fmtECTS(value) {
  return (Math.round(value * 100) / 100).toFixed(2).replace(/\.00$/, "");
}

function chipStyle(bg, color) {
  return {
    display: "inline-block",
    padding: "2px 8px",
    borderRadius: 999,
    background: bg,
    color,
    fontSize: 10,
    fontWeight: 700,
    lineHeight: "18px",
    whiteSpace: "nowrap",
  };
}

function clampPct(value) {
  return Math.max(0, Math.min(100, value));
}

function pct(done, total) {
  return total ? Math.round((done / total) * 100) : 0;
}

function parseDeadlineToLocalEnd(dateString) {
  if (!dateString) return null;
  const [year, month, day] = dateString.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day, 23, 59, 59, 999);
}

function isOverdue(deadline) {
  const localEnd = parseDeadlineToLocalEnd(deadline);
  return localEnd ? localEnd.getTime() < Date.now() : false;
}

function safeParseJSON(raw, fallback) {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function loadState() {
  if (typeof window === "undefined") {
    return { version: STORAGE_VERSION, checked: {}, doneCourses: {}, expanded: {} };
  }

  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw) {
    const parsed = safeParseJSON(raw, null);
    if (parsed && typeof parsed === "object") {
      return {
        version: STORAGE_VERSION,
        checked: parsed.checked || {},
        doneCourses: parsed.doneCourses || {},
        expanded: parsed.expanded || {},
      };
    }
  }

  const legacyRaw = window.localStorage.getItem("cbnu-germany-planner-v3");
  if (legacyRaw) {
    const legacy = safeParseJSON(legacyRaw, null);
    if (legacy && typeof legacy === "object") {
      return {
        version: STORAGE_VERSION,
        checked: legacy.checked || {},
        doneCourses: legacy.doneCourses || {},
        expanded: legacy.expanded || {},
      };
    }
  }

  return { version: STORAGE_VERSION, checked: {}, doneCourses: {}, expanded: {} };
}

function saveState(state) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: STORAGE_VERSION, ...state }));
}

function groupByCat(items) {
  const grouped = new Map();
  for (const item of items) {
    if (!grouped.has(item.cat)) grouped.set(item.cat, []);
    grouped.get(item.cat).push(item);
  }
  return Array.from(grouped.entries()).map(([cat, list]) => ({ cat, items: list }));
}

function exportPlannerData(data) {
  const payload = {
    exportedAt: new Date().toISOString(),
    storageVersion: STORAGE_VERSION,
    ...data,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `cbnu-planner-backup-${new Date().toISOString().slice(0, 10)}.json`;
  anchor.click();
  URL.revokeObjectURL(url);
}

function Progress({ value, color = "#3b82f6", height = 8 }) {
  return (
    <div style={{ width: "100%", height, background: "#1c2333", borderRadius: height / 2, overflow: "hidden" }}>
      <div
        style={{
          width: `${clampPct(value)}%`,
          height: "100%",
          background: color,
          transition: "width .25s ease",
        }}
      />
    </div>
  );
}

function SectionTitle({ color, title, extra }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
      <div style={{ width: 4, height: 18, borderRadius: 4, background: color }} />
      <div style={{ fontSize: 14, fontWeight: 800, color: "#f1f5f9" }}>{title}</div>
      {extra ? <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>{extra}</div> : null}
    </div>
  );
}

function RequirementBadges({ requirementIds, requirementStatus }) {
  if (!requirementIds?.length) return null;
  return (
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
      {requirementIds.map((id) => {
        const current = requirementStatus[id];
        if (!current) return null;

        const label = current.projection
          ? `${current.uni} · ${current.shortTitle} ${fmtECTS(current.current)}/${fmtECTS(current.target)}`
          : current.met
            ? `${current.uni} · ${current.shortTitle} ✓`
            : `${current.uni} · ${current.shortTitle} ${fmtECTS(current.current)}/${fmtECTS(current.target)}`;

        const bg = current.projection ? "#3f2a06" : current.met ? "#064e3b" : "#3f1d1d";
        const color = current.projection ? "#fbbf24" : current.met ? "#6ee7b7" : "#fca5a5";

        return (
          <span key={id} style={chipStyle(bg, color)}>
            {label}
          </span>
        );
      })}
    </div>
  );
}

function CheckItem({ item, done, onToggle, expanded, onExpand, requirementStatus }) {
  const overdue = !done && isOverdue(item.deadline);

  return (
    <div style={{ padding: "8px 0", borderBottom: "1px solid #161b27" }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
        <button
          onClick={onToggle}
          style={{
            width: 20,
            height: 20,
            borderRadius: 6,
            marginTop: 2,
            cursor: "pointer",
            border: `1.5px solid ${done ? "#34d399" : overdue ? "#f87171" : "#334155"}`,
            background: done ? "#052e26" : "transparent",
            color: done ? "#34d399" : "#94a3b8",
          }}
          aria-label={`${item.label} ${done ? "완료 취소" : "완료 표시"}`}
        >
          {done ? "✓" : ""}
        </button>

        <div style={{ flex: 1 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <div
              style={{
                fontSize: 13,
                fontWeight: 700,
                color: done ? "#6b7280" : "#e2e8f0",
                textDecoration: done ? "line-through" : "none",
              }}
            >
              {item.label}
            </div>

            {item.deadline ? <span style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>~ {item.deadline}</span> : null}
            {item.tentative ? <span style={chipStyle("#172554", "#93c5fd")}>예상 일정</span> : null}
            {overdue ? <span style={chipStyle("#3f1d1d", "#fca5a5")}>기한 초과</span> : null}
          </div>

          {item.satisfies?.length ? (
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
              {item.satisfies.map((entry) => (
                <span key={entry} style={chipStyle("#1e293b", "#93c5fd")}>
                  {entry}
                </span>
              ))}
            </div>
          ) : null}

          <RequirementBadges requirementIds={item.requirementIds} requirementStatus={requirementStatus} />

          <button
            onClick={onExpand}
            style={{
              marginTop: 6,
              fontSize: 11,
              color: "#94a3b8",
              background: "transparent",
              border: "none",
              padding: 0,
              cursor: "pointer",
            }}
          >
            {expanded ? "접기 ▲" : "상세 보기 ▼"}
          </button>

          {expanded ? (
            <div
              style={{
                marginTop: 8,
                padding: 10,
                borderRadius: 8,
                background: "#0d1017",
                borderLeft: "3px solid #334155",
                fontSize: 12,
                color: "#94a3b8",
                lineHeight: 1.7,
              }}
            >
              {item.detail}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CourseItem({ course, done, onToggle }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", borderBottom: "1px solid #161b27" }}>
      <button
        onClick={onToggle}
        style={{
          width: 20,
          height: 20,
          borderRadius: 6,
          cursor: "pointer",
          border: `1.5px solid ${done ? "#34d399" : "#334155"}`,
          background: done ? "#052e26" : "transparent",
          color: done ? "#34d399" : "#94a3b8",
        }}
        aria-label={`${course.name} ${done ? "완료 취소" : "완료 표시"}`}
      >
        {done ? "✓" : ""}
      </button>

      <div style={{ flex: 1 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0" }}>{course.name}</span>
          <span style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>{course.code}</span>
          <span style={chipStyle("#1e293b", "#cbd5e1")}>{course.credits}학점</span>
          <span style={chipStyle("#1e293b", "#fbbf24")}>{fmtECTS(ectsFromCredits(course.credits))} ECTS</span>
          <span style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>{course.format}</span>
          {course.confidence === "borderline" ? <span style={chipStyle("#3f2a06", "#fbbf24")}>배치 해석 주의</span> : null}
        </div>
      </div>
    </div>
  );
}

function RequirementCard({ req, doneCourses }) {
  const matchedCourses = req.courseIds?.map((id) => CBNU_COURSES.find((course) => course.id === id)).filter(Boolean) || [];

  const current =
    req.type === "fixed"
      ? req.fixedValue
      : matchedCourses.filter((course) => doneCourses[course.id]).reduce((sum, course) => sum + ectsFromCredits(course.credits), 0);

  const totalPotential =
    req.type === "fixed"
      ? req.fixedValue
      : matchedCourses.reduce((sum, course) => sum + ectsFromCredits(course.credits), 0);

  const met = current >= req.target;
  const accent = req.projection ? "#f59e0b" : met ? "#10b981" : "#3b82f6";

  return (
    <div style={{ ...S.card, borderColor: req.projection ? "#3f2a06" : met ? "#064e3b" : "#1b2130" }}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
        <span style={{ ...S.mono, fontSize: 11, fontWeight: 800, color: "#94a3b8" }}>{req.uni}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: "#f1f5f9" }}>{req.title}</span>
        <span style={chipStyle(req.projection ? "#3f2a06" : met ? "#064e3b" : "#172554", req.projection ? "#fbbf24" : met ? "#6ee7b7" : "#93c5fd")}>
          {req.projection ? "졸업 가정값" : met ? "충족" : "미충족"}
        </span>
        <span style={chipStyle("#1e293b", "#cbd5e1")}>신뢰도 {req.confidence}</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10, marginBottom: 10 }}>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>{req.projection ? "예상" : "현재"}</div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{fmtECTS(current)} ECTS</div>
        </div>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>기준</div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{fmtECTS(req.target)} ECTS</div>
        </div>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>{req.type === "fixed" ? "환산값" : "이 번들 총량"}</div>
          <div style={{ fontSize: 18, fontWeight: 900 }}>{fmtECTS(totalPotential)} ECTS</div>
        </div>
      </div>

      <Progress value={(current / req.target) * 100} color={accent} />

      <div style={{ marginTop: 8, fontSize: 12, color: "#94a3b8", lineHeight: 1.7 }}>{req.note}</div>
      {req.caution ? (
        <div style={{ marginTop: 8, fontSize: 12, color: "#fbbf24", lineHeight: 1.7 }}>
          주의: {req.caution}
        </div>
      ) : null}

      {req.type !== "fixed" ? (
        <div style={{ marginTop: 10 }}>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b", marginBottom: 6 }}>추천 / 필수 번들 과목</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {matchedCourses.map((course) => {
              const complete = !!doneCourses[course.id];
              return (
                <span key={course.id} style={chipStyle(complete ? "#064e3b" : "#1e293b", complete ? "#6ee7b7" : "#cbd5e1")}>
                  {course.name} ({course.credits}학점 / {fmtECTS(ectsFromCredits(course.credits))} ECTS)
                </span>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OverviewCard({ doneCourses }) {
  const completedCourses = CBNU_COURSES.filter((course) => doneCourses[course.id]);
  const totalCredits = completedCourses.reduce((sum, course) => sum + course.credits, 0);
  const totalECTS = ectsFromCredits(totalCredits);

  return (
    <div style={{ ...S.card, background: "#0d1017" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 10 }}>
        <div>
          <h2 style={{ fontSize: 18, fontWeight: 900, margin: 0, color: "#f1f5f9" }}>CBNU CSE → ECTS 환산 기준</h2>
          <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>
            주간 컴퓨터공학과 표준 졸업 140학점 ≈ 4년 풀타임 240 ECTS 기준
          </div>
        </div>

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span style={chipStyle("#172554", "#93c5fd")}>1학점 = {fmtECTS(ECTS_PER_CBNU_CREDIT)} ECTS</span>
          <span style={chipStyle("#1e293b", "#fbbf24")}>2학점 ≈ {fmtECTS(ectsFromCredits(2))}</span>
          <span style={chipStyle("#1e293b", "#fbbf24")}>3학점 ≈ {fmtECTS(ectsFromCredits(3))}</span>
          <span style={chipStyle("#1e293b", "#fbbf24")}>15학점 ≈ {fmtECTS(ectsFromCredits(15))}</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>완료 체크된 과목 합계</div>
          <div style={{ fontSize: 20, fontWeight: 900 }}>{totalCredits} 학점</div>
        </div>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>환산 ECTS</div>
          <div style={{ fontSize: 20, fontWeight: 900 }}>{fmtECTS(totalECTS)} ECTS</div>
        </div>
        <div>
          <div style={{ ...S.mono, fontSize: 10, color: "#64748b" }}>전체 학위 환산선</div>
          <div style={{ fontSize: 20, fontWeight: 900 }}>{fmtECTS(ectsFromCredits(CBNU_TOTAL_DEGREE_CREDITS))} ECTS</div>
        </div>
      </div>
    </div>
  );
}

function ActionBar({ checked, doneCourses, expanded, setChecked, setDoneCourses, setExpanded }) {
  const fileInputRef = useRef(null);

  const buttonStyle = {
    padding: "8px 12px",
    borderRadius: 10,
    cursor: "pointer",
    border: "1px solid #263042",
    background: "#10131c",
    color: "#cbd5e1",
    fontSize: 12,
    fontWeight: 700,
  };

  const handleExport = () => {
    exportPlannerData({ checked, doneCourses, expanded });
  };

  const handleImportClick = () => fileInputRef.current?.click();

  const handleImportChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const parsed = safeParseJSON(String(reader.result || ""), null);
      if (!parsed) {
        window.alert("가져오기 실패: JSON 파일을 읽을 수 없습니다.");
        return;
      }

      setChecked(parsed.checked || {});
      setDoneCourses(parsed.doneCourses || {});
      setExpanded(parsed.expanded || {});
      window.alert("가져오기 완료: 현재 브라우저 데이터로 반영했습니다.");
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const handleReset = () => {
    const ok = window.confirm("체크 상태와 과목 상태를 모두 초기화할까요?");
    if (!ok) return;
    setChecked({});
    setDoneCourses({});
    setExpanded({});
  };

  return (
    <div style={{ ...S.card, background: "#0d1017" }}>
      <SectionTitle color="#10b981" title="데이터 관리" />
      <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.7, marginBottom: 10 }}>
        이 앱은 기본적으로 <strong style={{ color: "#e2e8f0" }}>{APP_INFO.storageLabel}</strong> 방식입니다. 같은 URL이라도 브라우저를 바꾸거나 기기를 바꾸면 진행 상태가 자동 동기화되지는 않습니다.
        대신 내보내기/가져오기로 옮길 수 있습니다.
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={handleExport} style={buttonStyle}>진행상황 내보내기</button>
        <button onClick={handleImportClick} style={buttonStyle}>진행상황 가져오기</button>
        <button onClick={handleReset} style={{ ...buttonStyle, borderColor: "#4b1d1d", color: "#fca5a5" }}>전체 초기화</button>
      </div>

      <input ref={fileInputRef} type="file" accept="application/json" style={{ display: "none" }} onChange={handleImportChange} />
    </div>
  );
}

function SchoolCards({ openSchool, setOpenSchool }) {
  return (
    <>
      {Object.entries(SCHOOL_META).map(([uni, info]) => (
        <div
          key={uni}
          onClick={() => setOpenSchool((prev) => (prev === uni ? null : uni))}
          style={{ ...S.card, cursor: "pointer", borderLeft: `4px solid ${info.color}` }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
            <div>
              <div style={{ ...S.mono, fontSize: 12, fontWeight: 900, color: info.color }}>{uni}</div>
              <div style={{ fontSize: 13, color: "#e2e8f0", marginTop: 4 }}>{info.note}</div>
              <div style={{ marginTop: 6 }}>
                <span style={chipStyle(info.tracked ? "#064e3b" : "#172554", info.tracked ? "#6ee7b7" : "#93c5fd")}>
                  {info.tracked ? "상세 추적 구현됨" : "요약 메모만 구현"}
                </span>
              </div>
            </div>
            <div style={{ fontSize: 12, color: "#64748b" }}>{openSchool === uni ? "▲" : "▼"}</div>
          </div>

          {openSchool === uni ? (
            <div style={{ marginTop: 10, fontSize: 12, color: "#94a3b8", lineHeight: 1.7 }}>{info.detail}</div>
          ) : null}
        </div>
      ))}
    </>
  );
}

export default function App() {
  const persisted = useMemo(() => loadState(), []);

  const [tab, setTab] = useState("planA");
  const [checked, setChecked] = useState(() => persisted.checked || {});
  const [doneCourses, setDoneCourses] = useState(() => persisted.doneCourses || {});
  const [expanded, setExpanded] = useState(() => persisted.expanded || {});
  const [openSchool, setOpenSchool] = useState(null);

  useEffect(() => {
    saveState({ checked, doneCourses, expanded });
  }, [checked, doneCourses, expanded]);

  const requirementStatus = useMemo(() => {
    const map = {};

    REQUIREMENTS.forEach((req) => {
      const current =
        req.type === "fixed"
          ? req.fixedValue
          : (req.courseIds || []).reduce((sum, courseId) => {
              const course = CBNU_COURSES.find((entry) => entry.id === courseId);
              return sum + (course && doneCourses[courseId] ? ectsFromCredits(course.credits) : 0);
            }, 0);

      map[req.id] = {
        uni: req.uni,
        shortTitle: req.shortTitle || req.title,
        current,
        target: req.target,
        met: current >= req.target,
        projection: !!req.projection,
      };
    });

    return map;
  }, [doneCourses]);

  const planAGroups = useMemo(() => groupByCat(PLAN_A_ITEMS), []);
  const planBGroups = useMemo(() => groupByCat(PLAN_B_ITEMS), []);
  const planAPct = pct(PLAN_A_ITEMS.filter((item) => checked[item.id]).length, PLAN_A_ITEMS.length);
  const planBPct = pct(PLAN_B_ITEMS.filter((item) => checked[item.id]).length, PLAN_B_ITEMS.length);

  const tabButton = (key, label, color) => ({
    padding: "7px 14px",
    borderRadius: 10,
    cursor: "pointer",
    border: `1.5px solid ${tab === key ? color : "#1b2130"}`,
    background: tab === key ? `${color}1c` : "#10131c",
    color: tab === key ? color : "#94a3b8",
    fontSize: 12,
    fontWeight: 800,
    ...S.mono,
  });

  const renderPlan = (title, subtitle, items, groups, progress, accent) => (
    <>
      <div style={{ ...S.card, background: "#0d1017" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 8 }}>
          <div>
            <h2 style={{ fontSize: 18, fontWeight: 900, margin: 0, color: "#f1f5f9" }}>{title}</h2>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>{subtitle}</div>
          </div>
          <div style={{ ...S.mono, fontSize: 28, fontWeight: 900, color: "#f1f5f9" }}>{progress}%</div>
        </div>
        <Progress value={progress} color={accent} height={10} />
      </div>

      {groups.map((group) => (
        <div key={group.cat} style={S.card}>
          <SectionTitle
            color={accent}
            title={group.cat}
            extra={`${group.items.filter((item) => checked[item.id]).length}/${group.items.length}`}
          />

          {group.items.map((item) => (
            <CheckItem
              key={item.id}
              item={item}
              done={!!checked[item.id]}
              expanded={!!expanded[item.id]}
              requirementStatus={requirementStatus}
              onToggle={() => setChecked((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
              onExpand={() => setExpanded((prev) => ({ ...prev, [item.id]: !prev[item.id] }))}
            />
          ))}
        </div>
      ))}
    </>
  );

  return (
    <div style={S.page}>
      <div style={S.max}>
        <div style={{ marginBottom: 18 }}>
          <div
            style={{
              ...S.mono,
              fontSize: 10,
              fontWeight: 700,
              letterSpacing: "0.12em",
              color: "#475569",
              textTransform: "uppercase",
              marginBottom: 4,
            }}
          >
            CBNU CSE DAYTIME · ECTS-normalized planner
          </div>

          <h1 style={{ fontSize: 26, fontWeight: 900, margin: "0 0 6px", color: "#f8fafc", letterSpacing: "-0.02em" }}>
            {APP_INFO.title}
          </h1>

          <div style={{ fontSize: 12, color: "#94a3b8", lineHeight: 1.65 }}>{APP_INFO.subtitle}</div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 10, marginBottom: 14 }}>
          <div style={{ ...S.card, padding: 14 }}>
            <div style={{ ...S.mono, fontSize: 10, color: "#f59e0b", fontWeight: 800, marginBottom: 4 }}>PLAN A</div>
            <div style={{ ...S.mono, fontSize: 28, fontWeight: 900 }}>{planAPct}%</div>
            <div style={{ marginTop: 8 }}>
              <Progress value={planAPct} color="#f59e0b" />
            </div>
          </div>

          <div style={{ ...S.card, padding: 14 }}>
            <div style={{ ...S.mono, fontSize: 10, color: "#3b82f6", fontWeight: 800, marginBottom: 4 }}>PLAN B</div>
            <div style={{ ...S.mono, fontSize: 28, fontWeight: 900 }}>{planBPct}%</div>
            <div style={{ marginTop: 8 }}>
              <Progress value={planBPct} color="#3b82f6" />
            </div>
          </div>

          <div style={{ ...S.card, padding: 14 }}>
            <div style={{ ...S.mono, fontSize: 10, color: "#10b981", fontWeight: 800, marginBottom: 4 }}>SAVE MODE</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: "#f1f5f9" }}>{APP_INFO.storageLabel}</div>
            <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 6, lineHeight: 1.6 }}>
              배포 후에도 현재 브라우저에 자동 저장됩니다.
            </div>
          </div>
        </div>

        <ActionBar
          checked={checked}
          doneCourses={doneCourses}
          expanded={expanded}
          setChecked={setChecked}
          setDoneCourses={setDoneCourses}
          setExpanded={setExpanded}
        />

        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
          {[
            ["planA", "플랜 A", "#f59e0b"],
            ["planB", "플랜 B", "#3b82f6"],
            ["cbnu", "CBNU ECTS", "#10b981"],
            ["schools", "학교 요약", "#8b5cf6"],
            ["summary", "요약", "#06b6d4"],
          ].map(([key, label, color]) => (
            <button key={key} onClick={() => setTab(key)} style={tabButton(key, label, color)}>
              {label}
            </button>
          ))}
        </div>

        {tab === "planA"
          ? renderPlan(
              "플랜 A — 2027년 봄 입학",
              "Hof + DIT + H-BRS overlay · 공격형 · 각 체크리스트마다 충족되는 대학/요건 표시",
              PLAN_A_ITEMS,
              planAGroups,
              planAPct,
              "#f59e0b"
            )
          : null}

        {tab === "planB"
          ? renderPlan(
              "플랜 B — 2027년 가을학기 입학",
              "FAU core + H-BRS / TH Köln / DIT USB overlay · 주력 플랜",
              PLAN_B_ITEMS,
              planBGroups,
              planBPct,
              "#3b82f6"
            )
          : null}

        {tab === "cbnu" ? (
          <>
            <OverviewCard doneCourses={doneCourses} />

            <div style={S.card}>
              <h2 style={{ fontSize: 16, fontWeight: 900, margin: "0 0 8px", color: "#f1f5f9" }}>대학별 ECTS 번들 충족 현황</h2>
              <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 10, lineHeight: 1.7 }}>
                아래 카드는 <strong style={{ color: "#e2e8f0" }}>충북대 주간 컴퓨터공학과 과목만</strong>으로 환산한 planner 결과입니다.
                같은 3학점 과목도 1:1로 두지 않고, <strong style={{ color: "#e2e8f0" }}>3학점 ≈ 5.14 ECTS</strong>로 계산합니다.
              </div>

              {REQUIREMENTS.map((req) => (
                <RequirementCard key={req.id} req={req} doneCourses={doneCourses} />
              ))}
            </div>

            <div style={S.card}>
              <h2 style={{ fontSize: 16, fontWeight: 900, margin: "0 0 8px", color: "#f1f5f9" }}>CBNU 주간 컴퓨터공학과 과목 체크리스트</h2>
              <div style={{ fontSize: 12, color: "#94a3b8", marginBottom: 10, lineHeight: 1.7 }}>
                이 섹션은 <strong style={{ color: "#e2e8f0" }}>정규 주간 컴퓨터공학과</strong> 과목만 넣었습니다.
                소프트웨어학과 / 소프트웨어학부 / 야간과정 과목은 제외했습니다.
              </div>

              {CBNU_COURSES.map((course) => (
                <CourseItem
                  key={course.id}
                  course={course}
                  done={!!doneCourses[course.id]}
                  onToggle={() => setDoneCourses((prev) => ({ ...prev, [course.id]: !prev[course.id] }))}
                />
              ))}
            </div>
          </>
        ) : null}

        {tab === "schools" ? <SchoolCards openSchool={openSchool} setOpenSchool={setOpenSchool} /> : null}

        {tab === "summary" ? (
          <div style={S.card}>
            <h2 style={{ fontSize: 16, fontWeight: 900, margin: "0 0 10px", color: "#f1f5f9" }}>핵심 요약</h2>
            {SUMMARY_ITEMS.map((item, index) => (
              <div
                key={index}
                style={{
                  padding: "5px 0 5px 10px",
                  borderLeft: "2px solid #334155",
                  marginBottom: 4,
                  fontSize: 12,
                  color: "#cbd5e1",
                  lineHeight: 1.7,
                }}
              >
                {item}
              </div>
            ))}
          </div>
        ) : null}

        <div style={{ ...S.mono, fontSize: 10, color: "#475569", textAlign: "center", marginTop: 18 }}>
          self-audit only · localStorage auto save · import/export supported
        </div>
      </div>
    </div>
  );
}
