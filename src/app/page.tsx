"use client";

import { useState, useEffect } from "react";
import type { ReactNode } from "react";

type ViewKey = "convert" | "history";
type IntentKey = "refine" | "generate";
type ModeKey = "general" | "email" | "linkedin" | "linkedinPost";
type ToneKey = "polite" | "business" | "concise" | "soft";
type IconName =
  | "check"
  | "copy"
  | "history"
  | "message"
  | "spark"
  | "arrow"
  | "trash";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

type ConvertResponse = {
  variants: Record<ToneKey, string>;
  analysis: {
    politenessScore: number;
    clarityIndex: number;
    toneProfile: string;
  };
  keyImprovements: string[];
  subject?: string; // 이메일 모드일 때만 채워짐
};

type HistoryItem = {
  id: string;
  title: string;
  mode: string;
  tone: string;
  date: string;
};

type HistoryDetail = HistoryItem & {
  audience: string;
  situation: string;
  originalMessage: string;
  variants: Record<ToneKey, string>;
  analysis: ConvertResponse["analysis"];
  keyImprovements: string[];
  subject?: string;
};

const modes: Array<{ key: ModeKey; label: string; description: string }> = [
  { key: "general", label: "일반", description: "업무·학교·일상 메신저" },
  { key: "email", label: "이메일", description: "제목·인사·서명을 갖춘 이메일" },
  { key: "linkedin", label: "링크드인", description: "리크루터에게 보내는 1:1 메시지" },
  {
    key: "linkedinPost",
    label: "감성글",
    description: "링크드인 감성 과장체 공개 게시물 🚀",
  },
];

const toneOptions: Array<{ key: ToneKey; label: string; note: string }> = [
  { key: "polite", label: "공손", note: "추천" },
  { key: "business", label: "비즈니스", note: "업무용" },
  { key: "concise", label: "간결", note: "짧게" },
  { key: "soft", label: "부드럽게", note: "관계 유지" },
];

// '써주기' 모드 목적 빠른 선택
const purposePresets = [
  "네트워킹 인사",
  "리크루터 연락",
  "추천서 요청",
  "커피챗 요청",
  "면접 일정 조율",
  "협업 제안",
];

function formatDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });
}

function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  const common = {
    className,
    fill: "none",
    stroke: "currentColor",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    strokeWidth: 2,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  };

  const paths: Record<IconName, ReactNode> = {
    check: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m8.5 12.5 2.2 2.2 4.8-5.4" />
      </>
    ),
    copy: (
      <>
        <path d="M8 8h10v12H8Z" />
        <path d="M6 16H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </>
    ),
    history: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7" />
        <path d="M3 4v5h5" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    message: (
      <>
        <path d="M5 5h14v10H8l-3 3Z" />
        <path d="M8 9h8" />
        <path d="M8 12h5" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 1.7 5.3L19 10l-5.3 1.7L12 17l-1.7-5.3L5 10l5.3-1.7Z" />
        <path d="m19 16 .8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8Z" />
      </>
    ),
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    trash: (
      <>
        <path d="M4 7h16" />
        <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
        <path d="M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13" />
      </>
    ),
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function SegToggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ key: T; label: string; sub?: string }>;
  value: T;
  onChange: (key: T) => void;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-[#f2f4f6] p-1">
      {options.map((item) => {
        const active = value === item.key;
        return (
          <button
            key={item.key}
            type="button"
            onClick={() => onChange(item.key)}
            className={`rounded-xl px-3 py-2.5 text-sm font-bold transition ${
              active
                ? "bg-white text-[#191f28] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                : "text-[#8b95a1] hover:text-[#4e5968]"
            }`}
          >
            {item.label}
            {item.sub ? (
              <span
                className={`ml-1 text-xs font-semibold ${
                  active ? "text-[#3182f6]" : "text-[#b0b8c1]"
                }`}
              >
                {item.sub}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function CopyButton({
  text,
  variant = "ghost",
}: {
  text: string;
  variant?: "ghost" | "soft";
}) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard?.writeText(text);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1200);
      }}
      className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition ${
        copied
          ? "bg-[#e8f3ff] text-[#3182f6]"
          : variant === "soft"
            ? "bg-[#f2f4f6] text-[#4e5968] hover:bg-[#e9ecf0]"
            : "text-[#4e5968] hover:bg-[#f2f4f6]"
      }`}
    >
      <Icon name={copied ? "check" : "copy"} className="h-4 w-4" />
      {copied ? "복사됨" : "복사"}
    </button>
  );
}

function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-3xl border border-[#f0f1f3] bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.04)] sm:p-7 ${className}`}
    >
      {children}
    </section>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <label className="mb-2 block text-sm font-bold text-[#4e5968]">
      {children}
    </label>
  );
}

function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-md bg-[#eaecef] ${className}`} />
  );
}

export default function Home() {
  const [view, setView] = useState<ViewKey>("convert");
  const [intent, setIntent] = useState<IntentKey>("refine");
  const [mode, setMode] = useState<ModeKey>("general");
  const [tone, setTone] = useState<ToneKey>("polite");
  const [audience, setAudience] = useState("회사");
  const [customAudience, setCustomAudience] = useState("");
  const [situation, setSituation] = useState("");
  const [message, setMessage] = useState("");
  const [purpose, setPurpose] = useState("");

  // 백엔드 변환 결과
  const [variants, setVariants] = useState<Record<ToneKey, string> | null>(null);
  const [analysisData, setAnalysisData] =
    useState<ConvertResponse["analysis"] | null>(null);
  const [keyImprovements, setKeyImprovements] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // 이력
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedHistory, setSelectedHistory] = useState<HistoryDetail | null>(
    null,
  );
  const [detailLoading, setDetailLoading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const audienceLabel = audience === "직접 입력" ? customAudience : audience;
  const result = variants ? variants[tone] : "";

  // 채널(모드) 변경 시 이전 결과·입력·폼 선택을 초기화 (새 채널을 깨끗한 상태로 시작)
  function changeMode(next: ModeKey) {
    setMode(next);
    setVariants(null);
    setAnalysisData(null);
    setKeyImprovements([]);
    setSubject("");
    setErrorMsg(null);
    setMessage("");
    setPurpose("");
    setSituation("");
    setAudience("회사");
    setCustomAudience("");
    setTone("polite");
  }

  async function handleConvert() {
    if (intent === "refine" && !message.trim()) {
      setErrorMsg("다듬을 원문 메시지를 입력해 주세요.");
      return;
    }
    if (intent === "generate" && !purpose.trim() && !situation.trim()) {
      setErrorMsg("목적이나 상황 중 하나는 입력해 주세요.");
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_BASE}/api/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intent,
          mode,
          audience: audienceLabel.trim() || "상대 미지정",
          situation,
          purpose: intent === "generate" ? purpose : "",
          message: intent === "refine" ? message : "",
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        throw new Error(err?.message ?? "변환에 실패했습니다.");
      }
      const data: ConvertResponse = await res.json();
      setVariants(data.variants);
      setAnalysisData(data.analysis);
      setKeyImprovements(data.keyImprovements ?? []);
      setSubject(data.subject ?? "");
      setTone("polite");
    } catch (e) {
      setErrorMsg(
        e instanceof Error ? e.message : "변환 중 오류가 발생했습니다.",
      );
    } finally {
      setLoading(false);
    }
  }

  async function openHistoryDetail(id: string) {
    setDetailLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/history/${id}`);
      if (!res.ok) throw new Error("detail");
      const data: HistoryDetail = await res.json();
      setSelectedHistory(data);
    } catch {
      setSelectedHistory(null);
    } finally {
      setDetailLoading(false);
    }
  }

  async function deleteHistory(id: string) {
    if (!window.confirm("이 이력을 삭제할까요?")) return;
    setDeletingId(id);
    try {
      const res = await fetch(`${API_BASE}/api/history/${id}`, {
        method: "DELETE",
      });
      if (!res.ok && res.status !== 404) throw new Error("delete");
      setHistory((prev) => prev.filter((h) => h.id !== id));
      setSelectedHistory((prev) => (prev?.id === id ? null : prev));
    } catch {
      window.alert("삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setDeletingId(null);
    }
  }

  // 이력 탭으로 전환 시 백엔드에서 불러오기
  useEffect(() => {
    if (view !== "history") return;
    let active = true;
    setHistoryLoading(true);
    fetch(`${API_BASE}/api/history`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("history"))))
      .then((data: HistoryItem[]) => {
        if (active) setHistory(data);
      })
      .catch(() => {
        if (active) setHistory([]);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [view]);

  const analysisItems = [
    {
      label: "예의 점수",
      value: analysisData ? String(analysisData.politenessScore) : "-",
      unit: analysisData ? "점" : "",
    },
    {
      label: "명확성 지수",
      value: analysisData ? String(analysisData.clarityIndex) : "-",
      unit: analysisData ? "점" : "",
    },
    {
      label: "톤 프로필",
      value: analysisData ? analysisData.toneProfile : "-",
      unit: "",
    },
  ];

  const inputClass =
    "h-13 w-full rounded-2xl border border-transparent bg-[#f2f4f6] px-4 text-[15px] font-medium text-[#191f28] outline-none transition placeholder:text-[#b0b8c1] focus:border-[#3182f6] focus:bg-white";

  return (
    <main className="min-h-screen bg-[#f2f4f6] text-[#191f28]">
      {/* Top bar */}
      <header className="sticky top-0 z-10 border-b border-[#ededf0] bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1120px] items-center justify-between px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-[#3182f6] text-white">
              <Icon name="spark" className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <p className="text-[15px] font-extrabold tracking-tight">톤앤매너</p>
              <p className="text-[11px] font-semibold text-[#8b95a1]">
                AI 말투 변환
              </p>
            </div>
          </div>

          <nav className="flex items-center gap-1 rounded-full bg-[#f2f4f6] p-1">
            {(
              [
                { key: "convert", label: "변환" },
                { key: "history", label: "이력" },
              ] as Array<{ key: ViewKey; label: string }>
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setView(tab.key)}
                className={`rounded-full px-5 py-2 text-sm font-bold transition ${
                  view === tab.key
                    ? "bg-white text-[#191f28] shadow-[0_1px_3px_rgba(0,0,0,0.08)]"
                    : "text-[#8b95a1] hover:text-[#4e5968]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-[1120px] px-5 py-8 sm:py-10">
        {view === "convert" ? (
          <>
            {/* Hero */}
            <div className="mb-8">
              <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[32px]">
                상황에 딱 맞는 말투로
                <br />
                다시 써드릴게요
              </h1>
              <p className="mt-2 text-[15px] font-medium text-[#8b95a1]">
                상대와 상황만 알려주면, 보내기 좋은 메시지로 바꿔드려요.
              </p>
            </div>

            <div className="grid gap-5 lg:grid-cols-2">
              {/* Input */}
              <Card>
                <FieldLabel>무엇을 도와드릴까요?</FieldLabel>
                <SegToggle
                  options={[
                    { key: "refine" as IntentKey, label: "메시지 다듬기" },
                    { key: "generate" as IntentKey, label: "처음부터 써주기" },
                  ]}
                  value={intent}
                  onChange={setIntent}
                />

                <div className="mt-6">
                  <FieldLabel>어떤 채널인가요?</FieldLabel>
                  <SegToggle
                    options={modes.map((m) => ({ key: m.key, label: m.label }))}
                    value={mode}
                    onChange={changeMode}
                  />
                  <p className="mt-2 text-xs font-medium text-[#8b95a1]">
                    {modes.find((m) => m.key === mode)?.description}
                  </p>
                </div>

                <div className="mt-6">
                  <FieldLabel>누구에게 보내나요?</FieldLabel>
                  <select
                    value={audience}
                    onChange={(event) => setAudience(event.target.value)}
                    className={`${inputClass} appearance-none bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22 fill=%22none%22 stroke=%22%238b95a1%22 stroke-width=%222%22 stroke-linecap=%22round%22 stroke-linejoin=%22round%22><path d=%22m6 9 6 6 6-6%22/></svg>')] bg-[length:20px_20px] bg-[right_1rem_center] bg-no-repeat pr-11`}
                  >
                    {[
                      "회사",
                      "교수님",
                      "선배",
                      "친구",
                      "리크루터",
                      "면접관",
                      "고객·거래처",
                      "직접 입력",
                    ].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>

                  {audience === "직접 입력" && (
                    <input
                      value={customAudience}
                      onChange={(event) => setCustomAudience(event.target.value)}
                      className={`${inputClass} mt-2.5`}
                      placeholder="상대를 입력하세요"
                    />
                  )}
                </div>

                <div className="mt-6">
                  <FieldLabel>어떤 상황인가요?</FieldLabel>
                  <input
                    value={situation}
                    onChange={(event) => setSituation(event.target.value)}
                    className={inputClass}
                    placeholder="예: 팀원에게 내일까지 업무 검토를 부탁해야 함"
                  />
                </div>

                {intent === "refine" ? (
                  <div className="mt-6">
                    <div className="mb-2 flex items-center justify-between">
                      <FieldLabel>원문 메시지</FieldLabel>
                      <span className="text-xs font-semibold text-[#b0b8c1]">
                        {message.length}자
                      </span>
                    </div>
                    <textarea
                      value={message}
                      onChange={(event) => setMessage(event.target.value)}
                      className="min-h-[180px] w-full resize-none rounded-2xl border border-transparent bg-[#f2f4f6] p-4 text-[15px] font-medium leading-7 text-[#191f28] outline-none transition placeholder:text-[#b0b8c1] focus:border-[#3182f6] focus:bg-white"
                      placeholder="바꾸고 싶은 메시지를 붙여넣으세요"
                    />
                  </div>
                ) : (
                  <div className="mt-6">
                    <FieldLabel>무엇을 전하고 싶나요? (목적)</FieldLabel>
                    <div className="mb-2.5 flex flex-wrap gap-1.5">
                      {purposePresets.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPurpose(preset)}
                          className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                            purpose === preset
                              ? "bg-[#3182f6] text-white"
                              : "bg-[#f2f4f6] text-[#4e5968] hover:bg-[#e9ecf0]"
                          }`}
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <textarea
                      value={purpose}
                      onChange={(event) => setPurpose(event.target.value)}
                      className="min-h-[120px] w-full resize-none rounded-2xl border border-transparent bg-[#f2f4f6] p-4 text-[15px] font-medium leading-7 text-[#191f28] outline-none transition placeholder:text-[#b0b8c1] focus:border-[#3182f6] focus:bg-white"
                      placeholder="위에서 고르거나 직접 입력 — 예: 커피챗 요청, 추천서 부탁"
                    />
                    <p className="mt-2 text-xs font-medium text-[#b0b8c1]">
                      원문 없이 상대·상황·목적만으로 메시지를 새로 써드려요.
                    </p>
                  </div>
                )}

                <div className="mt-5 flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      intent === "refine" ? setMessage("") : setPurpose("")
                    }
                    className="h-13 rounded-2xl bg-[#f2f4f6] px-5 text-[15px] font-bold text-[#4e5968] transition hover:bg-[#e9ecf0]"
                  >
                    지우기
                  </button>
                  <button
                    type="button"
                    onClick={handleConvert}
                    disabled={loading}
                    className="flex h-13 flex-1 items-center justify-center gap-1.5 rounded-2xl bg-[#3182f6] text-[15px] font-bold text-white transition hover:bg-[#1b6fe0] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading
                      ? intent === "refine"
                        ? "다듬는 중..."
                        : "작성 중..."
                      : intent === "refine"
                        ? "다듬기"
                        : "써주기"}
                    {!loading && <Icon name="arrow" className="h-[18px] w-[18px]" />}
                  </button>
                </div>

                {errorMsg && (
                  <p className="mt-3 text-sm font-semibold text-[#f04452]">
                    {errorMsg}
                  </p>
                )}
              </Card>

              {/* Result */}
              <div className="space-y-5">
                <Card>
                  <div className="mb-4 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-bold text-[#8b95a1]">변환 결과</p>
                      <p className="text-[17px] font-extrabold">
                        {audienceLabel || "상대 미입력"}에게
                      </p>
                    </div>
                    <span className="rounded-full bg-[#e8f3ff] px-3 py-1.5 text-xs font-bold text-[#3182f6]">
                      {toneOptions.find((t) => t.key === tone)?.label}
                    </span>
                  </div>

                  <SegToggle
                    options={toneOptions.map((t) => ({
                      key: t.key,
                      label: t.label,
                    }))}
                    value={tone}
                    onChange={setTone}
                  />

                  {subject && !loading && (
                    <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl border border-[#e8f3ff] bg-[#f5f9ff] p-4">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#3182f6]">제목</p>
                        <p className="mt-1 text-[15px] font-bold text-[#191f28]">
                          {subject}
                        </p>
                      </div>
                      <CopyButton text={subject} variant="soft" />
                    </div>
                  )}

                  <div className="mt-4 rounded-2xl bg-[#f8f9fa] p-5">
                    {loading ? (
                      <div className="space-y-2.5">
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-4 w-[92%]" />
                        <Skeleton className="h-4 w-[78%]" />
                      </div>
                    ) : (
                      <p
                        className={`text-[16px] leading-8 ${
                          result ? "text-[#191f28]" : "text-[#b0b8c1]"
                        }`}
                      >
                        {result ||
                          "왼쪽에 메시지를 입력하고 ‘변환하기’를 누르면 결과가 여기에 표시됩니다."}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 flex items-center gap-2">
                    <CopyButton
                      text={subject ? `제목: ${subject}\n\n${result}` : result}
                      variant="soft"
                    />
                  </div>
                </Card>

                <Card>
                  <p className="mb-4 text-sm font-bold text-[#8b95a1]">분석</p>
                  <div className="grid grid-cols-3 gap-3">
                    {analysisItems.map((item) => (
                      <div
                        key={item.label}
                        className="rounded-2xl bg-[#f8f9fa] px-4 py-4 text-center"
                      >
                        <p className="text-xs font-bold text-[#8b95a1]">
                          {item.label}
                        </p>
                        {loading ? (
                          <Skeleton className="mx-auto mt-2 h-6 w-12" />
                        ) : (
                          <p className="mt-1.5 text-xl font-extrabold text-[#191f28]">
                            {item.value}
                            {item.unit ? (
                              <span className="ml-0.5 text-sm font-bold text-[#b0b8c1]">
                                {item.unit}
                              </span>
                            ) : null}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>

                {loading ? (
                  <Card>
                    <Skeleton className="mb-3 h-4 w-28" />
                    <ul className="space-y-2.5">
                      {[0, 1, 2].map((i) => (
                        <li key={i} className="flex items-center gap-2.5">
                          <Skeleton className="h-5 w-5 shrink-0 rounded-full" />
                          <Skeleton className="h-4 w-full" />
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : keyImprovements.length > 0 ? (
                  <Card>
                    <p className="mb-3 text-sm font-bold text-[#8b95a1]">
                      {intent === "refine" ? "이렇게 다듬었어요" : "이렇게 썼어요"}
                    </p>
                    <ul className="space-y-2.5">
                      {keyImprovements.map((tip, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e8f3ff] text-[#3182f6]">
                            <Icon name="check" className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[14px] leading-6 text-[#4e5968]">
                            {tip}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </Card>
                ) : null}
              </div>
            </div>

          </>
        ) : (
          <>
            <div className="mb-6">
              <h1 className="text-[26px] font-extrabold leading-tight tracking-tight sm:text-[30px]">
                변환 이력
              </h1>
              <p className="mt-2 text-[15px] font-medium text-[#8b95a1]">
                최근에 변환한 메시지를 확인하세요.
              </p>
            </div>

            <Card className="!p-3">
              {historyLoading ? (
                <p className="px-4 py-10 text-center text-sm font-medium text-[#8b95a1]">
                  불러오는 중...
                </p>
              ) : history.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm font-medium text-[#8b95a1]">
                  아직 변환 이력이 없어요.
                </p>
              ) : (
                <ul className="divide-y divide-[#f2f4f6]">
                  {history.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => openHistoryDetail(item.id)}
                        className="flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left transition hover:bg-[#f8f9fa]"
                      >
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#e8f3ff] text-[#3182f6]">
                          <Icon name="message" className="h-5 w-5" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[15px] font-bold text-[#191f28]">
                            {item.title || "(제목 없음)"}
                          </p>
                          <p className="mt-0.5 text-[13px] font-medium text-[#8b95a1]">
                            {item.mode} · {item.tone} · {formatDate(item.date)}
                          </p>
                        </div>
                        <Icon
                          name="arrow"
                          className="h-5 w-5 shrink-0 text-[#c4cad2]"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </div>

      {/* 이력 상세 모달 */}
      {(selectedHistory || detailLoading) && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-5"
          onClick={() => setSelectedHistory(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-[640px] overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading || !selectedHistory ? (
              <p className="py-16 text-center text-sm font-medium text-[#8b95a1]">
                불러오는 중...
              </p>
            ) : (
              <>
                <div className="mb-5 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[19px] font-extrabold leading-snug">
                      {selectedHistory.title || "(제목 없음)"}
                    </p>
                    <p className="mt-1 text-[13px] font-medium text-[#8b95a1]">
                      {selectedHistory.mode} · {selectedHistory.audience} ·{" "}
                      {formatDate(selectedHistory.date)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => deleteHistory(selectedHistory.id)}
                      disabled={deletingId === selectedHistory.id}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#fdecee] px-3 py-2 text-sm font-bold text-[#f04452] transition hover:bg-[#fbdde0] disabled:opacity-50"
                    >
                      <Icon name="trash" className="h-4 w-4" />
                      {deletingId === selectedHistory.id ? "삭제 중..." : "삭제"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedHistory(null)}
                      className="rounded-xl bg-[#f2f4f6] px-3 py-2 text-sm font-bold text-[#4e5968] transition hover:bg-[#e9ecf0]"
                    >
                      닫기
                    </button>
                  </div>
                </div>

                {selectedHistory.situation ? (
                  <div className="mb-4">
                    <p className="mb-1.5 text-xs font-bold text-[#8b95a1]">상황</p>
                    <p className="text-[15px] text-[#4e5968]">
                      {selectedHistory.situation}
                    </p>
                  </div>
                ) : null}

                {selectedHistory.subject ? (
                  <div className="mb-4">
                    <p className="mb-1.5 text-xs font-bold text-[#3182f6]">제목</p>
                    <p className="text-[15px] font-bold text-[#191f28]">
                      {selectedHistory.subject}
                    </p>
                  </div>
                ) : null}

                {selectedHistory.originalMessage ? (
                  <div className="mb-4">
                    <p className="mb-1.5 text-xs font-bold text-[#8b95a1]">원문</p>
                    <div className="rounded-2xl bg-[#f8f9fa] p-4">
                      <p className="text-[15px] leading-7 text-[#191f28]">
                        {selectedHistory.originalMessage}
                      </p>
                    </div>
                  </div>
                ) : null}

                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-bold text-[#8b95a1]">변환 결과</p>
                  <div className="flex gap-1.5 text-[11px] font-bold">
                    <span className="rounded-md bg-[#e8f3ff] px-2 py-0.5 text-[#3182f6]">
                      예의 {selectedHistory.analysis.politenessScore}
                    </span>
                    <span className="rounded-md bg-[#e8f3ff] px-2 py-0.5 text-[#3182f6]">
                      명확성 {selectedHistory.analysis.clarityIndex}
                    </span>
                    <span className="rounded-md bg-[#e8f3ff] px-2 py-0.5 text-[#3182f6]">
                      {selectedHistory.analysis.toneProfile}
                    </span>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  {toneOptions.map((item) => (
                    <div key={item.key} className="rounded-2xl bg-[#f8f9fa] p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-[14px] font-bold text-[#191f28]">
                          {item.label}
                        </span>
                        <CopyButton text={selectedHistory.variants[item.key]} />
                      </div>
                      <p className="text-sm leading-7 text-[#4e5968]">
                        {selectedHistory.variants[item.key]}
                      </p>
                    </div>
                  ))}
                </div>

                {selectedHistory.keyImprovements?.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-bold text-[#8b95a1]">
                      개선 포인트
                    </p>
                    <ul className="space-y-2">
                      {selectedHistory.keyImprovements.map((tip, i) => (
                        <li key={i} className="flex gap-2.5">
                          <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[#e8f3ff] text-[#3182f6]">
                            <Icon name="check" className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[14px] leading-6 text-[#4e5968]">
                            {tip}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
