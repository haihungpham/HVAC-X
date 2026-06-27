"use client";

import React, { useState, useEffect } from "react";
import { RoomConfig, SimulationResult, optimizeLayouts, getCoordinates } from "../lib/physics/prediction-engine";
import { MeshState } from "../lib/agent-mesh/types";
import { AgentMeshOrchestrator } from "../lib/agent-mesh/orchestrator";

// Components
import InputPanel from "../components/InputPanel";
import RankingTable from "../components/RankingTable";
import Visualizer from "../components/Visualizer";
import AgentMeshView from "../components/AgentMeshView";
import ReportPanel from "../components/ReportPanel";
import OntologyAssistant from "../components/OntologyAssistant";

const DEFAULT_CONFIG: RoomConfig = {
  length: 10.0,
  width: 8.0,
  height: 3.0,
  occupancyLoad: 1.5,
  equipmentLoad: 2.0,
  solarLoad: 1.0,
  qSupply: 1200.0,
  tSupply: 18.0,
  minClearance: 1.0,
};

const DEFAULT_WEIGHTS = {
  comfort: 30,
  temp: 25,
  flow: 20,
  energy: 15,
  practicality: 10,
};

export default function Dashboard() {
  const [config, setConfig] = useState<RoomConfig>(DEFAULT_CONFIG);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  
  // Results & Selection
  const [results, setResults] = useState<SimulationResult[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);
  
  // Preview mode toggle states
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  const [isPreviewing, setIsPreviewing] = useState(false);
  
  // Guided step workflow tracker (1: Setup/ASHRAE, 2: Optimization/Mesh, 3: Audit/Review)
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);

  // Mesh simulation state
  const [isOptimizing, setIsOptimizing] = useState(false);
  const [meshState, setMeshState] = useState<MeshState>({
    agents: {
      orchestrator: { id: "orchestrator", name: "Orchestration Agent", description: "Manages system optimization lifecycle.", status: "idle" },
      domain_setup: { id: "domain_setup", name: "Domain Setup Agent", description: "Ingests raw layout criteria.", status: "idle" },
      candidate_gen: { id: "candidate_gen", name: "Candidate Generation Agent", description: "Generates candidate layouts.", status: "idle" },
      prediction_engine: { id: "prediction_engine", name: "Fast Prediction Agent", description: "Simulates fluid/thermal metrics.", status: "idle" },
      ranking_agent: { id: "ranking_agent", name: "Ranking Agent", description: "Applies weights to rank layouts.", status: "idle" },
      report_agent: { id: "report_agent", name: "Report Agent", description: "Generates thermodynamic reports.", status: "idle" },
    },
    messages: [],
    isOptimizing: false,
    activeMessageId: null,
  });

  // Run initial baseline on load
  useEffect(() => {
    // Generate initial baseline dataset for instant visualization
    const baselineResults = optimizeLayouts(DEFAULT_CONFIG, DEFAULT_WEIGHTS, 100);
    setResults(baselineResults);
    if (baselineResults.length > 0) {
      setSelectedId(baselineResults[0].id);
    }
  }, []);

  const handleOptimize = async () => {
    setIsOptimizing(true);
    setIsPreviewMode(false); // turn off preview bounds
    setCurrentStep(2); // Auto switch to Step 2: Mesh Simulation
    
    // Create new orchestrator instance
    const orchestrator = new AgentMeshOrchestrator(config, weights, {
      onStateChange: (state) => {
        setMeshState(state);
      },
      onStepComplete: () => {
        // Option to trigger minor sound/visual tick if desired
      },
      onComplete: (simResults, finalReport) => {
        setResults(simResults);
        setReport(finalReport);
        setIsOptimizing(false);
        if (simResults.length > 0) {
          setSelectedId(simResults[0].id);
        }
        setCurrentStep(3); // Auto switch to Step 3: Layout Audit
      },
    });

    await orchestrator.runOptimization();
  };

  const handlePreview = async () => {
    setIsPreviewing(true);
    setIsPreviewMode(true);
    setCurrentStep(1); // Ensure we are on Step 1

    // Reset meshState for preview sequence
    setMeshState({
      agents: {
        orchestrator: { id: "orchestrator", name: "Orchestration Agent", description: "Manages system optimization lifecycle.", status: "processing", currentTask: "Ingesting parameters for space check..." },
        domain_setup: { id: "domain_setup", name: "Domain Setup Agent", description: "Ingests raw layout criteria.", status: "idle" },
        candidate_gen: { id: "candidate_gen", name: "Candidate Generation Agent", description: "Generates candidate layouts.", status: "idle" },
        prediction_engine: { id: "prediction_engine", name: "Fast Prediction Agent", description: "Simulates fluid/thermal metrics.", status: "idle" },
        ranking_agent: { id: "ranking_agent", name: "Ranking Agent", description: "Applies weights to rank layouts.", status: "idle" },
        report_agent: { id: "report_agent", name: "Report Agent", description: "Generates thermodynamic reports.", status: "idle" },
      },
      messages: [],
      isOptimizing: true,
      activeMessageId: null,
    });

    const p1 = {
      id: "msg-preview-1",
      timestamp: new Date().toISOString(),
      sender: "orchestrator" as const,
      receiver: "domain_setup" as const,
      type: "PREVIEW_SPACE_INGEST",
      payload: { config }
    };

    setMeshState(prev => ({
      ...prev,
      messages: [p1],
      activeMessageId: p1.id
    }));

    await new Promise(r => setTimeout(r, 800));

    setMeshState(prev => {
      const agents = { ...prev.agents };
      agents.orchestrator.status = "completed";
      agents.domain_setup.status = "processing";
      agents.domain_setup.currentTask = "Validating 3D boundaries and ventilation minimums...";
      return { ...prev, agents };
    });

    await new Promise(r => setTimeout(r, 950));

    const defaultVars = {
      inletSpacing: 1.2,
      outletSpacing: 1.2,
      inletSize: 0.12,
      outletSize: 0.15,
      inletOffset: 0.0,
      outletOffset: 0.0
    };
    
    const coords = getCoordinates(defaultVars, config);

    const previewLayout: any = {
      id: "preview",
      variables: defaultVars,
      coordinates: coords,
      isValid: true,
      metrics: {
        tempUniformity: 0,
        airflowCoverage: 0,
        deadZoneRisk: 0,
        shortCircuitRisk: 0,
        comfortScore: 0,
        energyIndicator: 0,
        practicalityScore: 100,
        totalScore: 0
      },
      grid: [],
      physicsLog: {
        roomVolume: config.length * config.width * config.height,
        airChangesPerHour: config.qSupply / (config.length * config.width * config.height),
        totalLoadKW: config.occupancyLoad + config.equipmentLoad + config.solarLoad,
        bulkTempRise: 0,
        archimedesNumber: 0,
        inletJetVelocity: 0,
        pressureDropPa: 0,
        tSupply: config.tSupply
      }
    };

    setResults([previewLayout]);
    setSelectedId("preview");

    const p2 = {
      id: "msg-preview-2",
      timestamp: new Date().toISOString(),
      sender: "domain_setup" as const,
      receiver: "candidate_gen" as const,
      type: "DESIGN_BRIEF_BOUNDS",
      payload: {
        volume: config.length * config.width * config.height,
        allowedInletRangeX: [config.length/2 - 2.5, config.length/2 + 2.5],
        allowedOutletRangeX: [config.length/2 - 2.5, config.length/2 + 2.5]
      }
    };

    setMeshState(prev => {
      const agents = { ...prev.agents };
      agents.domain_setup.status = "completed";
      agents.candidate_gen.status = "processing";
      agents.candidate_gen.currentTask = "Generating allowed layout boundaries...";
      return {
        ...prev,
        messages: [...prev.messages, p2],
        activeMessageId: p2.id,
        agents
      };
    });

    await new Promise(r => setTimeout(r, 950));

    setMeshState(prev => {
      const agents = { ...prev.agents };
      agents.candidate_gen.status = "completed";
      agents.candidate_gen.currentTask = "Search space envelopes plotted on 3D visualizer.";
      return {
        ...prev,
        isOptimizing: false,
        activeMessageId: null,
        agents
      };
    });

    setIsPreviewing(false);
  };

  const selectedLayout = results.find((r) => r.id === selectedId) || null;

  // Calculable metadata for Header cards
  const totalLoad = config.occupancyLoad + config.equipmentLoad + config.solarLoad;
  const roomVolume = config.length * config.width * config.height;
  const ach = (config.qSupply / roomVolume).toFixed(1);
  const density = 1.2;
  const cp = 1005;
  const qM3S = config.qSupply / 3600;
  const bulkTempRise = totalLoad > 0 ? (totalLoad * 1000) / (density * cp * qM3S) : 0;

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col text-zinc-950 font-sans antialiased">
      {/* Header Portal Nav */}
      <header className="border-b border-zinc-200 bg-white sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            {/* Logo */}
            <div className="bg-zinc-950 text-white w-7 h-7 rounded flex items-center justify-center font-bold text-sm tracking-wider">
              HX
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h1 className="text-sm font-semibold tracking-tight text-zinc-900">HVAC-X Fast Layout Optimizer</h1>
                <span className="text-[9px] font-bold bg-zinc-100 border border-zinc-200 text-zinc-600 px-1 py-0.5 rounded uppercase tracking-wide">
                  MVP v1.1.0
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 font-medium">
                i-E3S Lab • Integrated Engineering for Energy & Environmental Systems
              </p>
            </div>
          </div>
          
          <div className="flex items-center space-x-4">
            <span className="flex items-center text-[10px] font-medium text-zinc-500">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1.5 animate-pulse" />
              Ready for Engineering Review
            </span>
          </div>
        </div>
      </header>

      {/* Workflow Stepper Bar */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
        <div className="bg-white border border-zinc-200 rounded-lg p-3 shadow-sm flex flex-col sm:flex-row justify-between items-center text-xs gap-3">
          <div className="flex items-center space-x-1">
            <span className="font-semibold text-zinc-500 uppercase tracking-wider">Workflow Step:</span>
          </div>
          
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-zinc-400">
            <button
              onClick={() => setCurrentStep(1)}
              className={`flex items-center space-x-2 pb-0.5 border-b-2 font-medium transition-colors ${
                currentStep === 1 ? "border-zinc-950 text-zinc-950" : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-zinc-150 flex items-center justify-center font-bold text-[9px]">1</span>
              <span>Design Setup & ASHRAE</span>
            </button>

            <span>➔</span>

            <button
              onClick={() => setCurrentStep(2)}
              className={`flex items-center space-x-2 pb-0.5 border-b-2 font-medium transition-colors ${
                currentStep === 2 ? "border-zinc-950 text-zinc-950" : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-zinc-150 flex items-center justify-center font-bold text-[9px]">2</span>
              <span>Mesh Solver Trace</span>
            </button>

            <span>➔</span>

            <button
              onClick={() => setCurrentStep(3)}
              className={`flex items-center space-x-2 pb-0.5 border-b-2 font-medium transition-colors ${
                currentStep === 3 ? "border-zinc-950 text-zinc-950" : "border-transparent text-zinc-400 hover:text-zinc-600"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-zinc-150 flex items-center justify-center font-bold text-[9px]">3</span>
              <span>Audit & Inspection</span>
            </button>
          </div>

          <div className="text-[10px] text-zinc-400 font-semibold font-mono bg-zinc-100 border border-zinc-250 px-2 py-0.5 rounded">
            Stage {currentStep} / 3
          </div>
        </div>
      </div>

      {/* Main Body Layout */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        
        {/* Row of physical summary indicators */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-zinc-200 rounded-lg p-3.5 shadow-sm">
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">Room Volume</span>
            <div className="text-xl font-bold text-zinc-900 mt-1">{roomVolume.toFixed(1)} m³</div>
            <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
              Dimensions: {config.length}x{config.width}x{config.height} m
            </p>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-3.5 shadow-sm">
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">Total Cooling Load</span>
            <div className="text-xl font-bold text-zinc-900 mt-1">{totalLoad.toFixed(2)} kW</div>
            <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
              Equipment: {config.equipmentLoad} kW | Solar: {config.solarLoad} kW
            </p>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-3.5 shadow-sm">
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">Air Change Rate</span>
            <div className="text-xl font-bold text-zinc-900 mt-1">{ach} ACH</div>
            <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
              Flow Rate: {config.qSupply.toFixed(0)} m³/h
            </p>
          </div>

          <div className="bg-white border border-zinc-200 rounded-lg p-3.5 shadow-sm">
            <span className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wide">Bulk Thermal Lift (ΔT)</span>
            <div className="text-xl font-bold text-zinc-900 mt-1">+{bulkTempRise.toFixed(2)} °C</div>
            <p className="text-[10px] text-zinc-400 mt-0.5 font-medium">
              Theoretical exhaust temperature lift
            </p>
          </div>
        </div>

        {/* Guided Step Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          
          {currentStep === 1 && (
            <>
              {/* STEP 1: Design Setup & ASHRAE Limits check */}
              <div className="lg:col-span-5">
                <InputPanel
                  config={config}
                  onChangeConfig={setConfig}
                  onOptimize={handleOptimize}
                  isOptimizing={isOptimizing}
                  onPreview={handlePreview}
                  isPreviewing={isPreviewing}
                />
              </div>
              <div className="lg:col-span-7">
                <Visualizer
                  layout={selectedLayout}
                  roomLength={config.length}
                  roomWidth={config.width}
                  roomHeight={config.height}
                  isPreviewMode={true} // Force solution space bounds review
                />
              </div>
            </>
          )}

          {currentStep === 2 && (
            <>
              {/* STEP 2: Agent Mesh Solver & Bus Trace */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white border border-zinc-200 rounded-lg p-5 shadow-sm text-center">
                  <h3 className="font-bold text-zinc-900 text-sm">Agentic Mesh Solver Active</h3>
                  <p className="text-xs text-zinc-500 mt-1">
                    Watch the live workflow execution timer and agent durations below.
                  </p>
                </div>
                <AgentMeshView meshState={meshState} />
              </div>
              <div className="lg:col-span-7">
                <Visualizer
                  layout={selectedLayout}
                  roomLength={config.length}
                  roomWidth={config.width}
                  roomHeight={config.height}
                  isPreviewMode={isPreviewMode}
                />
              </div>
            </>
          )}

          {currentStep === 3 && (
            <>
              {/* STEP 3: Multi-Layout Inspection & Audits */}
              <div className="lg:col-span-5 space-y-6">
                <RankingTable
                  results={results}
                  selectedId={selectedId}
                  onSelectLayout={setSelectedId}
                  weights={weights}
                  onChangeWeights={setWeights}
                />
                
                <OntologyAssistant
                  layout={selectedLayout}
                  config={config}
                />
              </div>
              
              <div className="lg:col-span-7 space-y-6">
                <Visualizer
                  layout={selectedLayout}
                  roomLength={config.length}
                  roomWidth={config.width}
                  roomHeight={config.height}
                  isPreviewMode={false} // Renders continuous temperature/velocity contours
                />
                
                <ReportPanel report={report} />
              </div>
            </>
          )}

        </div>
      </main>

      {/* Footer copyright and institution branding */}
      <footer className="border-t border-zinc-200 bg-white mt-auto py-4 text-center text-[10px] text-zinc-400 font-medium">
        HVAC-X Fast Layout Optimizer • v1.1.0 MVP Draft Release • Q3 2026 i-E3S Lab. All rights reserved.
      </footer>
    </div>
  );
}
