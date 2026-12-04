import { OptimiserWeights } from '@/lib/types';

/**
 * Editable operational, economic, and hard-constraint assumptions (labelled ASSUMED).
 * All monetary figures are in Indian Rupees (₹).
 */
export const ASSUMPTIONS = {
  modelVersion: 'chillguard-ttq-1.0' as const,

  // Shelf-life & simulation mechanics
  stepMinutes: 5,
  monteCarloRuns: 200,
  truckTauMinutes: 90,
  storageTauMinutes: 60,
  lossThresholdConsumedLife: 0.9,

  // Risk band cutoffs (Quality Index 0-100)
  riskBands: {
    goodMinQi: 70,
    watchMinQi: 50,
    atRiskMinQi: 30,
  },

  // Price realization factors by quality band
  priceFactors: {
    Good: 1.0,
    Watch: 0.8,
    'At risk': 0.5,
    Critical: 0.25,
    Loss: 0.0,
  },

  // Energy, transport, and cold-storage economics
  economics: {
    reeferKwPerTonne: 0.5,
    coldStorageKwhPerTonneDay: 8,
    coldStorageInrPerTonneDay: 60,
    coldStorageHandlingInrPerTonne: 400,
    electricityInrPerKwh: 8,
    truckInrPerKm: 40,
    truckCapacityKg: 10000,
    coldStorageCapacityKg: 5000,
    gridEmissionKgCo2ePerKwh: 0.7, // Displayed strictly as an "emissions proxy"
  },

  // Hard safety and reliability constraints
  constraints: {
    maxFreshSaleLossProbability: 0.25,
    maxMedianConsumedLifeAtDelivery: 0.85,
    minDataCompletenessPct: 60,
    maxGapHoursBeforeHumanReview: 3,
  },

  // Default optimiser objective weights (normalized at scoring time)
  defaultWeights: {
    quality: 0.3,
    economic: 0.35,
    energy: 0.1,
    social: 0.25,
  } satisfies OptimiserWeights,

  // Default Future Engine scenario parameters
  defaultScenarioParams: {
    rerouteMarketIndex: 0,
    coldStorageDetourMinutes: 45,
    coldStorageHoldHours: 12,
    coldStorageSetpointC: 12,
    earlySaleFraction: 0.4,
    rescueFraction: 0.3,
    rescueSafetyInspected: false,
  },
} as const;
