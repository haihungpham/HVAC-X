import React, { useState } from "react";
import { RoomConfig, evaluateAshrae } from "../lib/physics/prediction-engine";

interface InputPanelProps {
  config: RoomConfig;
  onChangeConfig: (config: RoomConfig) => void;
  onOptimize: () => void;
  isOptimizing: boolean;
  onPreview: () => void;
  isPreviewing: boolean;
}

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
    <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm space-y-6">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">Boundary Conditions</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Specify room dimensions, thermal load inputs, and HVAC operational parameters.
        </p>
      </div>

      {/* Preset Quick Actions */}
      <div className="space-y-2">
        <label className="text-xs font-medium text-zinc-600">Quick Scenario Presets</label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setPreset("balanced")}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
          >
            Balanced Design
          </button>
          <button
            type="button"
            onClick={() => setPreset("comfort")}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
          >
            Occupant Comfort First
          </button>
          <button
            type="button"
            onClick={() => setPreset("energy")}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
          >
            Energy Saver Mode
          </button>
          <button
            type="button"
            onClick={() => setPreset("industrial")}
            className="px-3 py-1.5 text-xs font-medium border border-zinc-200 rounded-md bg-zinc-50 text-zinc-700 hover:bg-zinc-100 transition-colors"
          >
            High Heat Load Mix
          </button>
        </div>
      </div>

      <hr className="border-zinc-150" />

      {/* Geometric Dimensions */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">Room Dimensions</h3>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Length (L)</label>
            <div className="relative">
              <input
                type="number"
                value={config.length}
                min={3}
                max={25}
                step={0.5}
                onChange={(e) => handleChange("length", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">m</span>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Width (W)</label>
            <div className="relative">
              <input
                type="number"
                value={config.width}
                min={3}
                max={25}
                step={0.5}
                onChange={(e) => handleChange("width", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">m</span>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Height (H)</label>
            <div className="relative">
              <input
                type="number"
                value={config.height}
                min={2}
                max={6}
                step={0.1}
                onChange={(e) => handleChange("height", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">m</span>
            </div>
          </div>
        </div>
      </div>

      {/* Heat Loads */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">Thermal Heat Loads</h3>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Occupancy</label>
            <div className="relative">
              <input
                type="number"
                value={config.occupancyLoad}
                min={0}
                max={20}
                step={0.1}
                onChange={(e) => handleChange("occupancyLoad", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">kW</span>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Equipment</label>
            <div className="relative">
              <input
                type="number"
                value={config.equipmentLoad}
                min={0}
                max={20}
                step={0.1}
                onChange={(e) => handleChange("equipmentLoad", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">kW</span>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Solar Gains</label>
            <div className="relative">
              <input
                type="number"
                value={config.solarLoad}
                min={0}
                max={20}
                step={0.1}
                onChange={(e) => handleChange("solarLoad", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">kW</span>
            </div>
          </div>
        </div>
      </div>

      {/* HVAC Operation */}
      <div className="space-y-3">
        <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">HVAC Operating Bounds</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Supply Airflow (Q_supply)</label>
            <div className="relative">
              <input
                type="number"
                value={config.qSupply}
                min={300}
                max={5000}
                step={50}
                onChange={(e) => handleChange("qSupply", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-12 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">m³/h</span>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Supply Temp (T_supply)</label>
            <div className="relative">
              <input
                type="number"
                value={config.tSupply}
                min={10}
                max={28}
                step={0.5}
                onChange={(e) => handleChange("tSupply", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-8 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">°C</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 mt-2">
          <div>
            <label className="text-[10px] font-medium text-zinc-500 block mb-1">Min Terminal Clearance</label>
            <div className="relative">
              <input
                type="number"
                value={config.minClearance}
                min={0.5}
                max={3.0}
                step={0.1}
                onChange={(e) => handleChange("minClearance", parseFloat(e.target.value) || 0)}
                className="w-full pl-2 pr-6 py-1.5 text-xs border border-zinc-200 rounded focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white text-zinc-900"
              />
              <span className="absolute right-2 top-2 text-[10px] text-zinc-400">m</span>
            </div>
          </div>
        </div>
      </div>

      {/* ASHRAE Reference Guidelines Box */}
      <div className="border border-zinc-200 rounded-md bg-zinc-50 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAshrae(!showAshrae)}
          className="w-full px-4 py-2 bg-zinc-100 hover:bg-zinc-150 border-b border-zinc-200 text-left text-xs font-semibold text-zinc-700 flex justify-between items-center"
        >
          <span className="flex items-center space-x-1.5">
            <span>📐</span>
            <span>ASHRAE Standard Reference Rules</span>
          </span>
          <span className="text-[10px] font-mono bg-zinc-200 text-zinc-600 px-1 rounded">
            ADPI: {ashrae.adpiEstimate}%
          </span>
        </button>
        {showAshrae && (
          <div className="p-3 text-[10px] space-y-2 text-zinc-600 font-medium">
            <div className="flex justify-between">
              <span>ASHRAE 62.1 Fresh Air Demand:</span>
              <span className="font-mono text-zinc-800 font-bold">
                {ashrae.minVentilationRequiredM3H.toFixed(0)} m³/h
              </span>
            </div>
            <div className="space-y-1 mt-1 border-t border-zinc-200 pt-2">
              {ashrae.recs.map((rec, i) => (
                <div
                  key={i}
                  className={`pl-1.5 py-0.5 rounded ${
                    rec.startsWith("✓")
                      ? "text-emerald-800 bg-emerald-50/50"
                      : rec.startsWith("⚠️")
                      ? "text-amber-800 bg-amber-50/50"
                      : "text-zinc-600"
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
      <div className="flex space-x-2">
        <button
          type="button"
          disabled={isOptimizing || isPreviewing}
          onClick={onPreview}
          className={`px-4 py-2.5 rounded text-xs font-semibold border shadow-sm transition-colors ${
            isPreviewing
              ? "bg-zinc-100 border-zinc-300 text-zinc-400 cursor-not-allowed"
              : "bg-white border-zinc-300 text-zinc-700 hover:bg-zinc-50"
          }`}
        >
          {isPreviewing ? "Mapping Bounds..." : "Preview Solution Space"}
        </button>

        <button
          type="button"
          disabled={isOptimizing || isPreviewing}
          onClick={onOptimize}
          className={`flex-1 py-2.5 px-4 rounded text-xs font-semibold shadow-sm transition-colors text-white ${
            isOptimizing
              ? "bg-zinc-400 cursor-not-allowed"
              : "bg-zinc-900 hover:bg-zinc-800 focus:outline-none focus:ring-2 focus:ring-zinc-950"
          }`}
        >
          {isOptimizing ? (
            <div className="flex items-center justify-center space-x-2">
              <svg className="animate-spin h-3.5 w-3.5 text-white" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              <span>Running...</span>
            </div>
          ) : (
            "Run Full Optimization"
          )}
        </button>
      </div>
    </div>
  );
}
