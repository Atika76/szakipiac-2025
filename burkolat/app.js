const $ = (id) => document.getElementById(id);
const { calculateDimension, calculateBoxEstimate } = window.CalculationCore;
const STORAGE_KEY = "burkolat-szamitas-projects-v4";
const PRESET_KEY = "burkolat-szamitas-presets-v1";
const SURFACE_KEY = "burkolat-szamitas-current-surfaces-v1";

const fields = [
  "projectName",
  "surfaceName",
  "areaLength",
  "areaWidth",
  "tileLong",
  "tileShort",
  "joint",
  "edgeGap",
  "minCut",
  "orientation",
  "pattern",
  "lengthMode",
  "widthMode",
  "waste",
  "boxM2",
  "boxPieces",
  "adhesiveRate",
  "bagSize",
  "tileThickness",
  "groutDensity",
  "clipMode",
  "clipSpacing",
  "edgeClipMode",
  "clipWaste",
  "wedgeRatio",
  "wedgeMin",
  "opening1Name",
  "opening1Width",
  "opening1Height",
  "opening1Count",
  "opening2Name",
  "opening2Width",
  "opening2Height",
  "opening2Count",
  "opening3Name",
  "opening3Width",
  "opening3Height",
  "opening3Count",
  "skirtingEnabled",
  "skirtingPerimeter",
  "skirtingDoor",
  "skirtingHeight",
  "skirtingWaste",
];

const quickFields = [
  "quickLength",
  "quickWidth",
  "quickTileLong",
  "quickTileShort",
  "quickWaste",
  "quickBoxM2",
  "quickBoxPieces",
  "quickAdhesiveRate",
  "quickBagSize",
];

const presetFields = [
  "tileLong",
  "tileShort",
  "joint",
  "edgeGap",
  "minCut",
  "orientation",
  "pattern",
  "waste",
  "boxM2",
  "boxPieces",
  "adhesiveRate",
  "bagSize",
  "tileThickness",
  "groutDensity",
  "clipMode",
  "clipSpacing",
  "edgeClipMode",
  "clipWaste",
  "wedgeRatio",
  "wedgeMin",
  "skirtingHeight",
  "skirtingWaste",
];

let lastCalculation = null;
const storedSurfaces = loadJson(SURFACE_KEY, []);
let surfaceList = Array.isArray(storedSurfaces) ? storedSurfaces.slice(0, 100) : [];
let toastTimer = null;

function value(id) {
  const element = $(id);
  if (!element) return 0;
  if (element.tagName === "SELECT" || element.type === "text") {
    return element.value;
  }
  return Number(element.value || 0);
}

function setValue(id, val) {
  const element = $(id);
  if (element) element.value = val;
}

function mm(number) {
  return `${Math.round(number)} mm`;
}

function cm(number) {
  return `${(number / 10).toLocaleString("hu-HU", { maximumFractionDigits: 1 })} cm`;
}

function kg(number) {
  return `${number.toLocaleString("hu-HU", { maximumFractionDigits: 1 })} kg`;
}

function squareM(number) {
  return `${number.toLocaleString("hu-HU", { maximumFractionDigits: 2 })} m²`;
}

function moneylessNumber(number) {
  return Number(number || 0).toLocaleString("hu-HU", { maximumFractionDigits: 2 });
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function resultRow(label, val, className = "") {
  return `<div class="result-row"><span>${label}</span><strong class="${className}">${val}</strong></div>`;
}

function patternLabel(pattern) {
  return {
    straight: "Egyenes kiosztás",
    "running-bond": "Kötésben rakás (félkötés)",
    diagonal: "Átlós kiosztás (becslés)",
  }[pattern] || "Egyenes kiosztás";
}

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function showFeedback(message, type = "success", duration = 2400) {
  const toast = $("actionToast");
  if (!toast) return;
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.className = `action-toast ${type} show`;
  toastTimer = window.setTimeout(() => {
    toast.classList.remove("show");
  }, duration);
}

function pulseButton(button) {
  if (!button) return;
  button.classList.remove("is-pressed");
  window.requestAnimationFrame(() => button.classList.add("is-pressed"));
  window.setTimeout(() => button.classList.remove("is-pressed"), 220);
}

function setButtonWorking(button, working) {
  if (!button) return;
  button.classList.toggle("is-working", working);
  button.setAttribute("aria-busy", String(working));
}

function markInvalid(id, invalid) {
  const element = $(id);
  if (!element) return;
  if (invalid) element.setAttribute("aria-invalid", "true");
  else element.removeAttribute("aria-invalid");
}

function validateCalculationInputs() {
  const errors = [];
  const warnings = [];
  const invalidIds = new Set();
  const addError = (id, message) => {
    invalidIds.add(id);
    errors.push(message);
  };

  if (value("areaLength") <= 0) addError("areaLength", "A burkolandó felület hossza legyen nagyobb nullánál.");
  if (value("areaWidth") <= 0) addError("areaWidth", "A burkolandó felület szélessége legyen nagyobb nullánál.");
  if (value("tileLong") <= 0) addError("tileLong", "A lap első oldala legyen nagyobb nullánál.");
  if (value("tileShort") <= 0) addError("tileShort", "A lap második oldala legyen nagyobb nullánál.");
  if (value("waste") < 0) addError("waste", "A ráhagyás nem lehet negatív.");
  if (value("boxM2") < 0) addError("boxM2", "A doboz m²-értéke nem lehet negatív.");
  if (!Number.isInteger(value("boxPieces")) || value("boxPieces") < 0) addError("boxPieces", "A lap/doboz érték csak nem negatív egész szám lehet.");
  if (value("bagSize") <= 0) addError("bagSize", "A ragasztózsák mérete legyen nagyobb nullánál.");
  if (value("adhesiveRate") < 0) addError("adhesiveRate", "A ragasztófelhasználás nem lehet negatív.");
  if (value("tileThickness") <= 0) addError("tileThickness", "A lapvastagság legyen nagyobb nullánál.");
  if (value("groutDensity") <= 0) addError("groutDensity", "A fugázó sűrűségszorzó legyen nagyobb nullánál.");
  if (value("clipSpacing") < 100) addError("clipSpacing", "A papucs osztástáv legalább 100 mm legyen.");
  if (value("clipWaste") < 0) addError("clipWaste", "A papucs tartalék nem lehet negatív.");
  if (value("wedgeRatio") < 5 || value("wedgeRatio") > 100) addError("wedgeRatio", "Az ék aránya 5 és 100% közötti lehet.");
  if (value("wedgeMin") < 0) addError("wedgeMin", "A minimum ékkészlet nem lehet negatív.");
  if (value("skirtingPerimeter") < 0) addError("skirtingPerimeter", "A lábazat hossza nem lehet negatív.");
  if (value("skirtingDoor") < 0) addError("skirtingDoor", "Az ajtónyílás levonása nem lehet negatív.");
  if (value("skirtingHeight") <= 0) addError("skirtingHeight", "A lábazat magassága legyen nagyobb nullánál.");
  if (value("skirtingWaste") < 0) addError("skirtingWaste", "A lábazati ráhagyás nem lehet negatív.");
  if (value("edgeGap") * 2 >= value("areaLength") * 1000 && value("areaLength") > 0) {
    addError("edgeGap", "A két szélső hézag nem lehet nagyobb a felület hosszánál.");
  }
  if (value("edgeGap") * 2 >= value("areaWidth") * 1000 && value("areaWidth") > 0) {
    addError("edgeGap", "A két szélső hézag nem lehet nagyobb a felület szélességénél.");
  }
  if (value("minCut") > Math.min(value("tileLong"), value("tileShort")) * 10) {
    addError("minCut", "A minimum vágás nem lehet nagyobb a lap rövidebb oldalánál.");
  }

  for (let i = 1; i <= 3; i++) {
    if (value(`opening${i}Width`) < 0) addError(`opening${i}Width`, `A(z) ${i}. nyílás szélessége nem lehet negatív.`);
    if (value(`opening${i}Height`) < 0) addError(`opening${i}Height`, `A(z) ${i}. nyílás magassága nem lehet negatív.`);
    if (!Number.isInteger(value(`opening${i}Count`)) || value(`opening${i}Count`) < 0) {
      addError(`opening${i}Count`, `A(z) ${i}. nyílás darabszáma csak nem negatív egész szám lehet.`);
    }
  }

  const grossAreaM2 = value("areaLength") * value("areaWidth");
  const openingsAreaM2 = getOpenings().reduce((sum, item) => sum + item.area, 0);
  if (grossAreaM2 > 0 && openingsAreaM2 > grossAreaM2) {
    ["opening1Width", "opening1Height", "opening2Width", "opening2Height", "opening3Width", "opening3Height"].forEach((id) =>
      invalidIds.add(id)
    );
    errors.push("A nyílások összterülete nem lehet nagyobb a teljes burkolandó felületnél.");
  }

  const tileAreaM2 = (value("tileLong") / 100) * (value("tileShort") / 100);
  const boxCheck = calculateBoxEstimate({
    targetM2: grossAreaM2,
    buyTiles: Math.ceil(grossAreaM2 / Math.max(tileAreaM2, 0.000001)),
    boxM2: value("boxM2"),
    boxPieces: value("boxPieces"),
    tileAreaM2,
  });
  if (boxCheck.inconsistent) {
    warnings.push(
      `A dobozadatok nem egyeznek: ${value("boxPieces")} lap × ${moneylessNumber(tileAreaM2)} m² = ${moneylessNumber(
        boxCheck.calculatedBoxM2
      )} m², nem ${moneylessNumber(value("boxM2"))} m². A program a lap/doboz értéket használja.`
    );
  }

  fields.forEach((id) => markInvalid(id, invalidIds.has(id)));
  return { errors, warnings };
}

function renderValidationMessages(validation) {
  const container = $("validationMessages");
  if (!container) return;
  const messages = [
    ...validation.errors.map((message) => ({ type: "error", message })),
    ...validation.warnings.map((message) => ({ type: "warning", message })),
  ];
  if (!messages.length) {
    container.hidden = true;
    container.innerHTML = "";
    return;
  }
  container.hidden = false;
  container.classList.toggle("warning-only", validation.errors.length === 0);
  container.innerHTML = `
    <strong>${validation.errors.length ? "Ellenőrizd a megadott adatokat:" : "Figyelmeztetés:"}</strong>
    <ul>${messages.map((item) => `<li>${escapeHtml(item.message)}</li>`).join("")}</ul>
  `;
}

function createPieces(layout, tileSize) {
  const pieces = [];
  if (layout.startCut > 0.5) pieces.push({ size: layout.startCut, cut: true });
  for (let i = 0; i < layout.full; i++) pieces.push({ size: tileSize, cut: false });
  if (layout.endCut > 0.5) pieces.push({ size: layout.endCut, cut: true });
  return pieces;
}

function createHalfBondPieces(available, tile, joint) {
  const tolerance = 0.5;
  if (available <= tolerance || tile <= tolerance) return [];

  const pieces = [];
  let used = 0;
  const firstPiece = Math.min(tile / 2, available);

  if (firstPiece > tolerance) {
    pieces.push({ size: firstPiece, cut: firstPiece < tile - tolerance });
    used += firstPiece;
  }

  while (available - used > tolerance) {
    if (pieces.length > 0) {
      if (available - used <= joint + tolerance) break;
      used += joint;
    }
    const remaining = available - used;
    if (remaining <= tolerance) break;
    if (remaining >= tile - tolerance) {
      pieces.push({ size: tile, cut: false });
      used += tile;
    } else {
      pieces.push({ size: remaining, cut: true });
      used = available;
      break;
    }
  }

  return pieces;
}

function clonePieces(list) {
  return list.map((item) => ({ ...item }));
}

function buildRowModel(widthPieces, lengthLayout, tileLength, pattern, joint) {
  const baseCols = createPieces(lengthLayout, tileLength);
  return widthPieces.map((rowPiece, rowIndex) => {
    let cols = baseCols;
    if (pattern === "running-bond" && rowIndex % 2 === 1) {
      cols = createHalfBondPieces(lengthLayout.available, tileLength, joint);
    }
    return {
      height: rowPiece.size,
      cut: rowPiece.cut,
      cols: clonePieces(cols),
      shifted: pattern === "running-bond" && rowIndex % 2 === 1,
    };
  });
}

function aggregatePiecesFromRows(rows, tileLength, tileWidth) {
  const pieces = new Map();
  rows.forEach((row) => {
    row.cols.forEach((col) => {
      const length = Math.round(col.size);
      const width = Math.round(row.height);
      const key = `${length}x${width}`;
      const existing = pieces.get(key) || {
        length,
        width,
        count: 0,
        isFull: Math.abs(length - tileLength) < 1 && Math.abs(width - tileWidth) < 1,
        cut: col.cut || row.cut,
        areaMm2: length * width,
      };
      existing.count += 1;
      existing.cut = existing.cut || col.cut || row.cut;
      pieces.set(key, existing);
    });
  });

  return [...pieces.values()].sort((a, b) => {
    if (a.isFull !== b.isFull) return a.isFull ? -1 : 1;
    return b.count - a.count || b.areaMm2 - a.areaMm2;
  });
}

function getOpenings() {
  const openings = [];
  for (let i = 1; i <= 3; i++) {
    const width = value(`opening${i}Width`);
    const height = value(`opening${i}Height`);
    const count = value(`opening${i}Count`);
    const area = width * height * count;
    if (area > 0) {
      openings.push({
        name: String(value(`opening${i}Name`) || `Kivonás ${i}`),
        width,
        height,
        count,
        area,
      });
    }
  }
  return openings;
}

function calculateSkirting(areaLengthM, areaWidthM, tileLengthMm, tileWidthMm) {
  const enabled = value("skirtingEnabled") === "yes";
  if (!enabled) {
    return { enabled: false, linearM: 0, areaM2: 0, pieces: 0, sourceTiles: 0, stripsPerTile: 0 };
  }

  const autoPerimeter = 2 * (areaLengthM + areaWidthM);
  const perimeter = value("skirtingPerimeter") > 0 ? value("skirtingPerimeter") : autoPerimeter;
  const linearM = Math.max(0, perimeter - value("skirtingDoor"));
  const heightCm = value("skirtingHeight");
  const heightM = heightCm / 100;
  const wasteMultiplier = 1 + value("skirtingWaste") / 100;
  const tileLengthM = tileLengthMm / 1000;
  const pieces = Math.ceil((linearM / Math.max(tileLengthM, 0.001)) * wasteMultiplier);
  const stripsPerTile = Math.max(1, Math.floor(tileWidthMm / Math.max(heightCm * 10, 1)));
  const sourceTiles = Math.ceil(pieces / stripsPerTile);

  return {
    enabled: true,
    linearM,
    areaM2: linearM * heightM,
    pieces,
    sourceTiles,
    stripsPerTile,
  };
}

function calculateBoxes(targetM2, buyTiles, tileAreaM2) {
  return calculateBoxEstimate({
    targetM2,
    buyTiles,
    boxM2: value("boxM2"),
    boxPieces: value("boxPieces"),
    tileAreaM2,
  });
}

function getPatternNote(pattern) {
  if (pattern === "running-bond") {
    return "Kötésben rakásnál minden második sor fél lappal eltolva indul. A rajz és a vágáslista ezt figyelembe veszi.";
  }
  if (pattern === "diagonal") {
    return "Átlós kiosztásnál a rajz és a vágáslista tájékoztató becslés. Az anyagráhagyás automatikusan legalább 15%-ra emelkedik.";
  }
  return "A számolás a fugát a lapok között számolja. Ha a széleken is fix fugát vagy dilatációt hagysz, azt a „szélső hézag” mezőben add meg.";
}

function renderCutList(rows, tileLength, tileWidth, pattern) {
  const pieces = aggregatePiecesFromRows(rows, tileLength, tileWidth);
  const full = pieces.find((piece) => piece.isFull);
  const cuts = pieces.filter((piece) => !piece.isFull);

  const rowsHtml = [];
  if (full) rowsHtml.push(resultRow("Egész lap", `${full.count} db ${cm(full.length)} × ${cm(full.width)}`));
  cuts.forEach((piece) => rowsHtml.push(resultRow("Vágott darab", `${piece.count} db ${cm(piece.length)} × ${cm(piece.width)}`)));
  if (!rowsHtml.length) rowsHtml.push(resultRow("Nincs adat", "Adj meg érvényes méreteket"));

  $("cutListResults").innerHTML = `
    <div class="result-list">${rowsHtml.join("")}</div>
    <div class="note">${getPatternNote(pattern)}</div>
  `;
}

function estimateYieldFromFullTile(piece, tileLength, tileWidth) {
  const alongLength = Math.max(1, Math.floor(tileLength / Math.max(piece.length, 1)));
  const alongWidth = Math.max(1, Math.floor(tileWidth / Math.max(piece.width, 1)));
  if (Math.abs(piece.length - tileLength) < 1) return Math.max(1, Math.floor(tileWidth / Math.max(piece.width, 1)));
  if (Math.abs(piece.width - tileWidth) < 1) return Math.max(1, Math.floor(tileLength / Math.max(piece.length, 1)));
  return Math.max(1, alongLength * alongWidth);
}

function renderOptimization(rows, tileLength, tileWidth, minCut, pattern, lengthLayout, widthLayout) {
  if(window.SP360_PREMIUM)window.SP360_PREMIUM.tileOptimization({rows,tileLength,tileWidth,minCut,pattern,lengthLayout,widthLayout});
  else $("optimizationResults").textContent="A PRO szabásjavaslathoz internetkapcsolat és aktív hozzáférés szükséges.";
}

function renderOptimizationOriginal(rows, tileLength, tileWidth, minCut, pattern, lengthLayout, widthLayout) {
  const pieces = aggregatePiecesFromRows(rows, tileLength, tileWidth);
  const cutPieces = pieces.filter((piece) => !piece.isFull);
  const reusablePieces = cutPieces.filter((piece) => piece.length >= minCut && piece.width >= minCut);
  const reusableCount = reusablePieces.reduce((sum, piece) => sum + piece.count, 0);
  const repeatedPieces = cutPieces.filter((piece) => piece.count > 1).slice(0, 4);
  const cutAreaMm2 = cutPieces.reduce((sum, piece) => sum + piece.areaMm2 * piece.count, 0);
  const suggestions = [];

  if (lengthLayout.startCut > 0.5 && Math.abs(lengthLayout.startCut - lengthLayout.endCut) < 1) {
    suggestions.push(`A hossz irány kezdő és záró vágása azonos (${cm(lengthLayout.startCut)}), ezért ezeket egyformán érdemes előkészíteni.`);
  }
  if (widthLayout.startCut > 0.5 && Math.abs(widthLayout.startCut - widthLayout.endCut) < 1) {
    suggestions.push(`A szélesség irány szélső vágásai azonosak (${cm(widthLayout.startCut)}), ezért a vágások ismételhetők.`);
  }
  repeatedPieces.forEach((piece) => {
    const yieldCount = estimateYieldFromFullTile(piece, tileLength, tileWidth);
    if (yieldCount > 1) suggestions.push(`${cm(piece.length)} × ${cm(piece.width)} darabból egy teljes lapból kb. ${yieldCount} db vágható.`);
  });
  if (pattern === "running-bond") suggestions.push("Félkötésnél külön rakd félre a fél lapos indító darabokat, mert minden második sorban ismétlődnek.");
  if (pattern === "diagonal") suggestions.push("Átlós kiosztásnál a leeső sarokdarabokat külön jelöld, mert több az ismétlődő háromszög/trapéz jellegű vágás.");
  if (!suggestions.length) suggestions.push("A kisebb vágott darabokat külön csoportosítva gyorsabb a munkaközbeni visszakeresés.");

  $("optimizationResults").innerHTML = `
    <div class="result-list">
      ${resultRow("Vágott darab típus", `${cutPieces.length} féle`)}
      ${resultRow("Minimum újrahasznosítható vágás", `${reusableCount} db`)}
      ${resultRow("Vágott darabok beépített felülete", squareM(cutAreaMm2 / 1000000))}
      ${resultRow("Ismétlődő vágások", `${repeatedPieces.length} fő típus`)}
    </div>
    <div class="note">
      <strong>Gyakorlati javaslatok:</strong>
      <ul class="note-list">${suggestions.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
    </div>
  `;
}

function drawLayout(rows, joint, pattern, widthPiecesCount, lengthPiecesCount) {
  const maxCols = 60;
  const maxRows = 60;
  const colsLimited = rows.some((row) => row.cols.length > maxCols);
  const rowsLimited = rows.length > maxRows;
  const shownRows = rowsLimited ? rows.slice(0, maxRows) : rows;
  const shownColRows = shownRows.map((row) => ({ ...row, cols: colsLimited ? row.cols.slice(0, maxCols) : row.cols }));

  const totalWidthMm = shownColRows.reduce(
    (max, row) => Math.max(max, row.cols.reduce((sum, col) => sum + col.size, 0) + Math.max(0, row.cols.length - 1) * joint),
    1
  );
  const totalHeightMm = shownColRows.reduce((sum, row) => sum + row.height, 0) + Math.max(0, shownColRows.length - 1) * joint;
  const scaleX = 760 / Math.max(totalWidthMm, 1);
  const scaleY = 360 / Math.max(totalHeightMm, 1);
  const scale = Math.min(scaleX, scaleY);
  const pad = 96;
  const minPieceSize = 10;
  let y = pad;
  const rects = [];

  shownColRows.forEach((row, rowIndex) => {
    const h = Math.max(minPieceSize, row.height * scale);
    let x = pad;
    row.cols.forEach((col, colIndex) => {
      const w = Math.max(minPieceSize, col.size * scale);
      const isCut = row.cut || col.cut;
      rects.push(`<rect class="tile ${isCut ? "cut" : ""}" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"></rect>`);
      if (pattern === "diagonal") rects.push(`<line class="diag" x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y}"></line>`);
      if (rowIndex === 0 && (col.cut || colIndex === 0 || colIndex === row.cols.length - 1)) {
        rects.push(`<text class="svg-label" x="${x + 5}" y="${Math.max(18, y - 8)}">${cm(col.size)}</text>`);
      }
      if (pattern === "running-bond" && row.shifted && colIndex === 0) {
        rects.push(`<text class="svg-small" x="${x + 5}" y="${y + 16}">félkötés</text>`);
      }
      x += w + joint * scale;
    });
    if (row.cut || rowIndex === 0 || rowIndex === shownColRows.length - 1) {
      let rowLabel = cm(row.height);
      if (rowIndex === 0) rowLabel = `Kezdő: ${cm(row.height)}`;
      if (rowIndex === shownColRows.length - 1) rowLabel = `Záró: ${cm(row.height)}`;
      rects.push(`<text class="svg-row-label" x="8" y="${y + h / 2 + 4}">${escapeHtml(rowLabel)}</text>`);
    }
    y += h + joint * scale;
  });

  const drawnWidth = Math.max(
    620,
    shownColRows.reduce(
      (max, row) => Math.max(max, row.cols.reduce((sum, col) => sum + Math.max(minPieceSize, col.size * scale), 0) + Math.max(0, row.cols.length - 1) * joint * scale),
      0
    ) + pad * 2
  );
  const footerTop = y + 8;
  const footerHeight = 36;
  const drawnHeight = Math.max(280, footerTop + footerHeight + 10);
  let visibleNote =
    colsLimited || rowsLimited
      ? `A rajz rövidítve van: ${lengthPiecesCount} oszlopból legfeljebb ${maxCols}, ${widthPiecesCount} sorból legfeljebb ${maxRows} látszik.`
      : `Minden sor és oszlop látszik: ${lengthPiecesCount} oszlop × ${widthPiecesCount} sor.`;
  if (pattern === "diagonal") visibleNote += " Átlós mintánál a rajz tájékoztató jellegű becslés.";

  $("drawing").innerHTML = `
    <svg viewBox="0 0 ${drawnWidth} ${drawnHeight}" role="img" aria-label="Egyszerű lapkiosztási rajz">
      ${rects.join("")}
      <rect class="svg-note-bg" x="${pad - 8}" y="${footerTop}" width="${Math.max(260, drawnWidth - pad * 2 + 16)}" height="${footerHeight}" rx="10"></rect>
      <text class="svg-note" x="${drawnWidth / 2}" y="${footerTop + 22}">${escapeHtml(visibleNote)}</text>
    </svg>
  `;
}

function calculateClipAndWedge(lengthLayout, widthLayout, tileLengthMm, tileWidthMm, pattern) {
  const spacing = Math.max(100, value("clipSpacing"));
  const verticalJointSegments = Math.max(0, lengthLayout.pieces - 1) * widthLayout.pieces;
  const horizontalJointSegments = Math.max(0, widthLayout.pieces - 1) * lengthLayout.pieces;
  const clipsPerLengthEdge = Math.max(1, Math.ceil(tileLengthMm / spacing));
  const clipsPerWidthEdge = Math.max(1, Math.ceil(tileWidthMm / spacing));
  const patternClipMultiplier = pattern === "diagonal" ? 1.1 : 1;
  let clipBase =
    (verticalJointSegments * clipsPerWidthEdge + horizontalJointSegments * clipsPerLengthEdge) *
    Number(value("clipMode")) *
    patternClipMultiplier;

  if (value("edgeClipMode") === "yes") {
    const edgeClips =
      2 * Math.max(1, lengthLayout.pieces) * clipsPerLengthEdge +
      2 * Math.max(1, widthLayout.pieces) * clipsPerWidthEdge;
    clipBase += edgeClips;
  }

  const clips = Math.ceil(clipBase * (1 + value("clipWaste") / 100));
  const wedges = Math.ceil(Math.max(value("wedgeMin"), clips * (value("wedgeRatio") / 100)));
  return { clipBase, clips, wedges };
}

function calculate() {
  const validation = validateCalculationInputs();
  renderValidationMessages(validation);
  if (validation.errors.length) {
    lastCalculation = null;
    return false;
  }

  const areaLengthM = value("areaLength");
  const areaWidthM = value("areaWidth");
  const areaLengthMm = areaLengthM * 1000;
  const areaWidthMm = areaWidthM * 1000;
  const tileLongMm = value("tileLong") * 10;
  const tileShortMm = value("tileShort") * 10;
  const joint = value("joint");
  const edgeGap = value("edgeGap");
  const minCut = value("minCut");
  const orientation = value("orientation");
  const pattern = value("pattern");
  const tileLengthMm = orientation === "long-length" ? tileLongMm : tileShortMm;
  const tileWidthMm = orientation === "long-length" ? tileShortMm : tileLongMm;

  const lengthLayout = calculateDimension(areaLengthMm, tileLengthMm, joint, edgeGap, minCut, value("lengthMode"));
  const widthLayout = calculateDimension(areaWidthMm, tileWidthMm, joint, edgeGap, minCut, value("widthMode"));
  const lengthPieces = createPieces(lengthLayout, tileLengthMm);
  const widthPieces = createPieces(widthLayout, tileWidthMm);
  const rows = buildRowModel(widthPieces, lengthLayout, tileLengthMm, pattern, joint);

  const grossAreaM2 = areaLengthM * areaWidthM;
  const openings = getOpenings();
  const openingsAreaM2 = openings.reduce((sum, item) => sum + item.area, 0);
  const netAreaM2 = Math.max(0, grossAreaM2 - openingsAreaM2);
  const skirting = calculateSkirting(areaLengthM, areaWidthM, tileLengthMm, tileWidthMm);
  const materialAreaM2 = netAreaM2 + skirting.areaM2;
  const tileAreaM2 = (tileLongMm / 1000) * (tileShortMm / 1000);
  const baseTiles = Math.ceil(materialAreaM2 / Math.max(tileAreaM2, 0.000001));
  const wasteInput = value("waste");
  const effectiveWaste = pattern === "diagonal" ? Math.max(wasteInput, 15) : wasteInput;
  const buyTiles = Math.ceil(baseTiles * (1 + effectiveWaste / 100));
  const boxes = calculateBoxes(materialAreaM2 * (1 + effectiveWaste / 100), buyTiles, tileAreaM2);
  const adhesiveKg = materialAreaM2 * value("adhesiveRate");
  const bags = Math.ceil(adhesiveKg / Math.max(value("bagSize"), 1));
  const groutKgM2 = ((tileLongMm + tileShortMm) / Math.max(tileLongMm * tileShortMm, 1)) * joint * value("tileThickness") * value("groutDensity");
  const groutTotal = groutKgM2 * materialAreaM2 * 1.1;
  const clipData = calculateClipAndWedge(lengthLayout, widthLayout, tileLengthMm, tileWidthMm, pattern);
  const lengthWarning = lengthLayout.warning ? "warning" : "ok";
  const widthWarning = widthLayout.warning ? "warning" : "ok";

  $("layoutResults").innerHTML = `
    <div class="result-list">
      ${resultRow("Lap iránya", `${cm(tileLengthMm)} × ${cm(tileWidthMm)}`)}
      ${resultRow("Mintázat", patternLabel(pattern))}
      ${resultRow("Hossz irány kezdés", lengthLayout.startCut > 0.5 ? cm(lengthLayout.startCut) : "egész lap", lengthWarning)}
      ${resultRow("Hossz irány egész lap", `${lengthLayout.full} db`)}
      ${resultRow("Hossz irány vége", lengthLayout.endCut > 0.5 ? cm(lengthLayout.endCut) : "nincs vágás", lengthWarning)}
      ${resultRow("Szélesség irány kezdés", widthLayout.startCut > 0.5 ? cm(widthLayout.startCut) : "egész lap", widthWarning)}
      ${resultRow("Szélesség irány egész lap", `${widthLayout.full} db`)}
      ${resultRow("Szélesség irány vége", widthLayout.endCut > 0.5 ? cm(widthLayout.endCut) : "nincs vágás", widthWarning)}
      ${resultRow("Kiosztási darabok", `${lengthLayout.pieces} oszlop × ${widthLayout.pieces} sor`)}
      ${pattern === "running-bond" ? resultRow("Eltolt sorok", `${Math.floor(widthPieces.length / 2)} db`) : ""}
    </div>
    <div class="note">${getPatternNote(pattern)}</div>
  `;

  const openingText = openingsAreaM2 > 0 ? `${squareM(openingsAreaM2)} levonva` : "nincs levonás";
  const boxText =
    boxes.boxes > 0
      ? `${boxes.boxes} doboz${boxes.inconsistent ? " (lap/doboz alapján)" : ""}`
      : "nincs doboz adat";
  const leftoverText = boxes.boxes > 0 ? `${squareM(boxes.leftoverM2)} / ${boxes.leftoverPieces} db maradék` : "-";
  const skirtingText = skirting.enabled
    ? `${moneylessNumber(skirting.linearM)} fm, ${skirting.pieces} csík, kb. ${skirting.sourceTiles} lapból`
    : "nincs számolva";

  $("materialResults").innerHTML = `
    <div class="result-list">
      ${resultRow("Bruttó felület", squareM(grossAreaM2))}
      ${resultRow("Nyílás / kivonás", openingText)}
      ${resultRow("Nettó burkolandó felület", squareM(netAreaM2))}
      ${resultRow("Lábazat / szegély", skirtingText)}
      ${resultRow("Anyaggal számolt felület", squareM(materialAreaM2))}
      ${resultRow("Lap minimum", `${baseTiles} db`)}
      ${resultRow("Alkalmazott ráhagyás", `${effectiveWaste}%`)}
      ${resultRow("Lap ráhagyással", `${buyTiles} db`)}
      ${resultRow("Doboz szükséges", boxText)}
      ${resultRow("Doboz maradék", leftoverText)}
      ${resultRow("Ragasztó", `${kg(adhesiveKg)} ≈ ${bags} zsák`)}
      ${resultRow("Fugázó becslés", kg(groutTotal))}
      ${resultRow("Papucs alap kiosztás", `${Math.ceil(clipData.clipBase)} db`)}
      ${resultRow(`${joint} mm-es papucs/talp`, `${clipData.clips} db`)}
      ${resultRow("Ék becslés", `${clipData.wedges} db, mert újrahasználható`)}
    </div>
    <div class="note">A mennyiségek saját használatra való gyakorlati becslések. A választott ragasztó/fugázó gyártói fogyása eltérhet.</div>
  `;

  renderCutList(rows, tileLengthMm, tileWidthMm, pattern);
  renderOptimization(rows, tileLengthMm, tileWidthMm, minCut, pattern, lengthLayout, widthLayout);
  drawLayout(rows, joint, pattern, widthPieces.length, lengthPieces.length);

  lastCalculation = {
    name: String(value("surfaceName") || "Felület").trim() || "Felület",
    pattern: patternLabel(pattern),
    grossAreaM2,
    openingsAreaM2,
    netAreaM2,
    skirting,
    materialAreaM2,
    baseTiles,
    buyTiles,
    boxes: boxes.boxes,
    leftoverM2: boxes.leftoverM2,
    adhesiveKg,
    bags,
    groutKg: groutTotal,
    clips: clipData.clips,
    wedges: clipData.wedges,
    tileLabel: `${cm(tileLengthMm)} × ${cm(tileWidthMm)}`,
    tileAreaM2,
    boxM2: value("boxM2"),
    boxPieces: value("boxPieces"),
    bagSize: value("bagSize"),
    joint,
  };
  renderSurfaceSummary();
  return true;
}

function validateQuickInputs() {
  const checks = [
    ["quickLength", value("quickLength") > 0],
    ["quickWidth", value("quickWidth") > 0],
    ["quickTileLong", value("quickTileLong") > 0],
    ["quickTileShort", value("quickTileShort") > 0],
    ["quickWaste", value("quickWaste") >= 0],
    ["quickBoxM2", value("quickBoxM2") >= 0],
    ["quickBoxPieces", Number.isInteger(value("quickBoxPieces")) && value("quickBoxPieces") >= 0],
    ["quickAdhesiveRate", value("quickAdhesiveRate") >= 0],
    ["quickBagSize", value("quickBagSize") > 0],
  ];
  checks.forEach(([id, valid]) => markInvalid(id, !valid));
  return checks.every(([, valid]) => valid);
}

function quickCalculate() {
  if (!validateQuickInputs()) {
    $("quickResults").innerHTML = `<div class="note warning">Ellenőrizd a pirossal megjelölt gyors számítási mezőket.</div>`;
    return false;
  }
  const length = value("quickLength");
  const width = value("quickWidth");
  const tileLong = value("quickTileLong") / 100;
  const tileShort = value("quickTileShort") / 100;
  const area = length * width;
  const tileArea = Math.max(tileLong * tileShort, 0.000001);
  const baseTiles = Math.ceil(area / tileArea);
  const buyTiles = Math.ceil(baseTiles * (1 + value("quickWaste") / 100));
  const boxes = calculateBoxEstimate({
    targetM2: area * (1 + value("quickWaste") / 100),
    buyTiles,
    boxM2: value("quickBoxM2"),
    boxPieces: value("quickBoxPieces"),
    tileAreaM2: tileArea,
  });
  const adhesiveKg = area * value("quickAdhesiveRate");
  const bags = Math.ceil(adhesiveKg / Math.max(value("quickBagSize"), 1));
  const cols = Math.ceil(length / Math.max(tileLong, 0.001));
  const rows = Math.ceil(width / Math.max(tileShort, 0.001));
  const roughClips = Math.ceil(((cols - 1) * rows + (rows - 1) * cols) * 1.1);

  $("quickResults").innerHTML = `
    ${resultRow("Felület", squareM(area))}
    ${resultRow("Lap ráhagyással", `${buyTiles} db`)}
    ${resultRow("Doboz", boxes.boxes > 0 ? `${boxes.boxes} doboz${boxes.inconsistent ? " (lap/doboz alapján)" : ""}` : "nincs doboz adat")}
    ${resultRow("Ragasztó", `${kg(adhesiveKg)} ≈ ${bags} zsák`)}
    ${resultRow("Papucs gyors becslés", `${roughClips} db körül`)}
    ${
      boxes.inconsistent
        ? `<div class="note warning">A doboz m² és a lap/doboz adat nem egyezik. Ellenőrizd a csomagolást; a program a lap/doboz értéket használja.</div>`
        : ""
    }
  `;
  return true;
}

function quickToMain() {
  if (!quickCalculate()) {
    showFeedback("Az átemelés előtt javítsd a gyors számítás adatait.", "error");
    return;
  }
  setValue("areaLength", value("quickLength"));
  setValue("areaWidth", value("quickWidth"));
  setValue("tileLong", value("quickTileLong"));
  setValue("tileShort", value("quickTileShort"));
  setValue("waste", value("quickWaste"));
  setValue("boxM2", value("quickBoxM2"));
  setValue("boxPieces", value("quickBoxPieces"));
  setValue("adhesiveRate", value("quickAdhesiveRate"));
  setValue("bagSize", value("quickBagSize"));
  if (calculate()) {
    showFeedback("Az adatok átkerültek a fő számításba.");
    $("eredmenyek").scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    showFeedback("Az átemelt adatok között javítandó érték van.", "error");
  }
}

async function addCurrentSurface() {
  if (!calculate() || !lastCalculation) {
    showFeedback("A felület nem adható hozzá, amíg hibás adat van.", "error");
    return false;
  }
  const candidate={id:Date.now(),...JSON.parse(JSON.stringify(lastCalculation))},before=JSON.stringify(surfaceList);
  try{await window.SP360_PREMIUM.calculate('tile-summary',{surfaces:[...surfaceList,candidate]});if(JSON.stringify(surfaceList)!==before)throw Error('Közben megváltozott a felületlista. Ismételd meg a hozzáadást.')}catch(e){showFeedback(e.message,'error');return false}
  surfaceList.push(candidate);
  saveJson(SURFACE_KEY, surfaceList);
  renderSurfaceSummary();
  showFeedback(`„${lastCalculation.name}” hozzáadva az összesítőhöz.`);
  return true;
}

function removeSurface(id) {
  const item = surfaceList.find((surface) => surface.id === id);
  if (!item || !window.confirm(`Biztosan törlöd ezt a felületet: „${item.name}”?`)) return;
  surfaceList = surfaceList.filter((item) => item.id !== id);
  saveJson(SURFACE_KEY, surfaceList);
  renderSurfaceSummary();
  showFeedback("A felület törölve.", "warning");
}

function clearSurfaces() {
  if (!surfaceList.length || !window.confirm("Biztosan törlöd az összes hozzáadott felületet?")) return;
  surfaceList = [];
  saveJson(SURFACE_KEY, surfaceList);
  renderSurfaceSummary();
  showFeedback("Az összes hozzáadott felület törölve.", "warning");
}

function getSurfaceTotals() {
  return surfaceList.reduce(
    (acc, item) => {
      acc.materialAreaM2 += Number(item.materialAreaM2) || 0;
      acc.adhesiveKg += Number(item.adhesiveKg) || 0;
      acc.groutKg += Number(item.groutKg) || 0;
      acc.clips += Number(item.clips) || 0;
      acc.wedges = Math.max(acc.wedges, Number(item.wedges) || 0);
      acc.skirtingLinearM += Number(item.skirting?.linearM) || 0;
      acc.skirtingPieces += Number(item.skirting?.pieces) || 0;
      return acc;
    },
    { materialAreaM2: 0, adhesiveKg: 0, groutKg: 0, clips: 0, wedges: 0, skirtingLinearM: 0, skirtingPieces: 0 }
  );
}

function getMaterialGroups() {
  const groups = new Map();
  surfaceList.forEach((item) => {
    const tileLabel = String(item.tileLabel || "Ismeretlen lap");
    const boxPieces = Math.max(0, Math.floor(Number(item.boxPieces) || 0));
    const boxM2 = Math.max(0, Number(item.boxM2) || 0);
    const tileAreaM2 = Math.max(0, Number(item.tileAreaM2) || 0);
    const bagSize = Math.max(0, Number(item.bagSize) || 0);
    const joint = Math.max(0, Number(item.joint) || 0);
    const key = [tileLabel, boxPieces, boxM2, bagSize, joint].join("|");
    const group = groups.get(key) || {
      tileLabel,
      boxPieces,
      boxM2,
      tileAreaM2,
      bagSize,
      joint,
      surfaces: 0,
      materialAreaM2: 0,
      buyTiles: 0,
      adhesiveKg: 0,
      legacyBoxes: 0,
      legacyBags: 0,
    };
    group.surfaces += 1;
    group.materialAreaM2 += Number(item.materialAreaM2) || 0;
    group.buyTiles += Number(item.buyTiles) || 0;
    group.adhesiveKg += Number(item.adhesiveKg) || 0;
    group.legacyBoxes += Number(item.boxes) || 0;
    group.legacyBags += Number(item.bags) || 0;
    groups.set(key, group);
  });

  return [...groups.values()].map((group) => {
    const boxData =
      group.boxPieces > 0 || group.boxM2 > 0
        ? calculateBoxEstimate({
            targetM2: group.buyTiles * group.tileAreaM2,
            buyTiles: group.buyTiles,
            boxM2: group.boxM2,
            boxPieces: group.boxPieces,
            tileAreaM2: group.tileAreaM2,
          })
        : { boxes: group.legacyBoxes, leftoverPieces: 0 };
    return {
      ...group,
      boxes: boxData.boxes,
      leftoverPieces: boxData.leftoverPieces,
      bags: group.bagSize > 0 ? Math.ceil(group.adhesiveKg / group.bagSize) : group.legacyBags,
    };
  });
}

function renderSurfaceSummary() {
  const container = $("surfaceSummaryResults");
  if (!container) return;
  if (!surfaceList.length) {
    container.innerHTML = `
      <div class="note">Még nincs hozzáadott felület. Számolj ki egy helyiséget, majd nyomd meg a „Felület hozzáadása” gombot.</div>
    `;
    return;
  }

  const totals = getSurfaceTotals();
  const materialGroups = getMaterialGroups();
  const rowsHtml = surfaceList
    .map(
      (item) => `
        <tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${squareM(Number(item.materialAreaM2) || 0)}</td>
          <td>${Math.max(0, Math.ceil(Number(item.buyTiles) || 0))} db</td>
          <td>${Math.max(0, Math.ceil(Number(item.boxes) || 0)) || "-"}</td>
          <td>${Math.max(0, Math.ceil(Number(item.bags) || 0))} zsák</td>
          <td>${Math.max(0, Math.ceil(Number(item.clips) || 0))} db</td>
          <td><button class="tiny-button" type="button" data-remove-surface="${Number(item.id) || 0}">Törlés</button></td>
        </tr>
      `
    )
    .join("");
  const materialRowsHtml = materialGroups
    .map(
      (group) => `
        <tr>
          <td>${escapeHtml(group.tileLabel)}</td>
          <td>${group.surfaces} felület</td>
          <td>${squareM(group.materialAreaM2)}</td>
          <td>${Math.ceil(group.buyTiles)} db</td>
          <td>${group.boxes > 0 ? `${group.boxes} doboz` : "-"}</td>
          <td>${kg(group.adhesiveKg)} ≈ ${group.bags} zsák</td>
        </tr>
      `
    )
    .join("");

  container.innerHTML = `
    <div class="table-wrap">
      <table class="summary-table">
        <thead><tr><th>Felület</th><th>Anyag felület</th><th>Lap</th><th>Doboz</th><th>Ragasztó</th><th>Papucs</th><th></th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
    <div class="material-groups">
      <h3>Anyagfajtánkénti összesítés</h3>
      <div class="table-wrap">
        <table class="summary-table">
          <thead><tr><th>Lap</th><th>Felületek</th><th>Anyag felület</th><th>Lap</th><th>Doboz</th><th>Ragasztó</th></tr></thead>
          <tbody>${materialRowsHtml}</tbody>
        </table>
      </div>
    </div>
    <div class="result-list totals-list">
      ${resultRow("Összes anyaggal számolt felület", squareM(totals.materialAreaM2))}
      ${resultRow("Anyagcsoportok", `${materialGroups.length} féle`)}
      ${resultRow("Összes ragasztó", kg(totals.adhesiveKg))}
      ${resultRow("Összes fugázó", kg(totals.groutKg))}
      ${resultRow("Összes papucs/talp", `${totals.clips} db`)}
      ${resultRow("Ék készlet becslés", `${totals.wedges} db körül`)}
      ${resultRow("Lábazat összesen", `${moneylessNumber(totals.skirtingLinearM)} fm / ${totals.skirtingPieces} csík`)}
    </div>
    <div class="summary-actions"><button id="clearSurfacesButton" type="button">Összes felület törlése</button></div>
  `;

  container.querySelectorAll("[data-remove-surface]").forEach((button) => {
    button.addEventListener("click", () => removeSurface(Number(button.dataset.removeSurface)));
  });
  $("clearSurfacesButton")?.addEventListener("click", clearSurfaces);
}

function buildSummaryText() {
  if (!surfaceList.length) return "Nincs hozzáadott felület.";
  const totals = getSurfaceTotals();
  const materialGroups = getMaterialGroups();
  const lines = [];
  lines.push(`Burkolat számítás – ${value("projectName")}`);
  lines.push("");
  surfaceList.forEach((item, index) => {
    lines.push(`${index + 1}. ${item.name}`);
    lines.push(`- Lap: ${item.tileLabel}, ${item.pattern}`);
    lines.push(`- Anyaggal számolt felület: ${squareM(item.materialAreaM2)}`);
    lines.push(`- Lap ráhagyással: ${item.buyTiles} db`);
    if (item.boxes) lines.push(`- Doboz: ${item.boxes} doboz`);
    lines.push(`- Ragasztó: ${kg(item.adhesiveKg)} ≈ ${item.bags} zsák`);
    lines.push(`- Fugázó: ${kg(item.groutKg)}`);
    lines.push(`- Papucs/talp: ${item.clips} db`);
    lines.push(`- Ék: ${item.wedges} db körül`);
    if (item.skirting?.enabled) lines.push(`- Lábazat: ${moneylessNumber(item.skirting.linearM)} fm, ${item.skirting.pieces} csík`);
    lines.push("");
  });
  lines.push("Anyagfajtánként:");
  materialGroups.forEach((group) => {
    lines.push(`- ${group.tileLabel}: ${Math.ceil(group.buyTiles)} db, ${group.boxes || 0} doboz, ${kg(group.adhesiveKg)} ≈ ${group.bags} zsák`);
  });
  lines.push("");
  lines.push("Teljes összesítés:");
  lines.push(`- Anyaggal számolt felület: ${squareM(totals.materialAreaM2)}`);
  lines.push(`- Ragasztó: ${kg(totals.adhesiveKg)}`);
  lines.push(`- Fugázó: ${kg(totals.groutKg)}`);
  lines.push(`- Papucs/talp: ${totals.clips} db`);
  lines.push(`- Ék készlet: ${totals.wedges} db körül`);
  return lines.join("\n");
}

async function copySummary() {
  if (!calculate()) {
    showFeedback("A másolás előtt javítsd a hibás adatokat.", "error");
    return;
  }
  const text = buildSummaryText();
  try {
    await navigator.clipboard.writeText(text);
    showFeedback("Az összesítő a vágólapra került.");
  } catch {
    window.prompt("Másold ki az összesítőt:", text);
  }
}

function getSavedProjects() {
  return loadJson(STORAGE_KEY, {});
}

function setSavedProjects(projects) {
  saveJson(STORAGE_KEY, projects);
}

function collectProject() {
  const data = {};
  fields.forEach((id) => (data[id] = $(id).value));
  return { version: 4, savedAt: new Date().toISOString(), data, surfaces: surfaceList };
}

function sanitizeSurface(item, index) {
  if (!item || typeof item !== "object") throw new Error(`A(z) ${index + 1}. felület adatai hibásak.`);
  const numberFields = [
    "grossAreaM2",
    "openingsAreaM2",
    "netAreaM2",
    "materialAreaM2",
    "baseTiles",
    "buyTiles",
    "boxes",
    "leftoverM2",
    "adhesiveKg",
    "bags",
    "groutKg",
    "clips",
    "wedges",
    "tileAreaM2",
    "boxM2",
    "boxPieces",
    "bagSize",
    "joint",
  ];
  const sanitized = {
    id: Number.isFinite(Number(item.id)) ? Number(item.id) : Date.now() + index,
    name: String(item.name || `Felület ${index + 1}`).slice(0, 120),
    pattern: String(item.pattern || "Egyenes kiosztás").slice(0, 80),
    tileLabel: String(item.tileLabel || "Ismeretlen lap").slice(0, 80),
  };
  numberFields.forEach((field) => {
    const parsed = Number(item[field] ?? 0);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`A(z) ${index + 1}. felület „${field}” értéke hibás.`);
    sanitized[field] = parsed;
  });
  sanitized.skirting = {
    enabled: Boolean(item.skirting?.enabled),
    linearM: Math.max(0, Number(item.skirting?.linearM) || 0),
    areaM2: Math.max(0, Number(item.skirting?.areaM2) || 0),
    pieces: Math.max(0, Math.ceil(Number(item.skirting?.pieces) || 0)),
    sourceTiles: Math.max(0, Math.ceil(Number(item.skirting?.sourceTiles) || 0)),
    stripsPerTile: Math.max(0, Math.ceil(Number(item.skirting?.stripsPerTile) || 0)),
  };
  return sanitized;
}

function sanitizeProject(project) {
  if (!project || typeof project !== "object" || !project.data || typeof project.data !== "object") {
    throw new Error("A fájl nem tartalmaz érvényes projektadatokat.");
  }
  const version = Number(project.version || 1);
  if (!Number.isFinite(version) || version < 1 || version > 4) {
    throw new Error("A projektfájl verziója nem támogatott.");
  }

  const data = {};
  fields.forEach((id) => {
    if (project.data[id] === undefined) return;
    const element = $(id);
    const raw = project.data[id];
    if (element.tagName === "SELECT") {
      const allowed = [...element.options].map((option) => option.value);
      if (!allowed.includes(String(raw))) throw new Error(`A(z) „${id}” választott értéke hibás.`);
      data[id] = String(raw);
    } else if (element.type === "text") {
      data[id] = String(raw).slice(0, 120);
    } else {
      const parsed = Number(raw);
      if (!Number.isFinite(parsed)) throw new Error(`A(z) „${id}” számértéke hibás.`);
      const min = element.min === "" ? -Infinity : Number(element.min);
      const max = element.max === "" ? Infinity : Number(element.max);
      if (parsed < min || parsed > max) throw new Error(`A(z) „${id}” értéke kívül esik a megengedett tartományon.`);
      data[id] = String(parsed);
    }
  });

  const surfaces = Array.isArray(project.surfaces) ? project.surfaces.slice(0, 100).map(sanitizeSurface) : [];
  return { version: 4, savedAt: String(project.savedAt || new Date().toISOString()), data, surfaces };
}

function applyProject(project) {
  let sanitized;
  try {
    sanitized = sanitizeProject(project);
  } catch (error) {
    showFeedback(error.message || "A projekt nem tölthető be.", "error", 4200);
    return false;
  }
  fields.forEach((id) => {
    if (sanitized.data[id] !== undefined) setValue(id, sanitized.data[id]);
  });
  surfaceList = sanitized.surfaces;
  saveJson(SURFACE_KEY, surfaceList);
  const calculated = calculate();
  if (calculated) showFeedback("A projekt sikeresen betöltődött.");
  return calculated;
}

function refreshSavedProjects() {
  const select = $("savedProjects");
  const projects = getSavedProjects();
  const names = Object.keys(projects).sort((a, b) => a.localeCompare(b, "hu"));
  select.innerHTML = names.length === 0 ? `<option value="">Nincs mentett projekt</option>` : names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
}

function saveProject() {
  const projects = getSavedProjects();
  const name = String(value("projectName") || "").trim() || `Burkolat ${new Date().toLocaleDateString("hu-HU")}`;
  setValue("projectName", name);
  if (projects[name] && !window.confirm(`A(z) „${name}” projekt már létezik. Felülírod?`)) return false;
  projects[name] = collectProject();
  setSavedProjects(projects);
  refreshSavedProjects();
  setValue("savedProjects", name);
  showFeedback(`A(z) „${name}” projekt elmentve.`);
  return true;
}

function downloadJsonFile(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function safeFilename(name) {
  return String(name || "burkolat-projekt")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9áéíóöőúüű-]+/gi, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "") || "burkolat-projekt";
}

function exportCurrentProject() {
  if (!calculate()) {
    showFeedback("A mentés előtt javítsd a hibás adatokat.", "error");
    return;
  }
  downloadJsonFile(`${safeFilename(value("projectName"))}.json`, collectProject());
  showFeedback("A projektfájl letöltése elindult.");
}

function importProjectFromFile(file) {
  if (!file) {
    setButtonWorking($("importProjectButton"), false);
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(String(reader.result || "{}"));
      const sanitized = sanitizeProject(parsed);
      if (applyProject(sanitized)) {
        const projects = getSavedProjects();
        const name = String(value("projectName") || "Importált projekt").trim();
        projects[name] = collectProject();
        setSavedProjects(projects);
        refreshSavedProjects();
        setValue("savedProjects", name);
        showFeedback("A projektfájl betöltve és elmentve.");
      }
    } catch (error) {
      showFeedback(error.message || "Nem sikerült beolvasni a projektfájlt.", "error", 4200);
    }
    setButtonWorking($("importProjectButton"), false);
  };
  reader.onerror = () => {
    setButtonWorking($("importProjectButton"), false);
    showFeedback("A projektfájl nem olvasható.", "error");
  };
  reader.readAsText(file, "utf-8");
}

function getPresets() {
  return loadJson(PRESET_KEY, {});
}

function setPresets(presets) {
  saveJson(PRESET_KEY, presets);
}

function collectPreset() {
  const data = {};
  presetFields.forEach((id) => (data[id] = $(id).value));
  return data;
}

function applyPreset(preset) {
  if (!preset) return;
  presetFields.forEach((id) => {
    if (preset[id] !== undefined) setValue(id, preset[id]);
  });
  calculate();
}

function refreshPresets() {
  const select = $("presetSelect");
  const presets = getPresets();
  const names = Object.keys(presets).sort((a, b) => a.localeCompare(b, "hu"));
  select.innerHTML = names.length === 0 ? `<option value="">Nincs mentett beállítás</option>` : names.map((name) => `<option value="${escapeHtml(name)}">${escapeHtml(name)}</option>`).join("");
}

function savePreset() {
  const name = String(value("presetName") || "").trim() || `${value("tileLong")}×${value("tileShort")} lap`;
  const presets = getPresets();
  if (presets[name] && !window.confirm(`A(z) „${name}” beállítás már létezik. Felülírod?`)) return;
  presets[name] = collectPreset();
  setPresets(presets);
  refreshPresets();
  setValue("presetName", name);
  setValue("presetSelect", name);
  showFeedback(`A(z) „${name}” beállítás elmentve.`);
}

function loadPreset() {
  const presets = getPresets();
  const name = value("presetSelect");
  if (!presets[name]) {
    showFeedback("Nincs betölthető beállítás.", "warning");
    return;
  }
  applyPreset(presets[name]);
  showFeedback(`A(z) „${name}” beállítás betöltve.`);
}

function deletePreset() {
  const name = value("presetSelect");
  if (!name) {
    showFeedback("Nincs törölhető beállítás.", "warning");
    return;
  }
  if (!window.confirm(`Biztosan törlöd ezt a beállítást: „${name}”?`)) return;
  const presets = getPresets();
  delete presets[name];
  setPresets(presets);
  refreshPresets();
  showFeedback("A beállítás törölve.", "warning");
}

fields.forEach((id) => {
  $(id).addEventListener("input", calculate);
  $(id).addEventListener("change", calculate);
});
quickFields.forEach((id) => {
  $(id).addEventListener("input", quickCalculate);
  $(id).addEventListener("change", quickCalculate);
});

document.addEventListener(
  "click",
  (event) => {
    const button = event.target.closest("button");
    if (button) pulseButton(button);
  },
  true
);

$("quickToMainButton").addEventListener("click", quickToMain);
$("calculateButton").addEventListener("click", () => {
  if (calculate()) {
    showFeedback("A számítás frissült.");
    $("eredmenyek").scrollIntoView({ behavior: "smooth", block: "start" });
  } else {
    showFeedback("Javítsd a megjelölt adatokat.", "error");
  }
});
$("addSurfaceButton").addEventListener("click", addCurrentSurface);
$("saveProjectButton").addEventListener("click", () => {
  if (!calculate()) {
    showFeedback("A mentés előtt javítsd a hibás adatokat.", "error");
    return;
  }
  saveProject();
});
$("loadProjectButton").addEventListener("click", () => {
  const project = getSavedProjects()[value("savedProjects")];
  if (!project) {
    showFeedback("Nincs betölthető projekt.", "warning");
    return;
  }
  applyProject(project);
});
$("deleteProjectButton").addEventListener("click", () => {
  const name = value("savedProjects");
  if (!name) {
    showFeedback("Nincs törölhető projekt.", "warning");
    return;
  }
  if (!window.confirm(`Biztosan törlöd ezt a projektet: „${name}”?`)) return;
  const projects = getSavedProjects();
  delete projects[name];
  setSavedProjects(projects);
  refreshSavedProjects();
  showFeedback("A projekt törölve.", "warning");
});
$("exportProjectButton").addEventListener("click", exportCurrentProject);
$("importProjectButton").addEventListener("click", () => {
  showFeedback("Válaszd ki a megnyitandó projektfájlt.", "warning");
  $("importFile").click();
});
$("importFile").addEventListener("change", (event) => {
  importProjectFromFile(event.target.files?.[0]);
  event.target.value = "";
});
$("copySummaryButton").addEventListener("click", copySummary);
$("printButton").addEventListener("click", () => {
  if (!calculate()) {
    showFeedback("Nyomtatás előtt javítsd a hibás adatokat.", "error");
    return;
  }
  const button = $("printButton");
  setButtonWorking(button, true);
  showFeedback("A nyomtatási nézet megnyílik.");
  window.setTimeout(() => {
    setButtonWorking(button, false);
    window.print();
  }, 180);
});
$("savePresetButton").addEventListener("click", savePreset);
$("loadPresetButton").addEventListener("click", loadPreset);
$("deletePresetButton").addEventListener("click", deletePreset);

refreshSavedProjects();
refreshPresets();
quickCalculate();
calculate();

if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch(() => {
      showFeedback("Az offline gyorsítótár most nem érhető el.", "warning");
    });
  });
}
