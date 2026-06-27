import { RoomConfig, SimulationResult } from "../physics/prediction-engine";

export interface RDFTriple {
  s: string; // Subject
  p: string; // Predicate
  o: string; // Object
}

export interface SHACLViolation {
  target: string;
  property: string;
  value: string;
  constraint: string;
  message: string;
  standard: string;
}

/**
 * Translates current layout design and physical properties into an RDF Knowledge Graph.
 */
export function generateKnowledgeGraph(layout: SimulationResult, config: RoomConfig): RDFTriple[] {
  const triples: RDFTriple[] = [];

  // Helper to add triples
  const add = (s: string, p: string, o: string) => {
    triples.push({ s, p, o });
  };

  // Namespaces prefixes (represented in friendly format)
  // room: -> Active Room properties
  // layout: -> Active Layout variables
  // ashrae: -> Governing Standard rules
  // rdf: -> Standard RDF classes

  // 1. Room Definition
  add("room:Room1", "rdf:type", "room:ThermalZone");
  add("room:Room1", "room:hasLength", `${config.length} m`);
  add("room:Room1", "room:hasWidth", `${config.width} m`);
  add("room:Room1", "room:hasHeight", `${config.height} m`);
  add("room:Room1", "room:occupancyLoad", `${config.occupancyLoad} kW`);
  add("room:Room1", "room:equipmentLoad", `${config.equipmentLoad} kW`);
  add("room:Room1", "room:solarLoad", `${config.solarLoad} kW`);
  add("room:Room1", "room:ventilationSupplyRate", `${config.qSupply} m³/h`);
  add("room:Room1", "room:hasVolume", `${(config.length * config.width * config.height).toFixed(1)} m³`);

  // 2. Active Layout Definition
  const layoutId = `layout:${layout.id}`;
  add(layoutId, "rdf:type", "layout:DesignCandidate");
  add(layoutId, "layout:hasOverallScore", `${layout.metrics.totalScore.toFixed(1)}%`);
  add(layoutId, "layout:comfortScore", `${layout.metrics.comfortScore.toFixed(1)}%`);
  add(layoutId, "layout:tempUniformity", `${layout.metrics.tempUniformity.toFixed(1)}%`);
  add(layoutId, "layout:airflowCoverage", `${layout.metrics.airflowCoverage.toFixed(1)}%`);
  add(layoutId, "layout:shortCircuitRisk", `${layout.metrics.shortCircuitRisk.toFixed(1)}%`);
  add(layoutId, "layout:energyIndicator", `${layout.metrics.energyIndicator.toFixed(1)}%`);
  add(layoutId, "layout:clearanceSafety", `${layout.metrics.practicalityScore.toFixed(1)}%`);

  // 3. Inlets (Supply terminals)
  layout.coordinates.inlets.forEach((inlet, idx) => {
    const inletId = `layout:Inlet_${idx + 1}`;
    add(layoutId, "layout:hasTerminal", inletId);
    add(inletId, "rdf:type", "ashrae:CeilingSupplyDiffuser");
    add(inletId, "layout:coordX", `${inlet.x.toFixed(2)} m`);
    add(inletId, "layout:coordY", `${inlet.y.toFixed(2)} m`);
    add(inletId, "layout:coordZ", `${inlet.z.toFixed(2)} m`);
    add(inletId, "layout:areaSize", `${inlet.size.toFixed(3)} m²`);
  });

  // 4. Outlets (Return grilles)
  layout.coordinates.outlets.forEach((outlet, idx) => {
    const outletId = `layout:Outlet_${idx + 1}`;
    add(layoutId, "layout:hasTerminal", outletId);
    add(outletId, "rdf:type", "ashrae:FloorReturnGrille");
    add(outletId, "layout:coordX", `${outlet.x.toFixed(2)} m`);
    add(outletId, "layout:coordY", `${outlet.y.toFixed(2)} m`);
    add(outletId, "layout:coordZ", `${outlet.z.toFixed(2)} m`);
    add(outletId, "layout:areaSize", `${outlet.size.toFixed(3)} m²`);
  });

  // 5. Standards definitions
  add("ashrae:Standard_55", "rdf:type", "ashrae:ThermalComfortStandard");
  add("ashrae:Standard_55", "ashrae:maxOccupantVelocity", "0.25 m/s");
  add("ashrae:Standard_55", "ashrae:minOccupantVelocity", "0.12 m/s");
  add("ashrae:Standard_62_1", "rdf:type", "ashrae:VentilationStandard");
  add("ashrae:Standard_62_1", "ashrae:freshAirPerOccupant", "9.0 m³/h");
  add("ashrae:Standard_62_1", "ashrae:freshAirPerArea", "1.08 m³/h/m²");

  return triples;
}

/**
 * Validates layout RDF Knowledge Graph against SHACL semantic constraints.
 */
export function validateSHACL(layout: SimulationResult, config: RoomConfig): SHACLViolation[] {
  const violations: SHACLViolation[] = [];

  // Rule 1: Spacing safety clearance between inlets & outlets
  const minClearance = config.minClearance;
  layout.coordinates.inlets.forEach((inlet, idxI) => {
    layout.coordinates.outlets.forEach((outlet, idxO) => {
      const dx = inlet.x - outlet.x;
      const dy = inlet.y - outlet.y;
      const dz = inlet.z - outlet.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
      
      if (dist < minClearance) {
        violations.push({
          target: `layout:Inlet_${idxI + 1}`,
          property: "layout:distanceToExhaust",
          value: `${dist.toFixed(2)} m`,
          constraint: `sh:minInclusive ${minClearance} m`,
          message: `Inlet_${idxI + 1} and Outlet_${idxO + 1} are too close, risking short-circuiting bypass.`,
          standard: "ASHRAE Standard 55 & Clearance Guide"
        });
      }
    });
  });

  // Rule 2: Minimum ventilation rate check (Standard 62.1)
  const reqFlow = config.occupancyLoad * 10 * 9.0 + (config.length * config.width) * 1.08;
  if (config.qSupply < reqFlow) {
    violations.push({
      target: "room:Room1",
      property: "room:ventilationSupplyRate",
      value: `${config.qSupply} m³/h`,
      constraint: `sh:minInclusive ${reqFlow.toFixed(0)} m³/h`,
      message: `Total supply airflow rate falls short of ASHRAE 62.1 occupancy minimums.`,
      standard: "ASHRAE Standard 62.1"
    });
  }

  // Rule 3: Jet face velocity throwing threshold (Standard 55)
  const inletArea = layout.variables.inletSize;
  const qM3S = (config.qSupply / 3600) / 3; // flow rate per inlet
  const faceVel = qM3S / inletArea;
  if (faceVel > 3.0) {
    violations.push({
      target: "layout:DesignCandidate",
      property: "layout:inletFaceVelocity",
      value: `${faceVel.toFixed(2)} m/s`,
      constraint: "sh:maxInclusive 3.0 m/s",
      message: "Supply inlet face velocity exceeds 3.0 m/s, presenting local draft risks to occupants.",
      standard: "ASHRAE Standard 55"
    });
  } else if (faceVel < 1.0) {
    violations.push({
      target: "layout:DesignCandidate",
      property: "layout:inletFaceVelocity",
      value: `${faceVel.toFixed(2)} m/s`,
      constraint: "sh:minInclusive 1.0 m/s",
      message: "Supply inlet face velocity falls below 1.0 m/s, indicating throws may stagnate in ceiling.",
      standard: "ASHRAE Standard 55"
    });
  }

  return violations;
}

/**
 * Handles QA queries about the HVAC layout using the semantic knowledge graph.
 */
export function queryOntologyChat(
  question: string,
  triples: RDFTriple[],
  violations: SHACLViolation[],
  layout: SimulationResult,
  config: RoomConfig
): string {
  const q = question.toLowerCase();

  // 1. Check for violations / compliance
  if (q.includes("violat") || q.includes("compli") || q.includes("shacl") || q.includes("issue") || q.includes("rule")) {
    if (violations.length === 0) {
      return `🎉 **Compliance Audit Succeeded!** \nAll SHACL semantic constraints pass. The layout complies fully with ASHRAE Standard 55 (thermal comfort clearance) and ASHRAE Standard 62.1 (fresh air ventilation minimums).`;
    }
    
    let resp = `⚠️ **Compliance Audit: Found ${violations.length} SHACL Rule Violations**\n\n`;
    violations.forEach((v, i) => {
      resp += `${i + 1}. **Target:** \`${v.target}\`\n`;
      resp += `   * **Property:** \`${v.property}\` (Current Value: \`${v.value}\`)\n`;
      resp += `   * **Constraint Limit:** \`${v.constraint}\`\n`;
      resp += `   * **Notice:** ${v.message}\n`;
      resp += `   * **Governing Rule:** \`${v.standard}\`\n\n`;
    });
    resp += `💡 *Suggestion: Adjust terminal offsets/spacings to resolve physical intersections or increase flow rate parameters to meet Standard 62.1.*`;
    return resp;
  }

  // 2. Diffuser / Inlets information
  if (q.includes("inlet") || q.includes("diffuser") || q.includes("supply")) {
    const inlets = triples.filter(t => t.o === "ashrae:CeilingSupplyDiffuser");
    let resp = `📐 **Supply Diffuser Semantics (Ceiling at Z = ${config.height}m):**\n`;
    resp += `There are ${inlets.length} inlets defined in the Active layout: \n`;
    layout.coordinates.inlets.forEach((inlet, i) => {
      resp += `* **Inlet_${i + 1}**: Coords = \`[${inlet.x.toFixed(2)}m, ${inlet.y.toFixed(2)}m]\`, size = \`${inlet.size.toFixed(3)}m²\`\n`;
    });
    const faceVel = ((config.qSupply / 3600) / 3) / layout.variables.inletSize;
    resp += `\n*Calculated Face Discharge Velocity:* **${faceVel.toFixed(2)} m/s** (Governed by \`ashrae:Standard_55\`).`;
    return resp;
  }

  // 3. Exhaust / Outlets information
  if (q.includes("outlet") || q.includes("exhaust") || q.includes("return") || q.includes("grille")) {
    const outlets = triples.filter(t => t.o === "ashrae:FloorReturnGrille");
    let resp = `📐 **Return Exhaust Semantics (Floor at Z = 0.1m):**\n`;
    resp += `There are ${outlets.length} return outlets in the Active layout: \n`;
    layout.coordinates.outlets.forEach((outlet, i) => {
      resp += `* **Outlet_${i + 1}**: Coords = \`[${outlet.x.toFixed(2)}m, ${outlet.y.toFixed(2)}m]\`, size = \`${outlet.size.toFixed(3)}m²\`\n`;
    });
    return resp;
  }

  // 4. ASHRAE standards reference
  if (q.includes("ashrae") || q.includes("standard") || q.includes("regulation")) {
    return `📚 **ASHRAE Semantic Rule Definitions:**\n* **ASHRAE Standard 62.1 (Ventilation)**: Requires fresh outdoor air rates based on room occupancy load and area floor size:\n  * Formula: $Q_{\\text{fresh}} = 9.0 \\text{ m}^3/\\text{h} \\cdot P_{\\text{occupants}} + 1.08 \\text{ m}^3/\\text{h}/\\text{m}^2 \\cdot A_{\\text{floor}}$\n  * Total Requirement: **${(config.occupancyLoad * 10 * 9.0 + (config.length * config.width) * 1.08).toFixed(0)} m³/h**\n* **ASHRAE Standard 55 (Thermal Comfort)**: Dictates draft velocity bounds for human zones ($0.12 - 0.25$ m/s) and terminal discharge limits ($1.0 - 3.0$ m/s).`;
  }

  // 5. Help / Graph intro
  if (q.includes("help") || q.includes("triple") || q.includes("ontology") || q.includes("graph")) {
    return `🤖 **HVAC-X Semantic Ontology Assistant**\nI query a localized RDF-style Knowledge Graph representing your active HVAC design space.\n\n**Things you can ask me:**\n* *"Show all SHACL violations"* or *"Is my layout compliant?"*\n* *"What are the diffuser coordinates?"*\n* *"Explain ASHRAE Standards applied here"*\n* *"List active return grilles"*`;
  }

  // Fallback default response
  return `I analyzed the Knowledge Graph for Layout **${layout.id}**.\n- Overall Score is **${layout.metrics.totalScore.toFixed(1)}%**.\n- PMV Comfort Index stands at **${layout.metrics.comfortScore.toFixed(1)}%**.\n- Active SHACL compliance errors: **${violations.length}**.\n\n*Type 'show violations', 'diffusers info', or 'explain ASHRAE' to get specific semantic details!*`;
}
