import React, { useState, useEffect, useRef } from "react";
import { RoomConfig, SimulationResult } from "../lib/physics/prediction-engine";
import { generateKnowledgeGraph, validateSHACL, queryOntologyChat, RDFTriple, SHACLViolation } from "../lib/agent-mesh/ontology-reasoner";

interface OntologyAssistantProps {
  layout: SimulationResult | null;
  config: RoomConfig;
}

interface ChatMessage {
  sender: "user" | "assistant";
  text: string;
}

export default function OntologyAssistant({ layout, config }: OntologyAssistantProps) {
  const [activeTab, setActiveTab] = useState<"chat" | "triples">("chat");
  const [triples, setTriples] = useState<RDFTriple[]>([]);
  const [violations, setViolations] = useState<SHACLViolation[]>([]);
  
  // Chat States
  const [chatInput, setChatInput] = useState("");
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      sender: "assistant",
      text: "👋 Hello! I am your Semantic HVAC Assistant. I can audit compliance issues, explain ASHRAE Standard rules, or inspect the layout's RDF Knowledge Graph. Type 'help' to see sample queries."
    }
  ]);

  // Tab States
  const [searchTerm, setSearchTerm] = useState("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Hover node details state
  const [hoveredNode, setHoveredNode] = useState<{ id: string; label: string; details: string[] } | null>(null);

  // Sync triples and violations when layout or config changes
  useEffect(() => {
    if (layout) {
      const graph = generateKnowledgeGraph(layout, config);
      const shaclViolations = validateSHACL(layout, config);
      setTriples(graph);
      setViolations(shaclViolations);
    }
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
  const graphNodes = layout ? [
    {
      id: "Room1",
      label: "room:Room1",
      icon: "🏠",
      color: "fill-zinc-800 stroke-zinc-950 text-white",
      x: 230,
      y: 135,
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
      x: 230,
      y: 45,
      details: [
        "Class: layout:DesignCandidate",
        `Overall Score: ${layout.metrics.totalScore.toFixed(1)}%`,
        `PMV Comfort: ${layout.metrics.comfortScore.toFixed(1)}%`,
        `Safety Spacing: ${layout.metrics.practicalityScore.toFixed(1)}%`
      ]
    },
    ...layout.coordinates.inlets.map((inlet, i) => ({
      id: `Inlet_${i + 1}`,
      label: `layout:Inlet_${i + 1}`,
      icon: "📐",
      color: "fill-emerald-50 stroke-emerald-400 text-emerald-800",
      x: 60 + i * 65,
      y: 75 + (i % 2 === 0 ? 15 : 0),
      details: [
        "Class: ashrae:CeilingSupplyDiffuser",
        `Coords: [${inlet.x.toFixed(1)}, ${inlet.y.toFixed(1)}, ${inlet.z.toFixed(1)}]`,
        `Size: ${inlet.size.toFixed(3)} m²`
      ]
    })),
    ...layout.coordinates.outlets.map((outlet, i) => ({
      id: `Outlet_${i + 1}`,
      label: `layout:Outlet_${i + 1}`,
      icon: "⚡",
      color: "fill-red-50 stroke-red-400 text-red-800",
      x: 60 + i * 65,
      y: 185 - (i % 2 === 0 ? 15 : 0),
      details: [
        "Class: ashrae:FloorReturnGrille",
        `Coords: [${outlet.x.toFixed(1)}, ${outlet.y.toFixed(1)}, ${outlet.z.toFixed(1)}]`,
        `Size: ${outlet.size.toFixed(3)} m²`
      ]
    })),
    {
      id: "Standard_55",
      label: "ashrae:Standard_55",
      icon: "⚖️",
      color: "fill-blue-50 stroke-blue-400 text-blue-800",
      x: 400,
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
      x: 400,
      y: 95,
      details: [
        "Class: ashrae:VentilationStandard",
        `Req. Flow: ${(config.occupancyLoad * 10 * 9.0 + (config.length * config.width) * 1.08).toFixed(0)} m³/h`
      ]
    }
  ] : [];

  const graphLinks = layout ? [
    ...layout.coordinates.inlets.map((_, i) => ({ from: "Room1", to: `Inlet_${i + 1}`, label: "hasTerminal" })),
    ...layout.coordinates.inlets.map((_, i) => ({ from: `Inlet_${i + 1}`, to: "Standard_55", label: "governedBy" })),
    ...layout.coordinates.inlets.map((_, i) => ({ from: "Layout", to: `Inlet_${i + 1}`, label: "specifies" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: "Room1", to: `Outlet_${i + 1}`, label: "hasTerminal" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: `Outlet_${i + 1}`, to: "Standard_55", label: "governedBy" })),
    ...layout.coordinates.outlets.map((_, i) => ({ from: "Layout", to: `Outlet_${i + 1}`, label: "specifies" })),
    { from: "Room1", to: "Standard_62_1", label: "governedBy" }
  ] : [];

  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm space-y-4 flex flex-col h-[400px]">
      <div className="flex justify-between items-center border-b border-zinc-100 pb-3">
        <div>
          <h2 className="text-base font-semibold text-zinc-900">Ontology HVAC Assistant</h2>
          <p className="text-xs text-zinc-500 mt-0.5">
            Query standard compliance audits or inspect the active layout knowledge graph.
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex bg-zinc-100 p-0.5 rounded border border-zinc-250 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className={`px-3 py-1 rounded transition-colors font-medium ${
              activeTab === "chat" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Q&A Advisor
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("triples")}
            className={`px-3 py-1 rounded transition-colors font-medium ${
              activeTab === "triples" ? "bg-white text-zinc-900 shadow-sm" : "text-zinc-600 hover:text-zinc-900"
            }`}
          >
            Knowledge Graph
          </button>
        </div>
      </div>

      {activeTab === "chat" ? (
        // Q&A Chat Panel
        <div className="flex-1 flex flex-col overflow-hidden space-y-3">
          <div className="flex-1 bg-zinc-50 border border-zinc-200 rounded-md p-3 overflow-y-auto space-y-3 text-xs">
            {chatMessages.map((msg, i) => (
              <div key={i} className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`p-2.5 rounded-lg max-w-[85%] whitespace-pre-wrap leading-relaxed shadow-sm ${
                    msg.sender === "user"
                      ? "bg-zinc-900 text-white rounded-br-none"
                      : "bg-white border border-zinc-200 text-zinc-800 rounded-bl-none"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          {/* Quick Queries Buttons */}
          {layout && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => handleSendMessage("Show compliance audit")}
                className="text-[10px] font-semibold text-zinc-600 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1 rounded border border-zinc-200 transition-colors"
              >
                ⚠️ Audit SHACL Rules
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage("Show diffuser spacing")}
                className="text-[10px] font-semibold text-zinc-600 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1 rounded border border-zinc-200 transition-colors"
              >
                📐 Diffuser Coordinates
              </button>
              <button
                type="button"
                onClick={() => handleSendMessage("Explain ASHRAE standards")}
                className="text-[10px] font-semibold text-zinc-600 bg-zinc-100 hover:bg-zinc-200 px-2.5 py-1 rounded border border-zinc-200 transition-colors"
              >
                📚 Standards Reference
              </button>
            </div>
          )}

          {/* Chat Form Input */}
          <form onSubmit={handleFormSubmit} className="flex space-x-2">
            <input
              type="text"
              value={chatInput}
              disabled={!layout}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder={layout ? "Ask: 'is my layout compliant?', 'help'..." : "Please run layout optimization to chat."}
              className="flex-1 border border-zinc-250 rounded px-3 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-950 bg-white"
            />
            <button
              type="submit"
              disabled={!layout}
              className="bg-zinc-950 hover:bg-zinc-800 text-white px-4 py-1.5 rounded text-xs font-semibold shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Send
            </button>
          </form>
        </div>
      ) : (
        // Knowledge Graph Visualizer Tab
        <div className="flex-1 flex flex-col overflow-hidden relative min-h-[250px]">
          <div className="absolute top-1 left-1 text-[9px] uppercase font-bold tracking-wider text-zinc-400">
            Ontology Relationships Map
          </div>

          <svg viewBox="0 0 480 250" className="w-full h-full block bg-zinc-50 border border-zinc-200 rounded-md overflow-visible">
            <defs>
              <marker
                id="graph-arrow"
                viewBox="0 0 10 10"
                refX="17"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#a1a1aa" />
              </marker>
            </defs>

            {/* Draw Links */}
            {graphLinks.map((link, i) => {
              const fromNode = graphNodes.find(n => n.id === link.from);
              const toNode = graphNodes.find(n => n.id === link.to);
              if (!fromNode || !toNode) return null;

              return (
                <g key={i}>
                  <line
                    x1={fromNode.x}
                    y1={fromNode.y}
                    x2={toNode.x}
                    y2={toNode.y}
                    stroke="rgba(212, 212, 216, 0.85)"
                    strokeWidth="1.2"
                    strokeDasharray="2, 3"
                    markerEnd="url(#graph-arrow)"
                  />
                  <text
                    x={(fromNode.x + toNode.x) / 2}
                    y={(fromNode.y + toNode.y) / 2 - 3}
                    textAnchor="middle"
                    className="font-mono text-[7px] font-bold fill-zinc-400/90 pointer-events-none"
                  >
                    {link.label}
                  </text>
                </g>
              );
            })}

            {/* Draw Nodes */}
            {graphNodes.map((n) => (
              <g
                key={n.id}
                onMouseEnter={() => setHoveredNode({ id: n.id, label: n.label, details: n.details })}
                onMouseLeave={() => setHoveredNode(null)}
                className="cursor-pointer group"
              >
                {/* Node Ring outer circle */}
                <circle
                  cx={n.x}
                  cy={n.y}
                  r="13"
                  className={`stroke-[1.5] transition-transform duration-150 group-hover:scale-110 ${n.color}`}
                />
                
                {/* Center Icon */}
                <text
                  x={n.x}
                  y={n.y + 3}
                  textAnchor="middle"
                  className="text-[9px] select-none pointer-events-none"
                >
                  {n.icon}
                </text>

                {/* Hover node identifier label */}
                <text
                  x={n.x}
                  y={n.y + 20}
                  textAnchor="middle"
                  className="font-mono text-[7px] font-bold fill-zinc-700 bg-white pointer-events-none transition-opacity duration-150 opacity-40 group-hover:opacity-100"
                >
                  {n.id}
                </text>
              </g>
            ))}
          </svg>

          {/* Interactive Property Tooltip Box */}
          <div className="absolute bottom-2 right-2 bg-white/95 backdrop-blur-sm border border-zinc-200 p-2.5 rounded text-[10px] shadow-sm font-medium w-48 pointer-events-none">
            {hoveredNode ? (
              <div className="space-y-1">
                <div className="font-bold text-zinc-950 border-b border-zinc-150 pb-0.5">{hoveredNode.label}</div>
                {hoveredNode.details.map((d, idx) => (
                  <div key={idx} className="text-zinc-600 font-mono text-[9px]">{d}</div>
                ))}
              </div>
            ) : (
              <div className="text-zinc-400 italic text-center py-2">Hover over a node to inspect semantic properties.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
