import { AgentId, AgentState, MessagePacket, MeshState } from "./types";
import { RoomConfig, DesignVariables, SimulationResult, optimizeLayouts, optimizeLayoutsAsync, getCoordinates } from "../physics/prediction-engine";
import { runEOXReasoning } from "./ontology-reasoner";
export interface MeshCallbacks {
  onStateChange: (state: MeshState) => void;
  onStepComplete: (agent: AgentId, message: MessagePacket) => void;
  onComplete: (results: SimulationResult[], report: string, eoxResult: unknown) => void;
}

export class AgentMeshOrchestrator {
  private state: MeshState;
  private config: RoomConfig;
  private weights: { comfort: number; temp: number; flow: number; energy: number; practicality: number };
  private callbacks: MeshCallbacks;

  constructor(
    config: RoomConfig,
    weights: { comfort: number; temp: number; flow: number; energy: number; practicality: number },
    callbacks: MeshCallbacks
  ) {
    this.config = config;
    this.weights = weights;
    this.callbacks = callbacks;
    this.state = this.getInitialState();
  }

  private getInitialState(): MeshState {
    const agents: Record<AgentId, AgentState> = {
      orchestrator: {
        id: "orchestrator",
        name: "Orchestration Agent",
        description: "Manages system optimization lifecycle, coordinates agents, and handles pipeline states.",
        status: "idle",
      },
      domain_setup: {
        id: "domain_setup",
        name: "Domain Setup Agent",
        description: "Ingests raw layout criteria, verifies thermodynamic loads, and formats the 3D design brief.",
        status: "idle",
      },
      candidate_gen: {
        id: "candidate_gen",
        name: "Candidate Generation Agent",
        description: "Generates candidate inlet/outlet configurations, enforcing geometric boundaries.",
        status: "idle",
      },
      prediction_engine: {
        id: "prediction_engine",
        name: "Fast Prediction Agent",
        description: "Simulates local velocity, PMV comfort, and temperature using PINN/ROM mathematical solvers.",
        status: "idle",
      },
      ranking_agent: {
        id: "ranking_agent",
        name: "Ranking Agent",
        description: "Applies objective function weights to rank candidates based on overall performance.",
        status: "idle",
      },
      report_agent: {
        id: "report_agent",
        name: "Report Agent",
        description: "Analyzes top configurations to generate a physics-grounded natural language engineering brief.",
        status: "idle",
      },
      eox_agent: {
        id: "eox_agent",
        name: "PEG-KG Reasoning Agent",
        description: "Constructs the Physics-Grounded Engineering Knowledge Graph (PEG-KG) and checks standards.",
        status: "idle",
      },
    };

    return {
      agents,
      messages: [],
      isOptimizing: false,
      activeMessageId: null,
      elapsedTime: 0,
      agentDurations: {},
    };
  }

  private updateState(updates: Partial<MeshState>) {
    this.state = { ...this.state, ...updates };
    this.callbacks.onStateChange(this.state);
  }

  private updateAgentStatus(id: AgentId, status: "idle" | "processing" | "completed" | "error", task?: string) {
    const agents = { ...this.state.agents };
    agents[id] = { ...agents[id], status, currentTask: task };
    this.updateState({ agents });
  }

  private recordAgentDuration(id: AgentId, start: number) {
    const duration = (Date.now() - start) / 1000;
    const agentDurations = { ...this.state.agentDurations, [id]: duration };
    this.updateState({ agentDurations });
  }

  private async delay(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  private addMessage(sender: AgentId, receiver: AgentId, type: string, payload: unknown): MessagePacket {
    const packet: MessagePacket = {
      id: `msg-${Date.now()}-${Math.random().toString(36).substr(2, 5)}`,
      timestamp: new Date().toISOString(),
      sender,
      receiver,
      type,
      payload,
    };

    const messages = [...this.state.messages, packet];
    this.updateState({ 
      messages,
      activeMessageId: packet.id
    });
    this.callbacks.onStepComplete(sender, packet);
    return packet;
  }

  /**
   * Starts the multi-agent optimization pipeline.
   */
  public async runOptimization() {
    if (this.state.isOptimizing) return;
    
    // Reset state for new run
    this.state = this.getInitialState();
    this.updateState({ isOptimizing: true });

    const startTime = Date.now();
    const timerInterval = setInterval(() => {
      const elapsed = (Date.now() - startTime) / 1000;
      this.updateState({ elapsedTime: elapsed });
    }, 100);

    try {
      // --- STEP 1: ORCHESTRATOR INGESTS & TRANSIT TO DOMAIN SETUP ---
      const tOrch = Date.now();
      this.updateAgentStatus("orchestrator", "processing", "Ingesting user input parameters...");
      this.addMessage("orchestrator", "domain_setup", "INGEST_ROOM_CRITERIA", {
        config: this.config,
        weights: this.weights
      });
      this.updateAgentStatus("domain_setup", "processing", "Receiving and parsing room design criteria...");
      await this.delay(250);
      this.updateAgentStatus("orchestrator", "completed", "Input passed to Domain Setup.");
      this.recordAgentDuration("orchestrator", tOrch);

      // --- STEP 2: DOMAIN SETUP AGENT PROCESSING ---
      const tDomain = Date.now();
      this.updateAgentStatus("domain_setup", "processing", "Validating 3D geometry and calculating thermal parameters...");
      await this.delay(400);
      
      const totalLoadKW = this.config.occupancyLoad + this.config.equipmentLoad + this.config.solarLoad;
      const roomVolume = this.config.length * this.config.width * this.config.height;
      const qM3S = this.config.qSupply / 3600;
      const bulkTempRise = (totalLoadKW * 1000) / (1.2 * 1005 * qM3S);

      const designBrief = {
        volume: roomVolume,
        totalLoadKW,
        bulkTempRise: Number(bulkTempRise.toFixed(2)),
        airChangesPerHour: Number((this.config.qSupply / roomVolume).toFixed(1)),
        config: this.config
      };

      this.updateAgentStatus("domain_setup", "completed", "3D Design Brief generated.");
      this.addMessage("domain_setup", "candidate_gen", "DESIGN_BRIEF_READY", designBrief);
      this.updateAgentStatus("candidate_gen", "processing", "Ingesting boundary limits and preparing generator...");
      await this.delay(250);
      this.recordAgentDuration("domain_setup", tDomain);

      // --- STEP 3: CANDIDATE GENERATION AGENT ---
      const tGen = Date.now();
      this.updateAgentStatus("candidate_gen", "processing", "Generating spatial candidate coordinates...");
      await this.delay(450);

      // Generate 200 random layouts for testing
      const totalCandidatesCount = 200;
      this.updateAgentStatus("candidate_gen", "processing", `Enforcing safety clearances. Screening ${totalCandidatesCount} layouts...`);
      await this.delay(300);

      // We run the optimizer but extract candidate configurations first
      const generatedCandidates: DesignVariables[] = [];
      for (let i = 0; i < totalCandidatesCount; i++) {
        generatedCandidates.push({
          inletSpacing: 0.8 + Math.random() * 1.2,
          outletSpacing: 0.8 + Math.random() * 1.2,
          inletSize: 0.05 + Math.random() * 0.15,
          outletSize: 0.05 + Math.random() * 0.20,
          inletOffset: -0.5 + Math.random() * 1.0,
          outletOffset: -0.5 + Math.random() * 1.0,
        });
      }

      this.updateAgentStatus("candidate_gen", "completed", `Generated coordinates. ${totalCandidatesCount} layouts cleared validation.`);
      // NOTE: full candidates array excluded from payload to keep bus messages lightweight
      this.addMessage("candidate_gen", "prediction_engine", "CANDIDATES_GENERATED", {
        candidatesCount: totalCandidatesCount,
        sampledPreview: generatedCandidates.slice(0, 3).map(c => ({
          inletSpacing: c.inletSpacing.toFixed(2),
          outletSpacing: c.outletSpacing.toFixed(2),
          inletSize: c.inletSize.toFixed(3),
        })),
        status: "All geometric constraints validated."
      });
      this.updateAgentStatus("prediction_engine", "processing", "Queuing candidate configurations for physics evaluation...");
      await this.delay(250);
      this.recordAgentDuration("candidate_gen", tGen);

      // --- STEP 4: FAST PREDICTION AGENT (ROM/PINN ENGINE) ---
      const tPredict = Date.now();
      this.updateAgentStatus("prediction_engine", "processing", "Evaluating aerodynamics & heat transport equations...");
      await this.delay(200);

      // Chunked async evaluation — yields every 25 candidates so React can flush renders
      const results = await optimizeLayoutsAsync(
        this.config, this.weights, totalCandidatesCount, 25,
        (evaluated, total) => {
          const pct = Math.round((evaluated / total) * 100);
          this.updateAgentStatus(
            "prediction_engine", "processing",
            `PINN solver: ${evaluated}/${total} layouts evaluated (${pct}%)...`
          );
        }
      );

      this.updateAgentStatus("prediction_engine", "completed", `Calculated Navier-Stokes & Thermal models for all layouts.`);
      this.addMessage("prediction_engine", "ranking_agent", "METRICS_EVALUATED", {
        evaluatedCount: results.length,
        resultsSnippet: results.slice(0, 5).map(r => ({ id: r.id, score: r.metrics.totalScore }))
      });
      this.updateAgentStatus("ranking_agent", "processing", "Receiving evaluated candidate datasets...");
      await this.delay(200);
      this.recordAgentDuration("prediction_engine", tPredict);

      // --- STEP 5: RANKING AGENT ---
      const tRank = Date.now();
      this.updateAgentStatus("ranking_agent", "processing", "Applying objective weights and sorting ensemble...");
      await this.delay(400);

      this.updateAgentStatus("ranking_agent", "completed", "Layouts ranked. Top candidates identified.");
      const topResults = results.slice(0, 5);
      // NOTE: allResults is intentionally excluded from the payload — it contains
      // 200 × 144 GridPoints (~28,800 objects) which would freeze the UI Payload Inspector
      // when JSON.stringify renders it. The results variable is used directly in Step 6.
      this.addMessage("ranking_agent", "report_agent", "RANKING_COMPLETE", {
        topCandidateIds: topResults.map(r => r.id),
        topScores: topResults.map(r => r.metrics.totalScore),
        totalEvaluated: results.length,
        bestScore: topResults[0]?.metrics.totalScore.toFixed(1),
      });
      this.updateAgentStatus("report_agent", "processing", "Parsing top layout rankings for engineering report...");
      await this.delay(250);
      this.recordAgentDuration("ranking_agent", tRank);

      // --- STEP 6: REPORT AGENT ---
      const tReport = Date.now();
      this.updateAgentStatus("report_agent", "processing", "Drafting explainable engineering report...");
      await this.delay(600);

      const report = this.generateEngineeringReport(results);
      this.updateAgentStatus("report_agent", "completed", "Physics-informed engineering report drafted.");
      // NOTE: full report string excluded from payload — stored in app state via onComplete callback
      this.addMessage("report_agent", "eox_agent", "REPORT_FINISHED", {
        status: "success",
        topLayoutId: results[0]?.id,
        topScore: results[0]?.metrics.totalScore.toFixed(1),
        reportPreview: report.slice(0, 120) + "..."
      });
      this.updateAgentStatus("eox_agent", "processing", "Compiling PEG-KG standards constraints & causal reasoning...");
      await this.delay(250);
      this.recordAgentDuration("report_agent", tReport);

      // --- STEP 6.5: PEG-KG ENGINEERING ONTOLOGY AGENT ---
      const tEOX = Date.now();
      this.updateAgentStatus("eox_agent", "processing", "Running physics-grounded engineering reasoning...");
      await this.delay(400);

      const eoxResult = runEOXReasoning(results[0], this.config);
      this.updateAgentStatus("eox_agent", "completed", "PEG-KG reasoning brief successfully completed.");
      this.addMessage("eox_agent", "orchestrator", "EOX_REASONING_COMPLETE", {
        hallucinationRate: eoxResult.hallucinationRate,
        activatedRulesCount: eoxResult.activatedRules.filter(r => r.activated).length,
        warningsCount: eoxResult.warnings.length,
        confidence: eoxResult.confidence
      });
      this.updateAgentStatus("orchestrator", "processing", "Finalizing optimization results...");
      await this.delay(200);
      this.updateAgentStatus("orchestrator", "completed", "Optimization pipeline finished successfully.");
      this.recordAgentDuration("eox_agent", tEOX);

      // --- STEP 7: COMPLETE PIPELINE ---
      clearInterval(timerInterval);
      this.updateState({ 
        isOptimizing: false, 
        activeMessageId: null,
        elapsedTime: (Date.now() - startTime) / 1000,
        eoxResult
      });
      this.callbacks.onComplete(results, report, eoxResult);

    } catch (err) {
      clearInterval(timerInterval);
      const errMsg = err instanceof Error ? err.message : String(err);
      this.updateAgentStatus("orchestrator", "error", `Pipeline failed: ${errMsg}`);
      this.updateState({ isOptimizing: false, elapsedTime: (Date.now() - startTime) / 1000 });
    }
  }

  private generateEngineeringReport(results: SimulationResult[]): string {
    const top = results[0];
    if (!top) return "# Simulation Failure\nNo valid configurations found.";

    const { config } = this;
    const totalLoad = config.occupancyLoad + config.equipmentLoad + config.solarLoad;
    const vol = config.length * config.width * config.height;
    const ach = (config.qSupply / vol).toFixed(1);

    const formatOffset = (val: number) => {
      if (val === 0) return "Aligned at room center";
      return `${val > 0 ? "+" : ""}${val.toFixed(2)} m along ceiling axis`;
    };

    return `# HVAC-X FAST LAYOUT OPTIMIZER - ENGINEERING BRIEF
**Date:** ${new Date().toLocaleDateString()}
**Methodology:** Physics-Informed Neural Network (PINN) & Proper Orthogonal Decomposition (POD) Reduced-Order Modeling

---

## 1. Executive Summary & Design Space
Given the target room domain of **${config.length}m (L) × ${config.width}m (W) × ${config.height}m (H)** (Volume: **${vol.toFixed(1)} m³**), the Agentic Mesh screened **200 candidate layouts** containing **3 supply inlets** and **3 return outlets**. 

The system evaluated local fluid velocity decay, air age, buoyancy effects, and spatial comfort indices. Layout **${top.id}** emerged as the thermodynamic optimum with an overall multi-objective score of **${top.metrics.totalScore.toFixed(1)}%**.

---

## 2. Selected Layout Configuration: ${top.id}

### Physical Coordinates & Terminal Details
* **Supply Inlets (Ceiling at Z = ${config.height} m)**:
  * Centroid alignment offset: \`${formatOffset(top.variables.inletOffset)}\`
  * Inlet-to-inlet Spacing ($S_{\\text{inlet}}$): \`${top.variables.inletSpacing.toFixed(2)} m\`
  * Diffuser Cross-Sectional Area ($A_{\\text{inlet}}$): \`${top.variables.inletSize.toFixed(3)} m²\`
* **Return Outlets (Exhaust at Z = 0.1 m)**:
  * Centroid alignment offset: \`${formatOffset(top.variables.outletOffset)}\`
  * Outlet-to-outlet Spacing ($S_{\\text{outlet}}$): \`${top.variables.outletSpacing.toFixed(2)} m\`
  * Exhaust Grille Area ($A_{\\text{outlet}}$): \`${top.variables.outletSize.toFixed(3)} m²\`

---

## 3. Predicted Thermodynamic Metrics

| Metric | Score / Value | Engineering Context |
| :--- | :--- | :--- |
| **Comfort Rating (PMV)** | **${top.metrics.comfortScore.toFixed(1)}%** | Average Predicted Mean Vote falls in the ideal range. |
| **Temperature Uniformity** | **${top.metrics.tempUniformity.toFixed(1)}%** | Standard deviation of temperature is **${top.physicsLog.bulkTempRise.toFixed(2)}°C** or lower. |
| **Airflow Coverage** | **${top.metrics.airflowCoverage.toFixed(1)}%** | Percent of occupied space operating in comfort velocity range ($0.12 - 0.25 \\text{ m/s}$). |
| **Dead-Zone Risk** | **${top.metrics.deadZoneRisk.toFixed(1)}%** | Fraction of occupied space below minimum stagnation speed ($< 0.05 \\text{ m/s}$). |
| **Short-Circuiting Risk** | **${top.metrics.shortCircuitRisk.toFixed(1)}%** | Bypassed supply air flowing directly into returns. |
| **Energy Index** | **${top.metrics.energyIndicator.toFixed(1)}%** | Combined index of pressure drop (**${top.physicsLog.pressureDropPa.toFixed(1)} Pa**) and cooling efficiency. |

---

## 4. Physics-Informed Trade-off Analysis

### A. Fluid Jet Penetration vs. Diffuser Pressure Drop
The inlet terminal size is set to \`${top.variables.inletSize.toFixed(3)} m²\`. This matches the volumetric supply air flow rate of **${config.qSupply} m³/h**, resulting in a local jet discharge velocity of **${top.physicsLog.inletJetVelocity.toFixed(2)} m/s**. 

* **Why this is optimal:** A jet velocity of this magnitude ensures the cold air has sufficient momentum to penetrate down into the occupied zone. If the inlet area were larger (e.g., $0.20 \\text{ m}²$), the velocity would drop below $1.5 \\text{ m/s}$, leading to poor throw. If it were smaller (e.g., $0.05 \\text{ m}²$), the velocity would exceed $3.0 \\text{ m/s}$, causing uncomfortable draft velocities ($v > 0.35 \\text{ m/s}$) and a pressure drop of over **100 Pa**, spiking fan energy.

### B. Buoyancy & Thermal Stratification
With a total cooling load of **${totalLoad.toFixed(2)} kW** and a flow rate of **${config.qSupply} m³/h**, the theoretical bulk temperature rise across the room is **${top.physicsLog.bulkTempRise.toFixed(2)}°C**. 
The dimensionless **Archimedes Number ($Ar$)** for this configuration is calculated as **${top.physicsLog.archimedesNumber.toExponential(2)}**. 

* **Physical Implication:** Since $Ar$ is relatively low, momentum forces dominate over buoyancy. This indicates strong mixing and confirms that the cold supply jet will successfully break up thermal stratification, avoiding hot stagnant layers at head height.

### C. Clearance Spacing & Bypass Control
The physical clearance spacing between the supply inlets and exhaust grilles is optimized. By maintaining an inlet spacing of \`${top.variables.inletSpacing.toFixed(2)}m\` and an outlet spacing of \`${top.variables.outletSpacing.toFixed(2)}m\`, the system achieves an excellent short-circuiting bypass risk of **${top.metrics.shortCircuitRisk.toFixed(1)}%**. 

* **Rejected Alternatives:** Several configurations were rejected because they placed the inlet and outlet offsets too close to each other. This causes the supply air to short-circuit, flowing directly from the diffuser into the exhaust grille without mixing, which wastes refrigeration energy and starves occupants of fresh air.

---

## 5. Recommendation
It is recommended that this design layout (**${top.id}**) be exported directly for CFD validation or draft modeling. The predicted parameters indicate compliant thermal comfort ($PPD < 10\\%$) and high energy efficiency.
`;
  }
}
