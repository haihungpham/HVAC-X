import React, { useState, useEffect, useRef } from "react";
import { MeshState, MessagePacket, AgentId } from "../lib/agent-mesh/types";

interface AgentMeshViewProps {
  meshState: MeshState;
}

export default function AgentMeshView({ meshState }: AgentMeshViewProps) {
  const [selectedMsg, setSelectedMsg] = useState<MessagePacket | null>(null);
  const logEndRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll the message log when a new message arrives
  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    if (meshState.messages.length > 0) {
      setSelectedMsg(meshState.messages[meshState.messages.length - 1]);
    } else {
      setSelectedMsg(null);
    }
  }, [meshState.messages.length]);

  // Map agent ID to coordinates in the SVG flowchart (width=600, height=200)
  const agentPositions: Record<AgentId, { x: number; y: number; label: string }> = {
    orchestrator: { x: 50, y: 100, label: "Orchestrator" },
    domain_setup: { x: 190, y: 50, label: "Domain Setup" },
    candidate_gen: { x: 330, y: 50, label: "Candidate Gen" },
    prediction_engine: { x: 470, y: 100, label: "Fast Prediction" },
    ranking_agent: { x: 330, y: 150, label: "Ranking" },
    report_agent: { x: 190, y: 150, label: "Report Agent" },
  };

  const activeMsg = meshState.messages.find(m => m.id === meshState.activeMessageId);

  // Helper to determine status color
  const getAgentColor = (id: AgentId) => {
    const status = meshState.agents[id]?.status || "idle";
    switch (status) {
      case "processing":
        return "stroke-amber-500 fill-amber-50 bg-amber-50 border-amber-200 text-amber-800";
      case "completed":
        return "stroke-emerald-500 fill-emerald-50 bg-emerald-50 border-emerald-200 text-emerald-800";
      case "error":
        return "stroke-red-500 fill-red-50 bg-red-50 border-red-200 text-red-800";
      default:
        return "stroke-zinc-300 fill-zinc-50 bg-zinc-50 border-zinc-200 text-zinc-600";
    }
  };

  return (
    <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm space-y-5">
      <div>
        <h2 className="text-base font-semibold text-zinc-900">Asynchronous Agentic Mesh & Bus</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Monitor real-time communication packets and system logs transmitted between HVAC-X specialized agents.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* SVG Agent Network Map */}
        <div className="lg:col-span-7 bg-zinc-50 border border-zinc-200 rounded-md p-4 flex flex-col justify-center min-h-[250px] relative">
          <div className="absolute top-2 left-2 text-[10px] uppercase font-semibold tracking-wider text-zinc-400">
            Agent Communication Bus
          </div>

          {meshState.elapsedTime !== undefined && meshState.elapsedTime > 0 && (
            <div className="absolute top-2 right-2 text-[10px] font-mono font-bold bg-zinc-100 border border-zinc-200 text-zinc-700 px-2 py-0.5 rounded flex items-center shadow-sm">
              <span className={`w-1.5 h-1.5 rounded-full ${meshState.isOptimizing ? "bg-amber-500 animate-pulse" : "bg-zinc-400"} mr-1.5`} />
              <span>Timelapse: {meshState.elapsedTime.toFixed(1)}s</span>
            </div>
          )}

          <svg viewBox="0 0 540 220" className="w-full h-auto block overflow-visible">
            {/* Connection Lines (Arrows) */}
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#d4d4d8" />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="8"
                markerHeight="8"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
              </marker>
            </defs>

            {/* Mesh Links */}
            {/* Orchestrator -> Domain */}
            <path
              d="M 50 100 Q 120 75 190 50"
              fill="none"
              stroke={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "5, 5" : undefined}
              className={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Domain -> Candidate */}
            <path
              d="M 190 50 L 330 50"
              fill="none"
              stroke={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "5, 5" : undefined}
              className={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Candidate -> Prediction */}
            <path
              d="M 330 50 Q 400 75 470 100"
              fill="none"
              stroke={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "5, 5" : undefined}
              className={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Prediction -> Ranking */}
            <path
              d="M 470 100 Q 400 125 330 150"
              fill="none"
              stroke={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "5, 5" : undefined}
              className={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Ranking -> Report */}
            <path
              d="M 330 150 L 190 150"
              fill="none"
              stroke={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "5, 5" : undefined}
              className={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Report -> Orchestrator */}
            <path
              d="M 190 150 Q 120 125 50 100"
              fill="none"
              stroke={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "orchestrator" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "orchestrator" ? "2.5" : "1.5"}
              strokeDasharray={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "orchestrator" ? "5, 5" : undefined}
              className={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "orchestrator" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "orchestrator" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Render Agent Nodes */}
            {Object.entries(agentPositions).map(([id, pos]) => {
              const agentId = id as AgentId;
              const state = meshState.agents[agentId];
              const isProcessing = state?.status === "processing";
              const colorClass = getAgentColor(agentId);

              return (
                <g key={id}>
                  {/* Outer circle for pulse if active */}
                  {isProcessing && (
                    <circle
                      cx={pos.x}
                      cy={pos.y}
                      r="32"
                      className="fill-none stroke-amber-400 animate-ping opacity-60"
                      strokeWidth="1.5"
                    />
                  )}

                  {/* Main Node */}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="25"
                    className={`stroke-2 shadow-sm ${colorClass.split(" ")[0]} ${colorClass.split(" ")[1]}`}
                  />

                  {/* Tiny text/Label */}
                  <text
                    x={pos.x}
                    y={pos.y + 38}
                    textAnchor="middle"
                    className="font-sans text-[9px] font-semibold fill-zinc-600 uppercase tracking-wider"
                  >
                    {pos.label}
                  </text>

                  {/* Individual Agent Duration */}
                  {meshState.agentDurations?.[agentId] !== undefined && (
                    <text
                      x={pos.x}
                      y={pos.y + 49}
                      textAnchor="middle"
                      className="font-mono text-[8px] font-bold fill-zinc-400"
                    >
                      {meshState.agentDurations[agentId].toFixed(1)}s
                    </text>
                  )}

                  {/* Icon character placeholder */}
                  <text
                    x={pos.x}
                    y={pos.y + 4}
                    textAnchor="middle"
                    className={`font-mono text-xs font-bold ${colorClass.split(" ").slice(-1)[0]}`}
                  >
                    {agentId === "orchestrator" ? "⚙️" : 
                     agentId === "domain_setup" ? "📐" : 
                     agentId === "candidate_gen" ? "⚡" : 
                     agentId === "prediction_engine" ? "💨" : 
                     agentId === "ranking_agent" ? "📊" : "📝"}
                  </text>
                </g>
              );
            })}

            {/* Floating Message Badge on Bus */}
            {activeMsg && (
              <g className="animate-fade-in">
                <rect
                  x="200"
                  y="100"
                  width="140"
                  height="20"
                  rx="4"
                  className="fill-white stroke-amber-200 stroke-1 shadow-sm"
                />
                <text
                  x="270"
                  y="113"
                  textAnchor="middle"
                  className="fill-amber-700 font-mono text-[8px] font-bold"
                >
                  {activeMsg.type}
                </text>
              </g>
            )}
          </svg>

          {/* Current Task Description */}
          <div className="mt-3 p-2 bg-white border border-zinc-200 rounded text-xs">
            <div className="font-semibold text-zinc-700 text-[10px] uppercase tracking-wide">
              Active Task Trace:
            </div>
            <div className="text-zinc-600 mt-0.5 font-mono text-[11px] min-h-[16px]">
              {Object.values(meshState.agents).find(a => a.status === "processing")?.currentTask || 
               (meshState.isOptimizing ? "Synchronizing agents..." : "Idle. Waiting for trigger.")}
            </div>
          </div>
        </div>

        {/* Message Log & Payload Inspector */}
        <div className="lg:col-span-5 flex flex-col space-y-3 h-[250px] lg:h-auto">
          {/* Scrollable Packet Log */}
          <div className="flex-1 bg-zinc-900 rounded-md border border-zinc-950 p-3 overflow-y-auto font-mono text-[10px] text-zinc-300 min-h-[150px] space-y-2">
            <div className="text-[9px] text-zinc-500 border-b border-zinc-800 pb-1.5 uppercase font-bold tracking-wider">
              High-Speed Message Bus Packet Stream
            </div>
            
            {meshState.messages.length === 0 ? (
              <div className="text-zinc-600 italic py-4 text-center">No broadcasted messages yet.</div>
            ) : (
              meshState.messages.map((m) => (
                <div
                  key={m.id}
                  onClick={() => setSelectedMsg(m)}
                  className={`p-1.5 rounded cursor-pointer transition-colors ${
                    selectedMsg?.id === m.id
                      ? "bg-zinc-800 text-white"
                      : "hover:bg-zinc-800/40 text-zinc-400"
                  }`}
                >
                  <span className="text-zinc-500">[{m.timestamp.substr(14, 5)}]</span>{" "}
                  <span className="text-amber-400">{m.sender}</span>{" "}
                  <span className="text-zinc-500">→</span>{" "}
                  <span className="text-sky-400">{m.receiver}</span>:{" "}
                  <span className="text-emerald-400 font-semibold">{m.type}</span>
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>

          {/* JSON Payload Inspector */}
          <div className="h-32 bg-zinc-950 border border-zinc-900 rounded-md p-3 font-mono text-[10px] text-zinc-400 overflow-y-auto">
            <div className="text-[9px] text-zinc-500 border-b border-zinc-900 pb-1 uppercase font-bold tracking-wider mb-1.5 flex justify-between">
              <span>Payload Inspector</span>
              {selectedMsg && <span className="text-amber-500 font-bold">{selectedMsg.type}</span>}
            </div>
            {selectedMsg ? (
              <pre className="text-zinc-300 leading-tight">
                {JSON.stringify(selectedMsg.payload, null, 2)}
              </pre>
            ) : (
              <div className="text-zinc-600 italic py-2 text-center">Select a packet from the log stream to view.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
