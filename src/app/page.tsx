"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  RoomConfig,
  SimulationResult,
  optimizeLayouts,
  getCoordinates,
} from "../lib/physics/prediction-engine";
import { MeshState } from "../lib/agent-mesh/types";
import { AgentMeshOrchestrator } from "../lib/agent-mesh/orchestrator";

import InputPanel from "../components/InputPanel";
import RankingTable from "../components/RankingTable";
import Visualizer from "../components/Visualizer";
import AgentMeshView from "../components/AgentMeshView";
import ReportPanel from "../components/ReportPanel";
import OntologyAssistant from "../components/OntologyAssistant";
import ParetoPanel from "../components/ParetoPanel";
import ComplianceBanner from "../components/ComplianceBanner";
import ExportSummary from "../components/ExportSummary";
import SnapshotsPanel, { Snapshot } from "../components/SnapshotsPanel";

// ─── Constants ────────────────────────────────────────────────────────────────
const LS_KEY = "hvacx_session_v2";

const DEFAULT_CONFIG: RoomConfig = {
  length: 10.0,
  width: 8.0,
  height: 3.0,
  occupancyLoad: 1.5,
  equipmentLoad: 2.0,
  solarLoad: 1.0,
  qSupply: 1200.0,
  tSupply: 18.0,
  minClearance: 1.0,
  roomType: "office",
};

const DEFAULT_WEIGHTS = {
  comfort: 30,
  temp: 25,
  flow: 20,
  energy: 15,
  practicality: 10,
};

type ActiveTab = "visualizer" | "pareto" | "audit" | "snapshots";

// ─── Plan-View 2D SVG ─────────────────────────────────────────────────────────
function PlanView({ layout, roomLength, roomWidth }: {
  layout: SimulationResult | null;
  roomLength: number;
  roomWidth: number;
}) {
  const W = 600, H = 400;
  const pad = 48;
  const scaleX = (x: number) => pad + (x / roomLength) * (W - 2 * pad);
  const scaleY = (y: number) => pad + (y / roomWidth) * (H - 2 * pad);

  return (
    <div className="w-full bg-slate-50 rounded-xl border border-slate-200 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-slate-200 bg-white">
        <span className="text-sm font-bold text-slate-900">📐 Plan View (Top-Down) — {roomLength}m × {roomWidth}m</span>
        <span className="text-xs text-slate-400">Supply diffusers (green) · Return grilles (red)</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ maxHeight: 360 }}>
        {/* Room boundary */}
        <rect x={pad} y={pad} width={W - 2 * pad} height={H - 2 * pad}
          fill="#f8fafc" stroke="#334155" strokeWidth={2} rx={4} />

        {/* Grid lines (subtle) */}
        {Array.from({ length: Math.floor(roomLength) }, (_, i) => (
          <line key={`gx${i}`}
            x1={scaleX(i + 1)} y1={pad} x2={scaleX(i + 1)} y2={H - pad}
            stroke="#e2e8f0" strokeWidth={0.8} strokeDasharray="4,4" />
        ))}
        {Array.from({ length: Math.floor(roomWidth) }, (_, i) => (
          <line key={`gy${i}`}
            x1={pad} y1={scaleY(i + 1)} x2={W - pad} y2={scaleY(i + 1)}
            stroke="#e2e8f0" strokeWidth={0.8} strokeDasharray="4,4" />
        ))}

        {/* Axis labels */}
        <text x={W / 2} y={pad - 12} textAnchor="middle" fontSize={11} fill="#64748b" fontWeight="600">
          {roomLength} m
        </text>
        <text x={pad - 16} y={H / 2} textAnchor="middle" fontSize={11} fill="#64748b" fontWeight="600"
          transform={`rotate(-90, ${pad - 16}, ${H / 2})`}>
          {roomWidth} m
        </text>

        {/* Occupied zone highlight (1.5m above floor = hatched region) */}
        <rect x={pad + 20} y={pad + 20} width={W - 2 * pad - 40} height={H - 2 * pad - 40}
          fill="rgba(99,102,241,0.04)" stroke="rgba(99,102,241,0.2)" strokeWidth={1} strokeDasharray="6,4" rx={2} />
        <text x={pad + 30} y={pad + 36} fontSize={9} fill="rgba(99,102,241,0.5)">Occupied Zone</text>

        {layout ? (
          <>
            {/* Supply inlets */}
            {layout.coordinates.inlets.map((inlet, i) => {
              const r = Math.max(10, Math.min(24, Math.sqrt(inlet.size) * 60));
              return (
                <g key={`inlet-${i}`}>
                  <circle cx={scaleX(inlet.x)} cy={scaleY(inlet.y)} r={r}
                    fill="rgba(16,185,129,0.15)" stroke="#10b981" strokeWidth={2} />
                  <text x={scaleX(inlet.x)} y={scaleY(inlet.y) + 4} textAnchor="middle"
                    fontSize={10} fill="#065f46" fontWeight="700">S{i + 1}</text>
                  {/* Airflow throw arrows */}
                  {[-1, 1].map((d) => (
                    <line key={d} x1={scaleX(inlet.x)} y1={scaleY(inlet.y)}
                      x2={scaleX(inlet.x) + d * r * 1.8} y2={scaleY(inlet.y)}
                      stroke="#10b981" strokeWidth={1.5} markerEnd="url(#arrow-supply)" />
                  ))}
                </g>
              );
            })}

            {/* Return outlets */}
            {layout.coordinates.outlets.map((outlet, i) => {
              const r = Math.max(10, Math.min(24, Math.sqrt(outlet.size) * 55));
              return (
                <g key={`outlet-${i}`}>
                  <rect x={scaleX(outlet.x) - r} y={scaleY(outlet.y) - r / 1.5}
                    width={r * 2} height={r * 1.3}
                    fill="rgba(239,68,68,0.12)" stroke="#ef4444" strokeWidth={2} rx={3} />
                  <text x={scaleX(outlet.x)} y={scaleY(outlet.y) + 4} textAnchor="middle"
                    fontSize={10} fill="#7f1d1d" fontWeight="700">R{i + 1}</text>
                </g>
              );
            })}

            {/* Arrow marker */}
            <defs>
              <marker id="arrow-supply" viewBox="0 0 10 10" refX={10} refY={5}
                markerWidth={6} markerHeight={6} orient="auto">
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#10b981" />
              </marker>
            </defs>

            {/* Score badge */}
            {layout.metrics.totalScore > 0 && (
              <text x={W - pad - 10} y={pad + 20} textAnchor="end" fontSize={13}
                fill="#000000" fontWeight="800">
                Rating: {layout.metrics.totalScore.toFixed(0)}%
              </text>
            )}
          </>
        ) : (
          <text x={W / 2} y={H / 2} textAnchor="middle" fontSize={14} fill="#94a3b8">
            Run optimization to see layout
          </text>
        )}

        {/* Scale bar */}
        <line x1={pad} y1={H - 14} x2={pad + (W - 2 * pad) / roomLength} y2={H - 14}
          stroke="#64748b" strokeWidth={2} />
        <text x={pad + (W - 2 * pad) / roomLength / 2} y={H - 4} textAnchor="middle"
          fontSize={9} fill="#64748b">1 m</text>
      </svg>
    </div>
  );
}

// ─── Dashboard ────────────────────────────────────────────────────────────────
export default function Dashboard() {
  // ── Persistent project meta ──────────────────────────────────────────────
  const [projectName, setProjectName] = useState("My HVAC Project");
  const [clientName, setClientName] = useState("");

  // ── Core state ──────────────────────────────────────────────────────────
  const [config, setConfig] = useState<RoomConfig>(DEFAULT_CONFIG);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [results, setResults] = useState<SimulationResult[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const [isOptimizing, setIsOptimizing] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [showMeshModal, setShowMeshModal] = useState(false);
  const [showExport, setShowExport] = useState(false);

  // View state
  const [activeTab, setActiveTab] = useState<ActiveTab>("visualizer");
  const [vizMode, setVizMode] = useState<"3d" | "plan">("3d");

  // Snapshots
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);

  // Agent mesh
  const [meshState, setMeshState] = useState<MeshState>({
    agents: {
      orchestrator: { id: "orchestrator", name: "Orchestration Agent", description: "Manages lifecycle.", status: "idle" },
      domain_setup: { id: "domain_setup", name: "Domain Setup Agent", description: "Ingests layout criteria.", status: "idle" },
      candidate_gen: { id: "candidate_gen", name: "Candidate Generation Agent", description: "Generates candidates.", status: "idle" },
      prediction_engine: { id: "prediction_engine", name: "Prediction Engine", description: "Simulates thermal metrics.", status: "idle" },
      ranking_agent: { id: "ranking_agent", name: "Ranking Agent", description: "Applies weights to rank layouts.", status: "idle" },
      report_agent: { id: "report_agent", name: "Report Agent", description: "Generates engineering reports.", status: "idle" },
      eox_agent: { id: "eox_agent", name: "Standards Checker", description: "ASHRAE/ISO compliance checker.", status: "idle" },
    },
    messages: [],
    isOptimizing: false,
    activeMessageId: null,
  });

  // ── localStorage: restore session on mount ──────────────────────────────
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        const raw = localStorage.getItem(LS_KEY);
        if (raw) {
          const session = JSON.parse(raw);
          if (session.projectName) setProjectName(session.projectName);
          if (session.clientName) setClientName(session.clientName);
          if (session.config) setConfig({ ...DEFAULT_CONFIG, ...session.config });
          if (session.weights) setWeights({ ...DEFAULT_WEIGHTS, ...session.weights });
          if (session.snapshots) setSnapshots(session.snapshots);
        }
      } catch (_) { /* ignore */ }

      // baseline render
      const base = optimizeLayouts(DEFAULT_CONFIG, DEFAULT_WEIGHTS, 100);
      setResults(base);
      if (base.length > 0) setSelectedId(base[0].id);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  // ── localStorage: persist session on change ──────────────────────────────
  useEffect(() => {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify({ projectName, clientName, config, weights, snapshots }));
    } catch (_) { /* ignore */ }
  }, [projectName, clientName, config, weights, snapshots]);

  // ── Optimize ─────────────────────────────────────────────────────────────
  const handleOptimize = async () => {
    setIsOptimizing(true);
    setShowMeshModal(true);

    const orchestrator = new AgentMeshOrchestrator(config, weights, {
      onStateChange: (state) => setMeshState(state),
      onStepComplete: () => {},
      onComplete: (simResults, finalReport, _eoxRes) => {
        setResults(simResults);
        setReport(finalReport);
        setIsOptimizing(false);
        setShowMeshModal(false);
        if (simResults.length > 0) setSelectedId(simResults[0].id);
        setActiveTab("pareto");
      },
    });

    await orchestrator.runOptimization();
  };

  // ── Preview ──────────────────────────────────────────────────────────────
  const handlePreview = async () => {
    setIsPreviewing(true);
    const defaultVars = {
      inletSpacing: 1.2, outletSpacing: 1.2,
      inletSize: 0.12, outletSize: 0.15,
      inletOffset: 0.0, outletOffset: 0.0,
    };
    const coords = getCoordinates(defaultVars, config);
    const previewLayout: SimulationResult = {
      id: "preview",
      variables: defaultVars,
      coordinates: coords,
      isValid: true,
      metrics: { tempUniformity: 0, airflowCoverage: 0, deadZoneRisk: 0, shortCircuitRisk: 0, comfortScore: 0, energyIndicator: 0, practicalityScore: 100, totalScore: 0 },
      grid: [],
      physicsLog: {
        roomVolume: config.length * config.width * config.height,
        airChangesPerHour: config.qSupply / (config.length * config.width * config.height),
        totalLoadKW: config.occupancyLoad + config.equipmentLoad + config.solarLoad,
        bulkTempRise: 0, archimedesNumber: 0, inletJetVelocity: 0, pressureDropPa: 0, tSupply: config.tSupply,
      },
    };
    setResults([previewLayout]);
    setSelectedId("preview");
    setActiveTab("visualizer");
    setIsPreviewing(false);
  };

  // ── Snapshots ─────────────────────────────────────────────────────────────
  const handleSaveSnapshot = useCallback(() => {
    const real = results.filter((r) => r.id !== "preview");
    if (real.length === 0) return;
    const top = real[0];
    const roomVol = config.length * config.width * config.height;
    const newSnap: Snapshot = {
      id: `snap-${Date.now()}`,
      label: `Run ${snapshots.length + 1}`,
      timestamp: new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      topResult: top,
      ach: config.qSupply / roomVol,
      totalLoad: config.occupancyLoad + config.equipmentLoad + config.solarLoad,
      configSummary: `${config.length}×${config.width}m · ${config.qSupply}m³/h · ${config.roomType}`,
    };
    setSnapshots((prev) => [...prev.slice(-4), newSnap]);
  }, [results, config, snapshots.length]);

  const handleRestoreSnapshot = useCallback((snap: Snapshot) => {
    alert(`Snapshot "${snap.label}" restored. Re-run optimization to regenerate layouts from this baseline.`);
  }, []);

  // ── Derived values ────────────────────────────────────────────────────────
  const selectedLayout = results.find((r) => r.id === selectedId) || null;
  const occupiedPoints = selectedLayout ? selectedLayout.grid.filter((g) => g.isOccupied) : [];
  const avgPMV = occupiedPoints.length > 0
    ? occupiedPoints.reduce((acc, curr) => acc + curr.pmv, 0) / occupiedPoints.length
    : 0;

  const totalLoad = config.occupancyLoad + config.equipmentLoad + config.solarLoad;
  const roomVolume = config.length * config.width * config.height;
  const ach = (config.qSupply / roomVolume).toFixed(1);
  const qM3S = config.qSupply / 3600;
  const bulkTempRise = totalLoad > 0 ? (totalLoad * 1000) / (1.2 * 1005 * qM3S) : 0;

  const tabs: { id: ActiveTab; label: string }[] = [
    { id: "visualizer", label: "Layout Viewer" },
    { id: "pareto", label: "Layout Analysis" },
    { id: "audit", label: "Standards Checker" },
    { id: "snapshots", label: "Revisions" },
  ];

  const realResults = results.filter((r) => r.id !== "preview");

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans antialiased text-slate-900">

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-xs">
        <div className="max-w-[1900px] mx-auto px-6 py-3">
          <div className="flex items-center justify-between gap-4">

            {/* Brand + Project */}
            <div className="flex items-center gap-4 min-w-0">
              <div className="bg-black text-white w-10 h-10 rounded-lg flex items-center justify-center font-black text-sm tracking-widest shadow shrink-0">
                HX
              </div>
              <div className="min-w-0">
                {/* Editable project name */}
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  className="text-base font-bold text-slate-900 bg-transparent border-0 outline-none focus:ring-0 p-0 w-full max-w-[260px] truncate placeholder:text-slate-300"
                  placeholder="Project name…"
                  title="Click to edit project name"
                />
                <div className="flex items-center gap-2 mt-0.5">
                  <input
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="text-xs text-slate-500 bg-transparent border-0 outline-none focus:ring-0 p-0 w-40 placeholder:text-slate-300"
                    placeholder="Client name…"
                    title="Click to edit client"
                  />
                  <span className="text-xs bg-slate-100 border border-slate-200 text-slate-500 px-2 py-0.5 rounded uppercase tracking-wide font-semibold shrink-0">v1.1.0</span>
                </div>
              </div>
            </div>

            {/* KPI Stat Bar */}
            <div className="hidden lg:flex items-center gap-5">
              {[
                { label: "Room Volume", value: `${roomVolume.toFixed(1)} m³` },
                { label: "Total Load", value: `${totalLoad.toFixed(2)} kW` },
                { label: "ACH", value: `${ach} h⁻¹` },
                { label: "Bulk ΔT", value: `+${bulkTempRise.toFixed(1)} °C` },
                { label: "Layouts", value: realResults.length.toString() },
              ].map((kpi) => (
                <div key={kpi.label} className="text-center">
                  <div className="text-xs text-slate-400 font-medium leading-tight">{kpi.label}</div>
                  <div className="text-sm font-bold text-slate-800 leading-tight">{kpi.value}</div>
                </div>
              ))}
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 shrink-0">
              {realResults.length > 0 && (
                <>
                  <button
                    onClick={handleSaveSnapshot}
                    disabled={snapshots.length >= 5}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold border border-black bg-white text-black rounded-lg hover:bg-black hover:text-white disabled:opacity-40 transition-colors"
                  >
                    Save Snapshot
                  </button>
                  <button
                    onClick={() => setShowExport(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 text-sm font-bold border border-black bg-white text-black rounded-lg hover:bg-black hover:text-white transition-colors"
                  >
                    Export Proposal
                  </button>
                </>
              )}
              <button
                onClick={handleOptimize}
                disabled={isOptimizing}
                className="flex items-center gap-2 px-4 py-2 text-sm font-bold bg-black text-white rounded-lg hover:bg-zinc-800 disabled:opacity-60 transition-colors shadow"
              >
                {isOptimizing && (
                  <span className="w-4 h-4 rounded-full border-2 border-white/40 border-t-white animate-spin" />
                )}
                {isOptimizing ? "Optimizing…" : "Run Optimization"}
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* ── Main Two-Column Layout ─────────────────────────────────────────── */}
      <div className="flex-1 flex overflow-hidden max-w-[1900px] w-full mx-auto">

        {/* Left Sidebar */}
        <aside className="w-80 xl:w-96 shrink-0 bg-white border-r border-slate-200 overflow-y-auto flex flex-col">
          <div className="p-5 space-y-4 flex-1">
            {/* Live Compliance Banner — always visible */}
            <ComplianceBanner config={config} />

            <InputPanel
              config={config}
              onChangeConfig={setConfig}
              onOptimize={handleOptimize}
              isOptimizing={isOptimizing}
              onPreview={handlePreview}
              isPreviewing={isPreviewing}
            />
          </div>
        </aside>

        {/* Right Main Area */}
        <main className="flex-1 flex flex-col overflow-hidden">

          {/* Tab Bar */}
          <div className="bg-white border-b border-slate-200 px-6 flex items-end gap-0 shrink-0">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-5 py-4 text-base font-bold border-b-2 transition-all duration-150 -mb-px ${
                  activeTab === tab.id
                    ? "border-black text-black"
                    : "border-transparent text-slate-400 hover:text-black hover:border-slate-350"
                }`}
              >
                <span>{tab.label}</span>
                {tab.id === "pareto" && realResults.length > 0 && (
                  <span className="ml-1 bg-black text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                    {realResults.length}
                  </span>
                )}
                {tab.id === "snapshots" && snapshots.length > 0 && (
                  <span className="ml-1 bg-zinc-600 text-white text-xs font-bold px-1.5 py-0.5 rounded-full">
                    {snapshots.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Tab Content */}
          <div className="flex-1 overflow-y-auto p-6">

            {/* ── Tab 1: Layout Viewer ──────────────────────────────────── */}
            {activeTab === "visualizer" && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">Layout Viewer</h2>
                      <p className="text-sm text-slate-500 mt-0.5">
                        Room geometry with supply diffuser (green) and return grille (red) placement.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {selectedLayout && selectedLayout.metrics.totalScore > 0 && (
                        <div className="flex gap-4">
                          <div className="text-center">
                            <div className="text-xs text-slate-400">PMV</div>
                            <div className="text-sm font-bold text-slate-800">{avgPMV > 0 ? "+" : ""}{avgPMV.toFixed(2)}</div>
                          </div>
                          <div className="text-center">
                            <div className="text-xs text-slate-400">Airflow Coverage</div>
                            <div className="text-sm font-bold text-slate-800">{selectedLayout.metrics.airflowCoverage.toFixed(0)}%</div>
                          </div>
                          <div className="text-center">
                            <div className="text-xs text-slate-400">Layout Rating</div>
                            <div className="text-sm font-bold text-slate-800">{selectedLayout.metrics.totalScore.toFixed(0)}%</div>
                          </div>
                        </div>
                      )}
                      {/* 3D / Plan toggle */}
                      <div className="flex bg-slate-100 p-1 rounded-lg">
                        <button
                          onClick={() => setVizMode("3d")}
                          className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${vizMode === "3d" ? "bg-white shadow text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
                        >
                          3D View
                        </button>
                        <button
                          onClick={() => setVizMode("plan")}
                          className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${vizMode === "plan" ? "bg-white shadow text-slate-900" : "text-slate-500 hover:text-slate-700"}`}
                        >
                          Plan View
                        </button>
                      </div>
                    </div>
                  </div>

                  {vizMode === "3d" ? (
                    <Visualizer
                      layout={selectedLayout}
                      roomLength={config.length}
                      roomWidth={config.width}
                      roomHeight={config.height}
                      isPreviewMode={false}
                      roomType={config.roomType}
                      heightClass="h-[560px]"
                      results={results}
                      onSelectLayout={setSelectedId}
                    />
                  ) : (
                    <PlanView
                      layout={selectedLayout}
                      roomLength={config.length}
                      roomWidth={config.width}
                    />
                  )}
                </div>

                {/* Quick selection strip */}
                {realResults.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                    <h3 className="text-base font-bold text-slate-900 mb-3">Top Ranked Layouts — Click to Preview</h3>
                    <div className="flex gap-2 flex-wrap">
                      {realResults.slice(0, 8).map((r, i) => (
                        <button
                          key={r.id}
                          onClick={() => setSelectedId(r.id)}
                          className={`px-3 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
                            selectedId === r.id
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-white border-slate-200 text-slate-700 hover:border-slate-400"
                          }`}
                        >
                          #{i + 1} · {r.metrics.totalScore.toFixed(0)}%
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Tab 2: Layout Analysis ───────────────────────────────── */}
            {activeTab === "pareto" && (
              <div className="space-y-4">
                <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                  <h2 className="text-lg font-bold text-slate-900 mb-1">Multi-Objective Layout Analysis</h2>
                  <p className="text-sm text-slate-500 mb-4">
                    All generated layouts plotted by comfort, energy, and ventilation effectiveness. Pareto-optimal layouts are highlighted by category.
                  </p>
                  {realResults.length > 0 ? (
                    <ParetoPanel
                      results={results}
                      selectedId={selectedId}
                      onSelectLayout={(id) => { setSelectedId(id); }}
                      config={config}
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-3">
                      <div className="text-4xl">📊</div>
                      <p className="text-base font-medium">No layouts yet. Run optimization from the left panel.</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── Tab 3: Standards Checker (Audit) ────────────────────── */}
            {activeTab === "audit" && (
              <div className="space-y-4">
                {selectedLayout ? (
                  <>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                      <h2 className="text-lg font-bold text-slate-900 mb-1">Standards Compliance Checker</h2>
                      <p className="text-sm text-slate-500 mb-4">
                        Engineering rule evaluation against ASHRAE 55 / 62.1 and ISO 7730 for the selected layout.
                      </p>
                      <OntologyAssistant
                        layout={selectedLayout}
                        config={config}
                        results={results}
                      />
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                      <h2 className="text-lg font-bold text-slate-900 mb-1">Engineering Report</h2>
                      <p className="text-sm text-slate-500 mb-4">
                        Auto-generated thermodynamic summary for the selected layout.
                      </p>
                      <ReportPanel report={report} />
                    </div>
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center h-64 text-slate-400 gap-3 bg-white border border-slate-200 rounded-xl shadow-sm">
                    <div className="text-4xl">✅</div>
                    <p className="text-base font-medium">Run optimization and select a layout to check standards compliance.</p>
                  </div>
                )}
              </div>
            )}

            {/* ── Tab 4: Revision History ──────────────────────────────── */}
            {activeTab === "snapshots" && (
              <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-5">
                <SnapshotsPanel
                  snapshots={snapshots}
                  currentConfig={config}
                  currentResults={realResults}
                  onRestoreSnapshot={handleRestoreSnapshot}
                  onSaveSnapshot={handleSaveSnapshot}
                />
              </div>
            )}

          </div>
        </main>
      </div>

      {/* ── Agent Mesh Modal ───────────────────────────────────────────────── */}
      {showMeshModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl mx-4 max-h-[85vh] flex flex-col overflow-hidden border border-slate-200">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center gap-3 shrink-0">
              <span className="w-3 h-3 rounded-full bg-amber-400 animate-pulse" />
              <h2 className="text-base font-bold text-slate-900">Solver Activity Log — Optimization Running</h2>
              <span className="ml-auto text-sm font-medium text-slate-400">
                {meshState.elapsedTime !== undefined && meshState.elapsedTime > 0
                  ? `${meshState.elapsedTime.toFixed(1)}s elapsed`
                  : "Initializing…"}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <AgentMeshView meshState={meshState} />
            </div>
          </div>
        </div>
      )}

      {/* ── Export Proposal Modal ──────────────────────────────────────────── */}
      {showExport && (
        <ExportSummary
          results={realResults}
          selectedId={selectedId}
          config={config}
          projectName={projectName}
          clientName={clientName}
          onClose={() => setShowExport(false)}
        />
      )}

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="bg-white border-t border-slate-200 py-3 text-center text-xs text-slate-400 font-medium shrink-0">
        HVAC-X Fast Layout Optimizer · v1.1.0 · i-E3S Lab · ASHRAE 55 / 62.1 · ISO 7730
      </footer>
    </div>
  );
}
