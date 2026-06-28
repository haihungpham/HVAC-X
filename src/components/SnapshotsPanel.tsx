"use client";
import React from "react";
import { SimulationResult, RoomConfig } from "../lib/physics/prediction-engine";

interface Snapshot {
  id: string;
  label: string;
  timestamp: string;
  topResult: SimulationResult | null;
  ach: number;
  totalLoad: number;
  configSummary: string;
}

interface SnapshotsPanelProps {
  snapshots: Snapshot[];
  currentConfig: RoomConfig;
  currentResults: SimulationResult[];
  onRestoreSnapshot: (snap: Snapshot) => void;
  onSaveSnapshot: () => void;
}

export default function SnapshotsPanel({
  snapshots,
  onRestoreSnapshot,
  onSaveSnapshot,
}: SnapshotsPanelProps) {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Revision History</h3>
          <p className="text-xs text-slate-500">Save up to 5 optimization runs for comparison.</p>
        </div>
        <button
          onClick={onSaveSnapshot}
          disabled={snapshots.length >= 5}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold bg-black text-white rounded-lg hover:bg-zinc-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors animate-fade-in"
        >
          Save Snapshot
        </button>
      </div>

      {snapshots.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 border-2 border-dashed border-slate-200 rounded-lg text-slate-400">
          <p className="text-sm font-medium">No snapshots yet.</p>
          <p className="text-xs mt-1 text-center">Run optimization, then save to capture layout variants.</p>
        </div>
      ) : (
        <div className="space-y-2">
          {snapshots.map((snap, i) => {
            const score = snap.topResult?.metrics.totalScore ?? 0;
            const isLatest = i === snapshots.length - 1;

            return (
              <div
                key={snap.id}
                className={`p-3 rounded-lg border transition-all ${isLatest ? "border-black bg-black text-white" : "border-slate-200 bg-white hover:border-black"}`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className={`text-sm font-bold ${isLatest ? "text-white" : "text-slate-900"}`}>
                        {snap.label}
                      </span>
                      {isLatest && (
                        <span className="text-xs bg-white text-slate-900 px-1.5 py-0.5 rounded font-bold">Latest</span>
                      )}
                    </div>
                    <p className={`text-xs mt-0.5 ${isLatest ? "text-slate-400" : "text-slate-500"}`}>
                      {snap.timestamp} · {snap.configSummary}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="text-right">
                      <div className={`text-base font-bold font-mono ${isLatest ? "text-white" : "text-slate-900"}`}>
                        {score.toFixed(0)}%
                      </div>
                      <div className={`text-xs ${isLatest ? "text-slate-400" : "text-slate-500"}`}>Top score</div>
                    </div>
                    {!isLatest && (
                      <button
                        onClick={() => onRestoreSnapshot(snap)}
                        className="text-xs font-bold px-2 py-1 border border-black rounded-lg bg-white text-black hover:bg-black hover:text-white transition-colors"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                </div>

                {/* Mini KPI row */}
                {snap.topResult && (
                  <div className="mt-2 grid grid-cols-3 gap-1">
                    {[
                      { label: "Comfort", value: `${snap.topResult.metrics.comfortScore.toFixed(0)}%` },
                      { label: "Airflow", value: `${snap.topResult.metrics.airflowCoverage.toFixed(0)}%` },
                      { label: "Energy", value: `${snap.topResult.metrics.energyIndicator.toFixed(0)}%` },
                    ].map((m) => (
                      <div key={m.label} className={`text-center rounded p-1 ${isLatest ? "bg-zinc-900" : "bg-slate-50"}`}>
                        <div className={`text-xs font-bold ${isLatest ? "text-white" : "text-slate-900"}`}>{m.value}</div>
                        <div className={`text-xs ${isLatest ? "text-slate-400" : "text-slate-500"}`}>{m.label}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {snapshots.length >= 5 && (
        <p className="text-xs text-amber-600 text-center">Maximum 5 snapshots reached. Restore an older one to free space.</p>
      )}
    </div>
  );
}

export type { Snapshot };
