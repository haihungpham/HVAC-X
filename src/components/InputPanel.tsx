import React, { useState } from "react";
import { RoomConfig, evaluateAshrae } from "../lib/physics/prediction-engine";
import { preValidatePEGKG } from "../lib/agent-mesh/ontology-reasoner";

interface InputPanelProps {
  config: RoomConfig;
  onChangeConfig: (config: RoomConfig) => void;
  onOptimize: () => void;
  isOptimizing: boolean;
  onPreview: () => void;
  isPreviewing: boolean;
}

export const ROOM_TYPE_DEFAULTS: Record<string, Partial<RoomConfig>> = {
  office: {
    length: 8.0,
    width: 6.0,
    height: 2.8,
    occupancyLoad: 1.5,
    equipmentLoad: 2.0,
    solarLoad: 1.2,
    qSupply: 1000.0,
    tSupply: 18.0,
    minClearance: 1.0,
  },
  classroom: {
    length: 10.0,
    width: 8.0,
    height: 3.0,
    occupancyLoad: 3.5,
    equipmentLoad: 1.0,
    solarLoad: 1.5,
    qSupply: 1800.0,
    tSupply: 17.0,
    minClearance: 1.2,
  },
  laboratory: {
    length: 9.0,
    width: 7.0,
    height: 3.0,
    occupancyLoad: 1.2,
    equipmentLoad: 4.5,
    solarLoad: 0.8,
    qSupply: 2200.0,
    tSupply: 16.0,
    minClearance: 1.2,
  },
  cleanroom: {
    length: 6.0,
    width: 6.0,
    height: 2.7,
    occupancyLoad: 0.8,
    equipmentLoad: 6.0,
    solarLoad: 0.0,
    qSupply: 4500.0,
    tSupply: 19.0,
    minClearance: 0.8,
  },
  hospital: {
    length: 5.0,
    width: 4.0,
    height: 2.6,
    occupancyLoad: 0.6,
    equipmentLoad: 1.8,
    solarLoad: 0.5,
    qSupply: 1200.0,
    tSupply: 20.0,
    minClearance: 1.0,
  },
  datacenter: {
    length: 12.0,
    width: 8.0,
    height: 3.2,
    occupancyLoad: 0.2,
    equipmentLoad: 18.0,
    solarLoad: 0.0,
    qSupply: 4000.0,
    tSupply: 15.0,
    minClearance: 0.8,
  }
};

export default function InputPanel({
  config,
  onChangeConfig,
  onOptimize,
  isOptimizing,
  onPreview,
  isPreviewing,
}: InputPanelProps) {
  const [showAshrae, setShowAshrae] = useState(true);

  const handleChange = (key: keyof RoomConfig, value: number) => {
    onChangeConfig({
      ...config,
      [key]: value,
    });
  };

  const setPreset = (preset: "comfort" | "energy" | "balanced" | "industrial") => {
    switch (preset) {
      case "comfort":
        onChangeConfig({
          ...config,
          qSupply: Math.max(config.qSupply, 1200),
          tSupply: 18,
        });
        break;
      case "energy":
        onChangeConfig({
          ...config,
          qSupply: 800,
          tSupply: 20,
        });
        break;
      case "balanced":
        onChangeConfig({
          ...config,
          qSupply: 1000,
          tSupply: 19,
        });
        break;
      case "industrial":
        onChangeConfig({
          ...config,
          qSupply: 1600,
          tSupply: 16,
        });
        break;
    }
  };

  const ashrae = evaluateAshrae(config);

  return (
    <div className="bg-white rounded-lg space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Boundary Conditions</h2>
        <p className="text-sm text-slate-500 mt-1">
          Specify room dimensions, thermal load inputs, and HVAC operational parameters.
        </p>
      </div>

      {/* Room Type (PEG-KG Topology Selector) */}
      <div className="space-y-2">
        <label className="text-sm font-semibold text-slate-700 block">Room Type / PEG-KG Template</label>
        <select
          value={config.roomType || "office"}
          onChange={(e) => {
            const rt = e.target.value as NonNullable<RoomConfig["roomType"]>;
            const defaults = ROOM_TYPE_DEFAULTS[rt] || ROOM_TYPE_DEFAULTS.office;
            onChangeConfig({
              ...config,
              ...defaults,
              roomType: rt
            });
          }}
          className="w-full pl-3 pr-8 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900 font-medium"
        >
          <option value="office">Office (Mixing Ventilation)</option>
          <option value="classroom">Classroom (Uniform Distribution)</option>
          <option value="laboratory">Laboratory (Contaminant Capture)</option>
          <option value="cleanroom">Cleanroom (Laminar Unidirectional)</option>
          <option value="hospital">Hospital Isolation (Infection Sweep)</option>
          <option value="datacenter">Data Center (Raised Floor Cooling)</option>
        </select>
      </div>

      {/* PEG-KG Pre-validation constraints box */}
      {(() => {
        const eoxPre = preValidatePEGKG(config);
        return (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2 font-medium text-slate-600">
            <div className="font-bold text-slate-700 border-b border-slate-200 pb-2 flex justify-between text-xs uppercase tracking-wide">
              <span>Design Space Limits</span>
              <span className={eoxPre.isValid ? "text-emerald-700" : "text-amber-700 animate-pulse"}>
                {eoxPre.isValid ? "✓ Pre-Valid" : "⚠️ Alert"}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-xs font-mono">
              <div>Supply Z: <span className="text-slate-800 font-bold">{eoxPre.designEnvelope.allowedSupplyZ}</span></div>
              <div>Return Z: <span className="text-slate-800 font-bold">{eoxPre.designEnvelope.allowedReturnZ}</span></div>
              <div>PMV Target: <span className="text-slate-800 font-bold">{eoxPre.designEnvelope.targetPMVLimit}</span></div>
              <div>VE Target: <span className="text-slate-800 font-bold">{eoxPre.designEnvelope.targetVELimit}</span></div>
            </div>
            {eoxPre.errors.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 p-2 rounded text-amber-900 text-xs leading-tight space-y-1">
                {eoxPre.errors.map((err, i) => (
                  <div key={i}>{err}</div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* Preset Quick Actions */}
      <div className="space-y-2">
        <label className="text-sm font-medium text-slate-600">Quick Scenario Presets</label>
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: "balanced" as const, label: "Balanced" },
            { id: "comfort" as const, label: "Comfort First" },
            { id: "energy" as const, label: "Energy Saver" },
            { id: "industrial" as const, label: "High Heat Load" },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPreset(p.id)}
              className="px-3 py-2 text-sm font-medium border border-slate-200 rounded-lg bg-white text-slate-700 hover:bg-slate-50 hover:border-black transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <hr className="border-zinc-150" />

      {/* Geometric Dimensions */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">Room Dimensions</h3>
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: "length" as const, label: "Length (L)", min: 3, max: 25, step: 0.5 },
            { key: "width" as const, label: "Width (W)", min: 3, max: 25, step: 0.5 },
            { key: "height" as const, label: "Height (H)", min: 2, max: 6, step: 0.1 },
          ].map((f) => (
            <div key={f.key}>
              <label className="text-xs font-medium text-slate-500 block mb-1">{f.label}</label>
              <div className="relative">
                <input
                  type="number"
                  value={config[f.key]}
                  min={f.min} max={f.max} step={f.step}
                  onChange={(e) => handleChange(f.key, parseFloat(e.target.value) || 0)}
                  className="w-full pl-2 pr-6 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900"
                />
                <span className="absolute right-2 top-2.5 text-xs text-slate-400">m</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Heat Loads */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">Thermal Heat Loads</h3>
        <div className="grid grid-cols-3 gap-2">
          {[
            { key: "occupancyLoad" as const, label: "Occupancy", unit: "kW" },
            { key: "equipmentLoad" as const, label: "Equipment", unit: "kW" },
            { key: "solarLoad" as const, label: "Solar", unit: "kW" },
          ].map((f) => (
            <div key={f.key}>
              <label className="text-xs font-medium text-slate-500 block mb-1">{f.label}</label>
              <div className="relative">
                <input
                  type="number"
                  value={config[f.key]}
                  min={0} max={20} step={0.1}
                  onChange={(e) => handleChange(f.key, parseFloat(e.target.value) || 0)}
                  className="w-full pl-2 pr-7 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900"
                />
                <span className="absolute right-2 top-2.5 text-xs text-slate-400">{f.unit}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* HVAC Operation */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">HVAC Operating Bounds</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Supply Airflow</label>
            <div className="relative">
              <input type="number" value={config.qSupply} min={300} max={5000} step={50}
                onChange={(e) => handleChange("qSupply", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-14 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900" />
              <span className="absolute right-2 top-2.5 text-xs text-slate-400">m³/h</span>
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-500 block mb-1">Supply Temp</label>
            <div className="relative">
              <input type="number" value={config.tSupply} min={10} max={28} step={0.5}
                onChange={(e) => handleChange("tSupply", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-8 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900" />
              <span className="absolute right-2 top-2.5 text-xs text-slate-400">°C</span>
            </div>
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500 block mb-1">Min Terminal Clearance</label>
          <div className="relative">
            <input type="number" value={config.minClearance} min={0.5} max={3.0} step={0.1}
              onChange={(e) => handleChange("minClearance", parseFloat(e.target.value) || 0)}
              className="w-full pl-2 pr-6 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-black bg-white text-slate-900" />
            <span className="absolute right-2 top-2.5 text-xs text-slate-400">m</span>
          </div>
        </div>
      </div>

      {/* ASHRAE Reference Guidelines Box */}
      <div className="border border-slate-200 rounded-lg bg-slate-50 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAshrae(!showAshrae)}
          className="w-full px-4 py-2.5 bg-slate-100 hover:bg-slate-200 border-b border-slate-200 text-left text-sm font-semibold text-slate-700 flex justify-between items-center transition-colors"
        >
          <span className="flex items-center gap-2">
            <span>ASHRAE Reference Rules</span>
          </span>
          <span className="text-xs font-mono bg-slate-200 text-slate-600 px-2 py-0.5 rounded">
            ADPI: {ashrae.adpiEstimate}%
          </span>
        </button>
        {showAshrae && (
          <div className="p-3 text-xs space-y-2 text-slate-600 font-medium">
            <div className="flex justify-between">
              <span>Min Fresh Air (ASHRAE 62.1):</span>
              <span className="font-mono text-slate-800 font-bold">
                {ashrae.minVentilationRequiredM3H.toFixed(0)} m³/h
              </span>
            </div>
            <div className="space-y-1 border-t border-slate-200 pt-2">
              {ashrae.recs.map((rec, i) => (
                <div
                  key={i}
                  className={`pl-2 py-1 rounded text-xs ${
                    rec.startsWith("✓")
                      ? "text-emerald-800 bg-emerald-50"
                      : rec.startsWith("⚠️")
                      ? "text-amber-800 bg-amber-50"
                      : "text-slate-600"
                  }`}
                >
                  {rec}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col gap-2 pt-2">
        <button
          type="button"
          disabled={isOptimizing || isPreviewing}
          onClick={onOptimize}
          id="btn-optimize"
          className={`w-full py-3 px-4 rounded-lg text-sm font-bold shadow-sm transition-all text-white ${
            isOptimizing
              ? "bg-zinc-400 cursor-not-allowed"
              : "bg-black hover:bg-zinc-900 focus:outline-none focus:ring-2 focus:ring-black"
          }`}
        >
          {isOptimizing ? (
            <div className="flex items-center justify-center gap-2">
              <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Optimizing…</span>
            </div>
          ) : (
            "Run Full Optimization"
          )}
        </button>

        <button
          type="button"
          id="btn-preview"
          disabled={isOptimizing || isPreviewing}
          onClick={onPreview}
          className={`w-full py-2.5 px-4 rounded-lg text-sm font-semibold border transition-all ${
            isPreviewing
              ? "bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed"
              : "bg-white border-slate-300 text-slate-700 hover:bg-slate-50 hover:border-black"
          }`}
        >
          {isPreviewing ? "Mapping Bounds…" : "Preview Solution Space"}
        </button>
      </div>
    </div>
  );
}
