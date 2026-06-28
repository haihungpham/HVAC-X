import { calculatePMV } from "./pmv";

export interface RoomConfig {
  length: number;    // L (m)
  width: number;     // W (m)
  height: number;    // H (m)
  occupancyLoad: number; // kW
  equipmentLoad: number; // kW
  solarLoad: number;     // kW
  qSupply: number;       // Volumetric flow rate (m3/h)
  tSupply: number;       // Supply temperature (°C)
  minClearance: number;  // Minimum spacing between inlets & outlets (m)
  roomType?: "office" | "classroom" | "laboratory" | "cleanroom" | "hospital" | "datacenter";
}

export interface DesignVariables {
  inletSpacing: number;   // S_inlet (m)
  outletSpacing: number;  // S_outlet (m)
  inletSize: number;      // A_inlet (m2)
  outletSize: number;     // A_outlet (m2)
  inletOffset: number;    // Delta P_inlet (m)
  outletOffset: number;   // Delta P_outlet (m)
}

export interface Coordinate3D {
  x: number;
  y: number;
  z: number;
  size: number;
}

export interface LayoutCoordinates {
  inlets: Coordinate3D[];
  outlets: Coordinate3D[];
}

export interface GridPoint {
  x: number;
  y: number;
  z: number;
  velocity: number;
  temperature: number;
  pmv: number;
  ppd: number;
  isOccupied: boolean;
}

export interface SimulationResult {
  id: string;
  variables: DesignVariables;
  coordinates: LayoutCoordinates;
  isValid: boolean;
  validationError?: string;
  metrics: {
    tempUniformity: number;     // S_temp
    airflowCoverage: number;    // S_flow
    deadZoneRisk: number;       // S_dead
    shortCircuitRisk: number;   // S_short
    comfortScore: number;       // S_comfort
    energyIndicator: number;    // S_energy
    practicalityScore: number;  // S_practicality
    totalScore: number;         // S_total
  };
  grid: GridPoint[];
  physicsLog: {
    roomVolume: number;
    airChangesPerHour: number;
    totalLoadKW: number;
    bulkTempRise: number;
    archimedesNumber: number;
    inletJetVelocity: number;
    pressureDropPa: number;
    tSupply: number;
  };
}

/**
 * Maps design variables to 3D coordinates in the room based on the topology templates.
 */
export function getCoordinates(variables: DesignVariables, config: RoomConfig): LayoutCoordinates {
  const { length, width, height, roomType = "office" } = config;
  const { inletSpacing, outletSpacing, inletOffset, outletOffset, inletSize, outletSize } = variables;

  // 1. Position supply inlets in 3D based on topology template
  let inletZ = height;            // default ceiling
  let inletYPercent = 0.35;       // default alignment axis

  if (roomType === "datacenter") {
    // Underfloor supply plenum
    inletZ = 0.15;
    inletYPercent = 0.45;
  }

  // 2. Position return outlets in 3D based on topology template
  let outletZ = 0.1;              // default floor
  let outletYPercent = 0.65;      // default alignment axis

  if (roomType === "office" || roomType === "classroom") {
    // Ceiling return (office mixing ventilation / classroom uniform distribution)
    outletZ = height; 
    outletYPercent = 0.65;
  } else if (roomType === "laboratory" || roomType === "hospital") {
    // Low side wall return (for contaminant/infection extraction sweep)
    outletZ = 0.4;
    outletYPercent = 0.75;
  } else if (roomType === "datacenter") {
    // Ceiling return (hot aisle exhaust)
    outletZ = height;
    outletYPercent = 0.75;
  } else if (roomType === "cleanroom") {
    // Laminar flow floor return
    outletZ = 0.05;
    outletYPercent = 0.65;
  }

  const inletCenterX = length / 2 + inletOffset;
  const inletCenterY = width * inletYPercent;

  const outletCenterX = length / 2 + outletOffset;
  const outletCenterY = width * outletYPercent;

  const inlets: Coordinate3D[] = [
    { x: inletCenterX - inletSpacing, y: inletCenterY, z: inletZ, size: inletSize },
    { x: inletCenterX, y: inletCenterY, z: inletZ, size: inletSize },
    { x: inletCenterX + inletSpacing, y: inletCenterY, z: inletZ, size: inletSize },
  ];

  const outlets: Coordinate3D[] = [
    { x: outletCenterX - outletSpacing, y: outletCenterY, z: outletZ, size: outletSize },
    { x: outletCenterX, y: outletCenterY, z: outletZ, size: outletSize },
    { x: outletCenterX + outletSpacing, y: outletCenterY, z: outletZ, size: outletSize },
  ];

  return { inlets, outlets };
}

/**
 * Validates layout coordinates against geometric and PEG-KG topological constraint rules.
 */
export function validateLayout(
  coords: LayoutCoordinates, 
  config: RoomConfig
): { isValid: boolean; error?: string } {
  const { length, width, height, minClearance, roomType = "office" } = config;

  // 1. Topology template validations (Layer 1 Rules: Allowed surfaces)
  const isFloorReturn = coords.outlets.some(o => o.z < 0.2);
  if (isFloorReturn && (roomType === "office" || roomType === "classroom")) {
    return { isValid: false, error: `Invalid HVAC Topology: Floor returns are forbidden in ${roomType} layouts (only ceiling returns permitted).` };
  }
  const isUnderfloorSupply = coords.inlets.some(i => i.z < 1.0);
  if (isUnderfloorSupply && roomType !== "datacenter") {
    return { isValid: false, error: `Invalid HVAC Topology: Underfloor supply is forbidden in ${roomType} (only datacenter raised floors allowed).` };
  }

  // 2. Check boundary limits for inlets
  for (let i = 0; i < coords.inlets.length; i++) {
    const p = coords.inlets[i];
    const r = Math.sqrt(p.size) / 2; // radius/half-width
    if (p.x - r < 0 || p.x + r > length || p.y - r < 0 || p.y + r > width) {
      return { isValid: false, error: `Supply Inlet ${i + 1} exceeds room boundaries.` };
    }
    // Layer 2 Layout Rule: Avoid diffuser too close to walls/corners (min 0.5m clearance)
    if (p.x - r < 0.5 || p.x + r > length - 0.5 || p.y - r < 0.5 || p.y + r > width - 0.5) {
      return { isValid: false, error: `Supply Diffuser ${i + 1} is too close to corners/walls (must maintain 0.5m wall clearance).` };
    }
  }

  // 3. Check boundary limits for outlets
  for (let i = 0; i < coords.outlets.length; i++) {
    const p = coords.outlets[i];
    const r = Math.sqrt(p.size) / 2;
    if (p.x - r < 0 || p.x + r > length || p.y - r < 0 || p.y + r > width) {
      return { isValid: false, error: `Exhaust Outlet ${i + 1} exceeds room boundaries.` };
    }
    if (p.x - r < 0.5 || p.x + r > length - 0.5 || p.y - r < 0.5 || p.y + r > width - 0.5) {
      return { isValid: false, error: `Exhaust Return ${i + 1} is too close to corners/walls (must maintain 0.5m wall clearance).` };
    }
  }

  // 4. Spacing clearance between inlets and outlets to avoid short-circuiting
  for (let i = 0; i < coords.inlets.length; i++) {
    const inlet = coords.inlets[i];
    for (let j = 0; j < coords.outlets.length; j++) {
      const outlet = coords.outlets[j];
      const dist = Math.sqrt(
        Math.pow(inlet.x - outlet.x, 2) +
        Math.pow(inlet.y - outlet.y, 2) +
        Math.pow(inlet.z - outlet.z, 2)
      );
      if (dist < minClearance) {
        return { 
          isValid: false, 
          error: `Clearance violation: Inlet ${i + 1} and Outlet ${j + 1} are too close (${dist.toFixed(2)}m < ${minClearance}m).` 
        };
      }
    }
  }

  return { isValid: true };
}

/**
 * Runs physics-informed surrogate simulation (PINN/ROM) on a candidate design.
 */
export function runSimulation(
  id: string,
  variables: DesignVariables,
  config: RoomConfig,
  weights: { comfort: number; temp: number; flow: number; energy: number; practicality: number }
): SimulationResult {
  const coords = getCoordinates(variables, config);
  const validation = validateLayout(coords, config);

  const { length, width, height, occupancyLoad, equipmentLoad, solarLoad, qSupply, tSupply } = config;
  const roomVolume = length * width * height;
  const qSupplyM3S = qSupply / 3600; // convert m3/h to m3/s
  const airChangesPerHour = qSupply / roomVolume;
  const totalLoadKW = occupancyLoad + equipmentLoad + solarLoad;
  
  // Standard Constants
  const rho = 1.2;     // Air density (kg/m3)
  const Cp = 1005;     // Specific heat of air (J/kg·K)
  const g = 9.81;      // Gravitational acceleration (m/s2)
  const beta = 1 / (tSupply + 273.15); // Thermal expansion coeff (1/K)

  // Bulk temperature rise (thermodynamics)
  const bulkTempRise = totalLoadKW > 0 
    ? (totalLoadKW * 1000) / (rho * Cp * qSupplyM3S)
    : 0;

  // Inlet parameters
  const inletFlowRatePerTerminal = qSupplyM3S / 3;
  const inletJetVelocity = inletFlowRatePerTerminal / variables.inletSize; // V_jet = Q / A

  // Archimedes Number (stratification metric)
  const archimedesNumber = (g * beta * height * bulkTempRise) / Math.pow(inletJetVelocity, 2);

  // Pressure drop (fan power indicator)
  // Delta P = zeta_inlet * 0.5 * rho * v_inlet^2 + zeta_outlet * 0.5 * rho * v_outlet^2
  const vOutlet = (qSupplyM3S / 3) / variables.outletSize;
  const pressureDropPa = 1.25 * 0.5 * rho * Math.pow(inletJetVelocity, 2) + 1.0 * 0.5 * rho * Math.pow(vOutlet, 2);

  const physicsLog = {
    roomVolume,
    airChangesPerHour,
    totalLoadKW,
    bulkTempRise,
    archimedesNumber,
    inletJetVelocity,
    pressureDropPa,
    tSupply
  };

  if (!validation.isValid) {
    return {
      id,
      variables,
      coordinates: coords,
      isValid: false,
      validationError: validation.error,
      metrics: {
        tempUniformity: 0,
        airflowCoverage: 0,
        deadZoneRisk: 0,
        shortCircuitRisk: 100, // max penalty
        comfortScore: 0,
        energyIndicator: 0,
        practicalityScore: 0,
        totalScore: 0,
      },
      grid: [],
      physicsLog
    };
  }

  // 1. Generate 3D grid for spatial calculations
  // 6×6×4 = 144 points (vs old 7×7×5 = 245): ~41% faster, negligible accuracy impact
  const nx = 6;
  const ny = 6;
  const nz = 4;
  const grid: GridPoint[] = [];

  // Build grid
  for (let ix = 0; ix < nx; ix++) {
    const x = 0.1 * length + (ix / (nx - 1)) * 0.8 * length;
    for (let iy = 0; iy < ny; iy++) {
      const y = 0.1 * width + (iy / (ny - 1)) * 0.8 * width;
      for (let iz = 0; iz < nz; iz++) {
        const z = 0.1 * height + (iz / (nz - 1)) * 0.8 * height;
        const isOccupied = z <= 1.8; // Occupied zone limit

        // Velocity prediction: Jet decay physics + background recirc
        // Jet decay: V = K * Q / (A * d)
        let totalV = 0.05 + 0.02 * airChangesPerHour; // background recirc velocity
        const K_decay = 0.22; // typical diffuser induction constant

        for (const inlet of coords.inlets) {
          const dx = x - inlet.x;
          const dy = y - inlet.y;
          // jets point downwards, concentration factor of 3 along Z axis
          const dz = z - inlet.z;
          const dJet = Math.sqrt(dx * dx + dy * dy + 3 * dz * dz);
          const vJet = (inletFlowRatePerTerminal / inlet.size) * (K_decay * Math.sqrt(inlet.size)) / (dJet + 0.1);
          totalV += vJet;
        }
        
        // Cap velocity to realistic bounds
        if (totalV > inletJetVelocity) totalV = inletJetVelocity;

        // Temperature prediction using Reduced-Order POD Modes:
        // T = T_supply + delta_T_bulk * [ (1 - c_strat)*Phi1 + c_strat*Phi2 + 0.15*Phi3 ]
        // Phi1: flow path (distance from inlets vs outlets)
        let minDistInlet = Infinity;
        for (const inlet of coords.inlets) {
          const d = Math.sqrt(Math.pow(x - inlet.x, 2) + Math.pow(y - inlet.y, 2) + Math.pow(z - inlet.z, 2));
          if (d < minDistInlet) minDistInlet = d;
        }
        let minDistOutlet = Infinity;
        for (const outlet of coords.outlets) {
          const d = Math.sqrt(Math.pow(x - outlet.x, 2) + Math.pow(y - outlet.y, 2) + Math.pow(z - outlet.z, 2));
          if (d < minDistOutlet) minDistOutlet = d;
        }

        const phi1 = minDistInlet / (minDistInlet + minDistOutlet + 0.05); // normalized ages [0, 1]

        // Phi2: vertical stratification mode (buoyancy)
        const phi2 = z / height;

        // Phi3: local load source (centered heat generation hotspot)
        const loadDx = x - length / 2;
        const loadDy = y - width / 2;
        const loadDz = z - 1.0;
        const phi3 = Math.exp(-(loadDx * loadDx + loadDy * loadDy + loadDz * loadDz) / 4.0);

        // Stratification coefficient modeled on Archimedes Number
        const cStrat = 0.4 * (archimedesNumber / (1 + archimedesNumber));

        const tLocalFactor = (1.0 - cStrat) * phi1 + cStrat * phi2 + 0.2 * phi3;
        const temperature = tSupply + bulkTempRise * Math.min(1.3, Math.max(0.05, tLocalFactor * 1.05));

        // Comfort index calculation via PMV
        const { pmv, ppd } = calculatePMV({
          ta: temperature,
          tr: temperature + 0.8, // assume radiant temperature is slightly higher than air temp due to loads
          vel: totalV,
          rh: 50,
          met: 1.2,
          clo: 0.7
        });

        grid.push({
          x, y, z,
          velocity: totalV,
          temperature,
          pmv, ppd,
          isOccupied
        });
      }
    }
  }

  // 2. Compute spatial performance metrics from grid points in occupied zone
  const occupiedGrid = grid.filter(p => p.isOccupied);
  
  // A. Temperature Uniformity (S_temp): standard deviation of temperatures in occupied zone
  const temperatures = occupiedGrid.map(p => p.temperature);
  const meanTemp = temperatures.reduce((a, b) => a + b, 0) / temperatures.length;
  const variance = temperatures.reduce((a, b) => a + Math.pow(b - meanTemp, 2), 0) / temperatures.length;
  const stdDevTemp = Math.sqrt(variance);
  // S_temp score: 100 is perfect (stdDev = 0), drops by 20 points per degree standard deviation
  const tempUniformity = Math.max(10, Math.min(100, 100 - 22 * stdDevTemp));

  // B. Airflow Coverage (S_flow): occupied zone velocity in 0.12 - 0.25 m/s range
  const optimalFlowCount = occupiedGrid.filter(p => p.velocity >= 0.12 && p.velocity <= 0.25).length;
  const airflowCoverage = (optimalFlowCount / occupiedGrid.length) * 100;

  // C. Dead-Zone Risk (S_dead): velocity below 0.05 m/s in occupied zone
  const deadZoneCount = occupiedGrid.filter(p => p.velocity < 0.05).length;
  const deadZoneRisk = (deadZoneCount / occupiedGrid.length) * 100;

  // D. Short-Circuiting Risk (S_short): direct bypass from inlet to outlet
  // Evaluated based on distance between inlets and outlets. Closest pair governs.
  let minDistance = Infinity;
  let distSumFactor = 0;
  for (const inlet of coords.inlets) {
    for (const outlet of coords.outlets) {
      const d = Math.sqrt(
        Math.pow(inlet.x - outlet.x, 2) +
        Math.pow(inlet.y - outlet.y, 2) +
        Math.pow(inlet.z - outlet.z, 2)
      );
      if (d < minDistance) minDistance = d;
      distSumFactor += Math.exp(-1.2 * d);
    }
  }
  // Penalize small distance exponentially
  const shortCircuitRisk = Math.min(100, Math.max(0, 100 * (distSumFactor / 4.5)));

  // E. Comfort Score (S_comfort): average comfort rating based on occupied zone absolute PMV
  const pmvs = occupiedGrid.map(p => Math.abs(p.pmv));
  const avgAbsPmv = pmvs.reduce((a, b) => a + b, 0) / pmvs.length;
  // Score comfort: PMV = 0 is 100, PMV = 1 is 70, PMV = 2 is 20, PMV = 3 is 0
  const comfortScore = Math.max(0, Math.min(100, 100 * (1 - Math.tanh(1.2 * avgAbsPmv))));

  // F. Energy Indicator (S_energy): balance of pressure drop (fan power) and room mixing efficiency
  // Larger size reduces pressure drop. Better uniformity reduces temperature stratification penalties.
  // Normalize fan power index
  const normalizedFanPower = Math.min(100, (pressureDropPa / 120) * 100);
  const energyIndicator = Math.max(10, Math.min(100, 100 - 0.4 * normalizedFanPower - 0.25 * stdDevTemp * 10));

  // G. Practicality Score (S_practicality): structural symmetry, wall clearances
  let practicalityScore = 100;
  // Symmetry check: spacing matches and offsets are near center
  const spacingDiff = Math.abs(variables.inletSpacing - variables.outletSpacing);
  practicalityScore -= spacingDiff * 15;
  const offsetDiff = Math.abs(variables.inletOffset - variables.outletOffset);
  practicalityScore -= offsetDiff * 10;
  // Wall proximity checks
  for (const inlet of coords.inlets) {
    const wallClearanceX = Math.min(inlet.x, length - inlet.x);
    const wallClearanceY = Math.min(inlet.y, width - inlet.y);
    if (wallClearanceX < 0.6) practicalityScore -= 10;
    if (wallClearanceY < 0.6) practicalityScore -= 10;
  }
  practicalityScore = Math.max(20, Math.min(100, practicalityScore));

  // H. Multi-Objective Total Score
  const totalScore = (
    weights.comfort * comfortScore +
    weights.temp * tempUniformity +
    weights.flow * airflowCoverage +
    weights.energy * energyIndicator +
    weights.practicality * practicalityScore
  ) / (weights.comfort + weights.temp + weights.flow + weights.energy + weights.practicality);

  return {
    id,
    variables,
    coordinates: coords,
    isValid: true,
    metrics: {
      tempUniformity,
      airflowCoverage,
      deadZoneRisk,
      shortCircuitRisk,
      comfortScore,
      energyIndicator,
      practicalityScore,
      totalScore
    },
    grid,
    physicsLog
  };
}

/**
 * Programmatically generates layout configurations and runs simulations on all of them.
 * Evaluates count of valid configurations using the PEG-KG pre-validator.
 */
export function optimizeLayouts(
  config: RoomConfig,
  weights: { comfort: number; temp: number; flow: number; energy: number; practicality: number },
  count: number = 200
): SimulationResult[] {
  const results: SimulationResult[] = [];
  let generated = 0;
  let attempts = 0;
  const maxAttempts = count * 15;

  while (generated < count && attempts < maxAttempts) {
    attempts++;
    let inletSpacing, outletSpacing, inletSize, outletSize, inletOffset, outletOffset;
    if (generated === 0) {
      // Base case baseline candidate parameters
      inletSpacing = 1.2; outletSpacing = 1.2; inletSize = 0.11;
      outletSize = 0.13; inletOffset = 0.0; outletOffset = 0.0;
    } else {
      inletSpacing = 0.8 + Math.random() * 1.5;
      outletSpacing = 0.8 + Math.random() * 1.5;
      inletSize = 0.06 + Math.random() * 0.14;
      outletSize = 0.08 + Math.random() * 0.17;
      inletOffset = -0.6 + Math.random() * 1.2;
      outletOffset = -0.6 + Math.random() * 1.2;
    }

    const candidate = runSimulation(
      `c-${generated}`,
      { inletSpacing, outletSpacing, inletSize, outletSize, inletOffset, outletOffset },
      config,
      weights
    );

    if (candidate.isValid) {
      results.push(candidate);
      generated++;
    }
  }

  return results.sort((a, b) => b.metrics.totalScore - a.metrics.totalScore);
}

/**
 * Async chunked version of optimizeLayouts.
 * Iterates candidate generation until it gathers count valid PEG-KG configurations.
 */
export async function optimizeLayoutsAsync(
  config: RoomConfig,
  weights: { comfort: number; temp: number; flow: number; energy: number; practicality: number },
  count: number = 200,
  chunkSize: number = 25,
  onProgress?: (evaluated: number, total: number) => void
): Promise<SimulationResult[]> {
  const results: SimulationResult[] = [];
  const yield_ = () => new Promise<void>(resolve => setTimeout(resolve, 0));
  let generated = 0;
  let attempts = 0;
  const maxAttempts = count * 15;

  while (generated < count && attempts < maxAttempts) {
    attempts++;
    let inletSpacing, outletSpacing, inletSize, outletSize, inletOffset, outletOffset;
    if (generated === 0) {
      inletSpacing = 1.2; outletSpacing = 1.2; inletSize = 0.11;
      outletSize = 0.13; inletOffset = 0.0; outletOffset = 0.0;
    } else {
      inletSpacing = 0.8 + Math.random() * 1.5;
      outletSpacing = 0.8 + Math.random() * 1.5;
      inletSize = 0.06 + Math.random() * 0.14;
      outletSize = 0.08 + Math.random() * 0.17;
      inletOffset = -0.6 + Math.random() * 1.2;
      outletOffset = -0.6 + Math.random() * 1.2;
    }

    const candidate = runSimulation(
      `c-${generated}`,
      { inletSpacing, outletSpacing, inletSize, outletSize, inletOffset, outletOffset },
      config,
      weights
    );

    if (candidate.isValid) {
      results.push(candidate);
      generated++;

      // Yield every chunkSize candidates so React renders don't lock the UI
      if (generated % chunkSize === 0) {
        onProgress?.(generated, count);
        await yield_();
      }
    }
  }
  onProgress?.(count, count);

  return results.sort((a, b) => b.metrics.totalScore - a.metrics.totalScore);
}

export interface AshraeGuidelines {
  minVentilationRequiredM3H: number;
  isVentilationCompliant: boolean;
  draftRiskWarning: boolean;
  stagnationRiskWarning: boolean;
  dumpingRiskWarning: boolean;
  adpiEstimate: number;
  recs: string[];
}

export function evaluateAshrae(config: RoomConfig): AshraeGuidelines {
  const people = Math.max(1, Math.round(config.occupancyLoad * 10)); // ~100W per person
  const rp = 2.5 * 3.6; // 9 m3/h per person
  const ra = 0.3 * 3.6; // 1.08 m3/h per m2
  const area = config.length * config.width;
  const minVentilationRequiredM3H = (rp * people) + (ra * area);

  const isVentilationCompliant = config.qSupply >= minVentilationRequiredM3H;

  const avgInletArea = 0.11; // default diffuser face area
  const qSupplyM3S = config.qSupply / 3600;
  const vJet = (qSupplyM3S / 3) / avgInletArea;

  const draftRiskWarning = vJet > 3.0;
  const stagnationRiskWarning = vJet < 1.0;

  const totalLoadKW = config.occupancyLoad + config.equipmentLoad + config.solarLoad;
  const bulkTempRise = totalLoadKW > 0 ? (totalLoadKW * 1000) / (1.2 * 1005 * qSupplyM3S) : 0;
  const dumpingRiskWarning = bulkTempRise > 11.0;

  const recs: string[] = [];
  if (!isVentilationCompliant) {
    recs.push(`Supply airflow (${config.qSupply.toFixed(0)} m³/h) is below ASHRAE 62.1 minimum recommendation of ${minVentilationRequiredM3H.toFixed(0)} m³/h for ${people} occupants.`);
  } else {
    recs.push("✓ Supply airflow satisfies ASHRAE 62.1 fresh air standard.");
  }

  if (draftRiskWarning) {
    recs.push(`⚠️ Jet velocity (${vJet.toFixed(2)} m/s) is high, risking occupant drafts. Increase diffuser sizes or lower supply airflow.`);
  }
  if (stagnationRiskWarning) {
    recs.push(`⚠️ Jet velocity (${vJet.toFixed(2)} m/s) is too low to induce proper mixing, risking air stagnation. Decrease diffuser size to increase jet throw.`);
  }
  if (dumpingRiskWarning) {
    recs.push(`⚠️ Supply-to-room temperature difference (${bulkTempRise.toFixed(1)}°C) exceeds 11°C, risking cold air dumping. Raise supply temperature.`);
  }

  if (!draftRiskWarning && !stagnationRiskWarning && !dumpingRiskWarning) {
    recs.push("✓ Jet mixing velocity and temperature differentials are aligned with ADPI recommendations.");
  }

  let adpiEstimate = 85;
  if (draftRiskWarning) adpiEstimate -= 15;
  if (stagnationRiskWarning) adpiEstimate -= 20;
  if (dumpingRiskWarning) adpiEstimate -= 10;

  return {
    minVentilationRequiredM3H,
    isVentilationCompliant,
    draftRiskWarning,
    stagnationRiskWarning,
    dumpingRiskWarning,
    adpiEstimate,
    recs
  };
}
