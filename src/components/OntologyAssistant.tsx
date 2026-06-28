import React, { useState, useEffect, useRef } from "react";
import { RoomConfig, SimulationResult } from "../lib/physics/prediction-engine";
import {
  generateKnowledgeGraph,
  validateSHACL,
  queryOntologyChat,
  runEOXReasoning,
  getCausalOntology,
  BASE_CASE_LIBRARY,
  RDFTriple,
  SHACLViolation,
  EOXReasoningResult,
  RuleActivation,
  ConstraintResult
} from "../lib/agent-mesh/ontology-reasoner";

interface OntologyAssistantProps {
  layout: SimulationResult | null;
  config: RoomConfig;
  results?: SimulationResult[];
}

interface ChatMessage {
  sender: "user" | "assistant";
  text: string;
}

export default function OntologyAssistant({ layout, config, results }: OntologyAssistantProps) {
  const [activeTab, setActiveTab] = useState<"reasoning" | "constraints" | "chat" | "graph">("reasoning");
  const [triples, setTriples] = useState<RDFTriple[]>([]);
  const [violations, setViolations] = useState<SHACLViolation[]>([]);
  const [eox, setEox] = useState<EOXReasoningResult | null>(null);

  // Chat States
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      sender: "assistant",
      text: "👋 Hello! I am your HVAC Engineering Advisor.\n\nI can check standards compliance (ASHRAE 55 / 62.1), explain design rules, or analyze ventilation performance for the selected layout."
    }
  ]);

  // Graph Sub-tab ("instance" vs "ontology")
  const [graphMode, setGraphMode] = useState<"instance" | "ontology">("instance");

  // Hover node details state
  const [hoveredNode, setHoveredNode] = useState<{ id: string; label: string; details: string[] } | null>(null);
  
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Sync PEG-KG reasoning and graph when layout or config changes
  useEffect(() => {
    const timer = setTimeout(() => {
      if (layout) {
        const graph = generateKnowledgeGraph(layout, config);
        const shaclViolations = validateSHACL(layout, config);
        const reasoning = runEOXReasoning(layout, config);

        setTriples(graph);
        setViolations(shaclViolations);
        setEox(reasoning);
      } else {
        setEox(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [layout, config]);

  // Auto scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages]);

  const handleSendMessage = (text: string) => {
    if (!text.trim() || !layout) return;

    const userMsg: ChatMessage = { sender: "user", text };
    const answerText = queryOntologyChat(text, triples, violations, layout, config);
    const assistantMsg: ChatMessage = { sender: "assistant", text: answerText };

    setChatMessages(prev => [...prev, userMsg, assistantMsg]);
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    handleSendMessage(chatInput);
    setChatInput("");
  };

  // Node structures for Graph tab view
  const instanceNodes = layout ? [
    {
      id: "Room1",
      label: "room:Room1",
      icon: "🏠",
      color: "fill-zinc-800 stroke-zinc-950 text-white",
      x: 250,
      y: 280,
      details: [
        "Class: room:ThermalZone",
        `Volume: ${(config.length * config.width * config.height).toFixed(1)} m³`,
        `Load: ${(config.occupancyLoad + config.equipmentLoad + config.solarLoad).toFixed(2)} kW`,
        `Supply flow: ${config.qSupply} m³/h`
      ]
    },
    {
      id: "Layout",
      label: `layout:${layout.id}`,
      icon: "📋",
      color: "fill-amber-50 stroke-amber-400 text-amber-900",
      x: 250,
      y: 35,
      details: [
        "Class: layout:DesignCandidate",
        `Overall Score: ${layout.metrics.totalScore.toFixed(1)}%`,
        `PMV Comfort: ${layout.metrics.comfortScore.toFixed(1)}%`,
        `Safety Spacing: ${layout.metrics.practicalityScore.toFixed(1)}%`
      ]
    },
    ...layout.coordinates.inlets.map((inlet, i) => {
      const inletClass = config.roomType === "datacenter" ? "ashrae:UnderfloorSupplyPlenum" : "ashrae:CeilingSupplyDiffuser";
      return {
        id: `Inlet_${i + 1}`,
        label: `layout:Inlet_${i + 1}`,
        icon: "📐",
        color: "fill-emerald-50 stroke-emerald-400 text-emerald-800",
        x: 150,
        y: 70 + i * 70,
        details: [
          `Class: ${inletClass}`,
          `Coords: [${inlet.x.toFixed(1)}, ${inlet.y.toFixed(1)}, ${inlet.z.toFixed(1)}]`,
          `Size: ${inlet.size.toFixed(3)} m²`
        ]
      };
    }),
    ...layout.coordinates.outlets.map((outlet, i) => {
      let outletClass = "ashrae:FloorReturnGrille";
      if (config.roomType === "office" || config.roomType === "classroom" || config.roomType === "datacenter") {
        outletClass = "ashrae:CeilingReturnGrille";
      } else if (config.roomType === "laboratory" || config.roomType === "hospital") {
        outletClass = "ashrae:LowSideWallReturn";
      }
      return {
        id: `Outlet_${i + 1}`,
        label: `layout:Outlet_${i + 1}`,
        icon: "⚡",
        color: "fill-red-50 stroke-red-400 text-red-800",
        x: 350,
        y: 70 + i * 70,
        details: [
          `Class: ${outletClass}`,
          `Coords: [${outlet.x.toFixed(1)}, ${outlet.y.toFixed(1)}, ${outlet.z.toFixed(1)}]`,
          `Size: ${outlet.size.toFixed(3)} m²`
        ]
      };
    }),
    {
      id: "Standard_55",
      label: "ashrae:Standard_55",
      icon: "⚖️",
      color: "fill-blue-50 stroke-blue-400 text-blue-800",
      x: 45,
      y: 175,
      details: [
        "Class: ashrae:ThermalComfortStandard",
        "Velocity limits: 0.12 - 0.25 m/s",
        "Discharge limit: 1.0 - 3.0 m/s"
      ]
    },
    {
      id: "Standard_62_1",
      label: "ashrae:Standard_62_1",
      icon: "📜",
      color: "fill-purple-50 stroke-purple-400 text-purple-800",
      x: 455,
      y: 175,
      details: [
        "Class: ashrae:VentilationStandard",
        `Req. Flow: ${(config.occupancyLoad * 10 * 9.0 + (config.length * config.width) * 1.08).toFixed(0)} m³/h`
      ]
    }
  ] : [];

  const instanceLinks = layout ? [
    ...layout.coordinates.inlets.map((_, i) => ({ from: "Room1", to: `Inlet_${i + 1}`, label: "hasTerminal" })),
    ...layout.coordinates.inlets.map((_, i) => ({ from: `Inlet_${i + 1}`, to: "Standard_55", label: "governedBy" })),
    ...layout.coordinates.inlets.map((_, i) => ({ from: "Layout", to: `Inlet_${i + 1}`, label: "specifies" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: "Room1", to: `Outlet_${i + 1}`, label: "hasTerminal" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: `Outlet_${i + 1}`, to: "Standard_62_1", label: "governedBy" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: "Layout", to: `Outlet_${i + 1}`, label: "specifies" })),
    { from: "Room1", to: "Standard_62_1", label: "governedBy" },
    { from: "Room1", to: "Standard_55", label: "governedBy" }
  ] : [];

  const ontologyNodes = [
    { id: "SupplySpacing", label: "Supply Spacing", icon: "📐", color: "fill-zinc-100 stroke-zinc-400 text-zinc-800", x: 60, y: 55, details: ["Design Variable", "Controls inlet distance and jet discharge entrainment bounds"] },
    { id: "JetInteraction", label: "Jet Interaction", icon: "💥", color: "fill-blue-50 stroke-blue-300 text-blue-800", x: 180, y: 55, details: ["Physical Mechanism", "Coanda effect & local flow mergers"] },
    { id: "Recirculation", label: "Recirculation", icon: "🌀", color: "fill-sky-50 stroke-sky-305 text-sky-800", x: 300, y: 55, details: ["Physical Mechanism", "Loop turbulence feeding the occupied space"] },
    { id: "AirAge", label: "Air Age", icon: "⏳", color: "fill-indigo-50 stroke-indigo-305 text-indigo-800", x: 420, y: 55, details: ["Physical Mechanism", "Local ventilation dilution age"] },
    { id: "VentEff", label: "Ventilation Effectiveness", icon: "🍃", color: "fill-emerald-50 stroke-emerald-400 text-emerald-800", x: 420, y: 195, details: ["Performance Metric", "Assesses clean outdoor air sweep efficiency"] },
    { id: "SupplyVelocity", label: "Supply Velocity", icon: "💨", color: "fill-zinc-100 stroke-zinc-400 text-zinc-800", x: 60, y: 155, details: ["Design Variable", "Discharge face speed ($V_{jet}$)"] },
    { id: "OccupiedVelocity", label: "Occupied Velocity", icon: "🏃", color: "fill-cyan-50 stroke-cyan-305 text-cyan-800", x: 180, y: 155, details: ["Intermediate Metric", "Local occupant zone average draft speed"] },
    { id: "DraftRate", label: "Draft Rate", icon: "❄️", color: "fill-blue-50 stroke-blue-400 text-blue-900", x: 300, y: 155, details: ["Comfort Indicator", "Standard local draught dissatisfaction rate"] },
    { id: "Comfort", label: "Thermal Comfort", icon: "😊", color: "fill-amber-50 stroke-amber-400 text-amber-900", x: 300, y: 265, details: ["Standard Criterion", "Occupant thermal satisfaction index"] },
    { id: "PMV", label: "PMV / PPD", icon: "🌡️", color: "fill-orange-50 stroke-orange-300 text-orange-850", x: 180, y: 265, details: ["Comfort Metric", "ISO 7730 Fanger PMV scale (-3 to +3)"] }
  ];

  const ontologyLinks = [
    { from: "SupplySpacing", to: "JetInteraction", label: "affects (0.94)" },
    { from: "JetInteraction", to: "Recirculation", label: "affects (0.91)" },
    { from: "Recirculation", to: "AirAge", label: "affects (0.88)" },
    { from: "AirAge", to: "VentEff", label: "affects (0.95)" },
    { from: "SupplyVelocity", to: "OccupiedVelocity", label: "affects (0.89)" },
    { from: "OccupiedVelocity", to: "DraftRate", label: "affects (0.93)" },
    { from: "DraftRate", to: "Comfort", label: "affects (0.90)" },
    { from: "OccupiedVelocity", to: "PMV", label: "influences" },
    { from: "PMV", to: "Comfort", label: "represents (0.97)" }
  ];

  const getRuleBadge = (rule: RuleActivation) => {
    return rule.activated ? "bg-emerald-55 text-emerald-800 border-emerald-200" : "bg-zinc-50 text-zinc-400 border-zinc-200";
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl flex flex-col h-[500px] overflow-hidden space-y-3">
      {/* Header controls and tabs */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-slate-100 px-4 pt-4 pb-3 gap-2">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-slate-900">Engineering Compliance Advisor</h2>
            {eox && (
              <span className="text-xs font-bold bg-emerald-100 border border-emerald-200 text-emerald-800 px-2 py-0.5 rounded-full">
                Confidence: {(eox.confidence * 100).toFixed(0)}%
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            Design rule evaluation, ASHRAE / ISO constraint checking, and engineering chat.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs gap-0.5">
          {(["reasoning", "constraints", "chat", "graph"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`px-3 py-1.5 rounded-md transition-colors font-semibold ${
                activeTab === tab ? "bg-white text-slate-900 shadow" : "text-slate-500 hover:text-slate-700"
              }`}
            >
              {tab === "reasoning" ? "Design Rules" : tab === "constraints" ? "Constraint Check" : tab === "chat" ? "Advisor Chat" : "Causal Map"}
            </button>
          ))}
        </div>
      </div>

      {/* Main Tab Panels */}
      {activeTab === "reasoning" && (
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4 overflow-hidden text-sm px-4 pb-4">
          {eox ? (
            <>
              {/* Left Column: Metadata & Rules (Independent Scroll) */}
              <div className="md:col-span-5 flex flex-col space-y-3 overflow-y-auto pr-1">
                {/* Active Topology Details */}
                {(() => {
                  const roomType = config.roomType || "office";
                  const baseCase = BASE_CASE_LIBRARY[roomType] || BASE_CASE_LIBRARY.office;
                  return (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-sm leading-snug">
                      <div className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 pb-1 mb-2 flex justify-between items-center">
                        <span>Room Type Configuration</span>
                        <span className="font-mono text-slate-600 bg-slate-200 px-2 py-0.5 rounded text-xs uppercase">{roomType}</span>
                      </div>
                      <div className="font-bold text-slate-800">{baseCase.description}</div>
                      <div className="mt-1.5 text-xs text-slate-600 font-medium">
                        Supply: <span className="text-slate-800 font-bold capitalize">{baseCase.supplyPlacement}</span> · Return: <span className="text-slate-800 font-bold capitalize">{baseCase.returnPlacement}</span>
                      </div>
                    </div>
                  );
                })()}

                {/* Rules Checklist */}
                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">Design Rule Checklist</div>
                  <div className="space-y-1.5">
                    {eox.activatedRules.map(rule => (
                      <div key={rule.ruleId} className={`p-2.5 rounded-lg border text-xs ${rule.activated ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-slate-200 bg-slate-50 text-slate-400"}`}>
                        <div className="flex justify-between items-start">
                          <span className="font-bold text-xs">{rule.ruleName}</span>
                          <span className={`text-xs font-bold border px-1.5 py-0.5 rounded-full uppercase ${getRuleBadge(rule)}`}>
                            {rule.activated ? "✓ Pass" : "—"}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 leading-snug">{rule.conclusion}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Narrative & Recommendations (Independent Scroll) */}
              <div className="md:col-span-7 flex flex-col space-y-3 overflow-y-auto pr-1">
                {/* Explanation text */}
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed text-slate-700 text-sm font-medium font-sans">
                  <div className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-slate-200 pb-1 mb-2">
                    Engineering Explanation
                  </div>
                  <div className="whitespace-pre-wrap">{eox.explanation}</div>
                </div>

                {/* Recommendations and Warnings */}
                <div className="grid grid-cols-1 gap-2.5">
                  <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50 space-y-1.5">
                    <div className="font-bold text-emerald-900 text-xs uppercase tracking-wider">💡 Design Recommendations</div>
                    <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm leading-relaxed">
                      {eox.recommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>

                  {eox.warnings.length > 0 && (
                    <div className="border border-amber-200 rounded-lg p-3 bg-amber-50 space-y-1.5">
                      <div className="font-bold text-amber-900 text-xs uppercase tracking-wider">⚠️ Standards Violations ({eox.warnings.length})</div>
                      <ul className="list-disc pl-4 space-y-1 text-slate-700 text-sm leading-relaxed">
                        {eox.warnings.map((warn, i) => (
                          <li key={i}>{warn}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="text-slate-400 italic text-center py-10 w-full col-span-12 text-sm">Run optimization and select a layout to see engineering rules analysis.</div>
          )}
        </div>
      )}

      {activeTab === "constraints" && (
        <div className="flex-1 overflow-y-auto border border-slate-200 rounded-xl mx-4 mb-4">
          {eox ? (
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm font-sans">
              <thead className="bg-slate-50 font-bold text-slate-500 uppercase text-xs tracking-wider sticky top-0">
                <tr>
                  <th className="px-4 py-2.5">Check</th>
                  <th className="px-4 py-2.5">Measured Value</th>
                  <th className="px-4 py-2.5">Limit</th>
                  <th className="px-4 py-2.5">Result</th>
                  <th className="px-4 py-2.5">Standard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {eox.constraintResults.map(c => (
                  <tr key={c.constraintId} className={c.passed ? "hover:bg-slate-50" : "bg-amber-50/60 hover:bg-amber-50"}>
                    <td className="px-4 py-2.5 font-semibold text-slate-900">{c.variable}</td>
                    <td className="px-4 py-2.5 font-mono text-sm text-slate-700">{c.value.toFixed(2)}{c.unit}</td>
                    <td className="px-4 py-2.5 font-mono text-sm text-slate-500">{c.threshold}</td>
                    <td className="px-4 py-2.5">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        c.passed
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-800"
                      }`}>
                        {c.passed ? "✓ PASS" : "⚠ WARN"}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-500 text-xs">{c.standard}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="text-slate-400 italic text-center py-10 text-sm">Run optimization and select a layout to check design constraints.</div>
          )}
        </div>
      )}

      {activeTab === "chat" && (
        <div className="flex-1 flex flex-col overflow-hidden space-y-2.5 px-4 pb-4">
          <div className="flex-1 bg-slate-50 border border-slate-200 rounded-xl p-3 overflow-y-auto space-y-2 text-sm">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`p-3 rounded-xl max-w-[85%] whitespace-pre-wrap leading-relaxed text-sm ${
                    msg.sender === "user"
                      ? "bg-slate-900 text-white rounded-br-none"
                      : "bg-white border border-slate-200 text-slate-800 rounded-bl-none shadow-sm"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Premium Quick Question Suggestions */}
          {layout && (
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: "🔬 Explain design", text: "Explain this layout" },
                { label: "📜 Check active rules", text: "Check active rules" },
                { label: "⚠️ Show violations", text: "Show compliance constraints" },
                { label: "⛓️ Show causal chain", text: "Show causal chain" },
              ].map((item, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleSendMessage(item.text)}
                  className="px-2.5 py-1 text-xs font-bold bg-slate-100 hover:bg-slate-900 text-slate-700 hover:text-white rounded-lg border border-slate-200 hover:border-slate-900 transition-all duration-150 cursor-pointer shadow-2xs"
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleFormSubmit} className="flex gap-2">
            <input
              type="text"
              value={chatInput}
              disabled={!layout}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={layout ? "Ask: 'is this layout ASHRAE compliant?', 'explain airflow coverage'..." : "Select a layout first."}
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-900 bg-white"
            />
            <button
              type="submit"
              disabled={!layout}
              className="bg-slate-900 hover:bg-slate-700 text-white px-4 py-2 rounded-lg text-sm font-bold transition-colors disabled:opacity-50"
            >
              Send
            </button>
          </form>
        </div>
      )}

      {activeTab === "graph" && (
        <div className="flex-1 flex flex-col overflow-hidden relative">
          {/* Styled Toggle buttons with larger text and padding */}
          <div className="absolute top-2 left-2 z-10 flex bg-slate-100/90 backdrop-blur-xs border border-slate-200 p-0.5 rounded-lg text-[10px] font-bold uppercase tracking-wider gap-0.5 shadow-xs">
            <button
              type="button"
              onClick={() => setGraphMode("instance")}
              className={`px-2.5 py-1 rounded-md transition-colors ${graphMode === "instance" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-700"}`}
            >
              Instance Graph
            </button>
            <button
              type="button"
              onClick={() => setGraphMode("ontology")}
              className={`px-2.5 py-1 rounded-md transition-colors ${graphMode === "ontology" ? "bg-white text-slate-900 shadow-xs" : "text-slate-500 hover:text-slate-700"}`}
            >
              Causal Map
            </button>
          </div>

          <svg viewBox="0 0 500 320" className="w-full h-full block bg-zinc-50 border border-zinc-200 rounded-lg overflow-visible">
            <defs>
              <marker
                id="graph-arrow"
                viewBox="0 0 10 10"
                refX="23"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#a1a1aa" />
              </marker>
            </defs>

            {graphMode === "instance" ? (
              <>
                {instanceLinks.map((link, i) => {
                  const fromNode = instanceNodes.find(n => n.id === link.from);
                  const toNode = instanceNodes.find(n => n.id === link.to);
                  if (!fromNode || !toNode) return null;

                  return (
                    <g key={i}>
                      <line
                        x1={fromNode.x}
                        y1={fromNode.y}
                        x2={toNode.x}
                        y2={toNode.y}
                        stroke="rgba(200, 200, 205, 0.85)"
                        strokeWidth="1.2"
                        strokeDasharray="3, 3"
                        markerEnd="url(#graph-arrow)"
                      />
                      {/* Increased link label text size for readability */}
                      <text
                        x={(fromNode.x + toNode.x) / 2}
                        y={(fromNode.y + toNode.y) / 2 - 3}
                        textAnchor="middle"
                        className="font-mono text-[10px] font-bold fill-zinc-550 pointer-events-none"
                      >
                        {link.label}
                      </text>
                    </g>
                  );
                })}

                {instanceNodes.map((n) => (
                  <g
                    key={n.id}
                    onMouseEnter={() => setHoveredNode({ id: n.id, label: n.label, details: n.details })}
                    onMouseLeave={() => setHoveredNode(null)}
                    className="cursor-pointer group"
                  >
                    {/* Increased circle node size to r=17 for visual clarity */}
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r="17"
                      className={`stroke-[1.5] transition-all duration-155 group-hover:stroke-[2.5] ${n.color}`}
                    />
                    <text
                      x={n.x}
                      y={n.y + 5}
                      textAnchor="middle"
                      className="text-[13px] select-none pointer-events-none"
                    >
                      {n.icon}
                    </text>
                  </g>
                ))}
              </>
            ) : (
              <>
                {ontologyLinks.map((link, i) => {
                  const fromNode = ontologyNodes.find(n => n.id === link.from);
                  const toNode = ontologyNodes.find(n => n.id === link.to);
                  if (!fromNode || !toNode) return null;

                  return (
                    <g key={i}>
                      <line
                        x1={fromNode.x}
                        y1={fromNode.y}
                        x2={toNode.x}
                        y2={toNode.y}
                        stroke="rgba(161, 161, 170, 0.7)"
                        strokeWidth="1.5"
                        markerEnd="url(#graph-arrow)"
                      />
                      {/* Increased link label text size for readability */}
                      <text
                        x={(fromNode.x + toNode.x) / 2}
                        y={(fromNode.y + toNode.y) / 2 - 3}
                        textAnchor="middle"
                        className="font-mono text-[10px] font-bold fill-zinc-650 bg-white px-1 pointer-events-none"
                      >
                        {link.label}
                      </text>
                    </g>
                  );
                })}

                {ontologyNodes.map((n) => (
                  <g
                    key={n.id}
                    onMouseEnter={() => setHoveredNode({ id: n.id, label: n.label, details: n.details })}
                    onMouseLeave={() => setHoveredNode(null)}
                    className="cursor-pointer group"
                  >
                    {/* Increased circle node size to r=17 for visual clarity */}
                    <circle
                      cx={n.x}
                      cy={n.y}
                      r="17"
                      className={`stroke-[1.5] transition-all duration-155 group-hover:stroke-[2.5] ${n.color}`}
                    />
                    <text
                      x={n.x}
                      y={n.y + 5}
                      textAnchor="middle"
                      className="text-[13px] select-none pointer-events-none"
                    >
                      {n.icon}
                    </text>
                  </g>
                ))}
              </>
            )}
          </svg>

          {/* Premium styled Interactive Property Tooltip Box with larger text size */}
          <div className="absolute bottom-2.5 right-2.5 bg-white/95 backdrop-blur-xs border border-slate-200 p-3 rounded-lg text-sm shadow-md font-medium w-64 pointer-events-none">
            {hoveredNode ? (
              <div className="space-y-1">
                <div className="font-bold text-slate-900 border-b border-slate-200 pb-1.5 mb-2 text-sm">{hoveredNode.label}</div>
                {hoveredNode.details.map((d, idx) => (
                  <div key={idx} className="text-slate-600 font-mono text-xs leading-normal">{d}</div>
                ))}
              </div>
            ) : (
              <div className="text-slate-400 italic text-center py-2 text-xs select-none">Hover node to inspect.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
