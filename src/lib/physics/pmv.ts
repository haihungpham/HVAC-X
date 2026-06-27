/**
 * Calculates Fanger's PMV (Predicted Mean Vote) and PPD (Predicted Percentage of Dissatisfied)
 * ISO 7730 standard implementation.
 */
export interface PMVInput {
  ta: number;     // Air temperature (°C)
  tr: number;     // Mean radiant temperature (°C)
  vel: number;    // Air velocity (m/s)
  rh: number;     // Relative humidity (%)
  met: number;    // Metabolic rate (met), default 1.2 (light office activity)
  clo: number;    // Clothing insulation (clo), default 0.7 (light trousers, shirt)
  wme?: number;   // External work (met), default 0
}

export interface PMVResult {
  pmv: number;    // Predicted Mean Vote (-3 to +3)
  ppd: number;    // Predicted Percentage of Dissatisfied (5% to 100%)
}

export function calculatePMV(input: PMVInput): PMVResult {
  const { ta, tr, vel, rh, met, clo, wme = 0 } = input;

  const fnps = (t: number) => {
    // Saturated vapor pressure (kPa)
    return Math.exp(16.6536 - 4030.183 / (t + 235));
  };

  const M = met * 58.15; // Metabolic rate (W/m2)
  const W = wme * 58.15; // External work (W/m2)
  const MW = M - W;      // Internal heat production

  // Clothing insulation (m2K/W)
  const Icl = 0.155 * clo;

  // Clothing area factor
  const fcl = clo <= 0.5 
    ? 1.0 + 0.28 * clo 
    : 1.05 + 0.1 * clo;

  // Partial water vapor pressure (Pa)
  const pa = rh * 10 * fnps(ta);

  // Convective heat transfer coefficient (initial guess)
  let hc = 12.1 * Math.sqrt(vel);
  
  // Air temperature in Kelvin
  const taK = ta + 273.15;
  const trK = tr + 273.15;

  // Initial estimate of clothing surface temperature
  let tcl = ta + (35.5 - ta) / (3.5 * Icl + 1);
  let tclOld = tcl;

  const maxIterations = 150;
  const tolerance = 0.00015;

  for (let i = 0; i < maxIterations; i++) {
    tclOld = tcl;
    
    // Convective heat transfer coefficient: forced vs natural convection
    const hcNatural = 2.38 * Math.pow(Math.abs(tcl - ta), 0.25);
    const hcForced = 12.1 * Math.sqrt(vel);
    hc = hcForced > hcNatural ? hcForced : hcNatural;

    // Heat transfer by radiation and convection
    const radTerm = 3.96e-8 * fcl * (Math.pow(tcl + 273.15, 4) - Math.pow(trK, 4));
    const convTerm = fcl * hc * (tcl - ta);

    const tclNext = 35.7 - 0.028 * MW - Icl * (radTerm + convTerm);

    // Apply under-relaxation (0.5) to guarantee numerical convergence and prevent quartic-power oscillations
    tcl = 0.5 * tclOld + 0.5 * tclNext;

    if (isNaN(tcl) || !isFinite(tcl)) {
      tcl = tclOld;
      break;
    }

    if (Math.abs(tcl - tclOld) < tolerance) {
      break;
    }
  }

  // Heat loss components
  // Heat loss by radiation
  const hlRadiation = 3.96e-8 * fcl * (Math.pow(tcl + 273.15, 4) - Math.pow(trK, 4));
  // Heat loss by convection
  const hlConvection = fcl * hc * (tcl - ta);
  // Heat loss by skin evaporation
  const hlEvap = 3.05 * 0.001 * (5733 - 6.99 * MW - pa);
  // Heat loss by sweat secretion (comfort level)
  const hlSweat = MW > 58.15 ? 0.42 * (MW - 58.15) : 0;
  // Latent respiration heat loss
  const hlLatRespir = 1.7e-5 * M * (5867 - pa);
  // Dry respiration heat loss
  const hlDryRespir = 0.0014 * M * (34 - ta);

  // Thermal sensation coefficient
  const tsCoeff = 0.303 * Math.exp(-0.036 * M) + 0.028;

  // Thermal load
  const thermalLoad = MW - hlRadiation - hlConvection - hlEvap - hlSweat - hlLatRespir - hlDryRespir;

  let pmv = tsCoeff * thermalLoad;
  
  // Bound check
  if (pmv > 3.0) pmv = 3.0;
  if (pmv < -3.0) pmv = -3.0;

  // PPD calculation
  let ppd = 100.0 - 95.0 * Math.exp(-0.03353 * Math.pow(pmv, 4) - 0.2179 * Math.pow(pmv, 2));
  if (ppd > 100) ppd = 100;
  if (ppd < 5) ppd = 5;

  return { pmv, ppd };
}
