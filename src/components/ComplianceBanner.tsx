"use client";
import React, { useMemo } from "react";
import { RoomConfig, evaluateAshrae } from "../lib/physics/prediction-engine";

interface ComplianceBannerProps {
  config: RoomConfig;
}

export default function ComplianceBanner({ config }: ComplianceBannerProps) {
  const ashrae = useMemo(() => evaluateAshrae(config), [config]);

  const roomVolume = config.length * config.width * config.height;
  const ach = config.qSupply / roomVolume;
  const qM3S = config.qSupply / 3600;
  const totalLoad = config.occupancyLoad + config.equipmentLoad + config.solarLoad;
  const density = 1.2, cp = 1005;
  const bulkDeltaT = totalLoad > 0 ? (totalLoad * 1000) / (density * cp * qM3S) : 0;

  const achOk = ach >= 4;
  const ventOk = ashrae.isVentilationCompliant;
  const draftOk = !ashrae.draftRiskWarning;
  const stagnOk = !ashrae.stagnationRiskWarning;
  const dumpOk = !ashrae.dumpingRiskWarning;

  const allPass = ventOk && draftOk && stagnOk && dumpOk;
  const warnCount = [!ventOk, !draftOk, !stagnOk, !dumpOk].filter(Boolean).length;

  const checks = [
    {
      label: "ASHRAE 62.1 Fresh Air",
      pass: ventOk,
      value: `${config.qSupply.toFixed(0)} m³/h`,
      limit: `≥ ${ashrae.minVentilationRequiredM3H.toFixed(0)} m³/h`,
    },
    {
      label: "ACH",
      pass: achOk,
      value: `${ach.toFixed(1)} h⁻¹`,
      limit: "≥ 4 h⁻¹",
    },
    {
      label: "Draft Risk",
      pass: draftOk,
      value: ashrae.draftRiskWarning ? "High jet velocity" : "OK",
      limit: "Vjet < 3.0 m/s",
    },
    {
      label: "Air Stagnation",
      pass: stagnOk,
      value: ashrae.stagnationRiskWarning ? "Low jet velocity" : "OK",
      limit: "Vjet > 1.0 m/s",
    },
    {
      label: "Cold Dump Risk",
      pass: dumpOk,
      value: `ΔT = ${bulkDeltaT.toFixed(1)} °C`,
      limit: "ΔT ≤ 11 °C",
    },
  ];

  return (
    <div className={`rounded-lg border p-3 space-y-2 bg-white ${
      allPass
        ? "border-black ring-1 ring-black"
        : "border-slate-200"
    }`}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${
            allPass ? "bg-black" : "bg-slate-400"
          }`} />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Compliance Status
          </span>
        </div>
        <span className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
          allPass
            ? "border-black bg-black text-white"
            : "border-slate-300 bg-slate-50 text-slate-700"
        }`}>
          {allPass ? "PASS" : `${warnCount} ALERTS`}
        </span>
      </div>

      {/* Checks grid */}
      <div className="grid grid-cols-1 gap-1">
        {checks.map((c) => (
          <div key={c.label} className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className={`text-xs ${c.pass ? "text-black font-bold" : "text-slate-400"}`}>
                {c.pass ? "✓" : "✗"}
              </span>
              <span className="text-xs font-medium text-slate-700 truncate">{c.label}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-mono font-bold text-slate-800">
                {c.value}
              </span>
              <span className="text-xs text-slate-400 hidden sm:block">{c.limit}</span>
            </div>
          </div>
        ))}
      </div>

      {/* ADPI indicator */}
      <div className="pt-1.5 border-t border-slate-100">
        <div className="flex justify-between items-center">
          <span className="text-xs text-slate-500 font-medium">Est. ADPI</span>
          <div className="flex items-center gap-2">
            <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full bg-black transition-all"
                style={{ width: `${ashrae.adpiEstimate}%` }}
              />
            </div>
            <span className="text-xs font-bold font-mono text-slate-850">{ashrae.adpiEstimate}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
