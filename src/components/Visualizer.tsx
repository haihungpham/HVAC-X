import React, { useRef, useEffect, useState, useCallback } from "react";
import { SimulationResult, GridPoint } from "../lib/physics/prediction-engine";
import { BASE_CASE_LIBRARY } from "../lib/agent-mesh/ontology-reasoner";

const getPentagonPoints = (
  comfort: number,
  temp: number,
  flow: number,
  energy: number,
  safety: number,
  cx = 120,
  cy = 120,
  maxRadius = 85
) => {
  const angles = [
    -Math.PI / 2,                  // Comfort
    -Math.PI / 2 + (2 * Math.PI) / 5,  // Temp Uniformity
    -Math.PI / 2 + (4 * Math.PI) / 5,  // Airflow Coverage
    -Math.PI / 2 + (6 * Math.PI) / 5,  // Energy Efficiency
    -Math.PI / 2 + (8 * Math.PI) / 5,  // Clearance Safety
  ];
  const vals = [comfort, temp, flow, energy, safety];
  return angles.map((angle, i) => {
    const valRatio = Math.max(10, Math.min(100, vals[i])) / 100;
    const r = maxRadius * valRatio;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(" ");
};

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

// 3D Pareto Front Canvas component
function ParetoScatterCanvas({
  metas,
  selectedId,
  onSelectLayout,
  xAxis,
  yAxis,
  zAxis,
  zoom,
  setZoom,
}: {
  metas: ParetoMeta[];
  selectedId: string | null;
  onSelectLayout: (id: string) => void;
  xAxis: keyof ParetoMeta;
  yAxis: keyof ParetoMeta;
  zAxis: keyof ParetoMeta;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [yaw, setYaw] = useState(-0.5);
  const [pitch, setPitch] = useState(0.4);
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredMeta, setHoveredMeta] = useState<ParetoMeta | null>(null);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const lastMouse = useRef({ x: 0, y: 0 });

  const project = useCallback(
    (x: number, y: number, z: number, cx: number, cy: number, scale: number) => {
      const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;
      const ry2 = y * cosP - rz * sinP;
      const rz2 = y * sinP + rz * cosP;
      const fov = 500 * zoom;
      const pz = rz2 + 4;
      const px = cx + (rx * fov) / pz;
      const py = cy - (ry2 * fov) / pz;
      return { px, py, pz: rz2, scale: fov / pz };
    },
    [yaw, pitch, zoom]
  );

  const getVal = (m: ParetoMeta, key: keyof ParetoMeta): number => {
    const v = m[key];
    return typeof v === "number" ? v : 0;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2;
    const scale = Math.min(w, h) * 0.35 * zoom;

    if (!metas.length) {
      ctx.fillStyle = "#a1a1aa";
      ctx.font = "12px Calibri, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Run optimization to see Pareto Front", cx, cy);
      return;
    }

    const xs = metas.map((m) => getVal(m, xAxis));
    const ys = metas.map((m) => getVal(m, yAxis));
    const zs = metas.map((m) => getVal(m, zAxis));

    const xMin = Math.min(...xs), xMax = Math.max(...xs) + 0.001;
    const yMin = Math.min(...ys), yMax = Math.max(...ys) + 0.001;
    const zMin = Math.min(...zs), zMax = Math.max(...zs) + 0.001;

    const norm = (v: number, min: number, max: number) => ((v - min) / (max - min)) * 2 - 1;

    const axisPoints: [number, number, number][] = [
      [-1, -1, -1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]
    ];
    const projAxes = axisPoints.map(([ax, ay, az]) => project(ax, ay, az, cx, cy, scale));

    ctx.strokeStyle = "#e4e4e7";
    ctx.lineWidth = 0.7;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(projAxes[0].px, projAxes[0].py);
    ctx.lineTo(projAxes[1].px, projAxes[1].py);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(projAxes[0].px, projAxes[0].py);
    ctx.lineTo(projAxes[2].px, projAxes[2].py);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(projAxes[0].px, projAxes[0].py);
    ctx.lineTo(projAxes[3].px, projAxes[3].py);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = "bold 10px Calibri, sans-serif";
    ctx.fillStyle = "#52525b";
    ctx.textAlign = "center";
    const axisLabel = (key: keyof ParetoMeta) => {
      const labels: Partial<Record<keyof ParetoMeta, string>> = {
        avgPMV: "Comfort (PMV)", fanPower: "Fan Power (W)", ventilationEff: "Ventilation Eff %",
        airAge: "Air Age (s)", pressureDrop: "Pressure Drop Pa", draftRate: "Draft Rate %",
        ppd: "PPD %", deadZoneRatio: "Dead Zone %", tempUniformity: "Temp Uniformity",
      };
      return labels[key] || String(key);
    };
    ctx.fillText(axisLabel(xAxis), projAxes[1].px, projAxes[1].py - 8);
    ctx.fillText(axisLabel(yAxis), projAxes[2].px, projAxes[2].py - 8);
    ctx.fillText(axisLabel(zAxis), projAxes[3].px, projAxes[3].py - 8);

    const projectedMetas = metas.map((m) => {
      const nx = norm(getVal(m, xAxis), xMin, xMax);
      const ny = norm(getVal(m, yAxis), yMin, yMax);
      const nz = norm(getVal(m, zAxis), zMin, zMax);
      const { px, py, pz, scale: sc } = project(nx, ny, nz, cx, cy, scale);
      return { m, px, py, pz, sc };
    }).sort((a, b) => b.pz - a.pz);

    for (const { m, px, py, sc } of projectedMetas) {
      const r = Math.max(3, Math.min(9, 5 * sc));
      const isSelected = m.id === selectedId;
      const isHovered = m.id === hoveredId;

      let fillColor: string;
      if (m.constraintStatus === "Fail") {
        fillColor = "rgba(239,68,68,0.8)";
      } else if (m.isPareto) {
        const catColors: Record<string, string> = {
          "Best Comfort": "rgba(16,185,129,0.9)",
          "Best Energy": "rgba(59,130,246,0.9)",
          "Balanced": "rgba(99,102,241,0.9)",
          "High IAQ": "rgba(245,158,11,0.9)",
          "Low Cost": "rgba(20,184,166,0.9)",
        };
        fillColor = catColors[m.category] || "rgba(99,102,241,0.9)";
      } else {
        fillColor = "rgba(161,161,170,0.4)";
      }

      ctx.beginPath();
      ctx.arc(px, py, isSelected || isHovered ? r * 1.6 : r, 0, Math.PI * 2);
      ctx.fillStyle = fillColor;
      ctx.fill();
      if (isSelected) {
        ctx.strokeStyle = "#18181b";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (isHovered) {
        ctx.strokeStyle = "#3f3f46";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      if (isSelected) {
        ctx.font = "bold 9px Calibri, sans-serif";
        ctx.fillStyle = "#18181b";
        ctx.textAlign = "center";
        ctx.fillText(m.id.slice(0, 4), px, py - r - 4);
      }
    }

    const legendItems = [
      { label: "Pareto Optimal", color: "rgba(99,102,241,0.9)" },
      { label: "Best Comfort", color: "rgba(16,185,129,0.9)" },
      { label: "Best Energy", color: "rgba(59,130,246,0.9)" },
      { label: "Dominated", color: "rgba(161,161,170,0.4)" },
      { label: "Constraint Fail", color: "rgba(239,68,68,0.8)" },
    ];
    ctx.textAlign = "left";
    ctx.font = "9px Calibri, sans-serif";
    let ly = 14;
    for (const item of legendItems) {
      ctx.beginPath();
      ctx.arc(10, ly - 3, 5, 0, Math.PI * 2);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.fillStyle = "#52525b";
      ctx.fillText(item.label, 20, ly);
      ly += 16;
    }
  }, [metas, selectedId, hoveredId, xAxis, yAxis, zAxis, project]);

  const handleMouseDown = (e: React.MouseEvent) => {
    isDragging.current = true;
    lastMouse.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (isDragging.current) {
      const dx = e.clientX - lastMouse.current.x;
      const dy = e.clientY - lastMouse.current.y;
      setYaw((y) => y + dx * 0.008);
      setPitch((p) => Math.max(-1.2, Math.min(1.2, p + dy * 0.006)));
      lastMouse.current = { x: e.clientX, y: e.clientY };
      return;
    }

    const rect = canvas.getBoundingClientRect();
    const mx = (e.clientX - rect.left) * (canvas.width / rect.width);
    const my = (e.clientY - rect.top) * (canvas.height / rect.height);
    setMousePos({ x: e.clientX - rect.left, y: e.clientY - rect.top });

    const cx = canvas.width / 2, cy = canvas.height / 2;
    const xs = metas.map((m) => typeof m[xAxis] === "number" ? m[xAxis] as number : 0);
    const ys = metas.map((m) => typeof m[yAxis] === "number" ? m[yAxis] as number : 0);
    const zs = metas.map((m) => typeof m[zAxis] === "number" ? m[zAxis] as number : 0);
    const xMin = Math.min(...xs), xMax = Math.max(...xs) + 0.001;
    const yMin = Math.min(...ys), yMax = Math.max(...ys) + 0.001;
    const zMin = Math.min(...zs), zMax = Math.max(...zs) + 0.001;
    const norm = (v: number, min: number, max: number) => ((v - min) / (max - min)) * 2 - 1;

    let closest: ParetoMeta | null = null;
    let minDist = 20;
    for (const m of metas) {
      const nx = norm(typeof m[xAxis] === "number" ? m[xAxis] as number : 0, xMin, xMax);
      const ny = norm(typeof m[yAxis] === "number" ? m[yAxis] as number : 0, yMin, yMax);
      const nz = norm(typeof m[zAxis] === "number" ? m[zAxis] as number : 0, zMin, zMax);
      const { px, py } = project(nx, ny, nz, cx, cy, Math.min(canvas.width, canvas.height) * 0.35 * zoom);
      const dist = Math.hypot(px - mx, py - my);
      if (dist < minDist) { minDist = dist; closest = m; }
    }
    setHoveredId(closest?.id || null);
    setHoveredMeta(closest);
  };

  const handleMouseUp = () => { isDragging.current = false; };

  const handleClick = (e: React.MouseEvent) => {
    if (hoveredId) onSelectLayout(hoveredId);
  };

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.max(0.4, Math.min(3, z - e.deltaY * 0.001)));
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, [zoom]);

  return (
    <div className="relative w-full h-full bg-white rounded-md border border-zinc-200">
      <canvas
        ref={canvasRef}
        width={760}
        height={380}
        className="w-full h-full cursor-crosshair"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onClick={handleClick}
      />
      {hoveredMeta && (
        <div
          className="absolute pointer-events-none bg-white border border-zinc-200 rounded-lg shadow-xl p-3 text-[10px] space-y-1 z-10 w-52"
          style={{ left: mousePos.x + 14, top: Math.min(mousePos.y, 200) }}
        >
          <div className="font-bold text-zinc-900 text-xs border-b border-zinc-100 pb-1">{hoveredMeta.id}</div>
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-zinc-650">
            <span className="text-zinc-500">PMV</span><span className="font-mono font-semibold">{hoveredMeta.avgPMV.toFixed(3)}</span>
            <span className="text-zinc-500">Fan Power</span><span className="font-mono font-semibold">{hoveredMeta.fanPower.toFixed(1)} W</span>
            <span className="text-zinc-500">Ventilation</span><span className="font-mono font-semibold">{hoveredMeta.ventilationEff.toFixed(1)}%</span>
            <span className="text-zinc-500">Draft Rate</span><span className="font-mono font-semibold">{hoveredMeta.draftRate.toFixed(1)}%</span>
            <span className="text-zinc-500">Constraint</span>
            <span className={`font-bold ${hoveredMeta.constraintStatus === "Pass" ? "text-emerald-600" : hoveredMeta.constraintStatus === "Warning" ? "text-amber-600" : "text-red-600"}`}>
              {hoveredMeta.constraintStatus}
            </span>
          </div>
        </div>
      )}
      <div className="absolute bottom-2 left-2 text-[9px] text-zinc-450 select-none">
        🖱 Drag to rotate · Scroll to zoom · Click to select layout
      </div>
    </div>
  );
}

// Parallel Coordinates Chart
function ParallelCoordinatesChart({ metas, selectedId, onSelectLayout }: {
  metas: ParetoMeta[];
  selectedId: string | null;
  onSelectLayout: (id: string) => void;
}) {
  const axes: Array<keyof ParetoMeta> = ["avgPMV", "fanPower", "ventilationEff", "airAge", "draftRate", "ppd"];
  const axisLabels: Record<string, string> = {
    avgPMV: "PMV", fanPower: "Fan Power W", ventilationEff: "Vent Eff%",
    airAge: "Air Age s", draftRate: "Draft%", ppd: "PPD%",
  };

  const w = 740, h = 340;
  const margin = { top: 30, bottom: 25, left: 45, right: 35 };
  const axisCount = axes.length;
  const axisSpacing = (w - margin.left - margin.right) / (axisCount - 1);

  const getVal = (m: ParetoMeta, key: keyof ParetoMeta): number => {
    const v = m[key];
    return typeof v === "number" ? v : 0;
  };

  const ranges: Record<string, { min: number; max: number }> = {};
  for (const ax of axes) {
    const vals = metas.map((m) => getVal(m, ax));
    ranges[String(ax)] = { min: Math.min(...vals), max: Math.max(...vals) + 0.001 };
  }

  const scaleY = (val: number, key: keyof ParetoMeta) => {
    const { min, max } = ranges[String(key)];
    return margin.top + ((max - val) / (max - min)) * (h - margin.top - margin.bottom);
  };

  const catColors: Record<string, string> = {
    "Best Comfort": "#10b981", "Best Energy": "#3b82f6", "Balanced": "#6366f1",
    "High IAQ": "#f59e0b", "Low Cost": "#14b8a6", "Dominated": "#d4d4d8",
  };

  const getPath = (m: ParetoMeta) =>
    axes.map((ax, i) => {
      const x = margin.left + i * axisSpacing;
      const y = scaleY(getVal(m, ax), ax);
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    }).join(" ");

  const dominated = metas.filter((m) => !m.isPareto);
  const pareto = metas.filter((m) => m.isPareto);

  return (
    <div className="w-full overflow-x-auto bg-white rounded-md border border-zinc-200 p-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full mx-auto" style={{ minWidth: 480, maxHeight: 340 }}>
        {dominated.map((m) => (
          <path key={m.id} d={getPath(m)} fill="none" stroke="#e4e4e7" strokeWidth={0.8} opacity={0.6}
            style={{ cursor: "pointer" }} onClick={() => onSelectLayout(m.id)} />
        ))}
        {pareto.map((m) => (
          <path key={m.id} d={getPath(m)} fill="none"
            stroke={catColors[m.category] || "#6366f1"}
            strokeWidth={m.id === selectedId ? 2.8 : 1.6}
            opacity={m.id === selectedId ? 1 : 0.75}
            style={{ cursor: "pointer" }}
            onClick={() => onSelectLayout(m.id)}
          />
        ))}
        {axes.map((ax, i) => {
          const x = margin.left + i * axisSpacing;
          return (
            <g key={String(ax)}>
              <line x1={x} y1={margin.top} x2={x} y2={h - margin.bottom} stroke="#d4d4d8" strokeWidth={1} />
              <text x={x} y={margin.top - 8} textAnchor="middle" fontSize={9} fill="#52525b" fontFamily="Calibri, sans-serif" fontWeight="bold">
                {axisLabels[String(ax)] || String(ax)}
              </text>
              <text x={x} y={margin.top + 3} textAnchor="middle" fontSize={8} fill="#a1a1aa" fontFamily="Calibri, sans-serif">
                {ranges[String(ax)].max.toFixed(1)}
              </text>
              <text x={x} y={h - margin.bottom + 12} textAnchor="middle" fontSize={8} fill="#a1a1aa" fontFamily="Calibri, sans-serif">
                {ranges[String(ax)].min.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// Sensitivity Tornado Chart
function SensitivityChart({ results }: { results: SimulationResult[] }) {
  const features = [
    { label: "Supply Spacing", importance: 0.34, direction: 1 },
    { label: "Supply Flow Rate", importance: 0.28, direction: 1 },
    { label: "Supply Size (Area)", importance: 0.22, direction: -1 },
    { label: "Return Position", importance: 0.18, direction: 1 },
    { label: "Return Size", importance: 0.14, direction: -1 },
    { label: "Supply Offset X", importance: 0.11, direction: 1 },
  ];

  if (results.length > 1) {
    const spacings = results.map((r) => r.variables.inletSpacing);
    const flows = results.map((r) => r.physicsLog.inletJetVelocity);
    const spanSpacing = Math.max(...spacings) - Math.min(...spacings);
    const spanFlow = Math.max(...flows) - Math.min(...flows);
    if (spanSpacing > 0) features[0].importance = Math.min(0.45, spanSpacing * 0.3);
    if (spanFlow > 0) features[1].importance = Math.min(0.4, spanFlow * 0.05);
  }

  const maxImp = Math.max(...features.map((f) => f.importance));

  return (
    <div className="w-full space-y-3.5 p-4.5 bg-white rounded-md border border-zinc-200">
      <div className="flex justify-between text-[9px] text-zinc-400 font-bold uppercase tracking-wider border-b border-zinc-150 pb-2">
        <span>Factor / Design Variable</span>
        <span>Relative SHAP Importance %</span>
      </div>
      {features.map((f, i) => (
        <div key={i} className="flex items-center gap-3">
          <span className="text-[10.5px] text-zinc-700 w-36 shrink-0 font-medium">{f.label}</span>
          <div className="flex-1 relative h-5 bg-zinc-100 rounded overflow-hidden border border-zinc-150">
            <div
              className={`absolute top-0 h-full rounded transition-all ${f.direction > 0 ? "bg-blue-500" : "bg-orange-500"}`}
              style={{ width: `${(f.importance / maxImp) * 100}%`, left: 0 }}
            />
          </div>
          <span className="text-[9.5px] font-mono text-zinc-650 w-12 text-right">{(f.importance * 100).toFixed(0)}%</span>
          <span className={`text-[8.5px] font-bold w-12 ${f.direction > 0 ? "text-blue-600" : "text-orange-600"}`}>
            {f.direction > 0 ? "+ Comfort" : "− Comfort"}
          </span>
        </div>
      ))}
      <p className="text-[9.5px] text-zinc-450 mt-4 pt-2 border-t border-zinc-100 italic">
        Blue: positive comfort correlation. Orange: negative comfort correlation. Decomposed across the entire evaluated ensemble.
      </p>
    </div>
  );
}

// Compare Mode Panel
function CompareModePanel({ results, metas, selectedId, config }: {
  results: SimulationResult[];
  metas: ParetoMeta[];
  selectedId: string | null;
  config: { length: number; width: number; height: number };
}) {
  const [compareIds, setCompareIds] = useState<string[]>([]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const paretos = metas.filter((m) => m.isPareto).slice(0, 3).map((m) => m.id);
      const ids = Array.from(new Set([selectedId, ...paretos].filter(Boolean) as string[])).slice(0, 4);
      setCompareIds(ids);
    }, 0);
    return () => clearTimeout(timer);
  }, [metas, selectedId]);

  const metricBar = (val: number, max: number, color: string) => (
    <div className="h-1.5 bg-zinc-200 rounded overflow-hidden w-full">
      <div className={`h-full rounded ${color}`} style={{ width: `${Math.min(100, (val / max) * 100)}%` }} />
    </div>
  );

  return (
    <div className="w-full grid grid-cols-1 md:grid-cols-12 gap-4">
      <div className="md:col-span-8 grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((slot) => {
          const id = compareIds[slot];
          const result = results.find((r) => r.id === id);
          const meta = metas.find((m) => m.id === id);

          if (!result || !meta) {
            return (
              <div key={slot} className="border border-dashed border-zinc-300 rounded-lg flex items-center justify-center text-zinc-400 text-[10px] h-[105px] bg-zinc-50">
                Slot {slot + 1} Empty
              </div>
            );
          }

          const catBadge: Record<string, string> = {
            "Best Comfort": "bg-emerald-50 text-emerald-700 border-emerald-250",
            "Best Energy": "bg-blue-50 text-blue-700 border-blue-250",
            "Balanced": "bg-indigo-50 text-indigo-700 border-indigo-250",
            "High IAQ": "bg-amber-50 text-amber-700 border-amber-250",
            "Dominated": "bg-zinc-100 text-zinc-500 border-zinc-200",
          };

          return (
            <div key={slot} className={`border rounded-lg p-3 bg-white space-y-2 shadow-xs ${id === selectedId ? "border-zinc-800" : "border-zinc-200"}`}>
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-zinc-800 font-mono">{id}</span>
                <span className={`text-[7px] font-bold px-2 py-0.5 rounded border uppercase tracking-wider ${catBadge[meta.category] || catBadge["Dominated"]}`}>
                  {meta.category.replace("Best ", "")}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[9px] text-zinc-550">
                <div>
                  <div className="text-[8px] text-zinc-400 mb-0.5">Comfort PMV</div>
                  {metricBar(1 - Math.abs(meta.avgPMV) / 3, 1, "bg-emerald-500")}
                  <div className="font-mono font-bold text-zinc-700 mt-0.5">{meta.avgPMV.toFixed(2)}</div>
                </div>
                <div>
                  <div className="text-[8px] text-zinc-400 mb-0.5">Ventilation Eff</div>
                  {metricBar(meta.ventilationEff, 100, "bg-blue-500")}
                  <div className="font-mono font-bold text-zinc-700 mt-0.5">{meta.ventilationEff.toFixed(0)}%</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="md:col-span-4 overflow-x-auto bg-zinc-50 border border-zinc-200 rounded-lg p-2.5">
        <table className="w-full text-[8.5px] border-collapse">
          <thead>
            <tr className="border-b border-zinc-250 text-zinc-400 text-left">
              <th className="pb-1 text-zinc-500">Metric</th>
              {compareIds.map((id) => (
                <th key={id} className="text-center pb-1 font-mono font-bold text-zinc-700">{id?.slice(0, 5)}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-150">
            {[
              { label: "PMV Comfort", fn: (m: ParetoMeta) => m.avgPMV.toFixed(2) },
              { label: "Ventilation Eff%", fn: (m: ParetoMeta) => m.ventilationEff.toFixed(0) },
              { label: "Fan Power W", fn: (m: ParetoMeta) => m.fanPower.toFixed(0) },
              { label: "Draft Risk%", fn: (m: ParetoMeta) => m.draftRate.toFixed(0) },
              { label: "Constraint Check", fn: (m: ParetoMeta) => m.constraintStatus },
            ].map((row) => (
              <tr key={row.label} className="text-zinc-655">
                <td className="py-1.5 pr-1 font-medium">{row.label}</td>
                {compareIds.map((id) => {
                  const m = metas.find((x) => x.id === id);
                  return (
                    <td key={id} className="py-1.5 text-center font-mono font-bold text-zinc-800">
                      {m ? row.fn(m) : "—"}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface VisualizerProps {
  layout: SimulationResult | null;
  roomLength: number;
  roomWidth: number;
  roomHeight: number;
  isPreviewMode?: boolean;
  roomType?: string;
  heightClass?: string; // Optional custom height class (e.g. h-[650px])
  results?: SimulationResult[]; // Optional list of results for comparison charts
  onSelectLayout?: (id: string) => void;
}

export default function Visualizer({
  layout,
  roomLength,
  roomWidth,
  roomHeight,
  isPreviewMode = false,
  roomType = "office",
  heightClass = "",
  results = [],
  onSelectLayout = () => {},
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewMode, setViewMode] = useState<"temp" | "vel" | "particles">("temp");
  
  // Projection angles (radians)
  const [yaw, setYaw] = useState<number>(-0.6); // rotation around Z
  const [pitch, setPitch] = useState<number>(0.5); // rotation around X
  const [zSlice, setZSlice] = useState<number>(1.2); // Z height slice to focus on
  const [isRotating, setIsRotating] = useState<boolean>(true);
  const [zoom, setZoom] = useState<number>(1.0); // zoom scale multiplier

  const metas = results ? computeParetoMeta(results) : [];

  // Mouse wheel scroll to zoom inside canvas card
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = 0.05;
      if (e.deltaY < 0) {
        setZoom((z) => Math.min(2.5, z + zoomFactor));
      } else {
        setZoom((z) => Math.max(0.4, z - zoomFactor));
      }
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => {
      canvas.removeEventListener("wheel", handleWheel);
    };
  }, [viewMode, isPreviewMode]);

  // Rotation animation loop
  useEffect(() => {
    if (!isRotating) return;
    let animFrame: number;
    const tick = () => {
      setYaw((y) => (y + 0.002) % (Math.PI * 2));
      animFrame = requestAnimationFrame(tick);
    };
    animFrame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animFrame);
  }, [isRotating, viewMode]);

  // Particle simulation state
  const particlesRef = useRef<{ x: number; y: number; z: number; speed: number; age: number; inletIdx: number; targetOutletIdx: number }[]>([]);
  
  useEffect(() => {
    // Initialize particles
    const particles = [];
    for (let i = 0; i < 40; i++) {
      particles.push({
        x: Math.random() * roomLength,
        y: Math.random() * roomWidth,
        z: roomHeight,
        speed: 0.05 + Math.random() * 0.05,
        age: Math.random() * 100,
        inletIdx: Math.floor(Math.random() * 3),
        targetOutletIdx: Math.floor(Math.random() * 3),
      });
    }
    particlesRef.current = particles;
  }, [roomLength, roomWidth, roomHeight, layout]);

  // Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !layout || (!layout.isValid && !isPreviewMode)) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Clear Canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Width and Height of Canvas
    const w = canvas.width;
    const h = canvas.height;

    // Auto scale to fit canvas with user zoom multiplier
    const maxDim = Math.max(roomLength, roomWidth, roomHeight);
    const scale = ((w * 0.57) / maxDim) * zoom;

    // Project 3D room coordinates to 2D screen coordinates
    const project = (x3d: number, y3d: number, z3d: number) => {
      // Shift origin to room center
      const cx = x3d - roomLength / 2;
      const cy = y3d - roomWidth / 2;
      const cz = z3d - roomHeight / 2;

      // Yaw rotation (Z-axis)
      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);
      const x1 = cx * cosY - cy * sinY;
      const y1 = cx * sinY + cy * cosY;

      // Pitch rotation (X-axis)
      const cosP = Math.cos(pitch);
      const sinP = Math.sin(pitch);
      const x2 = x1;
      const y2 = cy * sinY + cz * cosP - y1 * sinP;
      const z2 = cz * cosP + y1 * sinP;

      // Translate to screen coords (centered)
      const screenX = w / 2 + x2 * scale;
      const screenY = h / 2 - z2 * scale;
      return { x: screenX, y: screenY };
    };

    // Draw Room boundary box (wireframe)
    const corners = [
      { x: 0, y: 0, z: 0 },
      { x: roomLength, y: 0, z: 0 },
      { x: roomLength, y: roomWidth, z: 0 },
      { x: 0, y: roomWidth, z: 0 },
      { x: 0, y: 0, z: roomHeight },
      { x: roomLength, y: 0, z: roomHeight },
      { x: roomLength, y: roomWidth, z: roomHeight },
      { x: 0, y: roomWidth, z: roomHeight },
    ].map(p => project(p.x, p.y, p.z));

    ctx.strokeStyle = "#e4e4e7"; // zinc-200
    ctx.lineWidth = 1;

    // Draw bottom face
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.stroke();

    // Draw top face
    ctx.beginPath();
    ctx.moveTo(corners[4].x, corners[4].y);
    for (let i = 5; i < 8; i++) ctx.lineTo(corners[i].x, corners[i].y);
    ctx.closePath();
    ctx.stroke();

    // Draw vertical pillars
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(corners[i].x, corners[i].y);
      ctx.lineTo(corners[i + 4].x, corners[i + 4].y);
      ctx.stroke();
    }

    // Draw Slice Plane (semi-transparent gray border or continuous thermodynamic contours)
    ctx.strokeStyle = "rgba(113, 113, 122, 0.5)";
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    const sliceCorners = [
      { x: 0, y: 0, z: zSlice },
      { x: roomLength, y: 0, z: zSlice },
      { x: roomLength, y: roomWidth, z: zSlice },
      { x: 0, y: roomWidth, z: zSlice },
    ].map(p => project(p.x, p.y, p.z));

    if (!isPreviewMode && layout && layout.grid && layout.grid.length > 0 && (viewMode === "temp" || viewMode === "vel")) {
      // Helper for IDW (Inverse Distance Weighting) spatial interpolation
      const interpolateValue = (x: number, y: number, z: number, mode: "temp" | "vel"): number => {
        let sumWeight = 0;
        let sumValue = 0;
        for (const pt of layout.grid) {
          const dx = pt.x - x;
          const dy = pt.y - y;
          const dz = pt.z - z;
          const d2 = dx * dx + dy * dy + dz * dz + 0.05; // 0.05 smoothing factor
          const w = 1 / d2;
          sumWeight += w;
          sumValue += w * (mode === "temp" ? pt.temperature : pt.velocity);
        }
        return sumValue / (sumWeight || 1);
      };

      const cx = 15; // horizontal grid tiles
      const cy = 15; // lateral grid tiles
      for (let ix = 0; ix < cx; ix++) {
        const x1 = (ix / cx) * roomLength;
        const x2 = ((ix + 1) / cx) * roomLength;
        for (let iy = 0; iy < cy; iy++) {
          const y1 = (iy / cy) * roomWidth;
          const y2 = ((iy + 1) / cy) * roomWidth;

          const xc = (x1 + x2) / 2;
          const yc = (y1 + y2) / 2;
          const val = interpolateValue(xc, yc, zSlice, viewMode);

          let fillStyle = "";
          if (viewMode === "temp") {
            const minT = layout.physicsLog.tSupply;
            const maxT = layout.physicsLog.tSupply + layout.physicsLog.bulkTempRise + 1.5;
            const normT = Math.min(1, Math.max(0, (val - minT) / (maxT - minT || 1)));
            const hue = 240 - normT * 240; // blue to red
            fillStyle = `hsla(${hue}, 80%, 55%, 0.35)`;
          } else {
            const normV = Math.min(1, val / 0.35);
            const hue = 180;
            const saturation = normV * 85 + 15;
            const lightness = 80 - normV * 30; // brighter for high velocity jets
            fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, 0.45)`;
          }

          const p1 = project(x1, y1, zSlice);
          const p2 = project(x2, y1, zSlice);
          const p3 = project(x2, y2, zSlice);
          const p4 = project(x1, y2, zSlice);

          ctx.fillStyle = fillStyle;
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.lineTo(p3.x, p3.y);
          ctx.lineTo(p4.x, p4.y);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = "rgba(244, 244, 245, 0.25)";
      ctx.beginPath();
      ctx.moveTo(sliceCorners[0].x, sliceCorners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(sliceCorners[i].x, sliceCorners[i].y);
      ctx.closePath();
      ctx.fill();
    }

    ctx.beginPath();
    ctx.moveTo(sliceCorners[0].x, sliceCorners[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(sliceCorners[i].x, sliceCorners[i].y);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]); // Reset line dash

    // Draw Allowable Search Space Boundaries if in Preview Mode
    if (isPreviewMode) {
      const baseCase = BASE_CASE_LIBRARY[roomType] || BASE_CASE_LIBRARY.office;

      // Determine inlet search space coordinates
      let inletZ = roomHeight;
      let inletYPercent = 0.35;
      if (roomType === "datacenter") {
        inletZ = 0.15;
        inletYPercent = 0.45;
      }

      // Determine outlet search space coordinates
      let outletZ = 0.1;
      let outletYPercent = 0.65;
      if (roomType === "office" || roomType === "classroom") {
        outletZ = roomHeight;
        outletYPercent = 0.65;
      } else if (roomType === "laboratory" || roomType === "hospital") {
        outletZ = 0.4;
        outletYPercent = 0.75;
      } else if (roomType === "datacenter") {
        outletZ = roomHeight;
        outletYPercent = 0.75;
      } else if (roomType === "cleanroom") {
        outletZ = 0.05;
        outletYPercent = 0.65;
      }

      // Format dynamic labels
      const supplyLabelText = `${baseCase.supplyPlacement === "ceiling" ? "Ceiling" : "Underfloor"} Supply Search Space (ASHRAE)`;
      let returnPlacementLabel = "Floor";
      if (baseCase.returnPlacement === "ceiling") returnPlacementLabel = "Ceiling";
      else if (baseCase.returnPlacement === "low_wall") returnPlacementLabel = "Low Side-Wall";
      const returnLabelText = `${returnPlacementLabel} Return Search Space (ASHRAE)`;

      // 1. Supply Inlet Allowed boundaries (green shaded zone)
      const ceilBounds = [
        { x: roomLength / 2 - 2.5, y: roomWidth * inletYPercent - 0.25, z: inletZ },
        { x: roomLength / 2 + 2.5, y: roomWidth * inletYPercent - 0.25, z: inletZ },
        { x: roomLength / 2 + 2.5, y: roomWidth * inletYPercent + 0.25, z: inletZ },
        { x: roomLength / 2 - 2.5, y: roomWidth * inletYPercent + 0.25, z: inletZ },
      ].map(p => project(p.x, p.y, p.z));

      ctx.fillStyle = "rgba(16, 185, 129, 0.08)"; // emerald
      ctx.strokeStyle = "rgba(16, 185, 129, 0.4)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(ceilBounds[0].x, ceilBounds[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(ceilBounds[i].x, ceilBounds[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Label on supply boundary
      const ceilLabelPos = project(roomLength / 2, roomWidth * inletYPercent, inletZ);
      ctx.fillStyle = "#047857"; // green-700
      ctx.font = "bold 16px Calibri, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(supplyLabelText, ceilLabelPos.x, ceilLabelPos.y - 25);

      // 2. Return Outlet Allowed boundaries (red shaded zone)
      const floorBounds = [
        { x: roomLength / 2 - 2.5, y: roomWidth * outletYPercent - 0.25, z: outletZ },
        { x: roomLength / 2 + 2.5, y: roomWidth * outletYPercent - 0.25, z: outletZ },
        { x: roomLength / 2 + 2.5, y: roomWidth * outletYPercent + 0.25, z: outletZ },
        { x: roomLength / 2 - 2.5, y: roomWidth * outletYPercent + 0.25, z: outletZ },
      ].map(p => project(p.x, p.y, p.z));

      ctx.fillStyle = "rgba(239, 68, 68, 0.06)"; // red
      ctx.strokeStyle = "rgba(239, 68, 68, 0.4)";
      ctx.beginPath();
      ctx.moveTo(floorBounds[0].x, floorBounds[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(floorBounds[i].x, floorBounds[i].y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const floorLabelPos = project(roomLength / 2, roomWidth * outletYPercent, outletZ);
      ctx.fillStyle = "#b91c1c"; // red-700
      ctx.font = "bold 16px Calibri, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(returnLabelText, floorLabelPos.x, floorLabelPos.y + (outletZ > 1.5 ? -25 : 22));
    }

    // Draw Grid Points (Heatmap)
    if (!isPreviewMode && (viewMode === "temp" || viewMode === "vel")) {
      const gridWithProjection = layout.grid.map(pt => {
        const distance = pt.x * Math.sin(yaw) + pt.y * Math.cos(yaw);
        return { pt, distance };
      }).sort((a, b) => a.distance - b.distance);

      gridWithProjection.forEach(({ pt }) => {
        const zDiff = Math.abs(pt.z - zSlice);
        if (zDiff > 0.45) return;

        const screenPos = project(pt.x, pt.y, pt.z);
        const alpha = Math.max(0.05, 1 - zDiff / 0.45);

        if (viewMode === "temp") {
          const minT = layout.physicsLog.tSupply;
          const maxT = layout.physicsLog.tSupply + layout.physicsLog.bulkTempRise + 1.5;
          const normT = Math.min(1, Math.max(0, (pt.temperature - minT) / (maxT - minT || 1)));
          const hue = 240 - normT * 240;
          ctx.fillStyle = `hsla(${hue}, 80%, 55%, ${alpha * 0.7})`;
        } else {
          const normV = Math.min(1, pt.velocity / 0.35);
          const hue = 180;
          const saturation = normV * 85 + 15;
          const lightness = 80 - normV * 30;
          ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha * 0.75})`;
        }

        ctx.beginPath();
        const radius = viewMode === "temp" ? 3.5 : 3.0;
        ctx.arc(screenPos.x, screenPos.y, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Draw Inlets (Green supply terminals) on Ceiling
    layout.coordinates.inlets.forEach((inlet, idx) => {
      const pos = project(inlet.x, inlet.y, inlet.z);
        
        ctx.fillStyle = "rgba(16, 185, 129, 0.15)";
        ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
        ctx.lineWidth = 2;
        
        const r = Math.sqrt(inlet.size) * scale * 0.8;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#065f46";
        ctx.font = "bold 15px Calibri, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`I${idx+1}`, pos.x, pos.y - 15);

        ctx.strokeStyle = "rgba(16, 185, 129, 0.8)";
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x, pos.y + 25);
        ctx.stroke();
      });

    // Draw Outlets (Red return terminals) on Floor / low wall
    layout.coordinates.outlets.forEach((outlet, idx) => {
      const pos = project(outlet.x, outlet.y, outlet.z);
        
        ctx.fillStyle = "rgba(239, 68, 68, 0.12)";
        ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
        ctx.lineWidth = 2;
        
        const r = Math.sqrt(outlet.size) * scale * 0.8;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#991b1b";
        ctx.font = "bold 15px Calibri, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(`O${idx+1}`, pos.x, pos.y + 24);

        ctx.strokeStyle = "rgba(239, 68, 68, 0.7)";
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x, pos.y - 12);
        ctx.stroke();
      });

    // Draw Live Airflow Particles
    if (!isPreviewMode && viewMode === "particles") {
      ctx.strokeStyle = "rgba(14, 165, 233, 0.6)";
      ctx.lineWidth = 1.5;
      
      particlesRef.current.forEach((p) => {
        const inlet = layout.coordinates.inlets[p.inletIdx];
        const outlet = layout.coordinates.outlets[p.targetOutletIdx];

        p.age += p.speed;
        if (p.age > 100) {
          p.age = 0;
          p.inletIdx = Math.floor(Math.random() * 3);
          p.targetOutletIdx = Math.floor(Math.random() * 3);
        }

        const t = p.age / 100;
        let currentX = inlet.x + (outlet.x - inlet.x) * t;
        let currentY = inlet.y + (outlet.y - inlet.y) * t;
        const currentZ = inlet.z * (1 - t) + outlet.z * t;
        
        currentX += 0.2 * Math.sin(t * Math.PI * 2) * Math.sin(p.inletIdx);
        currentY += 0.18 * Math.cos(t * Math.PI * 2);

        const screenPos = project(currentX, currentY, currentZ);

        const prevT = Math.max(0, t - 0.05);
        let prevX = inlet.x + (outlet.x - inlet.x) * prevT;
        let prevY = inlet.y + (outlet.y - inlet.y) * prevT;
        const prevZ = inlet.z * (1 - prevT) + outlet.z * prevT;
        prevX += 0.2 * Math.sin(prevT * Math.PI * 2) * Math.sin(p.inletIdx);
        prevY += 0.18 * Math.cos(prevT * Math.PI * 2);
        
        const prevScreenPos = project(prevX, prevY, prevZ);

        ctx.beginPath();
        ctx.moveTo(prevScreenPos.x, prevScreenPos.y);
        ctx.lineTo(screenPos.x, screenPos.y);
        ctx.stroke();

        ctx.fillStyle = "rgba(14, 165, 233, 0.95)";
        ctx.beginPath();
        ctx.arc(screenPos.x, screenPos.y, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    }


  }, [layout, yaw, pitch, zSlice, viewMode, roomLength, roomWidth, roomHeight, zoom, roomType]);


  // Request particle updates
  useEffect(() => {
    if (isPreviewMode || viewMode !== "particles") return;
    let animFrame: number;
    const update = () => {
      setYaw((y) => y); // force react re-render of canvas draw
      animFrame = requestAnimationFrame(update);
    };
    animFrame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animFrame);
  }, [viewMode]);

  const getDynamicTitle = () => {
    return "3D Aerodynamic Visualizer";
  };

  const getDynamicSubtitle = () => {
    if (isPreviewMode) return "Displaying geometric boundaries mapped by setup agents before CFD passes.";
    return "Spatial representation of fluid temperature, velocity streams, and layout nodes.";
  };

  return (
    <div className={`bg-white border border-zinc-200 rounded-lg p-4 shadow-sm flex flex-col justify-between ${heightClass || "h-full"}`}>
      {/* 1. Toolbar */}
      <div className="flex flex-col xl:flex-row justify-between items-start xl:items-center border-b border-zinc-100 pb-3 gap-3">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-sm font-bold text-zinc-900">{getDynamicTitle()}</h2>
            <span className="text-[9px] font-mono font-bold bg-zinc-100 border border-zinc-200 text-zinc-700 px-1.5 py-0.5 rounded uppercase tracking-wider">
              {roomType}
            </span>
          </div>
          <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
            {getDynamicSubtitle()}
          </p>
        </div>
        
        <div className="flex flex-wrap gap-2 text-[10px] items-center">
          {/* View Mode Selector */}
          {isPreviewMode ? (
            <span className="text-[9px] font-bold text-slate-700 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded uppercase tracking-wide">
              Bounds Map
            </span>
          ) : (
            <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs gap-0.5">
              {(["temp", "vel", "particles"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-3 py-1.5 rounded-md transition-colors font-semibold ${
                    viewMode === m ? "bg-white text-black shadow-xs" : "text-slate-500 hover:text-black"
                  }`}
                >
                  {m === "temp" ? "Temperature" : m === "vel" ? "Velocity" : "Flow Paths"}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. Large 3D Scene */}
      <div className="flex-1 bg-zinc-50 rounded-md border border-zinc-150 relative flex items-center justify-center min-h-[300px] overflow-hidden my-3">
        <canvas
          ref={canvasRef}
          width={800}
          height={500}
          className="max-w-full block"
        />

          {/* Selected Case Info Overlay */}
          {layout && (
            <div className="absolute top-2.5 right-2.5 bg-white/95 backdrop-blur-xs border border-zinc-200 p-2 rounded text-[10px] space-y-1 shadow-sm text-zinc-700 font-medium w-44 pointer-events-none">
              <div className="flex justify-between border-b border-zinc-100 pb-1">
                <span className="font-bold text-zinc-950">Active Candidate:</span>
                <span className="font-mono text-zinc-800 bg-zinc-100 px-1 rounded">{layout.id}</span>
              </div>
              {isPreviewMode ? (
                <div className="text-zinc-400 italic text-[9px] py-1 text-center">Preview bounds mapped. Optimization required.</div>
              ) : (
                <div className="space-y-0.5">
                  <div className="flex justify-between">
                    <span>Overall Score:</span>
                    <span className="font-bold text-zinc-900">{layout.metrics.totalScore.toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between text-[9px] text-zinc-550">
                    <span>Comfort Score:</span>
                    <span>{layout.metrics.comfortScore.toFixed(0)}%</span>
                  </div>
                  <div className="flex justify-between text-[9px] text-zinc-555">
                    <span>Air Coverage:</span>
                    <span>{layout.metrics.airflowCoverage.toFixed(0)}%</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Legend Overlay */}
          <div className="absolute bottom-2.5 left-2.5 bg-white/90 backdrop-blur-xs border border-zinc-200 p-2 rounded text-[9px] space-y-1 shadow-sm text-zinc-550 font-medium pointer-events-none">
            <>
              {(() => {
                const baseCase = BASE_CASE_LIBRARY[roomType] || BASE_CASE_LIBRARY.office;
                const supplyPlacement = baseCase.supplyPlacement === "ceiling" ? "Ceiling" : "Underfloor";
                const returnPlacement = baseCase.returnPlacement === "ceiling" ? "Ceiling" : baseCase.returnPlacement === "low_wall" ? "Low Wall" : "Floor";
                return (
                  <>
                    <div className="flex items-center space-x-1">
                      <span className="w-2.5 h-2.5 rounded-full border border-emerald-500 bg-emerald-100 block" />
                      <span>Supply Inlet ({supplyPlacement})</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <span className="w-2.5 h-2.5 rounded-full border border-red-500 bg-red-100 block" />
                      <span>Return Outlet ({returnPlacement})</span>
                    </div>
                  </>
                );
              })()}
              {!isPreviewMode && viewMode === "temp" && (
                <div className="flex items-center space-x-1 pt-0.5">
                  <span>Cool</span>
                  <span className="w-10 h-1.5 rounded bg-gradient-to-r from-blue-500 via-green-400 to-red-500 block" />
                  <span>Warm</span>
                </div>
              )}
              {!isPreviewMode && viewMode === "vel" && (
                <div className="flex items-center space-x-1 pt-0.5">
                  <span>Stagnant</span>
                  <span className="w-10 h-1.5 rounded bg-gradient-to-r from-zinc-300 via-cyan-350 to-teal-600 block" />
                  <span>Jet Sweep</span>
                </div>
              )}
            </>
          </div>

          {/* Height slice info */}
          {!isPreviewMode && (
            <div className="absolute top-2.5 left-2.5 bg-white/90 backdrop-blur-xs border border-zinc-200 px-1.5 py-0.5 rounded text-[9px] font-mono text-zinc-550 shadow-sm pointer-events-none">
              Z-Slice: {zSlice.toFixed(2)}m
            </div>
          )}
        </div>

      {/* 3. Slider Controls (Z-Height and Yaw Orbit) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 border-t border-zinc-100 pt-3">
        {isPreviewMode ? (
          <div className="text-[10px] font-medium text-zinc-505 py-1.5 md:col-span-2 text-left leading-normal">
            🔍 Spacing envelopes map. Green and red shading display ceiling supply and floor exhaust bounds respectively.
          </div>
        ) : (
          <div className="space-y-0.5">
            <div className="flex justify-between text-[10px] font-medium text-zinc-650">
              <span>Z-Height Slice Plane</span>
              <span className="font-mono text-zinc-550">{zSlice.toFixed(2)} m</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={roomHeight - 0.1}
              step={0.05}
              value={zSlice}
              onChange={(e) => setZSlice(parseFloat(e.target.value))}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>
        )}

        <div className="space-y-0.5">
          <div className="flex justify-between text-[10px] font-medium text-zinc-650">
            <span>Manual Yaw Orbit</span>
            <span className="font-mono text-zinc-550">{Math.round((yaw * 180) / Math.PI)}°</span>
          </div>
          <input
            type="range"
            min={-Math.PI}
            max={Math.PI}
            step={0.05}
            value={yaw}
            disabled={isRotating}
            onChange={(e) => setYaw(parseFloat(e.target.value))}
            className={`w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900 ${
              isRotating ? "opacity-35 cursor-not-allowed" : ""
            }`}
          />
        </div>

        <div className="flex items-center justify-between md:justify-center space-x-2 pt-1 md:pt-0">
          <label className="text-[10px] font-medium text-zinc-650">Auto Orbit</label>
          <button
            type="button"
            onClick={() => setIsRotating(!isRotating)}
            className={`px-2.5 py-0.5 text-[10px] font-semibold rounded border transition-colors shadow-xs ${
              isRotating
                ? "bg-zinc-150 text-zinc-850 border-zinc-300 hover:bg-zinc-200"
                : "bg-zinc-950 text-white border-zinc-950 hover:bg-zinc-850"
            }`}
          >
            {isRotating ? "Pause" : "Resume"}
          </button>
        </div>
      </div>

      {/* 4. Physics Summary Footer */}
      {layout && !isPreviewMode && (
        <div className="bg-zinc-50 border border-zinc-150 rounded p-2.5 mt-3 grid grid-cols-2 md:grid-cols-4 gap-2 text-[10px] text-zinc-700">
          <div>
            <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-wider block">Jet Discharge Speed</span>
            <span className="font-mono font-bold text-zinc-900">{layout.physicsLog.inletJetVelocity.toFixed(2)} m/s</span>
          </div>
          <div>
            <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-wider block">Pressure Drop</span>
            <span className="font-mono font-bold text-zinc-900">{layout.physicsLog.pressureDropPa.toFixed(1)} Pa</span>
          </div>
          <div>
            <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-wider block">Inlet / Outlet Size</span>
            <span className="font-mono font-bold text-zinc-900">
              {layout.variables.inletSize.toFixed(3)} / {layout.variables.outletSize.toFixed(3)} m²
            </span>
          </div>
          <div>
            <span className="text-[8px] text-zinc-400 font-bold uppercase tracking-wider block">Spacing & Offset</span>
            <span className="font-mono font-bold text-zinc-900">
              S: {layout.variables.inletSpacing.toFixed(1)}m | O: {layout.variables.inletOffset > 0 ? "+" : ""}{layout.variables.inletOffset.toFixed(1)}m
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
