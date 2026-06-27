import React, { useRef, useEffect, useState } from "react";
import { SimulationResult, GridPoint } from "../lib/physics/prediction-engine";

interface VisualizerProps {
  layout: SimulationResult | null;
  roomLength: number;
  roomWidth: number;
  roomHeight: number;
  isPreviewMode?: boolean;
}

export default function Visualizer({
  layout,
  roomLength,
  roomWidth,
  roomHeight,
  isPreviewMode = false,
}: VisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewMode, setViewMode] = useState<"temp" | "vel" | "particles" | "ontology">("temp");
  
  // Projection angles (radians)
  const [yaw, setYaw] = useState<number>(-0.6); // rotation around Z
  const [pitch, setPitch] = useState<number>(0.5); // rotation around X
  const [zSlice, setZSlice] = useState<number>(1.2); // Z height slice to focus on
  const [isRotating, setIsRotating] = useState<boolean>(true);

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
  }, [isRotating]);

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

    // Auto scale to fit canvas
    const maxDim = Math.max(roomLength, roomWidth, roomHeight);
    const scale = (w * 0.38) / maxDim;

    // Project 3D room coordinates to 2D screen coordinates
    // Center of 3D room is (L/2, W/2, H/2)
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
      const y2 = cy * sinY + cz * cosP - y1 * sinP; // simple 3D matrix projection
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
      // 1. Ceiling Inlet Allowed boundaries (green shaded zone)
      const ceilBounds = [
        { x: roomLength / 2 - 2.5, y: roomWidth * 0.35 - 0.25, z: roomHeight },
        { x: roomLength / 2 + 2.5, y: roomWidth * 0.35 - 0.25, z: roomHeight },
        { x: roomLength / 2 + 2.5, y: roomWidth * 0.35 + 0.25, z: roomHeight },
        { x: roomLength / 2 - 2.5, y: roomWidth * 0.35 + 0.25, z: roomHeight },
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

      // Label on ceiling
      const ceilLabelPos = project(roomLength / 2, roomWidth * 0.35, roomHeight);
      ctx.fillStyle = "#047857"; // green-700
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Ceiling Inlet Search Space (ASHRAE)", ceilLabelPos.x, ceilLabelPos.y - 12);

      // 2. Floor Outlet Allowed boundaries (red shaded zone)
      const floorBounds = [
        { x: roomLength / 2 - 2.5, y: roomWidth * 0.65 - 0.25, z: 0.1 },
        { x: roomLength / 2 + 2.5, y: roomWidth * 0.65 - 0.25, z: 0.1 },
        { x: roomLength / 2 + 2.5, y: roomWidth * 0.65 + 0.25, z: 0.1 },
        { x: roomLength / 2 - 2.5, y: roomWidth * 0.65 + 0.25, z: 0.1 },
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

      const floorLabelPos = project(roomLength / 2, roomWidth * 0.65, 0.1);
      ctx.fillStyle = "#b91c1c"; // red-700
      ctx.font = "bold 9px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Floor Outlet Search Space (ASHRAE)", floorLabelPos.x, floorLabelPos.y + 16);
    }

    // Draw Grid Points (Heatmap)
    if (!isPreviewMode && (viewMode === "temp" || viewMode === "vel")) {
      // Sort grid points back-to-front for proper painter's algorithm rendering
      // Distance from camera roughly: y1 projected coordinate
      const gridWithProjection = layout.grid.map(pt => {
        // Simple distance metric to order points
        const distance = pt.x * Math.sin(yaw) + pt.y * Math.cos(yaw);
        return { pt, distance };
      }).sort((a, b) => a.distance - b.distance);

      gridWithProjection.forEach(({ pt }) => {
        // If focusing on a slice, only draw points within 0.4m of slice height
        const zDiff = Math.abs(pt.z - zSlice);
        if (zDiff > 0.45) return;

        const screenPos = project(pt.x, pt.y, pt.z);

        // Alpha based on how close to slice plane to create clean fade
        const alpha = Math.max(0.05, 1 - zDiff / 0.45);

        if (viewMode === "temp") {
          // Temperature: Blue (cold) to Red (warm)
          // Range: supply temp (e.g. 16°C) to return temp (e.g. 26°C)
          const minT = layout.physicsLog.tSupply;
          const maxT = layout.physicsLog.tSupply + layout.physicsLog.bulkTempRise + 1.5;
          const normT = Math.min(1, Math.max(0, (pt.temperature - minT) / (maxT - minT || 1)));
          
          // HSL interpolation: 240 (blue) to 0 (red)
          const hue = 240 - normT * 240;
          ctx.fillStyle = `hsla(${hue}, 80%, 55%, ${alpha * 0.7})`;
        } else {
          // Velocity: Stagnant (gray) to high velocity jets (teal/cyan)
          // Range: 0 to 0.4 m/s (comfort limit)
          const normV = Math.min(1, pt.velocity / 0.35);
          // HSL interpolation: 200 (light gray-blue) to 170 (Teal)
          const hue = 180;
          const saturation = normV * 85 + 15;
          const lightness = 80 - normV * 30; // brighter for high velocity
          ctx.fillStyle = `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha * 0.75})`;
        }

        ctx.beginPath();
        // size based on value
        const radius = viewMode === "temp" ? 3.5 : 3.0;
        ctx.arc(screenPos.x, screenPos.y, radius, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Draw Inlets (Green supply terminals) on Ceiling (only in non-ontology modes)
    if (viewMode !== "ontology") {
      layout.coordinates.inlets.forEach((inlet, idx) => {
        const pos = project(inlet.x, inlet.y, inlet.z);
        
        // Draw terminal shape
        ctx.fillStyle = "rgba(16, 185, 129, 0.15)"; // emerald-500
        ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
        ctx.lineWidth = 2;
        
        const r = Math.sqrt(inlet.size) * scale * 0.8;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Label
        ctx.fillStyle = "#065f46"; // emerald-800
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`I${idx+1}`, pos.x, pos.y - 8);

        // Jet flow indicator vector arrow pointing down
        ctx.strokeStyle = "rgba(16, 185, 129, 0.8)";
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x, pos.y + 25);
        ctx.stroke();
      });
    }

    // Draw Outlets (Red return grilles) near Floor (only in non-ontology modes)
    if (viewMode !== "ontology") {
      layout.coordinates.outlets.forEach((outlet, idx) => {
        const pos = project(outlet.x, outlet.y, outlet.z);
        
        // Draw terminal shape
        ctx.fillStyle = "rgba(239, 68, 68, 0.12)"; // red-500
        ctx.strokeStyle = "rgba(239, 68, 68, 0.85)";
        ctx.lineWidth = 2;
        
        const r = Math.sqrt(outlet.size) * scale * 0.8;
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y, r, r * 0.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Label
        ctx.fillStyle = "#991b1b"; // red-800
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(`O${idx+1}`, pos.x, pos.y + 15);

        // Exhaust suction vector arrow pointing up/inward
        ctx.strokeStyle = "rgba(239, 68, 68, 0.7)";
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
        ctx.lineTo(pos.x, pos.y - 12);
        ctx.stroke();
      });
    }

    // Draw Live Airflow Particles
    if (!isPreviewMode && viewMode === "particles") {
      ctx.strokeStyle = "rgba(14, 165, 233, 0.6)"; // sky-500
      ctx.lineWidth = 1.5;
      
      particlesRef.current.forEach((p) => {
        // Move particle along flow trajectory:
        // Starts at selected inlet, travels down towards room center, then gets drawn to selected outlet
        const inlet = layout.coordinates.inlets[p.inletIdx];
        const outlet = layout.coordinates.outlets[p.targetOutletIdx];

        p.age += p.speed;
        if (p.age > 100) {
          p.age = 0;
          p.inletIdx = Math.floor(Math.random() * 3);
          p.targetOutletIdx = Math.floor(Math.random() * 3);
        }

        // Interpolate coordinate path with physics-like bowing
        const t = p.age / 100;
        
        // Linear mix coordinates
        let currentX = inlet.x + (outlet.x - inlet.x) * t;
        let currentY = inlet.y + (outlet.y - inlet.y) * t;
        // Z bows down and then pulls to floor outlet
        let currentZ = inlet.z * (1 - t) + outlet.z * t;
        
        // Add recirculation vortex turbulence
        currentX += 0.2 * Math.sin(t * Math.PI * 2) * Math.sin(p.inletIdx);
        currentY += 0.18 * Math.cos(t * Math.PI * 2);

        const screenPos = project(currentX, currentY, currentZ);

        // Previous position for tail trail
        const prevT = Math.max(0, t - 0.05);
        let prevX = inlet.x + (outlet.x - inlet.x) * prevT;
        let prevY = inlet.y + (outlet.y - inlet.y) * prevT;
        let prevZ = inlet.z * (1 - prevT) + outlet.z * prevT;
        prevX += 0.2 * Math.sin(prevT * Math.PI * 2) * Math.sin(p.inletIdx);
        prevY += 0.18 * Math.cos(prevT * Math.PI * 2);
        
        const prevScreenPos = project(prevX, prevY, prevZ);

        // Draw particle line
        ctx.beginPath();
        ctx.moveTo(prevScreenPos.x, prevScreenPos.y);
        ctx.lineTo(screenPos.x, screenPos.y);
        ctx.stroke();

        // Draw small dot head
        ctx.fillStyle = "rgba(14, 165, 233, 0.95)";
        ctx.beginPath();
        ctx.arc(screenPos.x, screenPos.y, 2, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Draw 3D Ontology Knowledge Graph
    if (!isPreviewMode && viewMode === "ontology") {
      // 3D coordinates for Ontology Class Nodes
      const roomNode = { id: "Room1", label: "room:Room1", x: roomLength / 2, y: roomWidth / 2, z: roomHeight / 2, color: "#27272a", icon: "🏠" };
      const s55Node = { id: "Standard_55", label: "ashrae:Standard_55", x: roomLength * 0.12, y: roomWidth * 0.5, z: roomHeight * 0.5, color: "#1d4ed8", icon: "⚖️" };
      const s62Node = { id: "Standard_62_1", label: "ashrae:Standard_62_1", x: roomLength * 0.88, y: roomWidth * 0.5, z: roomHeight * 0.5, color: "#6b21a8", icon: "📜" };

      // Diffusers
      const inletNodes = layout.coordinates.inlets.map((inlet, idx) => ({
        id: `Inlet_${idx + 1}`,
        label: `layout:Inlet_${idx + 1}`,
        x: inlet.x,
        y: inlet.y,
        z: inlet.z,
        color: "#059669",
        icon: "📐"
      }));

      // Exhaust returns
      const outletNodes = layout.coordinates.outlets.map((outlet, idx) => ({
        id: `Outlet_${idx + 1}`,
        label: `layout:Outlet_${idx + 1}`,
        x: outlet.x,
        y: outlet.y,
        z: outlet.z,
        color: "#dc2626",
        icon: "⚡"
      }));

      const allNodes = [roomNode, s55Node, s62Node, ...inletNodes, ...outletNodes];

      // Semantic Links between nodes
      const links: { from: string; to: string; label: string }[] = [];
      
      inletNodes.forEach(node => {
        links.push({ from: "Room1", to: node.id, label: ":hasTerminal" });
        links.push({ from: node.id, to: "Standard_55", label: ":governedBy" });
      });

      outletNodes.forEach(node => {
        links.push({ from: "Room1", to: node.id, label: ":hasTerminal" });
        links.push({ from: node.id, to: "Standard_55", label: ":governedBy" });
      });

      links.push({ from: "Room1", to: "Standard_62_1", label: ":governedBy" });

      // Sort nodes back-to-front for proper painters algorithm layering
      const nodesWithDistance = allNodes.map(n => {
        const distance = n.x * Math.sin(yaw) + n.y * Math.cos(yaw);
        return { n, distance };
      }).sort((a, b) => a.distance - b.distance);

      // 1. Draw dashed relationship vectors
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 4]);
      links.forEach(link => {
        const fromNode = allNodes.find(n => n.id === link.from);
        const toNode = allNodes.find(n => n.id === link.to);
        if (!fromNode || !toNode) return;

        const pFrom = project(fromNode.x, fromNode.y, fromNode.z);
        const pTo = project(toNode.x, toNode.y, toNode.z);

        ctx.strokeStyle = "rgba(161, 161, 170, 0.7)";
        ctx.beginPath();
        ctx.moveTo(pFrom.x, pFrom.y);
        ctx.lineTo(pTo.x, pTo.y);
        ctx.stroke();

        // Print predicate text label in middle of link
        const mx = (pFrom.x + pTo.x) / 2;
        const my = (pFrom.y + pTo.y) / 2;
        ctx.fillStyle = "rgba(113, 113, 122, 0.9)";
        ctx.font = "italic 8px monospace";
        ctx.textAlign = "center";
        ctx.fillText(link.label, mx, my - 3);
      });
      ctx.setLineDash([]); // Reset line dash

      // 2. Draw node points
      nodesWithDistance.forEach(({ n }) => {
        const pos = project(n.x, n.y, n.z);

        // White border circle
        ctx.fillStyle = "white";
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(228, 228, 231, 0.8)";
        ctx.lineWidth = 1;
        ctx.stroke();

        // Solid core
        ctx.fillStyle = n.color;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 10, 0, Math.PI * 2);
        ctx.fill();

        // Icon text
        ctx.fillStyle = "white";
        ctx.font = "9px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(n.icon, pos.x, pos.y + 3);

        // Individual label under node
        ctx.fillStyle = "rgba(39, 39, 42, 0.95)";
        ctx.font = "bold 8px monospace";
        ctx.textAlign = "center";
        ctx.fillText(n.label, pos.x, pos.y + 22);
      });
    }

  }, [layout, yaw, pitch, zSlice, viewMode, roomLength, roomWidth, roomHeight]);

  // Request particle updates
  useEffect(() => {
    if (isPreviewMode || viewMode !== "particles") return;
    let animFrame: number;
    const update = () => {
      // Trigger canvas re-draw
      setYaw((y) => y); // force react re-render of canvas draw
      animFrame = requestAnimationFrame(update);
    };
    animFrame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animFrame);
  }, [viewMode]);

  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm space-y-4 flex flex-col h-full">
      <div className="flex justify-between items-start">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">3D Room Aerodynamic Visualizer</h2>
          <p className="text-xs text-zinc-500 mt-1">
            {isPreviewMode
              ? "Displaying geometric boundaries mapped by setup agents before CFD/physics solver passes."
              : "Spatial representation of flow trajectories, temperature zones, and outlet layouts."}
          </p>
        </div>
        
        {/* View Mode Toggles */}
        {isPreviewMode ? (
          <span className="text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-250 px-2.5 py-1 rounded uppercase tracking-wide">
            Domain Bounds Map
          </span>
        ) : (
          <div className="flex bg-zinc-100 p-0.5 rounded border border-zinc-200 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("temp")}
              className={`px-2.5 py-1 rounded transition-colors font-medium ${
                viewMode === "temp" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Temperature
            </button>
            <button
              type="button"
              onClick={() => setViewMode("vel")}
              className={`px-2.5 py-1 rounded transition-colors font-medium ${
                viewMode === "vel" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Velocity
            </button>
            <button
              type="button"
              onClick={() => setViewMode("particles")}
              className={`px-2.5 py-1 rounded transition-colors font-medium ${
                viewMode === "particles" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Flow Paths
            </button>
            <button
              type="button"
              onClick={() => setViewMode("ontology")}
              className={`px-2.5 py-1 rounded transition-colors font-medium ${
                viewMode === "ontology" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
              }`}
            >
              Ontology Graph
            </button>
          </div>
        )}
      </div>

      {/* Canvas container */}
      <div className="flex-1 bg-zinc-50 rounded-md border border-zinc-150 relative flex items-center justify-center min-h-[340px]">
        <canvas
          ref={canvasRef}
          width={540}
          height={340}
          className="max-w-full block"
        />

        {/* Selected Case Info Overlay */}
        {layout && (
          <div className="absolute top-3 right-3 bg-white/95 backdrop-blur-sm border border-zinc-200 p-2.5 rounded text-[10px] space-y-1.5 shadow-sm text-zinc-700 font-medium w-48 pointer-events-none">
            <div className="flex justify-between border-b border-zinc-200 pb-1">
              <span className="font-bold text-zinc-950">Active Layout:</span>
              <span className="font-mono text-zinc-800 bg-zinc-100 px-1.5 rounded">{layout.id}</span>
            </div>
            {isPreviewMode ? (
              <div className="text-zinc-500 italic py-1 text-center">Preview bounds mapped. Run optimization to solve grid metrics.</div>
            ) : (
              <div className="space-y-1">
                <div className="flex justify-between">
                  <span>Overall Score:</span>
                  <span className="font-bold text-zinc-900">{layout.metrics.totalScore.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between">
                  <span>Inlet Spacing / Size:</span>
                  <span className="font-mono text-zinc-800">{layout.variables.inletSpacing.toFixed(2)}m / {layout.variables.inletSize.toFixed(2)}m²</span>
                </div>
                <div className="flex justify-between">
                  <span>Outlet Spacing / Size:</span>
                  <span className="font-mono text-zinc-800">{layout.variables.outletSpacing.toFixed(2)}m / {layout.variables.outletSize.toFixed(2)}m²</span>
                </div>
                <div className="flex justify-between">
                  <span>Inlet / Outlet Offset:</span>
                  <span className="font-mono text-zinc-800">
                    {layout.variables.inletOffset > 0 ? "+" : ""}{layout.variables.inletOffset.toFixed(2)}m / {layout.variables.outletOffset > 0 ? "+" : ""}{layout.variables.outletOffset.toFixed(2)}m
                  </span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Legend Overlay */}
        <div className="absolute bottom-3 left-3 bg-white/90 backdrop-blur-sm border border-zinc-200 p-2 rounded text-[10px] space-y-1 shadow-sm text-zinc-600 font-medium">
          {viewMode === "ontology" ? (
            <>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-800 block" />
                <span>Room Node (:Room1)</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 block" />
                <span>Supply Inlet Instance</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-600 block" />
                <span>Return Exhaust Instance</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-700 block" />
                <span>ASHRAE Standard Reference</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-emerald-500 bg-emerald-100 block" />
                <span>Supply Inlet (Ceiling)</span>
              </div>
              <div className="flex items-center space-x-1.5">
                <span className="w-2.5 h-2.5 rounded-full border border-red-500 bg-red-100 block" />
                <span>Return Outlet (Floor)</span>
              </div>
              {!isPreviewMode && viewMode === "temp" && (
                <div className="flex items-center space-x-1">
                  <span>Cool</span>
                  <span className="w-12 h-2 rounded bg-gradient-to-r from-blue-500 via-green-400 to-red-500 block mx-1" />
                  <span>Warm</span>
                </div>
              )}
              {!isPreviewMode && viewMode === "vel" && (
                <div className="flex items-center space-x-1">
                  <span>Dead Zone</span>
                  <span className="w-12 h-2 rounded bg-gradient-to-r from-zinc-300 via-cyan-300 to-teal-600 block mx-1" />
                  <span>Active Jet</span>
                </div>
              )}
            </>
          )}
        </div>

        {/* Height slice info */}
        {!isPreviewMode && viewMode !== "ontology" && (
          <div className="absolute top-3 left-3 bg-white/90 backdrop-blur-sm border border-zinc-200 px-2 py-1 rounded text-[10px] font-mono text-zinc-600 shadow-sm">
            Slice Plane: Z = {zSlice.toFixed(2)}m
          </div>
        )}
      </div>

      {/* Slider Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
        {/* Z Slice Height slider */}
        {isPreviewMode || viewMode === "ontology" ? (
          <div className="text-[11px] font-medium text-zinc-500 py-2 sm:col-span-2 text-left leading-relaxed">
            {viewMode === "ontology" 
              ? "🌐 Visualizing the active layout Knowledge Graph in 3D space. Nodes represent formal RDF concepts, and dotted paths indicate governedBy and hasTerminal semantic links."
              : "🔍 Visualizing spacing allocation envelopes. Green and red shading represent allowed ceiling inlet and floor outlet areas respectively, based on boundary and clearance guidelines."}
          </div>
        ) : (
          <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-medium text-zinc-700">
              <span>Plane Height slice</span>
              <span className="font-mono text-zinc-500">{zSlice.toFixed(1)} m</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={roomHeight - 0.1}
              step={0.1}
              value={zSlice}
              onChange={(e) => setZSlice(parseFloat(e.target.value))}
              className="w-full h-1 bg-zinc-200 rounded-lg appearance-none cursor-pointer accent-zinc-900"
            />
          </div>
        )}

        {/* Orbit Angle rotation */}
        <div className="space-y-1">
          <div className="flex justify-between text-[11px] font-medium text-zinc-700">
            <span>Manual Yaw Orbit</span>
            <span className="font-mono text-zinc-500">{Math.round((yaw * 180) / Math.PI)}°</span>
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
              isRotating ? "opacity-40 cursor-not-allowed" : ""
            }`}
          />
        </div>

        {/* Auto Orbit Toggle */}
        <div className="flex items-center justify-between sm:justify-center space-x-3 pt-2 sm:pt-0">
          <label className="text-[11px] font-medium text-zinc-700">Auto Orbit Rotation</label>
          <button
            type="button"
            onClick={() => setIsRotating(!isRotating)}
            className={`px-3 py-1 text-xs font-semibold rounded border transition-colors shadow-sm ${
              isRotating
                ? "bg-zinc-100 text-zinc-800 border-zinc-300 hover:bg-zinc-200"
                : "bg-zinc-900 text-white border-zinc-950 hover:bg-zinc-800"
            }`}
          >
            {isRotating ? "Pause Orbit" : "Resume Orbit"}
          </button>
        </div>
      </div>
    </div>
  );
}
