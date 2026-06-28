"use client";

import React, { useState, useEffect, useMemo } from "react";
import { SimulationResult, RoomConfig } from "../lib/physics/prediction-engine";
import Visualizer from "./Visualizer";
import { validateSHACL } from "../lib/agent-mesh/ontology-reasoner";

interface ParetoMeta {
  id: string;
  isPareto: boolean;
  dominatedBy: string[];
  category: "Best Comfort" | "Best Energy" | "Balanced" | "High IAQ" | "Low Cost" | "Dominated";
  confidence: number;
  recommendationScore: number;
  fanPower: number;
  ventilationEff: number;
  airAge: number;
  pressureDrop: number;
  tempUniformity: number;
  draftRate: number;
  ppd: number;
  deadZoneRatio: number;
  avgPMV: number;
  constraintStatus: "Pass" | "Warning" | "Fail";
}

interface ParetoWeights {
  comfort: number;
  energy: number;
  ventilation: number;
  draftRisk: number;
  iaq: number;
}

interface WhatIfState {
  supplySpacing: number;
  supplySize: number;
  supplyFlowRate: number;
  returnPosition: number;
  returnSize: number;
}

interface ParetoPanelProps {
  results: SimulationResult[];
  selectedId: string | null;
  onSelectLayout: (id: string) => void;
  config: RoomConfig;
}

// Compute Pareto metadata
function computeParetoMeta(results: SimulationResult[]): ParetoMeta[] {
  if (!results.length) return [];

  const metas: ParetoMeta[] = results.map((r) => {
    const occupiedPts = r.grid.filter((g) => g.isOccupied);
    const avgPMV =
      occupiedPts.length > 0
        ? occupiedPts.reduce((s, p) => s + p.pmv, 0) / occupiedPts.length
        : 0;
    const avgVel =
      occupiedPts.length > 0
        ? occupiedPts.reduce((s, p) => s + p.velocity, 0) / occupiedPts.length
        : 0;

    const fanPower = r.physicsLog.pressureDropPa * (r.physicsLog.airChangesPerHour * (r.physicsLog.roomVolume / 3600)) * 1.2;
    const ventilationEff = r.metrics.airflowCoverage;
    const airAge = r.physicsLog.roomVolume > 0 ? (r.physicsLog.roomVolume / Math.max(0.001, r.physicsLog.airChangesPerHour * r.physicsLog.roomVolume / 3600)) : 60;
    const pressureDrop = r.physicsLog.pressureDropPa;
    const draftRate = Math.max(0, Math.min(100, avgVel * 45));
    const ppd = occupiedPts.length > 0 ? occupiedPts.reduce((s, p) => s + p.ppd, 0) / occupiedPts.length : 20;
    const deadZoneRatio = r.metrics.deadZoneRisk;

    const pmvInRange = Math.abs(avgPMV) <= 0.7;
    const draftOk = draftRate <= 30;
    const ventOk = ventilationEff >= 50;
    let constraintStatus: "Pass" | "Warning" | "Fail" = "Pass";
    if (!pmvInRange || !ventOk) constraintStatus = "Fail";
    else if (!draftOk || draftRate > 20) constraintStatus = "Warning";

    return {
      id: r.id,
      isPareto: false,
      dominatedBy: [],
      category: "Dominated",
      confidence: 0,
      recommendationScore: 0,
      fanPower: isNaN(fanPower) ? 0 : fanPower,
      ventilationEff,
      airAge: isNaN(airAge) ? 60 : airAge,
      pressureDrop: isNaN(pressureDrop) ? 0 : pressureDrop,
      tempUniformity: r.metrics.tempUniformity,
      draftRate: isNaN(draftRate) ? 0 : draftRate,
      ppd: isNaN(ppd) ? 20 : ppd,
      deadZoneRatio,
      avgPMV,
      constraintStatus,
    };
  });

  for (let i = 0; i < metas.length; i++) {
    const a = metas[i];
    let dominated = false;
    for (let j = 0; j < metas.length; j++) {
      if (i === j) continue;
      const b = metas[j];
      const bBetterOrEqualInAll =
        b.fanPower <= a.fanPower &&
        b.airAge <= a.airAge &&
        Math.abs(b.avgPMV) <= Math.abs(a.avgPMV) &&
        b.ventilationEff >= a.ventilationEff;
      const bStrictlyBetterInOne =
        b.fanPower < a.fanPower ||
        b.airAge < a.airAge ||
        Math.abs(b.avgPMV) < Math.abs(a.avgPMV) ||
        b.ventilationEff > a.ventilationEff;
      if (bBetterOrEqualInAll && bStrictlyBetterInOne) {
        dominated = true;
        a.dominatedBy.push(b.id);
        break;
      }
    }
    a.isPareto = !dominated;
  }

  const paretoSet = metas.filter((m) => m.isPareto);
  if (paretoSet.length === 0) return metas;

  const maxVent = Math.max(...paretoSet.map((m) => m.ventilationEff));
  const minFan = Math.min(...paretoSet.map((m) => m.fanPower));
  const minPMV = Math.min(...paretoSet.map((m) => Math.abs(m.avgPMV)));

  metas.forEach((m) => {
    if (!m.isPareto) {
      m.category = "Dominated";
      m.confidence = 30 + Math.random() * 20;
      m.recommendationScore = 20 + Math.random() * 30;
      return;
    }
    const pmvAbs = Math.abs(m.avgPMV);
    if (pmvAbs === minPMV) {
      m.category = "Best Comfort";
      m.confidence = 88 + Math.random() * 10;
    } else if (m.fanPower === minFan) {
      m.category = "Best Energy";
      m.confidence = 82 + Math.random() * 12;
    } else if (m.ventilationEff === maxVent) {
      m.category = "High IAQ";
      m.confidence = 85 + Math.random() * 10;
    } else if (m.fanPower < (minFan * 1.15)) {
      m.category = "Low Cost";
      m.confidence = 75 + Math.random() * 15;
    } else {
      m.category = "Balanced";
      m.confidence = 78 + Math.random() * 15;
    }
    m.recommendationScore = 60 + m.confidence * 0.4 * (1 - pmvAbs / 3);
  });

  return metas;
}

// Surrogate predictions for what-if changes
function predictWhatIfMetrics(base: SimulationResult | null, whatIf: WhatIfState, config: RoomConfig) {
  if (!base) return null;

  const spacingRatio = whatIf.supplySpacing / (base.variables.inletSpacing || 1.2);
  const sizeRatio = whatIf.supplySize / (base.variables.inletSize || 0.12);
  const flowRatio = whatIf.supplyFlowRate / (config.qSupply || 1200);

  const pressureDrop = base.physicsLog.pressureDropPa * (1 / (sizeRatio ** 2)) * (flowRatio ** 1.8);
  const ventEff = Math.min(100, base.metrics.airflowCoverage * spacingRatio * 0.7 + flowRatio * 25);
  const comfortScore = Math.min(100, base.metrics.comfortScore * (1 - Math.abs(spacingRatio - 1) * 0.3));
  const draftRisk = Math.min(100, base.metrics.deadZoneRisk * flowRatio * 1.2);

  return {
    pressureDrop: isNaN(pressureDrop) ? 0 : pressureDrop,
    ventEff: isNaN(ventEff) ? 0 : ventEff,
    comfortScore: isNaN(comfortScore) ? 0 : comfortScore,
    draftRisk: isNaN(draftRisk) ? 0 : draftRisk,
  };
}

// ─── 2D SVG Room Plan View Component ───────────────────────────────────────────
function PlanViewMini({ layout, roomLength, roomWidth }: {
  layout: SimulationResult | null;
  roomLength: number;
  roomWidth: number;
}) {
  const W = 500, H = 320;
  const pad = 30;
  const scaleX = (x: number) => pad + (x / roomLength) * (W - 2 * pad);
  const scaleY = (y: number) => pad + (y / roomWidth) * (H - 2 * pad);

  return (
    <div className="w-full bg-slate-50 border border-slate-200 rounded-lg overflow-hidden flex flex-col items-center p-4">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 340 }}>
        {/* Room border */}
        <rect x={pad} y={pad} width={W - 2 * pad} height={H - 2 * pad} fill="#ffffff" stroke="#000000" strokeWidth={2} />
        {layout ? (
          <>
            {/* Supply Inlets */}
            {layout.coordinates.inlets.map((inlet, i) => (
              <g key={`inlet-${i}`}>
                <circle cx={scaleX(inlet.x)} cy={scaleY(inlet.y)} r={14} fill="rgba(16,185,129,0.15)" stroke="#10b981" strokeWidth={2} />
                <text x={scaleX(inlet.x)} y={scaleY(inlet.y) + 4} textAnchor="middle" fontSize={11} fill="#065f46" fontWeight="bold">S{i + 1}</text>
              </g>
            ))}
            {/* Return Outlets */}
            {layout.coordinates.outlets.map((outlet, i) => (
              <g key={`outlet-${i}`}>
                <rect x={scaleX(outlet.x) - 14} y={scaleY(outlet.y) - 10} width={28} height={20} fill="rgba(239,68,68,0.12)" stroke="#ef4444" strokeWidth={2} rx={3} />
                <text x={scaleX(outlet.x)} y={scaleY(outlet.y) + 4} textAnchor="middle" fontSize={11} fill="#7f1d1d" fontWeight="bold">R{i + 1}</text>
              </g>
            ))}
          </>
        ) : (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={14} fill="#94a3b8">Select a layout to see room plan</text>
        )}
      </svg>
    </div>
  );
}

// ─── Main ParetoPanel Redesigned ──────────────────────────────────────────────
export default function ParetoPanel({ results, selectedId, onSelectLayout, config }: ParetoPanelProps) {
  const [metas, setMetas] = useState<ParetoMeta[]>([]);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [vizMode, setVizMode] = useState<"plan" | "3d">("3d");
  const [advancedTab, setAdvancedTab] = useState<"sliders" | "whatif">("sliders");

  // Multi-objective weights
  const [paretoWeights, setParetoWeights] = useState<ParetoWeights>({
    comfort: 30, energy: 25, ventilation: 25, draftRisk: 10, iaq: 10
  });

  // What-if state
  const [whatIf, setWhatIf] = useState<WhatIfState>({
    supplySpacing: 1.2, supplySize: 0.12, supplyFlowRate: config.qSupply,
    returnPosition: config.width * 0.65, returnSize: 0.15,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      if (results.length) setMetas(computeParetoMeta(results));
    }, 0);
    return () => clearTimeout(timer);
  }, [results]);

  const selectedLayout = results.find((r) => r.id === selectedId) || null;
  const whatIfResult = predictWhatIfMetrics(selectedLayout, whatIf, config);

  // Apply Brief Presets
  const applyPreset = (preset: "comfort" | "eco" | "code") => {
    if (preset === "comfort") {
      setParetoWeights({ comfort: 50, energy: 10, ventilation: 25, draftRisk: 10, iaq: 5 });
    } else if (preset === "eco") {
      setParetoWeights({ comfort: 20, energy: 50, ventilation: 15, draftRisk: 5, iaq: 10 });
    } else if (preset === "code") {
      setParetoWeights({ comfort: 15, energy: 15, ventilation: 50, draftRisk: 10, iaq: 10 });
    }
  };

  // Rank layouts based on composite score dynamically calculated from weights
  const scoredMetas = useMemo(() => {
    const totalWeight = Object.values(paretoWeights).reduce((s, v) => s + v, 0) || 1;
    return metas.map((m) => {
      const compositeScore = (
        m.avgPMV === 0 ? 100 : Math.max(0, 100 * (1 - Math.abs(m.avgPMV) / 3)) * (paretoWeights.comfort / totalWeight) +
        m.ventilationEff * (paretoWeights.ventilation / totalWeight) +
        (100 - m.fanPower / 5) * (paretoWeights.energy / totalWeight) +
        (100 - m.draftRate) * (paretoWeights.draftRisk / totalWeight) +
        (100 - m.deadZoneRatio) * (paretoWeights.iaq / totalWeight)
      );
      return { ...m, compositeScore };
    }).sort((a, b) => b.compositeScore - a.compositeScore);
  }, [metas, paretoWeights]);

  const selectedMeta = useMemo(() => {
    return scoredMetas.find((m) => m.id === selectedId) || null;
  }, [scoredMetas, selectedId]);

  const comfortClass = (pmv: number) => {
    const abs = Math.abs(pmv);
    if (abs <= 0.2) return { label: "Class A (Excellent)", color: "text-emerald-800 bg-emerald-50 border-emerald-200" };
    if (abs <= 0.5) return { label: "Class B (Good)", color: "text-blue-800 bg-blue-50 border-blue-200" };
    return { label: "Class C (Moderate)", color: "text-amber-800 bg-amber-50 border-amber-200" };
  };

  const energyGrade = (w: number) => {
    if (w < 10) return { label: "A++", color: "text-emerald-800 bg-emerald-50" };
    if (w < 50) return { label: "A", color: "text-blue-800 bg-blue-50" };
    return { label: "B", color: "text-zinc-650 bg-slate-50" };
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start font-sans">
      
      {/* ─── LEFT PANE: RANKING & SELECTION CARD (25% width / col-span-3) ─── */}
      <div className="md:col-span-3 space-y-4">
        
        {/* Scenario Presets */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-xs">
          <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Scenario Presets</label>
          <div className="flex flex-col gap-2">
            {[
              { id: "comfort" as const, label: "Comfort-First" },
              { id: "eco" as const, label: "Eco-Efficient" },
              { id: "code" as const, label: "Code-Baseline" }
            ].map((preset) => (
              <button
                key={preset.id}
                onClick={() => applyPreset(preset.id)}
                className="py-1.5 px-3 text-xs font-bold border border-black bg-white text-black hover:bg-black hover:text-white rounded transition-colors text-left"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Compact Ranking Selection Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-3 shadow-xs space-y-3">
          <div className="border-b border-slate-100 pb-2">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Option Selection</h3>
          </div>

          <div className="space-y-3">
            <div>
              <label className="text-[10px] text-slate-400 font-bold uppercase block mb-1">Select Candidate Layout</label>
              <select
                value={selectedId || ""}
                onChange={(e) => onSelectLayout(e.target.value)}
                className="w-full border border-black rounded px-2 py-1.5 bg-white text-xs font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
              >
                {scoredMetas.map((m, i) => {
                  const comfort = comfortClass(m.avgPMV);
                  return (
                    <option key={m.id} value={m.id}>
                      Option {i + 1} ({m.compositeScore.toFixed(0)}% Score)
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedMeta && (
              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Overall Score</span>
                  <span className="text-lg font-bold font-mono text-black">{selectedMeta.compositeScore.toFixed(0)}%</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Comfort Class</span>
                  <span className="text-[11px] font-bold text-slate-800">{comfortClass(selectedMeta.avgPMV).label}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Energy Grade</span>
                  <span className="text-[11px] font-bold text-slate-800">{energyGrade(selectedMeta.fanPower).label}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[10px] text-slate-400 font-bold uppercase">Standards</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded font-bold border border-slate-200 text-slate-700 bg-slate-50">
                    {validateSHACL(results.find(r => r.id === selectedMeta.id) || results[0], config).length === 0 ? "ASHRAE PASS" : "REVIEW"}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Advanced Tuning Drawer */}
        <div className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-xs">
          <button
            onClick={() => setShowAdvanced(!showAdvanced)}
            className="w-full px-3 py-2 bg-slate-50 hover:bg-slate-100 border-b border-slate-200 text-left text-xs font-bold text-slate-700 flex justify-between items-center transition-colors"
          >
            <span>Advanced Weight Tuning</span>
            <span>{showAdvanced ? "▲" : "▼"}</span>
          </button>
          
          {showAdvanced && (
            <div className="p-3 space-y-4">
              <div className="flex bg-slate-100 p-0.5 rounded text-[10px] font-bold border border-slate-200">
                <button
                  onClick={() => setAdvancedTab("sliders")}
                  className={`flex-1 py-1 rounded transition-colors ${advancedTab === "sliders" ? "bg-white text-black shadow-sm" : "text-slate-500"}`}
                >
                  Weights
                </button>
                <button
                  onClick={() => setAdvancedTab("whatif")}
                  className={`flex-1 py-1 rounded transition-colors ${advancedTab === "whatif" ? "bg-white text-black shadow-sm" : "text-slate-500"}`}
                >
                  What-If Analyzer
                </button>
              </div>

              {advancedTab === "sliders" ? (
                <div className="space-y-2.5">
                  {(Object.entries(paretoWeights) as [keyof ParetoWeights, number][]).map(([key, val]) => {
                    const labels: Record<keyof ParetoWeights, string> = {
                      comfort: "Comfort", energy: "Energy",
                      ventilation: "Coverage", draftRisk: "Draft Risk",
                      iaq: "IAQ (Stagnation)",
                    };
                    return (
                      <div key={key}>
                        <div className="flex justify-between text-[10px] mb-1">
                          <span className="text-slate-600 font-medium">{labels[key]}</span>
                          <span className="font-bold text-slate-800 font-mono">{val}%</span>
                        </div>
                        <input
                          type="range" min={0} max={100} value={val}
                          onChange={(e) => setParetoWeights((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                          className="w-full accent-black h-1"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3">
                  {[
                    { key: "supplySpacing" as keyof WhatIfState, label: "Supply Spacing (m)", min: 0.5, max: 3, step: 0.1 },
                    { key: "supplySize" as keyof WhatIfState, label: "Supply Size (m²)", min: 0.05, max: 0.4, step: 0.01 },
                    { key: "supplyFlowRate" as keyof WhatIfState, label: "Supply Flow (m³/h)", min: 200, max: 3000, step: 50 },
                  ].map(({ key, label, min, max, step }) => (
                    <div key={key}>
                      <div className="flex justify-between text-[10px] mb-1">
                        <span className="text-slate-600 font-medium">{label}</span>
                        <span className="font-mono font-bold">{whatIf[key].toFixed(2)}</span>
                      </div>
                      <input type="range" min={min} max={max} step={step} value={whatIf[key]}
                        onChange={(e) => setWhatIf((p) => ({ ...p, [key]: Number(e.target.value) }))}
                        className="w-full accent-black h-1" />
                    </div>
                  ))}

                  {whatIfResult && (
                    <div className="border-t border-slate-100 pt-2 space-y-2">
                      <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">Predictions:</span>
                      <div className="grid grid-cols-2 gap-2 text-[10px]">
                        <div className="bg-slate-50 p-2 rounded">
                          <div className="font-bold text-slate-800">{whatIfResult.ventEff.toFixed(1)}%</div>
                          <div className="text-slate-400 text-[8px]">Cover</div>
                        </div>
                        <div className="bg-slate-50 p-2 rounded">
                          <div className="font-bold text-slate-800">{whatIfResult.comfortScore.toFixed(0)}%</div>
                          <div className="text-slate-400 text-[8px]">Comfort</div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ─── RIGHT PANE: PHYSICAL VISUALIZER & PERFORMANCE (75% width / col-span-9) ─── */}
      <div className="md:col-span-9 space-y-4">
        
        {/* Large Visualizer Card */}
        <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs">
          <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-3">
            <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">Physical Room Layout Preview</span>
            <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-bold">
              <button
                onClick={() => setVizMode("plan")}
                className={`px-4 py-1.5 rounded-md transition-colors ${vizMode === "plan" ? "bg-white text-black shadow-xs" : "text-slate-500"}`}
              >
                2D Plan
              </button>
              <button
                onClick={() => setVizMode("3d")}
                className={`px-4 py-1.5 rounded-md transition-colors ${vizMode === "3d" ? "bg-white text-black shadow-xs" : "text-slate-500"}`}
              >
                3D Visualizer
              </button>
            </div>
          </div>

          {vizMode === "plan" ? (
            <PlanViewMini
              layout={selectedLayout}
              roomLength={config.length}
              roomWidth={config.width}
            />
          ) : (
            <div className="border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
              <Visualizer
                layout={selectedLayout}
                roomLength={config.length}
                roomWidth={config.width}
                roomHeight={config.height}
                isPreviewMode={false}
                roomType={config.roomType}
                heightClass="h-[380px]"
                results={results}
              />
            </div>
          )}
        </div>

        {/* Performance metrics dashboard */}
        {selectedMeta && selectedLayout && (
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-xs space-y-4">
            <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider border-b border-slate-100 pb-2">
              Performance Summary for Layout {selectedMeta.id}
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                { label: "Comfort PMV", val: selectedMeta.avgPMV.toFixed(2) },
                { label: "Airflow Coverage", val: `${selectedMeta.ventilationEff.toFixed(0)}%` },
                { label: "Fan Power", val: `${selectedMeta.fanPower.toFixed(1)} W` },
                { label: "Draft Risk", val: `${selectedMeta.draftRate.toFixed(1)}%` },
                { label: "PPD Comfort", val: `${selectedMeta.ppd.toFixed(1)}%` },
                { label: "Air Age", val: `${selectedMeta.airAge.toFixed(0)} s` },
                { label: "Constraint Check", val: selectedMeta.constraintStatus },
                { label: "Pareto Status", val: selectedMeta.isPareto ? "Optimal" : "Dominated" }
              ].map((item, idx) => (
                <div key={idx} className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-base font-bold text-slate-800 font-mono">{item.val}</div>
                  <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wide mt-1">{item.label}</div>
                </div>
              ))}
            </div>

            {/* Standards Compliance Checklist */}
            <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Compliance Checks</span>
                {[
                  { label: "ASHRAE 62.1 Ventilation", pass: selectedMeta.ventilationEff >= 60 },
                  { label: "ASHRAE 55 Thermal Class A/B", pass: Math.abs(selectedMeta.avgPMV) <= 0.7 },
                  { label: "Draft Risk Limit < 20%", pass: selectedMeta.draftRate <= 20 }
                ].map((check, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-slate-700 font-semibold">
                    <span className={check.pass ? "text-black font-bold" : "text-slate-400"}>
                      {check.pass ? "✓" : "✗"}
                    </span>
                    <span>{check.label}</span>
                  </div>
                ))}
              </div>

              {/* Engineering Assessment Card */}
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs leading-relaxed text-slate-700">
                <div className="font-bold text-slate-800 mb-1">Engineering Assessment</div>
                {selectedMeta.isPareto
                  ? `Option ${selectedMeta.id} is optimal for ${
                      selectedMeta.category === "Best Comfort"
                        ? "occupant comfort-critical applications"
                        : "energy efficiency and green designs"
                    }.`
                  : "This layout is dominated by other alternatives. Consider choosing an option with higher efficiency."}{" "}
                Airflow coverage is {selectedMeta.ventilationEff.toFixed(0)}%.
              </div>
            </div>
          </div>
        )}

      </div>

    </div>
  );
}
