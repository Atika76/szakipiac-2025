/* Generated from burkolat/app.js; run node scripts/sync-tile-pro-engine.cjs --check. */
(function(root){'use strict';
const {calculateBoxEstimate}=root.CalculationCore;
function cm(number) {
  return `${(number / 10).toLocaleString("hu-HU", { maximumFractionDigits: 1 })} cm`;
}
function squareM(number) {
  return `${number.toLocaleString("hu-HU", { maximumFractionDigits: 2 })} m²`;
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
function estimateYieldFromFullTile(piece, tileLength, tileWidth) {
  const alongLength = Math.max(1, Math.floor(tileLength / Math.max(piece.length, 1)));
  const alongWidth = Math.max(1, Math.floor(tileWidth / Math.max(piece.width, 1)));
  if (Math.abs(piece.length - tileLength) < 1) return Math.max(1, Math.floor(tileWidth / Math.max(piece.width, 1)));
  if (Math.abs(piece.width - tileWidth) < 1) return Math.max(1, Math.floor(tileLength / Math.max(piece.length, 1)));
  return Math.max(1, alongLength * alongWidth);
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
function calculate(action,p){
 if(!p||typeof p!=='object')throw Error('payload');
 if(action==='tile-summary'){
  if(!Array.isArray(p.surfaces)||p.surfaces.length>500)throw Error('surfaces');
  const surfaceList=p.surfaces;
  const numeric=['materialAreaM2','adhesiveKg','groutKg','clips','wedges','boxPieces','boxM2','tileAreaM2','bagSize','joint','buyTiles'];
  for(const item of surfaceList)for(const key of numeric)if(item[key]!=null&&(!Number.isFinite(Number(item[key]))||Number(item[key])<0||Number(item[key])>1e9))throw Error('invalid surface');
  // Original functions close over surfaceList; bind the request locally, never globally.
  const totals=(function getSurfaceTotals() {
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
} )();
  const groups=(function getMaterialGroups() {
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
} )();
  return {totals,groups};
 }
 const {rows,tileLength,tileWidth,minCut,pattern,lengthLayout,widthLayout}=p;
 if(!Array.isArray(rows)||rows.length>2000||!rows.every(r=>Array.isArray(r.cols)&&r.cols.length<=2000)||rows.reduce((n,r)=>n+r.cols.length,0)>10000)throw Error('rows');
 for(const n of [tileLength,tileWidth,minCut])if(!Number.isFinite(n)||n<0||n>100000)throw Error('dimension');
 if(!lengthLayout||!widthLayout)throw Error('layout');
 for(const r of rows){if(!Number.isFinite(r.height)||r.height<0||r.height>100000)throw Error('height');for(const c of r.cols)if(!Number.isFinite(c.size)||c.size<0||c.size>100000)throw Error('size')}
 const output={innerHTML:''};const $=()=>output;
 (function renderOptimizationOriginal(rows, tileLength, tileWidth, minCut, pattern, lengthLayout, widthLayout) {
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
})(rows,tileLength,tileWidth,minCut,pattern,lengthLayout,widthLayout);
 return {html:output.innerHTML};
}
root.SP360_TILE_ENGINE={calculate};
})(globalThis);
