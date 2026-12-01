const form = document.querySelector("#question-form");
const question = document.querySelector("#question");
const inputError = document.querySelector("#question-error");
const submit = document.querySelector("#submit");
const submitLabel = document.querySelector("#submit-label");
const panel = document.querySelector("#answer-panel");
const announcement = document.querySelector("#announcement");
const result = document.querySelector("#result");
const sources = document.querySelector("#sources");
const list = document.querySelector("#source-list");

function showResult(message, state, citations = []) {
  const paragraph = document.createElement("p");
  paragraph.className = `response ${state}`;
  const ids = new Set(citations.map((source) => source.id));
  for (const part of message.split(/(\[\d+\])/)) {
    const id = Number(part.slice(1, -1));
    if (/^\[\d+\]$/.test(part) && ids.has(id)) {
      const link = document.createElement("a");
      link.className = "citation";
      link.href = `#source-${id}`;
      link.textContent = id;
      link.setAttribute("aria-label", `답변 출처 ${id}`);
      paragraph.append(link);
    } else {
      paragraph.append(part);
    }
  }
  result.replaceChildren(paragraph);
  panel.hidden = false;
  panel.setAttribute("aria-busy", String(state === "pending"));
  announcement.textContent = citations.length
    ? `답변이 표시됐어요. 출처 ${citations.length}개를 확인할 수 있어요.`
    : message;
}

function renderSources(citations) {
  list.replaceChildren();
  for (const source of citations) {
    const card = document.createElement("li");
    card.id = `source-${source.id}`;
    card.className = "source-card";
    card.tabIndex = -1;

    const top = document.createElement("div");
    top.className = "source-top";
    const number = document.createElement("span");
    number.className = "source-number";
    number.textContent = source.id;
    number.setAttribute("aria-hidden", "true");
    const link = document.createElement("a");
    link.href = source.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = source.item_name;
    const externalIcon = document.createElement("span");
    externalIcon.className = "external-icon";
    externalIcon.setAttribute("aria-hidden", "true");
    link.append(externalIcon);
    top.append(number, link);

    const meta = document.createElement("span");
    meta.className = "source-meta";
    const section = source.section.replace(/[<>]/g, "");
    if (section) meta.append(`${section} · `);
    const revision = document.createElement("time");
    revision.dateTime = source.revision_date;
    revision.textContent = `편람 수정일 ${source.revision_date.replaceAll("-", ".")}`;
    meta.append(revision);

    const details = document.createElement("details");
    const summary = document.createElement("summary");
    summary.textContent = "근거 보기";
    details.addEventListener("toggle", () => {
      summary.textContent = details.open ? "근거 접기" : "근거 보기";
    });
    const excerpt = document.createElement("p");
    excerpt.className = "excerpt";
    excerpt.textContent = source.excerpt;
    details.append(summary, excerpt);
    card.append(top, meta, details);
    list.append(card);
  }
  sources.hidden = citations.length === 0;
}

function clearInputError() {
  inputError.hidden = true;
  question.removeAttribute("aria-invalid");
}

function showPanelOnSmallScreen() {
  const shouldScroll = matchMedia("(max-width: 620px)").matches
    && panel.getBoundingClientRect().top > window.innerHeight - 180;
  if (shouldScroll) panel.scrollIntoView({ block: "start" });
}

result.addEventListener("click", (event) => {
  const citation = event.target.closest(".citation");
  if (!citation) return;
  const card = document.getElementById(citation.hash.slice(1));
  if (card) card.querySelector("details").open = true;
});

document.querySelectorAll(".suggestions button").forEach((button) => {
  button.addEventListener("click", () => {
    question.value = button.textContent.trim();
    clearInputError();
    question.focus();
  });
});
question.addEventListener("input", clearInputError);
question.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (submit.disabled) return;
  const value = question.value.trim();
  if (value.length < 2) {
    inputError.hidden = false;
    question.setAttribute("aria-invalid", "true");
    question.focus();
    return;
  }
  clearInputError();
  if (/^#source-\d+$/.test(location.hash)) {
    history.replaceState(history.state, "", location.pathname + location.search);
  }
  renderSources([]);
  submit.disabled = true;
  submitLabel.textContent = "찾는 중";
  showResult("편람에서 근거를 찾고 있어요.", "pending");
  showPanelOnSmallScreen();
  try {
    const response = await fetch("/api/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: value }),
      signal: AbortSignal.timeout(120000),
    });
    const data = await response.json();
    if (!response.ok) {
      showResult(typeof data.detail === "string" ? data.detail : "질문을 확인해 주세요.", "error");
      return;
    }
    renderSources(data.sources);
    showResult(data.answer, data.status === "answered" ? "answered" : "unanswered", data.sources);
  } catch {
    showResult("서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.", "error");
  } finally {
    submitLabel.textContent = "질문하기";
    submit.disabled = false;
  }
});

fetch("/api/config").then((response) => response.json()).then(({ mode }) => {
  if (mode === "local") {
    const label = document.querySelector("#mode");
    label.textContent = "로컬 검증 환경 · Apple 온디바이스 모델";
    label.hidden = false;
  }
}).catch(() => {});
