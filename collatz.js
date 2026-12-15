const STORAGE_KEY = "collatz-runs";
const MAX_BATCH = 200;

function collatzStep(current) {
    if (current % 2n === 0n) {
        return {
            next: current / 2n,
            expression: `${current} / 2 = ${current / 2n}`
        };
    }

    const next = current * 3n + 1n;
    return {
        next,
        expression: `${current} * 3 + 1 = ${next}`
    };
}

function collatzBigInt(n) {
    let current = BigInt(n);
    const start = current;
    let peak = current;
    const history = [];
    const sequence = [current];

    while (current > 1n) {
        const { next, expression } = collatzStep(current);
        history.push({
            steps: history.length + 1,
            from: current,
            to: next,
            expression
        });
        current = next;
        if (current > peak) {
            peak = current;
        }
        sequence.push(current);
    }

    return {
        start,
        steps: history.length,
        current: 1n,
        peak,
        history,
        sequence
    };
}

function parsePositiveInteger(value) {
    const trimmed = String(value).trim();
    if (!/^[1-9]\d*$/.test(trimmed)) {
        return null;
    }
    return BigInt(trimmed);
}

function parseInputs(raw) {
    const tokens = raw.trim().split(/[\s,]+/).filter(Boolean);
    if (tokens.length === 0) {
        return { error: "1 이상의 정수를 입력하세요." };
    }

    const values = [];

    for (const token of tokens) {
        const rangeMatch = token.match(/^(\d+)-(\d+)$/);
        if (rangeMatch) {
            const from = parsePositiveInteger(rangeMatch[1]);
            const to = parsePositiveInteger(rangeMatch[2]);
            if (from === null || to === null || from > to) {
                return { error: "범위는 작은 수부터 큰 수까지, 1 이상의 정수로 적어 주세요." };
            }
            if (to - from + 1n > BigInt(MAX_BATCH)) {
                return { error: `한 번에 모을 수 있는 범위는 최대 ${MAX_BATCH}개입니다.` };
            }
            for (let n = from; n <= to; n++) {
                values.push(n);
            }
            continue;
        }

        const number = parsePositiveInteger(token);
        if (number === null) {
            return { error: `'${token}'는 계산할 수 없습니다. 양의 정수, 쉼표, 1-20 같은 범위만 사용할 수 있습니다.` };
        }
        values.push(number);
    }

    const seen = new Set();
    const unique = [];
    for (const value of values) {
        const key = String(value);
        if (!seen.has(key)) {
            seen.add(key);
            unique.push(value);
        }
    }

    if (unique.length > MAX_BATCH) {
        return { error: `한 번에 최대 ${MAX_BATCH}개까지 모을 수 있습니다.` };
    }

    return { values: unique };
}

function serializeRun(run) {
    return {
        start: String(run.start),
        steps: run.steps,
        peak: String(run.peak),
        sequence: run.sequence.map(String)
    };
}

function hydrateRun(saved) {
    return {
        start: BigInt(saved.start),
        steps: saved.steps,
        peak: BigInt(saved.peak),
        sequence: saved.sequence.map((value) => BigInt(value))
    };
}

function loadRuns() {
    try {
        const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
        if (!Array.isArray(saved)) {
            return [];
        }
        return saved.map(hydrateRun);
    } catch (error) {
        return [];
    }
}

function saveRuns(runs) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(runs.map(serializeRun)));
}

const calculateButton = document.getElementById("calculate");
const numberInput = document.getElementById("number");
const messageBox = document.getElementById("message");
const resultTable = document.getElementById("resultTable");
const emptyState = document.getElementById("emptyState");
const historyList = document.getElementById("historyList");
const detailSummary = document.getElementById("detailSummary");
const sortBy = document.getElementById("sortBy");
const clearAllButton = document.getElementById("clearAll");
const statCount = document.getElementById("statCount");
const statMaxSteps = document.getElementById("statMaxSteps");
const statMaxPeak = document.getElementById("statMaxPeak");
const comparePanel = document.getElementById("comparePanel");
const compareHint = document.getElementById("compareHint");
const compareBody = document.getElementById("compareBody");
const valueSummary = document.getElementById("valueSummary");
const valueSort = document.getElementById("valueSort");
const valueSearch = document.getElementById("valueSearch");
const valueSearchResult = document.getElementById("valueSearchResult");
const duplicateBox = document.getElementById("duplicateBox");
const valueTable = document.getElementById("valueTable");

let runs = loadRuns();
let selectedStart = runs.length > 0 ? String(runs[runs.length - 1].start) : null;
let comparedStarts = new Set();

function setMessage(text, isError) {
    if (!text) {
        messageBox.hidden = true;
        messageBox.textContent = "";
        messageBox.classList.remove("error");
        return;
    }

    messageBox.hidden = false;
    messageBox.textContent = text;
    messageBox.classList.toggle("error", Boolean(isError));
}

function sequencePreview(sequence) {
    if (sequence.length <= 8) {
        return sequence.map(String).join(" → ");
    }

    const head = sequence.slice(0, 5).map(String).join(" → ");
    return `${head} → ... → ${sequence[sequence.length - 1]}`;
}

function compareRuns(a, b, mode) {
    if (mode === "start") {
        return a.start < b.start ? -1 : a.start > b.start ? 1 : 0;
    }
    if (mode === "steps") {
        return a.steps - b.steps || (a.start < b.start ? -1 : 1);
    }
    if (mode === "peak") {
        return a.peak < b.peak ? -1 : a.peak > b.peak ? 1 : a.steps - b.steps;
    }
    return 0;
}

function getSortedRuns() {
    const mode = sortBy.value;
    if (mode === "added") {
        return [...runs];
    }
    return [...runs].sort((a, b) => compareRuns(a, b, mode));
}

function findRun(startKey) {
    return runs.find((run) => String(run.start) === startKey) || null;
}

function updateStats() {
    statCount.textContent = String(runs.length);

    if (runs.length === 0) {
        statMaxSteps.textContent = "-";
        statMaxPeak.textContent = "-";
        return;
    }

    const longest = runs.reduce((best, run) => (run.steps > best.steps ? run : best), runs[0]);
    const highest = runs.reduce((best, run) => (run.peak > best.peak ? run : best), runs[0]);
    statMaxSteps.textContent = `${longest.steps} (${longest.start})`;
    statMaxPeak.textContent = `${highest.peak} (${highest.start})`;
}

function uniqueValues(sequence) {
    const seen = new Set();
    const values = [];

    sequence.forEach((value) => {
        const key = String(value);
        if (!seen.has(key)) {
            seen.add(key);
            values.push(value);
        }
    });

    return values;
}

function sequenceHas(sequence, value) {
    return sequence.some((item) => item === value);
}

function firstIndexOf(sequence, value) {
    return sequence.findIndex((item) => item === value);
}

function chipList(values) {
    if (values.length === 0) {
        return "<p class=\"compare-note\">없음</p>";
    }

    return `<div class="compare-chips">${values.map((value) => `<span>${value}</span>`).join("")}</div>`;
}

function pairList(run, otherSequence) {
    const items = run.sequence
        .map((value, index) => {
            const shared = sequenceHas(otherSequence, value) ? "is-shared" : "";
            return `<li class="${shared}">${value}</li>`;
        })
        .join("");

    return `<div class="pair-box">
        <h3>${run.start} 과정</h3>
        <ol class="pair-list">${items}</ol>
    </div>`;
}

function renderCompare() {
    const selected = runs.filter((run) => comparedStarts.has(String(run.start)));
    compareBody.innerHTML = "";

    if (selected.length === 0) {
        compareHint.textContent = "목록의 비교 칸에서 결과 두 개를 체크하세요.";
        return;
    }

    if (selected.length === 1) {
        compareHint.textContent = `${selected[0].start}만 골랐습니다. 비교할 결과를 하나 더 체크하세요.`;
        return;
    }

    if (selected.length > 2) {
        compareHint.textContent = "두 과정끼리 비교하려면 결과를 두 개만 체크하세요.";
        return;
    }

    const [left, right] = selected;
    const leftUnique = uniqueValues(left.sequence);
    const rightUnique = uniqueValues(right.sequence);
    const common = leftUnique.filter((value) => sequenceHas(right.sequence, value));
    const onlyLeft = leftUnique.filter((value) => !sequenceHas(right.sequence, value));
    const onlyRight = rightUnique.filter((value) => !sequenceHas(left.sequence, value));
    const firstShared = left.sequence.find((value) => sequenceHas(right.sequence, value));
    const leftPos = firstShared === undefined ? "-" : firstIndexOf(left.sequence, firstShared) + 1;
    const rightPos = firstShared === undefined ? "-" : firstIndexOf(right.sequence, firstShared) + 1;

    compareHint.textContent = `${left.start} 과정과 ${right.start} 과정을 비교합니다. 하늘색으로 칠한 수는 두 과정에 모두 나온 수입니다.`;
    compareBody.innerHTML = `
        <div class="compare-summary">
            <div>
                <span>단계</span>
                <strong>${left.start}: ${left.steps} · ${right.start}: ${right.steps}</strong>
            </div>
            <div>
                <span>최댓값</span>
                <strong>${left.start}: ${left.peak} · ${right.start}: ${right.peak}</strong>
            </div>
            <div>
                <span>공통으로 나온 수</span>
                <strong>${common.length}개</strong>
            </div>
            <div>
                <span>처음 겹치는 수</span>
                <strong>${firstShared ?? "-"} · ${left.start}의 ${leftPos}번째 · ${right.start}의 ${rightPos}번째</strong>
            </div>
        </div>
        <p class="compare-note">두 과정에 모두 나온 수</p>
        ${chipList(common)}
        <p class="compare-note">${left.start}에만 나온 수</p>
        ${chipList(onlyLeft)}
        <p class="compare-note">${right.start}에만 나온 수</p>
        ${chipList(onlyRight)}
        <div class="pair-grid">
            ${pairList(left, right.sequence)}
            ${pairList(right, left.sequence)}
        </div>
    `;
}

function renderTable() {
    const sorted = getSortedRuns();
    resultTable.innerHTML = "";
    emptyState.hidden = sorted.length > 0;

    sorted.forEach((run) => {
        const startKey = String(run.start);
        const row = document.createElement("tr");
        row.dataset.start = startKey;
        if (startKey === selectedStart) {
            row.classList.add("selected");
        }

        const checkCell = document.createElement("td");
        checkCell.className = "check-col";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = comparedStarts.has(startKey);
        checkbox.setAttribute("aria-label", `${run.start} 비교에 넣기`);
        checkbox.addEventListener("click", (event) => {
            event.stopPropagation();
        });
        checkbox.addEventListener("change", () => {
            if (checkbox.checked) {
                comparedStarts.add(startKey);
            } else {
                comparedStarts.delete(startKey);
            }
            renderCompare();
        });
        checkCell.appendChild(checkbox);

        const startCell = document.createElement("td");
        startCell.textContent = startKey;
        const stepsCell = document.createElement("td");
        stepsCell.textContent = String(run.steps);
        const peakCell = document.createElement("td");
        peakCell.textContent = String(run.peak);
        const sequenceCell = document.createElement("td");
        sequenceCell.className = "sequence";
        sequenceCell.textContent = sequencePreview(run.sequence);

        row.append(checkCell, startCell, stepsCell, peakCell, sequenceCell);
        row.addEventListener("click", () => {
            selectedStart = startKey;
            renderTable();
            renderDetail();
        });
        resultTable.appendChild(row);
    });
}

function analyzeSequence(sequence) {
    const counts = new Map();

    sequence.forEach((value) => {
        const key = String(value);
        counts.set(key, (counts.get(key) || 0) + 1);
    });

    const duplicates = [...counts.entries()]
        .filter(([, count]) => count > 1)
        .map(([value, count]) => ({ value, count }));

    return {
        counts,
        duplicates,
        uniqueCount: counts.size
    };
}

function compareWithPrevious(sequence, index) {
    if (index === 0) {
        return "시작";
    }

    const previous = sequence[index - 1];
    const current = sequence[index];
    if (current > previous) {
        return `커짐 (+${current - previous})`;
    }
    if (current < previous) {
        return `작아짐 (-${previous - current})`;
    }
    return "같음";
}

function getValueRows(sequence) {
    return sequence.map((value, index) => ({
        index,
        value,
        position: index + 1
    }));
}

function sortValueRows(rows, mode) {
    if (mode === "asc") {
        return [...rows].sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : a.index - b.index));
    }
    if (mode === "desc") {
        return [...rows].sort((a, b) => (a.value > b.value ? -1 : a.value < b.value ? 1 : a.index - b.index));
    }
    return rows;
}

function renderValueAnalysis() {
    valueTable.innerHTML = "";
    valueSearchResult.hidden = true;
    valueSearchResult.textContent = "";
    duplicateBox.innerHTML = "";

    const run = selectedStart ? findRun(selectedStart) : null;
    if (!run) {
        valueSummary.textContent = "목록에서 결과를 누르면 중간값을 비교하고 중복된 수를 찾을 수 있습니다.";
        return;
    }

    const sequence = run.sequence;
    const { counts, duplicates, uniqueCount } = analyzeSequence(sequence);
    const peak = run.peak;
    const searchValue = parsePositiveInteger(valueSearch.value);
    const matchedIndexes = [];

    valueSummary.textContent = `${run.start} 과정에서 나온 수 ${sequence.length}개 · 서로 다른 수 ${uniqueCount}개`;

    if (duplicates.length === 0) {
        duplicateBox.innerHTML = "<strong>중복된 수</strong><br>이 과정에서는 같은 수가 다시 나오지 않았습니다.";
    } else {
        const items = duplicates
            .map(({ value, count }) => `${value} (${count}번)`)
            .join(", ");
        duplicateBox.innerHTML = `<strong>중복된 수</strong><br>${items}`;
    }

    if (valueSearch.value.trim()) {
        if (searchValue === null) {
            valueSearchResult.hidden = false;
            valueSearchResult.textContent = "찾을 수는 1 이상의 정수로 입력하세요.";
        } else {
            sequence.forEach((value, index) => {
                if (value === searchValue) {
                    matchedIndexes.push(index + 1);
                }
            });
            valueSearchResult.hidden = false;
            valueSearchResult.textContent = matchedIndexes.length > 0
                ? `${searchValue} 값은 ${matchedIndexes.join(", ")}번째에 나왔습니다.`
                : `${searchValue} 값은 이 과정에 나오지 않았습니다.`;
        }
    }

    const rows = sortValueRows(getValueRows(sequence), valueSort.value);
    rows.forEach(({ index, value, position }) => {
        const row = document.createElement("tr");
        const count = counts.get(String(value)) || 0;

        if (count > 1) {
            row.classList.add("is-duplicate");
        }
        if (searchValue !== null && value === searchValue) {
            row.classList.add("is-match");
        }
        if (value === peak) {
            row.classList.add("is-peak");
        }

        const positionCell = document.createElement("td");
        positionCell.textContent = `${position}번째`;
        const valueCell = document.createElement("td");
        valueCell.textContent = String(value);
        const parityCell = document.createElement("td");
        parityCell.textContent = value % 2n === 0n ? "짝수" : "홀수";
        const compareCell = document.createElement("td");
        compareCell.textContent = compareWithPrevious(sequence, index);
        const countCell = document.createElement("td");
        countCell.textContent = String(count);

        row.append(positionCell, valueCell, parityCell, compareCell, countCell);
        valueTable.appendChild(row);
    });
}

function renderDetail() {
    historyList.innerHTML = "";
    const run = selectedStart ? findRun(selectedStart) : null;

    if (!run) {
        detailSummary.textContent = "목록에서 결과를 누르면 계산 과정이 나옵니다.";
        renderValueAnalysis();
        return;
    }

    const result = collatzBigInt(run.start);
    detailSummary.textContent = `${run.start} → 1 · 단계 ${run.steps} · 최댓값 ${run.peak}`;

    if (result.history.length === 0) {
        const li = document.createElement("li");
        li.textContent = "입력값이 이미 1입니다.";
        historyList.appendChild(li);
        renderValueAnalysis();
        return;
    }

    result.history.forEach(({ steps, from, to, expression }) => {
        const li = document.createElement("li");
        li.textContent = `step ${steps} : ${expression}  (${from} → ${to})`;
        historyList.appendChild(li);
    });

    renderValueAnalysis();
}

function renderAll() {
    updateStats();
    renderTable();
    renderCompare();
    renderDetail();
}

function addRuns(values) {
    let added = 0;
    let duplicated = 0;
    let lastStart = selectedStart;

    values.forEach((value) => {
        const startKey = String(value);
        if (findRun(startKey)) {
            duplicated += 1;
            lastStart = startKey;
            return;
        }

        const result = collatzBigInt(value);
        runs.push({
            start: result.start,
            steps: result.steps,
            peak: result.peak,
            sequence: result.sequence
        });
        added += 1;
        lastStart = startKey;
    });

    selectedStart = lastStart;
    saveRuns(runs);
    renderAll();

    if (added === 0 && duplicated > 0) {
        setMessage("이미 모아 둔 값입니다. 목록에서 바로 비교할 수 있습니다.");
        return;
    }

    const extra = duplicated > 0 ? ` 이미 있던 ${duplicated}개는 건너뛰었습니다.` : "";
    setMessage(`${added}개 결과를 목록에 모았습니다.${extra}`);
}

function calculate() {
    const parsed = parseInputs(numberInput.value);
    if (parsed.error) {
        setMessage(parsed.error, true);
        return;
    }

    addRuns(parsed.values);
}

calculateButton.addEventListener("click", calculate);
numberInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
        calculate();
    }
});
sortBy.addEventListener("change", renderTable);
valueSort.addEventListener("change", renderValueAnalysis);
valueSearch.addEventListener("input", renderValueAnalysis);
clearAllButton.addEventListener("click", () => {
    runs = [];
    selectedStart = null;
    comparedStarts = new Set();
    valueSearch.value = "";
    saveRuns(runs);
    setMessage("");
    renderAll();
});

renderAll();
