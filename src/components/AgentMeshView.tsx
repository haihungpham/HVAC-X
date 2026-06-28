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
    const timer = setTimeout(() => {
      if (meshState.messages.length > 0) {
        setSelectedMsg(meshState.messages[meshState.messages.length - 1]);
      } else {
        setSelectedMsg(null);
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [meshState.messages.length]);

  // Map agent ID to coordinates in the vertical SVG flowchart (width=300, height=320)
  const agentPositions: Record<AgentId, { x: number; y: number; label: string }> = {
    orchestrator: { x: 110, y: 25, label: "Orchestrator" },
    domain_setup: { x: 110, y: 70, label: "Domain Setup" },
    candidate_gen: { x: 110, y: 115, label: "Candidate Gen" },
    prediction_engine: { x: 110, y: 160, label: "Fast Prediction" },
    ranking_agent: { x: 110, y: 205, label: "Ranking" },
    report_agent: { x: 110, y: 250, label: "Report Agent" },
    eox_agent: { x: 110, y: 295, label: "PEG-KG Reasoning" },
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
        return "stroke-zinc-300 fill-zinc-50 bg-zinc-50 border-zinc-200 text-zinc-650";
    }
  };

  return (
    <div className="bg-white space-y-4 w-full">
      <div>
        <h2 className="text-base font-bold text-slate-900">Agentic Mesh &amp; Message Bus</h2>
        <p className="text-sm text-slate-400 font-medium mt-0.5">
          Real-time communication packets between HVAC-X specialist agents.
        </p>
      </div>

      <div className="flex flex-col space-y-4">
        {/* SVG Agent Network Map (Vertical Layout - Full Width - 25% Further Reduced) */}
        <div className="bg-zinc-50 border border-zinc-200 rounded-md p-4 flex flex-col justify-center min-h-[340px] relative w-full">
          <div className="absolute top-2 left-2 text-xs uppercase font-bold tracking-wider text-slate-400">
            Agent Communication Bus
          </div>

          {meshState.elapsedTime !== undefined && meshState.elapsedTime > 0 && (
            <div className="absolute top-2 right-2 text-xs font-mono font-bold bg-slate-100 border border-slate-200 text-slate-700 px-2 py-1 rounded flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${meshState.isOptimizing ? "bg-amber-500 animate-pulse" : "bg-slate-400"}`} />
              <span>Elapsed: {meshState.elapsedTime.toFixed(1)}s</span>
            </div>
          )}

          <svg viewBox="0 0 300 320" className="w-full h-auto block overflow-visible mt-2 select-none">
            {/* Connection Lines (Arrows) */}
            <defs>
              <marker
                id="arrow"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="5"
                markerHeight="5"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#d4d4d8" />
              </marker>
              <marker
                id="arrow-active"
                viewBox="0 0 10 10"
                refX="22"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 0 L 10 5 L 0 10 z" fill="#f59e0b" />
              </marker>
            </defs>

            {/* Mesh Links (Vertical Downward Lines) */}
            {/* Orchestrator -> Domain */}
            <path
              d="M 110 25 L 110 70"
              fill="none"
              stroke={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "3, 3" : undefined}
              className={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "orchestrator" && activeMsg?.receiver === "domain_setup" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Domain -> Candidate */}
            <path
              d="M 110 70 L 110 115"
              fill="none"
              stroke={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "3, 3" : undefined}
              className={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "domain_setup" && activeMsg?.receiver === "candidate_gen" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Candidate -> Prediction */}
            <path
              d="M 110 115 L 110 160"
              fill="none"
              stroke={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "3, 3" : undefined}
              className={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "candidate_gen" && activeMsg?.receiver === "prediction_engine" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Prediction -> Ranking */}
            <path
              d="M 110 160 L 110 205"
              fill="none"
              stroke={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "3, 3" : undefined}
              className={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "prediction_engine" && activeMsg?.receiver === "ranking_agent" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Ranking -> Report */}
            <path
              d="M 110 205 L 110 250"
              fill="none"
              stroke={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "3, 3" : undefined}
              className={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "ranking_agent" && activeMsg?.receiver === "report_agent" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* Report -> EOX */}
            <path
              d="M 110 250 L 110 295"
              fill="none"
              stroke={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "eox_agent" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "eox_agent" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "eox_agent" ? "3, 3" : undefined}
              className={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "eox_agent" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "report_agent" && activeMsg?.receiver === "eox_agent" ? "url(#arrow-active)" : "url(#arrow)"}
            />

            {/* EOX -> Orchestrator (Curve Feedback Loop) */}
            <path
              d="M 110 295 C 15 295 15 25 110 25"
              fill="none"
              stroke={activeMsg?.sender === "eox_agent" && activeMsg?.receiver === "orchestrator" ? "#f59e0b" : "#e4e4e7"}
              strokeWidth={activeMsg?.sender === "eox_agent" && activeMsg?.receiver === "orchestrator" ? "2.2" : "1.0"}
              strokeDasharray={activeMsg?.sender === "eox_agent" && activeMsg?.receiver === "orchestrator" ? "3, 3" : undefined}
              className={activeMsg?.sender === "eox_agent" && activeMsg?.receiver === "orchestrator" ? "animate-[dash_0.5s_linear_infinite]" : ""}
              markerEnd={activeMsg?.sender === "eox_agent" && activeMsg?.receiver === "orchestrator" ? "url(#arrow-active)" : "url(#arrow)"}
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
                      r="20"
                      className="fill-none stroke-amber-400 animate-pulse opacity-60"
                      strokeWidth="2.0"
                    />
                  )}

                  {/* Main Node */}
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r="15"
                    className={`stroke-2.0 shadow-xs ${colorClass.split(" ")[0]} ${colorClass.split(" ")[1]}`}
                  />

                  {/* Right side Label (Calibri Font) */}
                  <text
                    x={pos.x + 22}
                    y={pos.y + 3}
                    textAnchor="start"
                    className="font-sans text-[10.5px] font-bold fill-zinc-800 uppercase tracking-wide"
                  >
                    {pos.label}
                  </text>

                  {/* Right side Duration (directly under label) */}
                  {meshState.agentDurations?.[agentId] !== undefined && (
                    <text
                      x={pos.x + 22}
                      y={pos.y + 12}
                      textAnchor="start"
                      className="font-mono text-[8px] font-bold fill-zinc-400"
                    >
                      {meshState.agentDurations[agentId].toFixed(1)}s
                    </text>
                  )}

                  {/* Icon character inside circle */}
                  <text
                    x={pos.x}
                    y={pos.y + 3.5}
                    textAnchor="middle"
                    className={`font-mono text-[10px] font-bold ${colorClass.split(" ").slice(-1)[0]}`}
                  >
                    {agentId === "orchestrator" ? "⚙️" : 
                     agentId === "domain_setup" ? "📐" : 
                     agentId === "candidate_gen" ? "⚡" : 
                     agentId === "prediction_engine" ? "💨" : 
                     agentId === "ranking_agent" ? "📊" : 
                     agentId === "report_agent" ? "📝" : "🧠"}
                  </text>
                </g>
              );
            })}

            {/* Floating Message Badge on Bus (curved loop vs straight vertical line) */}
            {activeMsg && (
              <g className="animate-fade-in">
                <rect
                  x={activeMsg.sender === "eox_agent" && activeMsg.receiver === "orchestrator" ? 8 : 65}
                  y={(() => {
                    const senderPos = agentPositions[activeMsg.sender];
                    const receiverPos = agentPositions[activeMsg.receiver];
                    if (senderPos && receiverPos) {
                      if (activeMsg.sender === "eox_agent" && activeMsg.receiver === "orchestrator") {
                        return 150; // middle of the loop feedback curve
                      }
                      return (senderPos.y + receiverPos.y) / 2 - 8;
                    }
                    return 110;
                  })()}
                  width="90"
                  height="16"
                  rx="3"
                  className="fill-white stroke-amber-200 stroke-1 shadow-xs"
                />
                <text
                  x={activeMsg.sender === "eox_agent" && activeMsg.receiver === "orchestrator" ? 53 : 110}
                  y={(() => {
                    const senderPos = agentPositions[activeMsg.sender];
                    const receiverPos = agentPositions[activeMsg.receiver];
                    if (senderPos && receiverPos) {
                      if (activeMsg.sender === "eox_agent" && activeMsg.receiver === "orchestrator") {
                        return 160;
                      }
                      return (senderPos.y + receiverPos.y) / 2 + 3;
                    }
                    return 118;
                  })()}
                  textAnchor="middle"
                  className="fill-amber-700 font-mono text-[7px] font-bold"
                >
                  {activeMsg.type}
                </text>
              </g>
            )}
          </svg>

          {/* Current Task Description */}
          <div className="mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg select-none w-full">
            <div className="font-bold text-slate-600 text-xs uppercase tracking-wide">
              Active Task:
            </div>
            <div className="text-slate-700 mt-1 font-mono text-xs min-h-[20px]">
              {Object.values(meshState.agents).find(a => a.status === "processing")?.currentTask ||
               (meshState.isOptimizing ? "Synchronizing agents…" : "Idle. Waiting for trigger.")}
            </div>
          </div>
        </div>

        {/* Message Log & Payload Inspector (Stacked below flowchart) */}
        <div className="flex flex-col space-y-3 w-full">
          {/* Scrollable Packet Log */}
          <div className="bg-slate-900 rounded-xl border border-slate-800 p-4 overflow-y-auto font-mono text-xs text-slate-300 h-[200px] space-y-2 w-full">
            <div className="text-xs text-slate-500 border-b border-slate-800 pb-2 uppercase font-bold tracking-wider">
              Message Bus Packet Stream
            </div>
            {meshState.messages.length === 0 ? (
              <div className="text-slate-600 italic py-4 text-center text-sm">No broadcasted messages yet.</div>
            ) : (
              meshState.messages.map((m) => (
                <div
                  key={m.id}
                  onClick={() => setSelectedMsg(m)}
                  className={`p-2 rounded cursor-pointer transition-colors ${
                    selectedMsg?.id === m.id
                      ? "bg-slate-700 text-white font-bold"
                      : "hover:bg-slate-800 text-slate-400"
                  }`}
                >
                  <span className="text-slate-500">[{m.timestamp.substr(14, 5)}]</span>{" "}
                  <span className="text-amber-400">{m.sender}</span>{" "}
                  <span className="text-slate-500">→</span>{" "}
                  <span className="text-sky-400">{m.receiver}</span>:{" "}
                  <span className="text-emerald-400">{m.type}</span>
                </div>
              ))
            )}
            <div ref={logEndRef} />
          </div>

          {/* JSON Payload Inspector */}
          <div className="h-36 bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono text-xs text-slate-400 overflow-y-auto w-full">
            <div className="text-xs text-slate-500 border-b border-slate-800 pb-1.5 uppercase font-bold tracking-wider mb-2 flex justify-between">
              <span>Payload Inspector</span>
              {selectedMsg && <span className="text-amber-400 font-bold">{selectedMsg.type}</span>}
            </div>
            {selectedMsg ? (
              <pre className="text-slate-300 leading-relaxed">
                {JSON.stringify(selectedMsg.payload, null, 2)}
              </pre>
            ) : (
              <div className="text-slate-600 italic py-3 text-center text-xs">Select a packet from the stream to inspect.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
