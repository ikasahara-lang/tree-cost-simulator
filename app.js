const defaults = {
  treeCount: 120,
  annualCostPerTree: 18000,
  annualInflation: 2,
  years: 15,
  removalEvents: [
    { year: 1, count: 24, unitCost: 52000, fixedCost: 280000 },
    { year: 8, count: 10, unitCost: 56000, fixedCost: 120000 },
  ],
  pruneEvents: [
    { year: 1, count: 50, unitCost: 16000, reduction: 25, effectYears: 4 },
    { year: 6, count: 40, unitCost: 18000, reduction: 22, effectYears: 4 },
  ],
  plantingEvents: [
    { year: 10, count: 12, unitCost: 38000, fixedCost: 90000 },
  ],
};

const state = structuredClone(defaults);
const tooltip = document.getElementById("chartTooltip");

const yen = new Intl.NumberFormat("ja-JP", {
  style: "currency",
  currency: "JPY",
  maximumFractionDigits: 0,
});
const compactYen = new Intl.NumberFormat("ja-JP", {
  style: "currency",
  currency: "JPY",
  notation: "compact",
  maximumFractionDigits: 1,
});

const fields = () => document.querySelectorAll("[data-field]");
const outputs = () => document.querySelectorAll("[data-output]");

function clone(value) {
  return structuredClone(value);
}

function clampNumber(value, min, max = Infinity) {
  return Math.min(Math.max(Number(value) || 0, min), max);
}

function getEventConfig(type) {
  const configs = {
    removal: {
      listId: "removalEvents",
      eventsKey: "removalEvents",
      title: "伐採",
      addLabel: "伐採",
      countMax: 99999,
    },
    prune: {
      listId: "pruneEvents",
      eventsKey: "pruneEvents",
      title: "強剪定",
      addLabel: "強剪定",
      countMax: 99999,
    },
    planting: {
      listId: "plantingEvents",
      eventsKey: "plantingEvents",
      title: "植栽",
      addLabel: "植栽",
      countMax: 99999,
    },
  };
  return configs[type];
}

function sanitizeEvents() {
  state.treeCount = Math.max(1, Math.round(state.treeCount));
  state.years = Math.max(3, Math.round(state.years));
  state.removalEvents = state.removalEvents.map((event) => ({
    year: Math.round(clampNumber(event.year, 1, state.years)),
    count: Math.round(clampNumber(event.count, 0, 99999)),
    unitCost: Math.round(clampNumber(event.unitCost, 0)),
    fixedCost: Math.round(clampNumber(event.fixedCost, 0)),
  }));
  state.pruneEvents = state.pruneEvents.map((event) => ({
    year: Math.round(clampNumber(event.year, 1, state.years)),
    count: Math.round(clampNumber(event.count, 0, 99999)),
    unitCost: Math.round(clampNumber(event.unitCost, 0)),
    reduction: clampNumber(event.reduction, 0, 80),
    effectYears: Math.round(clampNumber(event.effectYears, 0, state.years)),
  }));
  state.plantingEvents = state.plantingEvents.map((event) => ({
    year: Math.round(clampNumber(event.year, 1, state.years)),
    count: Math.round(clampNumber(event.count, 0, 99999)),
    unitCost: Math.round(clampNumber(event.unitCost, 0)),
    fixedCost: Math.round(clampNumber(event.fixedCost, 0)),
  }));
}

function renderCostEvent(event, index, type) {
  const config = getEventConfig(type);
  return `
    <article class="event-item">
      <div class="event-head">
        <strong>${config.title} ${index + 1}</strong>
        <button class="small-button" type="button" data-action="remove-event" data-type="${type}" data-index="${index}" aria-label="${config.title} ${index + 1}を削除">×</button>
      </div>
      <div class="event-grid">
        <label><span>実施年</span><input data-event="${type}" data-index="${index}" data-key="year" type="number" min="1" max="${state.years}" step="1" value="${event.year}" /></label>
        <label><span>本数</span><input data-event="${type}" data-index="${index}" data-key="count" type="number" min="0" step="1" value="${event.count}" /></label>
        <label><span>単価 / 本</span><input data-event="${type}" data-index="${index}" data-key="unitCost" type="number" min="0" step="1000" value="${event.unitCost}" /></label>
        <label><span>固定費</span><input data-event="${type}" data-index="${index}" data-key="fixedCost" type="number" min="0" step="10000" value="${event.fixedCost}" /></label>
      </div>
    </article>
  `;
}

function renderPruneEvent(event, index) {
  return `
    <article class="event-item">
      <div class="event-head">
        <strong>強剪定 ${index + 1}</strong>
        <button class="small-button" type="button" data-action="remove-event" data-type="prune" data-index="${index}" aria-label="強剪定 ${index + 1}を削除">×</button>
      </div>
      <div class="event-grid">
        <label><span>実施年</span><input data-event="prune" data-index="${index}" data-key="year" type="number" min="1" max="${state.years}" step="1" value="${event.year}" /></label>
        <label><span>本数</span><input data-event="prune" data-index="${index}" data-key="count" type="number" min="0" step="1" value="${event.count}" /></label>
        <label><span>単価 / 本</span><input data-event="prune" data-index="${index}" data-key="unitCost" type="number" min="0" step="1000" value="${event.unitCost}" /></label>
        <label><span>削減率</span><input data-event="prune" data-index="${index}" data-key="reduction" type="number" min="0" max="80" step="1" value="${event.reduction}" /></label>
        <label><span>効果年数</span><input data-event="prune" data-index="${index}" data-key="effectYears" type="number" min="0" step="1" value="${event.effectYears}" /></label>
      </div>
    </article>
  `;
}

function renderEventList(type) {
  const config = getEventConfig(type);
  const list = document.getElementById(config.listId);
  const events = state[config.eventsKey];
  const rows = events
    .map((event, index) => (type === "prune" ? renderPruneEvent(event, index) : renderCostEvent(event, index, type)))
    .join("");
  list.innerHTML = rows || `<p class="empty-note">${config.title}は未設定です。</p>`;
}

function syncControls(renderEditors = true) {
  sanitizeEvents();
  fields().forEach((field) => {
    field.value = state[field.dataset.field];
  });
  outputs().forEach((output) => {
    const key = output.dataset.output;
    output.value = key === "years" ? `${state[key]}年` : `${state[key]}%`;
  });
  if (renderEditors) {
    renderEventList("removal");
    renderEventList("prune");
    renderEventList("planting");
  }
}

function baselineCost(config, yearIndex) {
  return config.treeCount * config.annualCostPerTree * (1 + config.annualInflation / 100) ** yearIndex;
}

function activePruneReduction(activeEffects, currentTrees) {
  if (currentTrees <= 0) return 0;
  const weighted = activeEffects.reduce((total, effect) => {
    const effectiveCount = Math.min(effect.count, currentTrees);
    return total + (effectiveCount / currentTrees) * (effect.reduction / 100);
  }, 0);
  return Math.min(weighted, 0.85);
}

function eventsForYear(events, year) {
  return events.filter((event) => event.year === year);
}

function simulate(custom = {}) {
  const config = {
    ...state,
    ...custom,
    removalEvents: custom.removalEvents ? clone(custom.removalEvents) : clone(state.removalEvents),
    pruneEvents: custom.pruneEvents ? clone(custom.pruneEvents) : clone(state.pruneEvents),
    plantingEvents: custom.plantingEvents ? clone(custom.plantingEvents) : clone(state.plantingEvents),
  };
  config.years = Math.max(3, Math.round(config.years));
  const removalEvents = config.removalEvents.sort((a, b) => a.year - b.year);
  const pruneEvents = config.pruneEvents.sort((a, b) => a.year - b.year);
  const plantingEvents = config.plantingEvents.sort((a, b) => a.year - b.year);
  const rows = [];
  let remainingTrees = config.treeCount;
  let baselineCumulative = 0;
  let planCumulative = 0;
  let totalInterventionCost = 0;
  let totalRemoved = 0;
  let totalPlanted = 0;
  let paybackYear = null;
  const activeEffects = [];

  for (let index = 0; index < config.years; index += 1) {
    const year = index + 1;
    const baselineAnnual = baselineCost(config, index);
    let removalCost = 0;
    let pruneCost = 0;
    let plantingCost = 0;
    let removedThisYear = 0;
    let plantedThisYear = 0;

    eventsForYear(removalEvents, year).forEach((event) => {
      const removed = Math.min(event.count, Math.max(0, remainingTrees - 1));
      remainingTrees -= removed;
      totalRemoved += removed;
      removedThisYear += removed;
      removalCost += removed * event.unitCost + (removed > 0 ? event.fixedCost : 0);
    });

    eventsForYear(plantingEvents, year).forEach((event) => {
      const planted = Math.max(0, event.count);
      remainingTrees += planted;
      totalPlanted += planted;
      plantedThisYear += planted;
      plantingCost += planted * event.unitCost + (planted > 0 ? event.fixedCost : 0);
    });

    eventsForYear(pruneEvents, year).forEach((event) => {
      const pruned = Math.min(event.count, remainingTrees);
      pruneCost += pruned * event.unitCost;
      if (pruned > 0 && event.effectYears > 0 && event.reduction > 0) {
        activeEffects.push({
          count: pruned,
          reduction: event.reduction,
          startYear: year,
          endYear: year + event.effectYears - 1,
        });
      }
    });

    const validEffects = activeEffects.filter((effect) => effect.startYear <= year && effect.endYear >= year);
    const reductionRatio = activePruneReduction(validEffects, remainingTrees);
    const planManagement = remainingTrees * config.annualCostPerTree * (1 + config.annualInflation / 100) ** index * (1 - reductionRatio);
    const interventionCost = removalCost + pruneCost + plantingCost;
    const planAnnual = planManagement + interventionCost;
    const managementLoad = remainingTrees * (1 - reductionRatio);

    baselineCumulative += baselineAnnual;
    planCumulative += planAnnual;
    totalInterventionCost += interventionCost;

    if (paybackYear === null && planCumulative <= baselineCumulative) {
      paybackYear = year;
    }

    rows.push({
      year,
      baselineAnnual,
      planAnnual,
      planManagement,
      removalCost,
      pruneCost,
      plantingCost,
      upfront: interventionCost,
      interventionCost,
      baselineCumulative,
      planCumulative,
      managementLoad,
      remainingTrees,
      removedThisYear,
      plantedThisYear,
      reductionRatio,
    });
  }

  return {
    rows,
    remainingTrees,
    totalRemoved,
    totalPlanted,
    upfront: totalInterventionCost,
    baselineTotal: baselineCumulative,
    planTotal: planCumulative,
    saving: baselineCumulative - planCumulative,
    paybackYear,
    firstYearDelta: rows[0].planAnnual - rows[0].baselineAnnual,
    eventYears: [...new Set(rows.filter((row) => row.interventionCost > 0).map((row) => row.year))],
  };
}

function setupCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(Math.max(rect.height, rect.width * 0.32) * ratio);
  ctx.scale(ratio, ratio);
  return { ctx, width: canvas.width / ratio, height: canvas.height / ratio };
}

function drawGrid(ctx, area, maxValue, formatter = compactYen.format) {
  ctx.strokeStyle = "#e5e9e4";
  ctx.fillStyle = "#6d7871";
  ctx.font = "12px system-ui";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let i = 0; i <= 4; i += 1) {
    const y = area.bottom - (area.height * i) / 4;
    ctx.beginPath();
    ctx.moveTo(area.left, y);
    ctx.lineTo(area.right, y);
    ctx.stroke();
    ctx.fillText(formatter((maxValue * i) / 4), area.left - 8, y);
  }
}

function setTooltipData(canvas, type, rows, area) {
  canvas.dataset.chartType = type;
  canvas._chartRows = rows;
  canvas._chartArea = area;
}

function drawLineChart(canvas, rows) {
  const { ctx, width, height } = setupCanvas(canvas);
  const area = { left: 76, right: width - 24, top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const maxValue = Math.max(...rows.flatMap((row) => [row.baselineCumulative, row.planCumulative])) * 1.08;

  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue);

  const point = (row, key) => {
    const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
    const y = area.bottom - (row[key] / maxValue) * area.height;
    return { x, y };
  };

  [
    ["baselineCumulative", "#3f5f8f", "現状維持"],
    ["planCumulative", "#2f6f5e", "改善案"],
  ].forEach(([key, color, label]) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    rows.forEach((row, index) => {
      const p = point(row, key);
      if (index === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
    const last = point(rows[rows.length - 1], key);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "right";
    ctx.font = "700 12px system-ui";
    ctx.fillText(label, last.x, last.y - 12);
  });

  ctx.fillStyle = "#6d7871";
  ctx.textAlign = "center";
  ctx.font = "12px system-ui";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
      ctx.fillText(`${row.year}年`, point(row, "baselineCumulative").x, area.bottom + 24);
    }
  });
  setTooltipData(canvas, "cumulative", rows, area);
}

function drawBarChart(canvas, rows) {
  const { ctx, width, height } = setupCanvas(canvas);
  const area = { left: 76, right: width - 20, top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const maxValue = Math.max(...rows.map((row) => row.planAnnual), ...rows.map((row) => row.baselineAnnual)) * 1.12;
  const barWidth = Math.max(5, area.width / rows.length / 2.8);

  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue);

  rows.forEach((row) => {
    const groupX = area.left + ((row.year - 0.5) / rows.length) * area.width;
    const baselineHeight = (row.baselineAnnual / maxValue) * area.height;
    const planHeight = (row.planAnnual / maxValue) * area.height;
    const managementHeight = (row.planManagement / maxValue) * area.height;

    ctx.fillStyle = "#b8c5d6";
    ctx.fillRect(groupX - barWidth - 2, area.bottom - baselineHeight, barWidth, baselineHeight);
    ctx.fillStyle = "#6da38d";
    ctx.fillRect(groupX + 2, area.bottom - managementHeight, barWidth, managementHeight);
    if (row.interventionCost > 0) {
      ctx.fillStyle = "#b95f3c";
      ctx.fillRect(groupX + 2, area.bottom - planHeight, barWidth, planHeight - managementHeight);
    }
  });

  ctx.fillStyle = "#6d7871";
  ctx.font = "12px system-ui";
  ctx.textAlign = "center";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
      const x = area.left + ((row.year - 0.5) / rows.length) * area.width;
      ctx.fillText(`${row.year}`, x, area.bottom + 24);
    }
  });
  setTooltipData(canvas, "annual", rows, area);
}

function drawLoadChart(canvas, rows) {
  const { ctx, width, height } = setupCanvas(canvas);
  const area = { left: 58, right: width - 20, top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const maxValue = Math.max(state.treeCount, ...rows.map((row) => row.remainingTrees), ...rows.map((row) => row.managementLoad)) * 1.1;

  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue, (value) => `${Math.round(value)}本`);

  ctx.strokeStyle = "#2f6f5e";
  ctx.lineWidth = 3;
  ctx.beginPath();
  rows.forEach((row, index) => {
    const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
    const y = area.bottom - (row.managementLoad / maxValue) * area.height;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.setLineDash([5, 5]);
  ctx.strokeStyle = "#3f5f8f";
  const baselineY = area.bottom - (state.treeCount / maxValue) * area.height;
  ctx.beginPath();
  ctx.moveTo(area.left, baselineY);
  ctx.lineTo(area.right, baselineY);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "#6d7871";
  ctx.font = "12px system-ui";
  ctx.textAlign = "center";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
      const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
      ctx.fillText(`${row.year}年`, x, area.bottom + 24);
    }
  });
  setTooltipData(canvas, "load", rows, area);
}

function scenarioSummary(label, custom, yearCount) {
  const originalYears = state.years;
  const result = simulate({ ...custom, years: Math.max(yearCount, originalYears) });
  const rowAt = (year) => result.rows[Math.min(year, result.rows.length) - 1].planCumulative;
  return {
    label,
    first: result.rows[0].planAnnual,
    five: rowAt(5),
    ten: rowAt(10),
    total: result.rows[originalYears - 1].planCumulative,
  };
}

function renderScenarios() {
  const scenarios = [
    scenarioSummary("現状維持", { removalEvents: [], pruneEvents: [], plantingEvents: [] }, state.years),
    scenarioSummary("強剪定のみ", { removalEvents: [], plantingEvents: [] }, state.years),
    scenarioSummary("間引きのみ", { pruneEvents: [], plantingEvents: [] }, state.years),
    scenarioSummary("植栽のみ", { removalEvents: [], pruneEvents: [] }, state.years),
    scenarioSummary("全施策", {}, state.years),
  ];

  document.getElementById("scenarioRows").innerHTML = scenarios
    .map(
      (scenario) => `
        <tr>
          <td>${scenario.label}</td>
          <td>${yen.format(scenario.first)}</td>
          <td>${yen.format(scenario.five)}</td>
          <td>${yen.format(scenario.ten)}</td>
          <td>${yen.format(scenario.total)}</td>
        </tr>
      `,
    )
    .join("");
}

function tooltipHtml(type, row) {
  if (type === "cumulative") {
    return `
      <strong>${row.year}年目</strong>
      <span>現状維持累計: ${yen.format(row.baselineCumulative)}</span>
      <span>改善案累計: ${yen.format(row.planCumulative)}</span>
      <span>累計差額: ${yen.format(row.baselineCumulative - row.planCumulative)}</span>
    `;
  }
  if (type === "annual") {
    return `
      <strong>${row.year}年目</strong>
      <span>現状維持: ${yen.format(row.baselineAnnual)}</span>
      <span>改善案合計: ${yen.format(row.planAnnual)}</span>
      <span>管理費: ${yen.format(row.planManagement)}</span>
      <span>伐採: ${yen.format(row.removalCost)} / 強剪定: ${yen.format(row.pruneCost)}</span>
      <span>植栽: ${yen.format(row.plantingCost)}</span>
    `;
  }
  return `
    <strong>${row.year}年目</strong>
    <span>期末本数: ${Math.round(row.remainingTrees)}本</span>
    <span>管理対象量: ${Math.round(row.managementLoad)}本相当</span>
    <span>伐採: ${row.removedThisYear}本 / 植栽: ${row.plantedThisYear}本</span>
    <span>剪定削減率: ${Math.round(row.reductionRatio * 100)}%</span>
  `;
}

function getNearestRow(canvas, event) {
  const rows = canvas._chartRows;
  const area = canvas._chartArea;
  if (!rows || !area) return null;
  const rect = canvas.getBoundingClientRect();
  const x = event.clientX - rect.left;
  if (x < area.left || x > area.right) return null;
  const ratio = (x - area.left) / Math.max(1, area.width);
  const index = Math.round(ratio * (rows.length - 1));
  return rows[Math.min(Math.max(index, 0), rows.length - 1)];
}

function bindTooltips() {
  document.querySelectorAll("canvas").forEach((canvas) => {
    canvas.addEventListener("mousemove", (event) => {
      const row = getNearestRow(canvas, event);
      if (!row) {
        tooltip.classList.remove("visible");
        return;
      }
      tooltip.innerHTML = tooltipHtml(canvas.dataset.chartType, row);
      const offset = 14;
      const x = Math.min(event.clientX + offset, window.innerWidth - tooltip.offsetWidth - 12);
      const y = Math.min(event.clientY + offset, window.innerHeight - tooltip.offsetHeight - 12);
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
      tooltip.classList.add("visible");
    });
    canvas.addEventListener("mouseleave", () => tooltip.classList.remove("visible"));
  });
}

function render(renderEditors = true) {
  syncControls(renderEditors);
  const result = simulate();
  const payback = result.paybackYear ? `${result.paybackYear}年目` : "期間外";
  const yearTwo = result.rows[1] || result.rows[0];
  const eventText = result.eventYears.length ? `${result.eventYears.join("・")}年目` : "施策なし";
  const savingPhrase = result.saving >= 0 ? `${yen.format(result.saving)}削減` : `${yen.format(Math.abs(result.saving))}増加`;

  document.getElementById("paybackMetric").textContent = payback;
  document.getElementById("savingMetric").textContent = compactYen.format(result.saving);
  document.getElementById("initialMetric").textContent = yen.format(result.firstYearDelta);
  document.getElementById("baselineTotal").textContent = yen.format(result.baselineTotal);
  document.getElementById("planTotal").textContent = yen.format(result.planTotal);
  document.getElementById("annualSaving").textContent = yen.format(yearTwo.baselineAnnual - yearTwo.planManagement);
  document.getElementById("remainingTrees").textContent = `${result.remainingTrees}本`;
  document.getElementById("breakEvenLabel").textContent = result.paybackYear ? `${result.paybackYear}年目に回収` : "期間内回収なし";

  document.getElementById("insightText").textContent =
    `施策実施年は ${eventText}、期間内の伐採・強剪定・植栽費は合計 ${yen.format(result.upfront)} です。` +
    `${state.years}年間の累計では現状維持に対して ${savingPhrase} です。` +
    `期間末の本数は ${result.remainingTrees}本、伐採は合計 ${result.totalRemoved}本、植栽は合計 ${result.totalPlanted}本です。`;

  drawLineChart(document.getElementById("cumulativeChart"), result.rows);
  drawBarChart(document.getElementById("annualChart"), result.rows);
  drawLoadChart(document.getElementById("loadChart"), result.rows);
  renderScenarios();
}

document.addEventListener("input", (event) => {
  const target = event.target;
  if (target.matches("[data-field]")) {
    state[target.dataset.field] = Number(target.value);
    render(target.dataset.field === "years");
  }
  if (target.matches("[data-event]")) {
    const config = getEventConfig(target.dataset.event);
    const events = state[config.eventsKey];
    events[Number(target.dataset.index)][target.dataset.key] = Number(target.value);
    render(false);
  }
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.id === "resetButton") {
    Object.assign(state, clone(defaults));
    render();
  }
  if (button.id === "addRemovalEvent") {
    state.removalEvents.push({ year: 1, count: 10, unitCost: 52000, fixedCost: 100000 });
    render();
  }
  if (button.id === "addPruneEvent") {
    state.pruneEvents.push({ year: 1, count: 30, unitCost: 16000, reduction: 20, effectYears: 4 });
    render();
  }
  if (button.id === "addPlantingEvent") {
    state.plantingEvents.push({ year: 1, count: 8, unitCost: 38000, fixedCost: 80000 });
    render();
  }
  if (button.dataset.action === "remove-event") {
    const config = getEventConfig(button.dataset.type);
    state[config.eventsKey].splice(Number(button.dataset.index), 1);
    render();
  }
});

window.addEventListener("resize", () => render(false));
bindTooltips();
render();
