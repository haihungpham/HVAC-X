"use client";
import React from "react";
import { SimulationResult, RoomConfig } from "../lib/physics/prediction-engine";
import { validateSHACL } from "../lib/agent-mesh/ontology-reasoner";

interface ExportSummaryProps {
  results: SimulationResult[];
  selectedId: string | null;
  config: RoomConfig;
  projectName: string;
  clientName: string;
  onClose: () => void;
}

export default function ExportSummary({
  results,
  selectedId,
  config,
  projectName,
  clientName,
  onClose,
}: ExportSummaryProps) {
  const top3 = results.filter((r) => r.id !== "preview").slice(0, 3);
  const selected = results.find((r) => r.id === selectedId) || top3[0] || null;
  const today = new Date().toLocaleDateString("en-GB", { year: "numeric", month: "long", day: "numeric" });

  const roomVolume = config.length * config.width * config.height;
  const ach = (config.qSupply / roomVolume).toFixed(1);
  const totalLoad = (config.occupancyLoad + config.equipmentLoad + config.solarLoad).toFixed(2);
  const qM3S = config.qSupply / 3600;
  const bulkDT = (config.occupancyLoad + config.equipmentLoad + config.solarLoad) > 0
    ? ((config.occupancyLoad + config.equipmentLoad + config.solarLoad) * 1000 / (1.2 * 1005 * qM3S)).toFixed(1)
    : "0.0";

  // Recommended diffuser size (simplified lookup)
  const qPerTerminalM3H = config.qSupply / 3;
  const neckDiameter =
    qPerTerminalM3H < 150 ? 160 :
    qPerTerminalM3H < 300 ? 200 :
    qPerTerminalM3H < 500 ? 250 :
    qPerTerminalM3H < 800 ? 315 : 400;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/80 backdrop-blur-sm">
      {/* Controls (hidden when printing) */}
      <div className="print:hidden absolute top-4 right-4 flex gap-2 z-10">
        <button
          onClick={handlePrint}
          className="flex items-center gap-2 px-4 py-2 bg-black text-white text-sm font-bold rounded-lg hover:bg-zinc-800 transition-colors shadow-lg"
        >
          Print / Save PDF
        </button>
        <button
          onClick={onClose}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 text-slate-700 text-sm font-semibold rounded-lg hover:bg-slate-50 transition-colors shadow-lg"
        >
          Close
        </button>
      </div>

      {/* Printable A4-style card */}
      <div
        id="export-proposal"
        className="bg-white rounded-xl shadow-2xl w-full max-w-3xl mx-4 overflow-y-auto max-h-[90vh] print:shadow-none print:rounded-none print:max-h-none print:overflow-visible"
      >
        {/* Header */}
        <div className="bg-black text-white px-8 py-6">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs font-bold tracking-widest uppercase text-slate-400 mb-1">HVAC Layout Proposal</div>
              <h1 className="text-2xl font-bold">{projectName || "Untitled Project"}</h1>
              <p className="text-slate-300 text-sm mt-1">Client: {clientName || "—"}</p>
            </div>
            <div className="text-right">
              <div className="text-xs text-slate-400">{today}</div>
              <div className="text-xs text-slate-400 mt-1">Prepared by HVAC-X Optimizer</div>
              <div className="text-xs text-slate-400">i-E3S Lab · v1.1.0</div>
            </div>
          </div>
        </div>

        <div className="px-8 py-6 space-y-6">
          {/* Room Summary */}
          <section>
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-3">1. Room Parameters</h2>
            <div className="grid grid-cols-3 gap-4">
              {[
                { label: "Dimensions", value: `${config.length}m × ${config.width}m × ${config.height}m` },
                { label: "Floor Area", value: `${(config.length * config.width).toFixed(1)} m²` },
                { label: "Volume", value: `${roomVolume.toFixed(1)} m³` },
                { label: "Total Heat Load", value: `${totalLoad} kW` },
                { label: "Supply Airflow", value: `${config.qSupply.toFixed(0)} m³/h` },
                { label: "Supply Temp", value: `${config.tSupply} °C` },
                { label: "ACH", value: `${ach} h⁻¹` },
                { label: "Bulk ΔT", value: `${bulkDT} °C` },
                { label: "Room Type", value: (config.roomType || "office").charAt(0).toUpperCase() + (config.roomType || "office").slice(1) },
              ].map((f) => (
                <div key={f.label} className="bg-slate-50 rounded-lg p-3 border border-slate-100">
                  <div className="text-xs text-slate-500 mb-0.5">{f.label}</div>
                  <div className="text-sm font-bold text-slate-900">{f.value}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Compliance Summary */}
          <section>
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-3">2. Standards Compliance</h2>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "ASHRAE 62.1 Fresh Air", pass: config.qSupply >= (config.occupancyLoad * 10 * 9 + config.length * config.width * 1.08), note: "Minimum ventilation requirement" },
                { label: "ACH ≥ 4 h⁻¹", pass: parseFloat(ach) >= 4, note: "Air changes per hour" },
                { label: "Draft Risk", pass: (config.qSupply / 3600 / 3) / 0.11 < 3.0, note: "Jet discharge velocity < 3.0 m/s" },
                { label: "Cold Dump Risk", pass: parseFloat(bulkDT) <= 11, note: "Bulk temperature rise ≤ 11 °C" },
              ].map((c) => (
                <div key={c.label} className={`flex items-start gap-3 p-3 rounded-lg border ${c.pass ? "bg-slate-50 border-slate-200" : "bg-zinc-50 border-zinc-200"}`}>
                  <span className={`text-sm font-bold mt-0.5 ${c.pass ? "text-black" : "text-slate-500"}`}>{c.pass ? "✓" : "!"}</span>
                  <div>
                    <div className={`text-sm font-bold ${c.pass ? "text-slate-800" : "text-slate-500"}`}>{c.label}</div>
                    <div className="text-xs text-slate-500">{c.note}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Top 3 Layout Options */}
          <section>
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-3">3. Recommended Layout Options</h2>
            {top3.length === 0 ? (
              <p className="text-sm text-slate-400 italic">Run optimization to generate layout options.</p>
            ) : (
              <div className="space-y-3">
                {top3.map((r, i) => {
                  const violations = validateSHACL(r, config);
                  const occupiedPts = r.grid.filter((g) => g.isOccupied);
                  const avgPMV = occupiedPts.length > 0
                    ? occupiedPts.reduce((s, p) => s + p.pmv, 0) / occupiedPts.length
                    : 0;
                  const isSelected = r.id === selectedId;

                  return (
                    <div key={r.id} className={`border rounded-xl p-4 ${isSelected ? "border-black bg-black text-white" : "border-slate-200"}`}>
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className={`text-lg font-bold ${isSelected ? "text-white" : "text-slate-900"}`}>
                              Option {i + 1} {isSelected ? "(Selected)" : ""}
                            </span>
                            <span className={`text-xs font-mono px-2 py-0.5 rounded ${isSelected ? "bg-white text-slate-900" : "bg-slate-100 text-slate-600"}`}>
                              {r.id}
                            </span>
                          </div>
                          <div className={`text-sm mt-0.5 ${isSelected ? "text-slate-300" : "text-slate-500"}`}>
                            Overall Rating: {r.metrics.totalScore.toFixed(0)}%
                          </div>
                        </div>
                        <span className={`text-sm font-bold px-3 py-1 rounded-full ${
                          violations.length === 0
                            ? isSelected ? "bg-zinc-800 text-white" : "bg-slate-100 text-slate-800"
                            : isSelected ? "bg-zinc-700 text-white" : "bg-slate-100 text-slate-800"
                        }`}>
                          {violations.length === 0 ? "ASHRAE PASS" : "NEEDS REVIEW"}
                        </span>
                      </div>
                      <div className="grid grid-cols-5 gap-2">
                        {[
                          { label: "Comfort PMV", value: avgPMV.toFixed(2) },
                          { label: "Airflow Cov.", value: `${r.metrics.airflowCoverage.toFixed(0)}%` },
                          { label: "Temp Uniform.", value: `${r.metrics.tempUniformity.toFixed(0)}%` },
                          { label: "Energy", value: `${r.metrics.energyIndicator.toFixed(0)}%` },
                          { label: "Practicality", value: `${r.metrics.practicalityScore.toFixed(0)}%` },
                        ].map((m) => (
                          <div key={m.label} className="text-center">
                            <div className={`text-xl font-bold ${isSelected ? "text-white" : "text-slate-900"}`}>{m.value}</div>
                            <div className={`text-xs mt-0.5 ${isSelected ? "text-slate-300" : "text-slate-500"}`}>{m.label}</div>
                          </div>
                        ))}
                      </div>
                      <div className={`mt-3 text-xs ${isSelected ? "text-slate-400" : "text-slate-500"}`}>
                        Diffuser config: Inlet spacing {r.variables.inletSpacing.toFixed(2)}m · Outlet spacing {r.variables.outletSpacing.toFixed(2)}m ·
                        Inlet size {(r.variables.inletSize * 10000).toFixed(0)} cm² · Offset ±{r.variables.inletOffset.toFixed(2)}m
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Indicative Equipment */}
          <section>
            <h2 className="text-base font-bold text-slate-900 border-b border-slate-200 pb-2 mb-3">4. Indicative Equipment Sizing</h2>
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-left">
                    <th className="pb-2 text-xs font-bold text-slate-500 uppercase">Item</th>
                    <th className="pb-2 text-xs font-bold text-slate-500 uppercase">Specification</th>
                    <th className="pb-2 text-xs font-bold text-slate-500 uppercase">Qty</th>
                    <th className="pb-2 text-xs font-bold text-slate-500 uppercase">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <tr>
                    <td className="py-2 font-medium text-slate-900">Ceiling Supply Diffuser</td>
                    <td className="py-2 text-slate-700 font-mono">{neckDiameter}mm neck · {qPerTerminalM3H.toFixed(0)} m³/h each</td>
                    <td className="py-2 font-bold text-slate-900">3</td>
                    <td className="py-2 text-slate-500 text-xs">Square/round face, 4-way blow</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-slate-900">Return Air Grille</td>
                    <td className="py-2 text-slate-700 font-mono">{Math.round(neckDiameter * 1.3)}mm · {qPerTerminalM3H.toFixed(0)} m³/h each</td>
                    <td className="py-2 font-bold text-slate-900">3</td>
                    <td className="py-2 text-slate-500 text-xs">Low face velocity ≤ 2.5 m/s</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-slate-900">Cooling Capacity</td>
                    <td className="py-2 text-slate-700 font-mono">≥ {(parseFloat(totalLoad) * 1.15).toFixed(1)} kW (incl. 15% margin)</td>
                    <td className="py-2 font-bold text-slate-900">1</td>
                    <td className="py-2 text-slate-500 text-xs">Fan-coil or AHU selection</td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-slate-900">Flexible Ductwork</td>
                    <td className="py-2 text-slate-700 font-mono">{neckDiameter}mm Ø · insulated</td>
                    <td className="py-2 font-bold text-slate-900">3 runs</td>
                    <td className="py-2 text-slate-500 text-xs">Max 3m per branch</td>
                  </tr>
                </tbody>
              </table>
              <p className="text-xs text-slate-400 mt-3 italic">
                Indicative sizing only. Final equipment selection must be verified by the mechanical engineer of record.
              </p>
            </div>
          </section>

          {/* Footer */}
          <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
            <div className="text-xs text-slate-400">
              Generated by HVAC-X Fast Layout Optimizer · i-E3S Lab · {today}
            </div>
            <div className="text-xs text-slate-400">
              ASHRAE 55 / 62.1 · ISO 7730 · PEG-KG v1.0
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #export-proposal, #export-proposal * { visibility: visible !important; }
          #export-proposal { position: absolute !important; left: 0 !important; top: 0 !important; width: 100% !important; max-width: none !important; border-radius: 0 !important; box-shadow: none !important; }
        }
      `}</style>
    </div>
  );
}
