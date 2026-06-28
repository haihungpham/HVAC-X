import React from "react";
import { SimulationResult, RoomConfig } from "../lib/physics/prediction-engine";
import { validateSHACL } from "../lib/agent-mesh/ontology-reasoner";

interface RankingTableProps {
  results: SimulationResult[];
  selectedId: string | null;
  onSelectLayout: (id: string) => void;
  config: RoomConfig;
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
  config,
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
    <div className="space-y-5 w-full">
      {/* Weight Adjustments */}
      <div className="space-y-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900">Optimization Priorities</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Adjust the sliders to dynamically re-weigh metrics.
          </p>
        </div>

        {/* Presets */}
        <div className="flex flex-wrap gap-2">
          {(["equal", "comfort", "eco", "practical"] as const).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setWeightPreset(preset)}
              className="px-3 py-1.5 text-xs font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 capitalize transition-colors"
            >
              {preset}
            </button>
          ))}
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 gap-3 bg-slate-50 p-4 rounded-lg border border-slate-200">
          {([
            { key: "comfort" as const, label: "Comfort" },
            { key: "temp" as const, label: "Temp Uniformity" },
            { key: "flow" as const, label: "Airflow Coverage" },
            { key: "energy" as const, label: "Energy Efficiency" },
            { key: "practicality" as const, label: "Practicality" },
          ]).map((s) => (
            <div key={s.key} className="space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-700">
                <span>{s.label}</span>
                <span className="text-slate-500">{Math.round((weights[s.key] / totalWeight) * 100)}%</span>
              </div>
              <input
                type="range" min={0} max={100} value={weights[s.key]}
                onChange={(e) => handleSliderChange(s.key, parseInt(e.target.value) || 0)}
                className="w-full h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-slate-900"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Candidates Ranking Table */}
      <div className="space-y-3">
        <div className="flex justify-between items-center">
          <h3 className="text-sm font-bold text-slate-900">
            Rankings <span className="text-slate-400 font-normal">({scoredResults.length} layouts)</span>
          </h3>
          <span className="text-xs text-slate-400">Click row to inspect</span>
        </div>

        <div className="overflow-hidden border border-slate-200 rounded-xl">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm bg-white">
              <thead className="bg-slate-50 text-xs uppercase font-bold text-slate-500">
                <tr>
                  <th className="px-3 py-3 text-center w-10">#</th>
                  <th className="px-3 py-3">Layout ID</th>
                  <th className="px-3 py-3 text-right">Score</th>
                  <th className="px-3 py-3 text-center">Comfort</th>
                  <th className="px-3 py-3 text-center">VE</th>
                  <th className="px-3 py-3 text-center">Energy</th>
                  <th className="px-3 py-3 text-center">ASHRAE</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {scoredResults.slice(0, 15).map((r, index) => {
                  const isSelected = selectedId === r.id;
                  const shaclViolations = validateSHACL(r, config);
                  const hasViolations = shaclViolations.length > 0;

                  return (
                    <tr
                      key={r.id}
                      onClick={() => onSelectLayout(r.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? "bg-slate-900 text-white"
                          : "hover:bg-slate-50"
                      }`}
                    >
                      <td className={`px-3 py-2.5 text-center font-bold ${isSelected ? "text-slate-300" : "text-slate-400"}`}>
                        {index + 1}
                      </td>
                      <td className={`px-3 py-2.5 font-mono text-xs font-medium ${isSelected ? "text-slate-200" : "text-slate-700"}`}>
                        {r.id}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <span className={`font-bold text-sm ${isSelected ? "text-white" : "text-slate-800"}`}>{r.computedScore.toFixed(0)}%</span>
                          <div className={`w-8 h-1.5 rounded-full overflow-hidden ${isSelected ? "bg-slate-700" : "bg-slate-200"}`}>
                            <div className={`h-full rounded-full ${isSelected ? "bg-white" : "bg-slate-800"}`} style={{ width: `${r.computedScore}%` }} />
                          </div>
                        </div>
                      </td>
                      <td className={`px-3 py-2.5 text-center text-xs ${isSelected ? "text-slate-300" : "text-slate-500"}`}>
                        {r.metrics.comfortScore.toFixed(0)}%
                      </td>
                      <td className={`px-3 py-2.5 text-center text-xs ${isSelected ? "text-slate-300" : "text-slate-500"}`}>
                        {r.metrics.airflowCoverage.toFixed(0)}%
                      </td>
                      <td className={`px-3 py-2.5 text-center text-xs ${isSelected ? "text-slate-300" : "text-slate-500"}`}>
                        {r.metrics.energyIndicator.toFixed(0)}%
                      </td>
                      <td className="px-3 py-2.5 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold select-none ${
                            hasViolations
                              ? "bg-amber-100 text-amber-800"
                              : isSelected ? "bg-emerald-500 text-white" : "bg-emerald-100 text-emerald-800"
                          }`}
                          title={hasViolations ? shaclViolations.map(v => `[${v.standard}] ${v.message}`).join("\n") : "ASHRAE & ISO compliant"}
                        >
                          {hasViolations ? "WARN" : "PASS"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
