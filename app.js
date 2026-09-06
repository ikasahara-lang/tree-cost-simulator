const baseRegularPruning = [
  { groupId: "large", count: 45, unitCost: 12000, startYear: 1, interval: 1, timesPerYear: 1 },
  { groupId: "middle", count: 55, unitCost: 8000, startYear: 1, interval: 2, timesPerYear: 1 },
  { groupId: "low", count: 20, unitCost: 4500, startYear: 1, interval: 1, timesPerYear: 1 },
];

const defaults = {
  managementGroups: [
    { id: "large", name: "高木", count: 45 },
    { id: "middle", name: "中木", count: 55 },
    { id: "low", name: "低木", count: 20 },
  ],
  annualInflation: 2,
  years: 15,
  activePatternIndex: 1,
  patterns: [
    {
      id: "pattern-1",
      name: "パターン1",
      regularPruneEvents: structuredClone(baseRegularPruning),
      strongPruneEvents: [],
      removalEvents: [],
      plantingEvents: [],
    },
    {
      id: "pattern-2",
      name: "パターン2",
      regularPruneEvents: structuredClone(baseRegularPruning),
      strongPruneEvents: [
        { groupId: "large", count: 35, unitCost: 18000, startYear: 1, interval: 4, timesPerYear: 1 },
      ],
      removalEvents: [
        { groupId: "large", count: 24, unitCost: 52000, year: 1 },
        { groupId: "middle", count: 10, unitCost: 56000, year: 8 },
      ],
      plantingEvents: [
        { groupId: "low", count: 12, unitCost: 38000, year: 10 },
      ],
    },
    {
      id: "pattern-3",
      name: "パターン3",
      regularPruneEvents: [
        { groupId: "large", count: 45, unitCost: 12000, startYear: 1, interval: 2, timesPerYear: 1 },
        { groupId: "middle", count: 55, unitCost: 8000, startYear: 1, interval: 3, timesPerYear: 1 },
        { groupId: "low", count: 20, unitCost: 4500, startYear: 1, interval: 1, timesPerYear: 1 },
      ],
      strongPruneEvents: [
        { groupId: "large", count: 45, unitCost: 18000, startYear: 1, interval: 3, timesPerYear: 1 },
      ],
      removalEvents: [
        { groupId: "large", count: 15, unitCost: 52000, year: 5 },
      ],
      plantingEvents: [],
    },
  ],
};

const patternColors = ["#2a2a2a", "#426669", "#82acb0", "#314c4e", "#abc8ca", "#5f5f5f", "#949494", "#3f3f3f", "#d5e3e4", "#c9c9c9"];
const state = structuredClone(defaults);
const storageKey = "tree-cost-simulator-state-v2";
let hasCalculated = false;
const tooltip = document.getElementById("chartTooltip");
const yen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 });
const compactYen = new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", notation: "compact", maximumFractionDigits: 1 });
const fields = () => document.querySelectorAll("[data-field]");
const outputs = () => document.querySelectorAll("[data-output]");

function clone(value) {
  return structuredClone(value);
}

function clampNumber(value, min, max = Infinity) {
  return Math.min(Math.max(Number(value) || 0, min), max);
}

function escapeHtml(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

function totalInitialTrees() {
  return state.managementGroups.reduce((total, group) => total + group.count, 0);
}

function currentPattern() {
  return state.patterns[state.activePatternIndex];
}

function patternColor(index) {
  return patternColors[index % patternColors.length];
}

function emptyPattern(index) {
  return {
    id: `pattern-${Date.now()}-${index}`,
    name: `パターン${index + 1}`,
    regularPruneEvents: [],
    strongPruneEvents: [],
    removalEvents: [],
    plantingEvents: [],
  };
}

function nextPatternName() {
  let number = 1;
  const names = new Set(state.patterns.map((pattern) => pattern.name));
  while (names.has(`パターン${number}`)) number += 1;
  return `パターン${number}`;
}

function firstGroupId() {
  return state.managementGroups[0]?.id || "group-1";
}

function groupExists(groupId) {
  return state.managementGroups.some((group) => group.id === groupId);
}

function getGroup(groupId) {
  return state.managementGroups.find((group) => group.id === groupId) || state.managementGroups[0];
}

function groupOptions(selectedId) {
  return state.managementGroups
    .map((group) => `<option value="${escapeHtml(group.id)}" ${group.id === selectedId ? "selected" : ""}>${escapeHtml(group.name)}（${group.count}本）</option>`)
    .join("");
}

function linkedContext(groupId) {
  const group = getGroup(groupId);
  if (!group) return "対象樹木が未設定です。";
  return `対象: ${escapeHtml(group.name)} / 初期 ${group.count}本`;
}

function getEventConfig(type) {
  return {
    regularPrune: { listId: "regularPruneEvents", eventsKey: "regularPruneEvents", title: "剪定", recurring: true },
    strongPrune: { listId: "strongPruneEvents", eventsKey: "strongPruneEvents", title: "強剪定", recurring: true },
    removal: { listId: "removalEvents", eventsKey: "removalEvents", title: "伐採", recurring: false },
    planting: { listId: "plantingEvents", eventsKey: "plantingEvents", title: "植栽", recurring: false },
  }[type];
}

function sanitizeRecurringEvent(event) {
  return {
    groupId: groupExists(event.groupId) ? event.groupId : firstGroupId(),
    count: Math.round(clampNumber(event.count, 0, 99999)),
    unitCost: Math.round(clampNumber(event.unitCost, 0)),
    startYear: Math.round(clampNumber(event.startYear, 1, state.years)),
    interval: Math.round(clampNumber(event.interval || 1, 1, 30)),
    timesPerYear: Math.round(clampNumber(event.timesPerYear || 1, 1, 12)),
  };
}

function sanitizeOneTimeEvent(event) {
  return {
    groupId: groupExists(event.groupId) ? event.groupId : firstGroupId(),
    count: Math.round(clampNumber(event.count, 0, 99999)),
    unitCost: Math.round(clampNumber(event.unitCost, 0)),
    year: Math.round(clampNumber(event.year, 1, state.years)),
  };
}

function sanitizeState() {
  state.years = Math.max(3, Math.round(state.years));
  state.annualInflation = clampNumber(state.annualInflation, 0, 20);
  if (!Array.isArray(state.managementGroups) || !state.managementGroups.length) {
    state.managementGroups = clone(defaults.managementGroups);
  }
  state.managementGroups = state.managementGroups.map((group, index) => ({
    id: group.id || `group-${index + 1}`,
    name: String(group.name || `樹木群${index + 1}`).trim() || `樹木群${index + 1}`,
    count: Math.round(clampNumber(group.count, 0, 99999)),
  }));
  if (totalInitialTrees() <= 0 && state.managementGroups[0]) state.managementGroups[0].count = 1;
  if (!Array.isArray(state.patterns)) state.patterns = [];
  if (!state.patterns.length) state.patterns.push(emptyPattern(0));
  state.patterns = state.patterns.map((pattern, index) => ({
    id: pattern.id || `pattern-${index + 1}`,
    name: String(pattern.name || `パターン${index + 1}`).trim() || `パターン${index + 1}`,
    regularPruneEvents: (pattern.regularPruneEvents || []).map(sanitizeRecurringEvent),
    strongPruneEvents: (pattern.strongPruneEvents || []).map(sanitizeRecurringEvent),
    removalEvents: (pattern.removalEvents || []).map(sanitizeOneTimeEvent),
    plantingEvents: (pattern.plantingEvents || []).map(sanitizeOneTimeEvent),
  }));
  state.activePatternIndex = Math.round(clampNumber(state.activePatternIndex, 0, state.patterns.length - 1));
}

function renderManagementGroups() {
  document.getElementById("managementGroups").innerHTML = state.managementGroups
    .map((group, index) => `
      <article class="event-item">
        <div class="event-head">
          <strong>対象樹木 ${index + 1}</strong>
          <button class="small-button" type="button" data-action="remove-management" data-index="${index}" aria-label="対象樹木 ${index + 1}を削除">×</button>
        </div>
        <div class="event-grid">
          <label><span>名称</span><input data-management data-index="${index}" data-key="name" type="text" value="${escapeHtml(group.name)}" /></label>
          <label><span>本数</span><input data-management data-index="${index}" data-key="count" type="number" min="0" step="1" value="${group.count}" /></label>
        </div>
      </article>
    `)
    .join("");
}

function renderPatternTabs() {
  document.getElementById("patternTabs").innerHTML = state.patterns
    .map((pattern, index) => `
      <button class="pattern-tab" type="button" role="tab" data-action="select-pattern" data-index="${index}"
        aria-selected="${index === state.activePatternIndex}" style="--pattern-color: ${patternColor(index)}">
        ${escapeHtml(pattern.name)}
      </button>
    `)
    .join("");
  document.getElementById("patternName").value = currentPattern().name;
  document.getElementById("deletePattern").disabled = state.patterns.length <= 1;
}

function renderRecurringEvent(event, index, type) {
  const config = getEventConfig(type);
  return `
    <article class="event-item">
      <div class="event-head">
        <strong>${config.title} ${index + 1}</strong>
        <button class="small-button" type="button" data-action="remove-event" data-type="${type}" data-index="${index}" aria-label="${config.title} ${index + 1}を削除">×</button>
      </div>
      <p class="linked-context">${linkedContext(event.groupId)}</p>
      <div class="event-grid">
        <label><span>対象樹木</span><select data-event="${type}" data-index="${index}" data-key="groupId">${groupOptions(event.groupId)}</select></label>
        <label><span>対象本数</span><input data-event="${type}" data-index="${index}" data-key="count" type="number" min="0" step="1" value="${event.count}" /></label>
        <label><span>金額 / 本・回</span><input data-event="${type}" data-index="${index}" data-key="unitCost" type="number" min="0" step="1000" value="${event.unitCost}" /></label>
        <label><span>始まり年</span><input data-event="${type}" data-index="${index}" data-key="startYear" type="number" min="1" max="${state.years}" step="1" value="${event.startYear}" /></label>
        <label><span>周期</span><div class="input-suffix"><input data-event="${type}" data-index="${index}" data-key="interval" type="number" min="1" max="30" step="1" value="${event.interval}" /><span>年ごと</span></div></label>
        <label><span>年あたり回数</span><div class="input-suffix"><input data-event="${type}" data-index="${index}" data-key="timesPerYear" type="number" min="1" max="12" step="1" value="${event.timesPerYear}" /><span>回</span></div></label>
      </div>
    </article>
  `;
}

function renderOneTimeEvent(event, index, type) {
  const config = getEventConfig(type);
  return `
    <article class="event-item">
      <div class="event-head">
        <strong>${config.title} ${index + 1}</strong>
        <button class="small-button" type="button" data-action="remove-event" data-type="${type}" data-index="${index}" aria-label="${config.title} ${index + 1}を削除">×</button>
      </div>
      <p class="linked-context">${linkedContext(event.groupId)}</p>
      <div class="event-grid">
        <label><span>対象樹木</span><select data-event="${type}" data-index="${index}" data-key="groupId">${groupOptions(event.groupId)}</select></label>
        <label><span>${type === "planting" ? "植栽本数" : "伐採本数"}</span><input data-event="${type}" data-index="${index}" data-key="count" type="number" min="0" step="1" value="${event.count}" /></label>
        <label><span>金額 / 本</span><input data-event="${type}" data-index="${index}" data-key="unitCost" type="number" min="0" step="1000" value="${event.unitCost}" /></label>
        <label><span>実施年</span><input data-event="${type}" data-index="${index}" data-key="year" type="number" min="1" max="${state.years}" step="1" value="${event.year}" /></label>
      </div>
    </article>
  `;
}

function renderEventList(type) {
  const config = getEventConfig(type);
  const events = currentPattern()[config.eventsKey];
  const rows = events.map((event, index) => (config.recurring ? renderRecurringEvent(event, index, type) : renderOneTimeEvent(event, index, type))).join("");
  document.getElementById(config.listId).innerHTML = rows || `<p class="empty-note">${config.title}は未設定です。</p>`;
}

function syncControls(renderEditors = true) {
  sanitizeState();
  fields().forEach((field) => {
    field.value = state[field.dataset.field];
  });
  outputs().forEach((output) => {
    const key = output.dataset.output;
    output.value = key === "years" ? `${state[key]}年` : `${state[key]}%`;
  });
  if (renderEditors) {
    renderManagementGroups();
    renderPatternTabs();
    renderEventList("regularPrune");
    renderEventList("strongPrune");
    renderEventList("removal");
    renderEventList("planting");
  }
}

function isScheduled(event, year) {
  return year >= event.startYear && (year - event.startYear) % event.interval === 0;
}

function scheduledCost(events, year, counts, inflation) {
  return events.reduce(
    (result, event) => {
      if (!isScheduled(event, year)) return result;
      const treated = Math.min(event.count, counts.get(event.groupId) || 0);
      result.cost += treated * event.unitCost * event.timesPerYear * inflation;
      result.count += treated * event.timesPerYear;
      return result;
    },
    { cost: 0, count: 0 },
  );
}

function simulate(pattern, yearCount = state.years) {
  const currentCounts = new Map(state.managementGroups.map((group) => [group.id, group.count]));
  const rows = [];
  let cumulative = 0;
  let totalRemoved = 0;
  let totalPlanted = 0;

  for (let index = 0; index < yearCount; index += 1) {
    const year = index + 1;
    const inflation = (1 + state.annualInflation / 100) ** index;
    let removalCost = 0;
    let plantingCost = 0;
    let removedThisYear = 0;
    let plantedThisYear = 0;

    pattern.removalEvents.filter((item) => item.year === year).forEach((item) => {
      const current = currentCounts.get(item.groupId) || 0;
      const removed = Math.min(item.count, current);
      currentCounts.set(item.groupId, current - removed);
      removalCost += removed * item.unitCost;
      removedThisYear += removed;
      totalRemoved += removed;
    });
    pattern.plantingEvents.filter((item) => item.year === year).forEach((item) => {
      const planted = Math.max(0, item.count);
      currentCounts.set(item.groupId, (currentCounts.get(item.groupId) || 0) + planted);
      plantingCost += planted * item.unitCost;
      plantedThisYear += planted;
      totalPlanted += planted;
    });

    const regularPruning = scheduledCost(pattern.regularPruneEvents, year, currentCounts, inflation);
    const strongPruning = scheduledCost(pattern.strongPruneEvents, year, currentCounts, inflation);
    const annualTotal = regularPruning.cost + strongPruning.cost + removalCost + plantingCost;
    const remainingTrees = [...currentCounts.values()].reduce((total, count) => total + count, 0);
    cumulative += annualTotal;

    rows.push({
      year,
      annualTotal,
      cumulative,
      regularPruneCost: regularPruning.cost,
      strongPruneCost: strongPruning.cost,
      removalCost,
      plantingCost,
      remainingTrees,
      regularPrunedThisYear: regularPruning.count,
      strongPrunedThisYear: strongPruning.count,
      removedThisYear,
      plantedThisYear,
    });
  }

  return {
    rows,
    total: rows[rows.length - 1].cumulative,
    remainingTrees: rows[rows.length - 1].remainingTrees,
    totalRemoved,
    totalPlanted,
  };
}

function buildSeries(yearCount = state.years) {
  return state.patterns.map((pattern, index) => ({ pattern, color: patternColor(index), result: simulate(pattern, yearCount) }));
}

function findBreakEven(baseline, candidate, yearCount = state.years) {
  const firstDifference = candidate.result.rows[0].cumulative - baseline.result.rows[0].cumulative;
  if (firstDifference <= 0) return { year: 1, initialSaving: true };
  for (let index = 1; index < yearCount; index += 1) {
    const difference = candidate.result.rows[index].cumulative - baseline.result.rows[index].cumulative;
    if (difference <= 0) return { year: index + 1, initialSaving: false };
  }
  return null;
}

function breakEvenDetails(series) {
  if (series.length <= 1) return [];
  const baseline = series[0];
  return series.slice(1).map((item) => ({ item, breakEven: findBreakEven(baseline, item) }));
}

function earliestBreakEven(series) {
  return breakEvenDetails(series)
    .filter((detail) => detail.breakEven)
    .sort((a, b) => a.breakEven.year - b.breakEven.year)[0] || null;
}

function breakEvenLabel(detail) {
  if (!detail) return `期間内なし`;
  return detail.initialSaving ? `1年後（初年度から割安）` : `${detail.year}年後`;
}

function formatSignedYen(value) {
  if (Math.abs(value) < 1) return "差なし";
  return `${yen.format(Math.abs(value))}${value > 0 ? "増加" : "削減"}`;
}

function setupCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  ctx.scale(ratio, ratio);
  return { ctx, width: canvas.width / ratio, height: canvas.height / ratio };
}

function costAxisMaximum(value) {
  const step = Math.max(1, value) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(step));
  return Math.ceil(step / magnitude) * magnitude * 4;
}

function drawGrid(ctx, area, maxValue, formatter = (value) => `${new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 1 }).format(value / 10000)}万円`) {
  ctx.strokeStyle = "#c9c9c9";
  ctx.fillStyle = "#3f3f3f";
  ctx.font = "600 14px Meiryo, sans-serif";
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (let index = 0; index <= 4; index += 1) {
    const y = area.bottom - (area.height * index) / 4;
    ctx.beginPath();
    ctx.moveTo(area.left, y);
    ctx.lineTo(area.right, y);
    ctx.stroke();
    ctx.fillText(formatter((maxValue * index) / 4), area.left - 8, y, area.left - 12);
  }
}

const lineDashPatterns = [[], [10, 5], [3, 4], [14, 4, 3, 4]];

function drawMarker(ctx, x, y, seriesIndex, color, size = 4.5) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = "#2a2a2a";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const shape = seriesIndex % 4;
  if (shape === 0) {
    ctx.arc(x, y, size, 0, Math.PI * 2);
  } else if (shape === 1) {
    ctx.rect(x - size, y - size, size * 2, size * 2);
  } else if (shape === 2) {
    ctx.moveTo(x, y - size - 1);
    ctx.lineTo(x + size + 1, y + size);
    ctx.lineTo(x - size - 1, y + size);
    ctx.closePath();
  } else {
    ctx.moveTo(x, y - size - 1);
    ctx.lineTo(x + size + 1, y);
    ctx.lineTo(x, y + size + 1);
    ctx.lineTo(x - size - 1, y);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function setTooltipData(canvas, type, series, area) {
  canvas.dataset.chartType = type;
  canvas._chartSeries = series;
  canvas._chartArea = area;
}

function drawCumulativeChart(canvas, series) {
  const { ctx, width, height } = setupCanvas(canvas);
  const showEndLabels = width >= 900 && series.length <= 6;
  const area = { left: 76, right: width - (showEndLabels ? 176 : 24), top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const rows = series[0].result.rows;
  const maxValue = costAxisMaximum(Math.max(1, ...series.flatMap((item) => item.result.rows.map((row) => row.cumulative))) * 1.08);
  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue);
  const point = (row) => ({
    x: area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width,
    y: area.bottom - (row.cumulative / maxValue) * area.height,
  });

  series.forEach((item, seriesIndex) => {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = seriesIndex === 0 ? 4 : 3.25;
    ctx.setLineDash(lineDashPatterns[seriesIndex % lineDashPatterns.length]);
    ctx.beginPath();
    item.result.rows.forEach((row, index) => {
      const position = point(row);
      if (index === 0) ctx.moveTo(position.x, position.y);
      else ctx.lineTo(position.x, position.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    item.result.rows.forEach((row) => {
      if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
        const marker = point(row);
        drawMarker(ctx, marker.x, marker.y, seriesIndex, item.color);
      }
    });
  });

  if (showEndLabels) {
    const labels = series.map((item, seriesIndex) => {
      const row = item.result.rows[item.result.rows.length - 1];
      return { item, seriesIndex, point: point(row), y: point(row).y };
    }).sort((a, b) => a.y - b.y);
    labels.forEach((label, index) => {
      const minimumY = index === 0 ? area.top + 10 : labels[index - 1].labelY + 22;
      label.labelY = Math.max(label.y, minimumY);
    });
    const overflow = labels[labels.length - 1].labelY - (area.bottom - 10);
    if (overflow > 0) labels.forEach((label) => { label.labelY -= overflow; });
    labels.forEach(({ item, point: endPoint, labelY }) => {
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 2;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(endPoint.x + 6, endPoint.y);
      ctx.lineTo(area.right + 16, labelY);
      ctx.stroke();
      ctx.fillStyle = "#2a2a2a";
      ctx.font = "600 12px system-ui";
      ctx.textAlign = "left";
      ctx.fillText(`${item.pattern.name}  ${compactYen.format(item.result.total)}`, area.right + 22, labelY, 150);
    });
  }

  ctx.fillStyle = "#5f5f5f";
  ctx.textAlign = "center";
  ctx.font = "14px Meiryo, sans-serif";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) ctx.fillText(`${row.year}年`, point(row).x, area.bottom + 24);
  });
  setTooltipData(canvas, "cumulative", series, area);
}

function drawAnnualChart(canvas, series) {
  const { ctx, width, height } = setupCanvas(canvas);
  const area = { left: 76, right: width - 20, top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const rows = series[0].result.rows;
  const maxValue = costAxisMaximum(Math.max(1, ...series.flatMap((item) => item.result.rows.map((row) => row.annualTotal))) * 1.12);
  const groupWidth = area.width / rows.length;
  const barWidth = Math.max(2, Math.min(14, groupWidth / (series.length + 1)));
  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue);

  rows.forEach((row, rowIndex) => {
    const centerX = area.left + ((row.year - 0.5) / rows.length) * area.width;
    series.forEach((item, seriesIndex) => {
      const value = item.result.rows[rowIndex].annualTotal;
      const barHeight = (value / maxValue) * area.height;
      const seriesOffset = seriesIndex - (series.length - 1) / 2;
      const x = centerX + seriesOffset * (barWidth + 1) - barWidth / 2;
      ctx.fillStyle = item.color;
      ctx.fillRect(x, area.bottom - barHeight, barWidth, barHeight);
      ctx.strokeStyle = item.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, area.bottom - barHeight, barWidth, barHeight);
      ctx.setLineDash([]);
    });
  });

  ctx.fillStyle = "#5f5f5f";
  ctx.font = "14px Meiryo, sans-serif";
  ctx.textAlign = "center";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
      const x = area.left + ((row.year - 0.5) / rows.length) * area.width;
      ctx.fillText(`${row.year}年`, x, area.bottom + 24);
    }
  });
  setTooltipData(canvas, "annual", series, area);
}

function drawLoadChart(canvas, series) {
  const { ctx, width, height } = setupCanvas(canvas);
  const area = { left: 58, right: width - 20, top: 18, bottom: height - 44 };
  area.width = area.right - area.left;
  area.height = area.bottom - area.top;
  const rows = series[0].result.rows;
  const maxValue = Math.max(1, totalInitialTrees(), ...series.flatMap((item) => item.result.rows.map((row) => row.remainingTrees))) * 1.1;
  ctx.clearRect(0, 0, width, height);
  drawGrid(ctx, area, maxValue, (value) => `${Math.round(value)}本`);

  series.forEach((item, seriesIndex) => {
    ctx.strokeStyle = item.color;
    ctx.lineWidth = seriesIndex === 0 ? 4 : 3.25;
    ctx.setLineDash(lineDashPatterns[seriesIndex % lineDashPatterns.length]);
    ctx.beginPath();
    item.result.rows.forEach((row, index) => {
      const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
      const y = area.bottom - (row.remainingTrees / maxValue) * area.height;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    item.result.rows.forEach((row) => {
      if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
        const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
        const y = area.bottom - (row.remainingTrees / maxValue) * area.height;
        drawMarker(ctx, x, y, seriesIndex, item.color);
      }
    });
  });

  ctx.fillStyle = "#5f5f5f";
  ctx.font = "14px Meiryo, sans-serif";
  ctx.textAlign = "center";
  rows.forEach((row) => {
    if (row.year === 1 || row.year === rows.length || row.year % 5 === 0) {
      const x = area.left + ((row.year - 1) / Math.max(1, rows.length - 1)) * area.width;
      ctx.fillText(`${row.year}年`, x, area.bottom + 24);
    }
  });
  setTooltipData(canvas, "load", series, area);
}

function renderPatternLegend(series) {
  const legend = series
    .map((item, index) => `<span style="--pattern-color: ${item.color}"><i class="line-style-${index % 4}" aria-hidden="true"></i>${escapeHtml(item.pattern.name)}</span>`)
    .join("");
  document.getElementById("patternLegend").innerHTML = legend;
  document.getElementById("loadLegend").innerHTML = legend;
  document.getElementById("annualLegend").innerHTML = series.map((item) => `<span style="--pattern-color: ${item.color}"><i class="bar-swatch" aria-hidden="true"></i>${escapeHtml(item.pattern.name)}</span>`).join("");
}

function renderAnnualRows(rows) {
  document.getElementById("annualRows").innerHTML = rows.map((row) => `
    <tr>
      <td>${row.year}年目</td><td>${row.remainingTrees}本</td><td>${yen.format(row.regularPruneCost)}</td>
      <td>${yen.format(row.strongPruneCost)}</td><td>${yen.format(row.removalCost)}</td>
      <td>${yen.format(row.plantingCost)}</td><td>${yen.format(row.annualTotal)}</td>
    </tr>
  `).join("");
}

function renderAnnualComparisonTable(series) {
  document.getElementById("annualComparisonHead").innerHTML = `
    <tr>
      <th>年</th>
      ${series.map((item) => `<th><span class="table-pattern" style="--pattern-color: ${item.color}">${escapeHtml(item.pattern.name)}</span></th>`).join("")}
      <th>差額（最大−最小）</th>
    </tr>
  `;
  document.getElementById("annualComparisonRows").innerHTML = series[0].result.rows.map((row, rowIndex) => {
    const values = series.map((item) => item.result.rows[rowIndex].annualTotal);
    const minimum = Math.min(...values);
    const spread = Math.max(...values) - minimum;
    return `
      <tr>
        <td>${row.year}年目</td>
        ${values.map((value) => `<td class="${value === minimum ? "difference-saving" : ""}">${yen.format(value)}</td>`).join("")}
        <td class="annual-spread">${yen.format(spread)}</td>
      </tr>
    `;
  }).join("");
}

function renderComparisonTable(series) {
  const extendedSeries = state.years < 10 ? buildSeries(10) : series;
  const baseline = extendedSeries[0];
  const targetIndex = state.years - 1;
  document.getElementById("scenarioRows").innerHTML = extendedSeries.map((item) => {
    const rowAt = (year) => item.result.rows[year - 1].cumulative;
    const difference = item.result.rows[targetIndex].cumulative - baseline.result.rows[targetIndex].cumulative;
    const breakEven = item === baseline ? null : findBreakEven(baseline, item, state.years);
    const differenceClass = difference < 0 ? "difference-saving" : difference > 0 ? "difference-cost" : "";
    return `
      <tr>
        <td><span class="table-pattern" style="--pattern-color: ${item.color}">${escapeHtml(item.pattern.name)}</span></td>
        <td>${yen.format(item.result.rows[0].annualTotal)}</td>
        <td>${yen.format(rowAt(5))}</td>
        <td>${yen.format(rowAt(10))}</td>
        <td>${yen.format(item.result.rows[state.years - 1].cumulative)}</td>
        <td class="${differenceClass}">${item === baseline ? "基準" : formatSignedYen(difference)}</td>
        <td>${item === baseline ? "基準パターン" : breakEvenLabel(breakEven)}</td>
        <td>${item.result.rows[state.years - 1].remainingTrees}本</td>
      </tr>
    `;
  }).join("");
}

function tooltipPattern(item, row, type) {
  const firstLine = type === "cumulative"
    ? `累計: ${yen.format(row.cumulative)} / 当年合計: ${yen.format(row.annualTotal)}`
    : type === "annual"
      ? `当年合計: ${yen.format(row.annualTotal)} / 累計: ${yen.format(row.cumulative)}`
      : `管理本数: ${row.remainingTrees}本`;
  const detail = type === "load"
    ? `<span>伐採: ${row.removedThisYear}本 / 植栽: ${row.plantedThisYear}本</span>`
    : `<span>剪定: ${yen.format(row.regularPruneCost)} / 強剪定: ${yen.format(row.strongPruneCost)}</span>
       <span>伐採: ${yen.format(row.removalCost)} / 植栽: ${yen.format(row.plantingCost)}</span>`;
  return `
    <div class="tooltip-pattern" style="--pattern-color: ${item.color}">
      <strong>${escapeHtml(item.pattern.name)}</strong>
      <span>${firstLine}</span>
      ${detail}
    </div>
  `;
}

function tooltipHtml(type, series, rowIndex) {
  const year = series[0].result.rows[rowIndex].year;
  return `<strong>${year}年目</strong>${series.map((item) => tooltipPattern(item, item.result.rows[rowIndex], type)).join("")}`;
}

function getNearestRowIndex(canvas, event) {
  const series = canvas._chartSeries;
  const area = canvas._chartArea;
  if (!series || !area) return null;
  const x = event.clientX - canvas.getBoundingClientRect().left;
  if (x < area.left || x > area.right) return null;
  const ratio = (x - area.left) / Math.max(1, area.width);
  const rowCount = series[0].result.rows.length;
  const index = canvas.dataset.chartType === "annual" ? Math.floor(ratio * rowCount) : Math.round(ratio * (rowCount - 1));
  return Math.min(Math.max(index, 0), rowCount - 1);
}

function bindTooltips() {
  document.querySelectorAll("canvas").forEach((canvas) => {
    canvas.addEventListener("mousemove", (event) => {
      const rowIndex = getNearestRowIndex(canvas, event);
      if (rowIndex === null) {
        tooltip.classList.remove("visible");
        return;
      }
      tooltip.innerHTML = tooltipHtml(canvas.dataset.chartType, canvas._chartSeries, rowIndex);
      tooltip.classList.add("visible");
      tooltip.style.left = `${Math.min(event.clientX + 14, window.innerWidth - tooltip.offsetWidth - 12)}px`;
      tooltip.style.top = `${Math.min(event.clientY + 14, window.innerHeight - tooltip.offsetHeight - 12)}px`;
    });
    canvas.addEventListener("mouseleave", () => tooltip.classList.remove("visible"));
  });
}

function render(renderEditors = true) {
  syncControls(renderEditors);
  const series = buildSeries();
  const totals = series.map((item) => item.result.total);
  const cheapestIndex = totals.indexOf(Math.min(...totals));
  const spread = Math.max(...totals) - Math.min(...totals);
  const selected = series[state.activePatternIndex];
  const earliest = earliestBreakEven(series);
  const baseline = series[0];
  const baselineSaving = baseline.result.total - series[cheapestIndex].result.total;

  document.getElementById("bestPatternMetric").textContent = series[cheapestIndex].pattern.name;
  document.getElementById("bestTotalMetric").textContent = compactYen.format(series[cheapestIndex].result.total);
  document.getElementById("spreadMetric").textContent = compactYen.format(spread);
  document.getElementById("breakEvenMetric").textContent = series.length === 1
    ? "比較なし"
    : earliest
      ? `${earliest.breakEven.year}年後`
      : "期間内なし";
  document.getElementById("breakEvenMetric").title = earliest
    ? `${earliest.item.pattern.name}: ${breakEvenLabel(earliest.breakEven)}`
    : "パターン1を基準に判定";
  const rankedSeries = series
    .map((item, index) => ({ item, index }))
    .sort((a, b) => a.item.result.total - b.item.result.total);
  const maximumTotal = Math.max(...totals, 1);
  document.getElementById("patternSummary").innerHTML = rankedSeries.map(({ item, index }, rank) => {
    const difference = item.result.total - baseline.result.total;
    const badges = [index === 0 ? "基準" : "", index === cheapestIndex ? "最安" : ""].filter(Boolean);
    const comparison = index === 0 ? "基準" : formatSignedYen(difference);
    return `
      <article class="summary-row ${index === cheapestIndex ? "is-cheapest" : ""}" style="--pattern-color: ${item.color}; --cost-width: ${(item.result.total / maximumTotal) * 100}%">
        <div class="summary-rank"><small>順位</small><strong>${rank + 1}</strong></div>
        <div class="summary-main">
          <div class="summary-heading">
            <span class="table-pattern">${escapeHtml(item.pattern.name)}</span>
            <span class="summary-badges">${badges.map((badge) => `<b class="summary-badge">${badge}</b>`).join("")}</span>
          </div>
          <div class="cost-bar-track" aria-hidden="true"><i class="cost-bar"></i></div>
          <div class="summary-meta"><span>期末 ${item.result.remainingTrees}本</span></div>
        </div>
        <div class="summary-total"><small>${state.years}年累計</small><strong>${yen.format(item.result.total)}</strong></div>
        <div class="summary-difference"><small>基準との差</small><strong>${comparison}</strong></div>
      </article>
    `;
  }).join("");
  document.getElementById("comparisonLabel").textContent = `期間累計差 ${compactYen.format(spread)}`;
  document.getElementById("comparisonHeadline").textContent = series.length === 1
    ? `${baseline.pattern.name}の試算結果`
    : `${series[cheapestIndex].pattern.name}が最も低コスト`;
  document.getElementById("comparisonSubline").textContent = `${state.years}年間の累計費用で比較`;
  document.getElementById("savingBaselineLabel").textContent = `${baseline.pattern.name}との${state.years}年累計差`;
  document.getElementById("rankingContext").textContent = `${state.years}年間 / ${series.length}案 / 基準：${baseline.pattern.name}`;
  document.getElementById("baselineOverview").textContent = baseline.pattern.name;
  document.getElementById("baselineTotalOverview").textContent = `${state.years}年累計 ${yen.format(baseline.result.total)}`;
  document.getElementById("cheapestOverview").textContent = series[cheapestIndex].pattern.name;
  document.getElementById("cheapestTotalOverview").textContent = `${state.years}年累計 ${yen.format(series[cheapestIndex].result.total)}`;
  document.getElementById("savingOverview").textContent = baselineSaving > 0 ? yen.format(baselineSaving) : "削減なし";
  document.getElementById("breakEvenOverview").textContent = earliest ? `${earliest.breakEven.year}年後` : series.length === 1 ? "比較なし" : "期間内なし";
  document.getElementById("breakEvenPatternOverview").textContent = earliest ? `${earliest.item.pattern.name}の累計費用` : "パターン1との比較";
  document.getElementById("selectedPatternLabel").textContent = selected.pattern.name;
  document.getElementById("selectedPatternLabel").style.setProperty("--pattern-color", selected.color);

  const cheapestName = series[cheapestIndex].pattern.name;
  document.getElementById("insightText").textContent =
    `${selected.pattern.name}の${state.years}年累計は${yen.format(selected.result.total)}、期末本数は${selected.result.remainingTrees}本です。` +
    `伐採は合計${selected.result.totalRemoved}本、植栽は合計${selected.result.totalPlanted}本です。` +
    `${state.patterns.length}パターン中の最安は${cheapestName}で、最高額との差は${yen.format(spread)}です。`;

  renderPatternLegend(series);
  drawCumulativeChart(document.getElementById("cumulativeChart"), series);
  drawAnnualChart(document.getElementById("annualChart"), series);
  drawLoadChart(document.getElementById("loadChart"), series);
  renderAnnualComparisonTable(series);
  renderAnnualRows(selected.result.rows);
  renderComparisonTable(series);
}

function setSaveStatus(message) {
  document.getElementById("saveStatus").textContent = message;
}

function setResultsAvailable(available) {
  hasCalculated = available;
  document.getElementById("showResultsButton").disabled = !available;
}

function markChanged() {
  setResultsAvailable(false);
  setSaveStatus("変更あり・未保存");
}

function showView(view) {
  const settingsActive = view === "settings";
  document.getElementById("settingsView").hidden = !settingsActive;
  document.getElementById("resultsView").hidden = settingsActive;
  document.getElementById("showSettingsButton").classList.toggle("active", settingsActive);
  document.getElementById("showSettingsButton").setAttribute("aria-selected", String(settingsActive));
  document.getElementById("showResultsButton").classList.toggle("active", !settingsActive);
  document.getElementById("showResultsButton").setAttribute("aria-selected", String(!settingsActive));
  document.body.classList.toggle("settings-mode", settingsActive);
  tooltip.classList.remove("visible");
  window.scrollTo({ top: 0, behavior: "auto" });
}

function replaceState(nextState) {
  if (!nextState || typeof nextState !== "object") throw new Error("保存データの形式が正しくありません。");
  Object.assign(state, clone(defaults), clone(nextState));
  sanitizeState();
  setResultsAvailable(false);
  showView("settings");
  render();
}

function saveData() {
  sanitizeState();
  localStorage.setItem(storageKey, JSON.stringify(state));
  document.getElementById("loadDataButton").disabled = false;
  setSaveStatus(`保存済み ${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" })}`);
}

function loadData() {
  const saved = localStorage.getItem(storageKey);
  if (!saved) {
    setSaveStatus("保存データがありません");
    return;
  }
  try {
    replaceState(JSON.parse(saved));
    setSaveStatus("保存データを読み込みました");
  } catch (error) {
    setSaveStatus("保存データを読み込めませんでした");
  }
}

function exportData() {
  sanitizeState();
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  const date = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `tree-cost-simulation-${date}.json`;
  link.click();
  URL.revokeObjectURL(url);
  setSaveStatus("ファイルを書き出しました");
}

function importData(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    try {
      replaceState(JSON.parse(reader.result));
      setSaveStatus("ファイルを読み込みました");
    } catch (error) {
      setSaveStatus("ファイルを読み込めませんでした");
    }
  });
  reader.readAsText(file);
}

function calculateAndShowResults() {
  sanitizeState();
  setResultsAvailable(true);
  showView("results");
  render(false);
}

function handleControlChange(event) {
  const target = event.target;
  if (target.matches("[data-field]")) {
    state[target.dataset.field] = Number(target.value);
    markChanged();
    render(target.dataset.field === "years" && event.type === "change");
    return;
  }
  if (target.matches("[data-pattern-name]")) {
    currentPattern().name = target.value;
    markChanged();
    render(event.type === "change");
    return;
  }
  if (target.matches("[data-event]")) {
    const config = getEventConfig(target.dataset.event);
    const item = currentPattern()[config.eventsKey][Number(target.dataset.index)];
    item[target.dataset.key] = target.dataset.key === "groupId" ? target.value : Number(target.value);
    markChanged();
    render(target.dataset.key === "groupId");
    return;
  }
  if (target.matches("[data-management]")) {
    const group = state.managementGroups[Number(target.dataset.index)];
    group[target.dataset.key] = target.dataset.key === "name" ? target.value : Number(target.value);
    markChanged();
    render(event.type === "change");
  }
}

document.addEventListener("input", handleControlChange);
document.addEventListener("change", handleControlChange);
document.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.id === "showSettingsButton" || button.id === "editConditionsButton") showView("settings");
  if (button.id === "showResultsButton" && hasCalculated) {
    showView("results");
    render(false);
  }
  if (button.id === "calculateButton") calculateAndShowResults();
  if (button.id === "saveDataButton") saveData();
  if (button.id === "loadDataButton") loadData();
  if (button.id === "exportDataButton") exportData();
  if (button.id === "resetButton") {
    Object.assign(state, clone(defaults));
    markChanged();
    showView("settings");
    render();
  }
  if (button.dataset.action === "select-pattern") {
    state.activePatternIndex = Number(button.dataset.index);
    render();
  }
  if (button.id === "addPattern") {
    const duplicated = clone(currentPattern());
    duplicated.id = `pattern-${Date.now()}`;
    duplicated.name = nextPatternName();
    state.patterns.push(duplicated);
    state.activePatternIndex = state.patterns.length - 1;
    markChanged();
    render();
  }
  if (button.id === "deletePattern" && state.patterns.length > 1) {
    state.patterns.splice(state.activePatternIndex, 1);
    state.activePatternIndex = Math.min(state.activePatternIndex, state.patterns.length - 1);
    markChanged();
    render();
  }
  if (button.id === "addRegularPruneEvent") {
    const group = getGroup(firstGroupId());
    currentPattern().regularPruneEvents.push({ groupId: group.id, count: group.count, unitCost: 10000, startYear: 1, interval: 1, timesPerYear: 1 });
    markChanged();
    render();
  }
  if (button.id === "addStrongPruneEvent") {
    const group = getGroup(firstGroupId());
    currentPattern().strongPruneEvents.push({ groupId: group.id, count: group.count, unitCost: 18000, startYear: 1, interval: 3, timesPerYear: 1 });
    markChanged();
    render();
  }
  if (button.id === "addRemovalEvent") {
    currentPattern().removalEvents.push({ groupId: firstGroupId(), count: 10, unitCost: 52000, year: 1 });
    markChanged();
    render();
  }
  if (button.id === "addPlantingEvent") {
    currentPattern().plantingEvents.push({ groupId: firstGroupId(), count: 8, unitCost: 38000, year: 1 });
    markChanged();
    render();
  }
  if (button.id === "addManagementGroup") {
    state.managementGroups.push({ id: `group-${Date.now()}`, name: `樹木群${state.managementGroups.length + 1}`, count: 10 });
    markChanged();
    render();
  }
  if (button.dataset.action === "remove-management" && state.managementGroups.length > 1) {
    const removedGroup = state.managementGroups[Number(button.dataset.index)];
    state.managementGroups.splice(Number(button.dataset.index), 1);
    state.patterns.forEach((pattern) => {
      pattern.regularPruneEvents = pattern.regularPruneEvents.filter((item) => item.groupId !== removedGroup.id);
      pattern.strongPruneEvents = pattern.strongPruneEvents.filter((item) => item.groupId !== removedGroup.id);
      pattern.removalEvents = pattern.removalEvents.filter((item) => item.groupId !== removedGroup.id);
      pattern.plantingEvents = pattern.plantingEvents.filter((item) => item.groupId !== removedGroup.id);
    });
    markChanged();
    render();
  }
  if (button.dataset.action === "remove-event") {
    const config = getEventConfig(button.dataset.type);
    currentPattern()[config.eventsKey].splice(Number(button.dataset.index), 1);
    markChanged();
    render();
  }
});

document.getElementById("importDataFile").addEventListener("change", (event) => {
  importData(event.target.files[0]);
  event.target.value = "";
});

window.addEventListener("resize", () => {
  if (!document.getElementById("resultsView").hidden) render(false);
});
bindTooltips();
document.getElementById("loadDataButton").disabled = !localStorage.getItem(storageKey);
showView("settings");
render();
