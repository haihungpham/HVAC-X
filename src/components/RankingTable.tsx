import React from "react";
import { SimulationResult } from "../lib/physics/prediction-engine";

interface RankingTableProps {
  results: SimulationResult[];
  selectedId: string | null;
  onSelectLayout: (id: string) => void;
  weights: {
    comfort: number;
    temp: number;
    flow: number;
    energy: number;
    practicality: number;
  };
  onChangeWeights: (weights: {
    comfort: number;
    temp: number;
    flow: number;
    energy: number;
    practicality: number;
  }) => void;
}

export default function RankingTable({
  results,
  selectedId,
  onSelectLayout,
  weights,
  onChangeWeights,
}: RankingTableProps) {
  const handleSliderChange = (key: keyof typeof weights, value: number) => {
    onChangeWeights({
      ...weights,
      [key]: value,
    });
  };

  const setWeightPreset = (preset: "equal" | "comfort" | "eco" | "practical") => {
    switch (preset) {
      case "equal":
        onChangeWeights({ comfort: 20, temp: 20, flow: 20, energy: 20, practicality: 20 });
        break;
      case "comfort":
        onChangeWeights({ comfort: 40, temp: 30, flow: 20, energy: 5, practicality: 5 });
        break;
      case "eco":
        onChangeWeights({ comfort: 10, temp: 15, flow: 15, energy: 50, practicality: 10 });
        break;
      case "practical":
        onChangeWeights({ comfort: 15, temp: 15, flow: 15, energy: 15, practicality: 40 });
        break;
    }
  };

  const totalWeight = weights.comfort + weights.temp + weights.flow + weights.energy + weights.practicality;

  // Re-calculate scores dynamically based on the current sliders
  const scoredResults = results.map(r => {
    const totalScore = (
      r.metrics.comfortScore * weights.comfort +
      r.metrics.tempUniformity * weights.temp +
      r.metrics.airflowCoverage * weights.flow +
      r.metrics.energyIndicator * weights.energy +
      r.metrics.practicalityScore * weights.practicality
    ) / (totalWeight || 1);

    return {
      ...r,
      computedScore: totalScore
    };
  }).sort((a, b) => b.computedScore - a.computedScore);

  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm space-y-6">
      {/* Weight Adjustments */}
      <div className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">Multi-Objective Optimization Priorities</h2>
          <p className="text-xs text-zinc-500 mt-1">
            Adjust the sliders below to dynamically re-weigh optimization metrics. The candidate ranking table will update instantly.
          </p>
        </div>

        {/* Presets */}
        <div className="flex space-x-2">
          <button
            type="button"
            onClick={() => setWeightPreset("equal")}
            className="px-2.5 py-1 text-[11px] font-medium border border-zinc-200 rounded bg-white text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Equal Weights
          </button>
          <button
            type="button"
            onClick={() => setWeightPreset("comfort")}
            className="px-2.5 py-1 text-[11px] font-medium border border-zinc-200 rounded bg-white text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Comfort Focus
          </button>
          <button
            type="button"
            onClick={() => setWeightPreset("eco")}
            className="px-2.5 py-1 text-[11px] font-medium border border-zinc-200 rounded bg-white text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Energy Saver
          </button>
          <button
            type="button"
            onClick={() => setWeightPreset("practical")}
            className="px-2.5 py-1 text-[11px] font-medium border border-zinc-200 rounded bg-white text-zinc-700 hover:bg-zinc-50 transition-colors"
          >
            Practicality Focus
          </button>
        </div>

        {/* Sliders Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 bg-zinc-50 p-4 rounded-md border border-zinc-150">
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Comfort</span>
              <span>{Math.round((weights.comfort / totalWeight) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weights.comfort}
              onChange={(e) => handleSliderChange("comfort", parseInt(e.target.value) || 0)}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Temp Uniformity</span>
              <span>{Math.round((weights.temp / totalWeight) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weights.temp}
              onChange={(e) => handleSliderChange("temp", parseInt(e.target.value) || 0)}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Airflow Coverage</span>
              <span>{Math.round((weights.flow / totalWeight) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weights.flow}
              onChange={(e) => handleSliderChange("flow", parseInt(e.target.value) || 0)}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Energy Efficiency</span>
              <span>{Math.round((weights.energy / totalWeight) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weights.energy}
              onChange={(e) => handleSliderChange("energy", parseInt(e.target.value) || 0)}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Practicality</span>
              <span>{Math.round((weights.practicality / totalWeight) * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={weights.practicality}
              onChange={(e) => handleSliderChange("practicality", parseInt(e.target.value) || 0)}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>
        </div>
      </div>

      {/* Side-by-Side Base Case Comparison */}
      {(() => {
        const baseLayout = results.find((r) => r.id === "c-0");
        const selectedLayout = scoredResults.find((r) => r.id === selectedId) || scoredResults[0];

        if (!baseLayout || !selectedLayout) return null;

        const getDeltaString = (selVal: number, baseVal: number) => {
          const diff = selVal - baseVal;
          if (Math.abs(diff) < 0.05) return "0.0%";
          return `${diff > 0 ? "+" : ""}${diff.toFixed(1)}%`;
        };

        const getDeltaClass = (selVal: number, baseVal: number) => {
          const diff = selVal - baseVal;
          if (Math.abs(diff) < 0.05) return "text-zinc-500 bg-zinc-100";
          return diff > 0 
            ? "text-emerald-700 bg-emerald-50 border border-emerald-200 font-bold" 
            : "text-red-700 bg-red-50 border border-red-200 font-bold";
        };

        // For weights-based baseLayout score
        const baseTotalScore = (
          baseLayout.metrics.comfortScore * weights.comfort +
          baseLayout.metrics.tempUniformity * weights.temp +
          baseLayout.metrics.airflowCoverage * weights.flow +
          baseLayout.metrics.energyIndicator * weights.energy +
          baseLayout.metrics.practicalityScore * weights.practicality
        ) / (totalWeight || 1);

        return (
          <div className="bg-zinc-50 p-4 rounded-md border border-zinc-200 space-y-3">
            <div className="flex justify-between items-center">
              <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">
                Selected vs. Baseline Comparison (Symmetric default c-0)
              </h3>
              <span className="text-[10px] font-mono bg-zinc-200 text-zinc-600 px-2 py-0.5 rounded">
                Proposed Layout: <strong className="font-semibold text-zinc-950">{selectedLayout.id}</strong>
              </span>
            </div>

            <div className="grid grid-cols-3 md:grid-cols-6 gap-2 text-center text-xs">
              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">Overall Score</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.computedScore.toFixed(1)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.computedScore, baseTotalScore)}`}>
                  {getDeltaString(selectedLayout.computedScore, baseTotalScore)}
                </span>
              </div>

              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">PMV Comfort</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.metrics.comfortScore.toFixed(0)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.metrics.comfortScore, baseLayout.metrics.comfortScore)}`}>
                  {getDeltaString(selectedLayout.metrics.comfortScore, baseLayout.metrics.comfortScore)}
                </span>
              </div>

              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">Temp Uniform</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.metrics.tempUniformity.toFixed(0)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.metrics.tempUniformity, baseLayout.metrics.tempUniformity)}`}>
                  {getDeltaString(selectedLayout.metrics.tempUniformity, baseLayout.metrics.tempUniformity)}
                </span>
              </div>

              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">Air Coverage</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.metrics.airflowCoverage.toFixed(0)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.metrics.airflowCoverage, baseLayout.metrics.airflowCoverage)}`}>
                  {getDeltaString(selectedLayout.metrics.airflowCoverage, baseLayout.metrics.airflowCoverage)}
                </span>
              </div>

              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">Energy Index</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.metrics.energyIndicator.toFixed(0)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.metrics.energyIndicator, baseLayout.metrics.energyIndicator)}`}>
                  {getDeltaString(selectedLayout.metrics.energyIndicator, baseLayout.metrics.energyIndicator)}
                </span>
              </div>

              <div className="bg-white p-2 rounded border border-zinc-150 shadow-sm flex flex-col justify-between">
                <span className="text-[10px] text-zinc-500 font-medium">Clearance Safety</span>
                <span className="text-sm font-bold text-zinc-800 mt-1">{selectedLayout.metrics.practicalityScore.toFixed(0)}%</span>
                <span className={`text-[9px] px-1 py-0.5 rounded mt-1 ${getDeltaClass(selectedLayout.metrics.practicalityScore, baseLayout.metrics.practicalityScore)}`}>
                  {getDeltaString(selectedLayout.metrics.practicalityScore, baseLayout.metrics.practicalityScore)}
                </span>
              </div>
            </div>
          </div>
        );
      })()}

      <hr className="border-zinc-150" />

      {/* Candidates Ranking Table */}
      <div className="space-y-2">
        <div className="flex justify-between items-center">
          <h3 className="text-xs font-semibold text-zinc-700 uppercase tracking-wider">
            Spatial Layout Rankings ({scoredResults.length} Evaluated)
          </h3>
          <span className="text-[10px] text-zinc-500 italic">Click row to visualize layout</span>
        </div>

        <div className="overflow-x-auto border border-zinc-200 rounded-md">
          <table className="min-w-full divide-y divide-zinc-200 text-left text-xs bg-white">
            <thead className="bg-zinc-50 text-[10px] uppercase font-semibold text-zinc-500">
              <tr>
                <th className="px-4 py-3 text-center w-12">Rank</th>
                <th className="px-4 py-3">Layout ID</th>
                <th className="px-4 py-3 text-right w-24">Overall Score</th>
                <th className="px-4 py-3 text-center">Comfort</th>
                <th className="px-4 py-3 text-center">Uniformity</th>
                <th className="px-4 py-3 text-center">Coverage</th>
                <th className="px-4 py-3 text-center">Energy</th>
                <th className="px-4 py-3 text-center">Inlet Spacing</th>
                <th className="px-4 py-3 text-center">Outlet Spacing</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 text-zinc-700">
              {scoredResults.slice(0, 15).map((r, index) => {
                const isSelected = selectedId === r.id;
                return (
                  <tr
                    key={r.id}
                    onClick={() => onSelectLayout(r.id)}
                    className={`cursor-pointer hover:bg-zinc-50 transition-colors ${
                      isSelected ? "bg-zinc-100/80 font-medium text-zinc-900 border-l-2 border-zinc-950" : ""
                    }`}
                  >
                    <td className="px-4 py-3 text-center font-semibold text-zinc-500">
                      {index + 1}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px]">
                      {r.id} {index === 0 && <span className="ml-1 text-[9px] bg-zinc-900 text-white px-1 py-0.5 rounded font-sans uppercase font-bold tracking-wider">Optimum</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        <span className="font-semibold">{r.computedScore.toFixed(1)}%</span>
                        <div className="w-12 bg-zinc-200 h-1.5 rounded-full overflow-hidden hidden sm:block">
                          <div
                            className="bg-zinc-900 h-full rounded-full"
                            style={{ width: `${r.computedScore}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center text-zinc-500">
                      {r.metrics.comfortScore.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-center text-zinc-500">
                      {r.metrics.tempUniformity.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-center text-zinc-500">
                      {r.metrics.airflowCoverage.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-center text-zinc-500">
                      {r.metrics.energyIndicator.toFixed(0)}%
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-[11px] text-zinc-500">
                      {r.variables.inletSpacing.toFixed(2)} m
                    </td>
                    <td className="px-4 py-3 text-center font-mono text-[11px] text-zinc-500">
                      {r.variables.outletSpacing.toFixed(2)} m
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
