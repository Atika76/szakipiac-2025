(function exposeCalculationCore(globalScope) {
  function calculateCentered(total, tile, joint, edgeGap, minCut) {
    const available = Math.max(0, total - edgeGap * 2);
    const tolerance = 0.5;
    const emptyResult = {
      mode: "center",
      full: 0,
      startCut: 0,
      endCut: 0,
      pieces: 0,
      joints: 0,
      available,
      warning: true,
    };

    if (available <= tolerance || tile <= tolerance) return emptyResult;

    const maxFull = Math.floor((available + joint) / (tile + joint));
    const exactFullCandidates = [];
    const cutCandidates = [];

    for (let full = maxFull; full >= 1; full--) {
      const joints = Math.max(0, full - 1);
      const used = full * tile + joints * joint;
      if (Math.abs(available - used) <= tolerance) {
        exactFullCandidates.push({
          mode: "center",
          full,
          startCut: 0,
          endCut: 0,
          pieces: full,
          joints,
          available,
          warning: false,
        });
      }
    }

    for (let full = maxFull; full >= 0; full--) {
      const joints = full + 1;
      const cut = (available - full * tile - joints * joint) / 2;
      if (cut > tolerance && cut <= tile + tolerance) {
        const normalizedCut = Math.min(cut, tile);
        cutCandidates.push({
          mode: "center",
          full,
          startCut: normalizedCut,
          endCut: normalizedCut,
          pieces: full + 2,
          joints,
          available,
          warning: normalizedCut < minCut,
        });
      }
    }

    return exactFullCandidates[0] || cutCandidates.find((item) => item.startCut >= minCut) || cutCandidates[0] || emptyResult;
  }

  function calculateFullStart(total, tile, joint, edgeGap, minCut) {
    const available = Math.max(0, total - edgeGap * 2);
    const maxFull = Math.floor((available + joint) / (tile + joint));

    for (let full = maxFull; full >= 0; full--) {
      const jointsBetweenFull = Math.max(0, full - 1);
      const remainingAfterFull = available - full * tile - jointsBetweenFull * joint;
      let endCut = 0;
      let joints = jointsBetweenFull;

      if (remainingAfterFull > 0.5) {
        endCut = Math.max(0, remainingAfterFull - joint);
        joints += 1;
      }

      if (endCut <= tile) {
        return {
          mode: "full",
          full,
          startCut: 0,
          endCut,
          pieces: full + (endCut > 0.5 ? 1 : 0),
          joints,
          available,
          warning: endCut > 0.5 && endCut < minCut,
        };
      }
    }

    return { mode: "full", full: 0, startCut: 0, endCut: 0, pieces: 0, joints: 0, available, warning: true };
  }

  function calculateDimension(total, tile, joint, edgeGap, minCut, mode) {
    return mode === "center"
      ? calculateCentered(total, tile, joint, edgeGap, minCut)
      : calculateFullStart(total, tile, joint, edgeGap, minCut);
  }

  function calculateBoxEstimate({ targetM2, buyTiles, boxM2, boxPieces, tileAreaM2 }) {
    const safeTargetM2 = Math.max(0, Number(targetM2) || 0);
    const safeBuyTiles = Math.max(0, Math.ceil(Number(buyTiles) || 0));
    const safeBoxM2 = Math.max(0, Number(boxM2) || 0);
    const safeBoxPieces = Math.max(0, Math.floor(Number(boxPieces) || 0));
    const safeTileAreaM2 = Math.max(0, Number(tileAreaM2) || 0);
    const calculatedBoxM2 = safeBoxPieces > 0 && safeTileAreaM2 > 0 ? safeBoxPieces * safeTileAreaM2 : 0;
    const differenceRatio =
      safeBoxM2 > 0 && calculatedBoxM2 > 0
        ? Math.abs(safeBoxM2 - calculatedBoxM2) / Math.max(safeBoxM2, calculatedBoxM2)
        : 0;
    const inconsistent = differenceRatio > 0.02;
    const boxesByM2 = safeBoxM2 > 0 ? Math.ceil(safeTargetM2 / safeBoxM2) : 0;
    const boxesByPieces = safeBoxPieces > 0 ? Math.ceil(safeBuyTiles / safeBoxPieces) : 0;
    const source = safeBoxPieces > 0 ? "pieces" : safeBoxM2 > 0 ? "area" : "none";
    const boxes = source === "pieces" ? boxesByPieces : boxesByM2;
    const effectiveBoxM2 = source === "pieces" ? calculatedBoxM2 : safeBoxM2;
    const leftoverPieces = safeBoxPieces > 0 && boxes > 0 ? Math.max(0, boxes * safeBoxPieces - safeBuyTiles) : 0;
    const leftoverM2 =
      source === "pieces" && safeTileAreaM2 > 0
        ? leftoverPieces * safeTileAreaM2
        : effectiveBoxM2 > 0 && boxes > 0
          ? Math.max(0, boxes * effectiveBoxM2 - safeTargetM2)
          : 0;

    return {
      boxM2: safeBoxM2,
      boxPieces: safeBoxPieces,
      boxesByM2,
      boxesByPieces,
      boxes,
      source,
      inconsistent,
      calculatedBoxM2,
      differenceRatio,
      leftoverM2,
      leftoverPieces,
    };
  }

  const api = {
    calculateCentered,
    calculateFullStart,
    calculateDimension,
    calculateBoxEstimate,
  };

  globalScope.CalculationCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
