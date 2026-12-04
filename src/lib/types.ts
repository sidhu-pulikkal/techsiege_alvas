/**
 * Core shared TypeScript types for ChillGuard.
 * Notice: 'OBSERVED' is reserved exclusively for future physical IoT sensors
 * and must NEVER be emitted by the current software simulator or live weather/price APIs.
 */

export type DataSourceType =
  | 'SIMULATED'
  | 'LIVE_API'
  | 'ESTIMATED'
  | 'ASSUMED'
  | 'FALLBACK';

export type ReservedFutureSourceType = 'OBSERVED';

export type ValidityStatus = 'valid' | 'suspect' | 'invalid' | 'missing';

export type RiskLevel = 'Good' | 'Watch' | 'At risk' | 'Critical';

export type CommodityId = 'tomato' | 'banana_green' | 'leafy_greens';

export type SimEventType =
  | 'refrigeration_failure'
  | 'transport_delay'
  | 'door_open'
  | 'heat_wave'
  | 'sensor_dropout';

export type FaultLevel = 'Off' | 'Low' | 'High';

export type SimSpeed = 1 | 60 | 300 | 600;

export type ScreenId =
  | 'command-centre'
  | 'shipment-twin'
  | 'future-engine'
  | 'decision-centre'
  | 'social-impact'
  | 'data-audit';

export type ShipmentStatus = 'in_transit' | 'action_approved' | 'delivered';

export interface SourceFetchResult<T> {
  data: T;
  source: 'LIVE_API' | 'FALLBACK';
  fetchedAt: string;
  note: string;
  provider: string;
}

export interface Observation {
  timestamp: string;
  shipmentId: string;
  variable:
    | 'temperature'
    | 'humidity'
    | 'gps_lat'
    | 'gps_lon'
    | 'speed'
    | 'door_state'
    | 'reefer_state';
  value: number | null;
  unit: string;
  sourceType: DataSourceType;
  sensorId: string;
  validity: ValidityStatus;
  confidence: number;
  gapFlag?: boolean;
  reason?: string;
}

export interface GeoPoint {
  name: string;
  state: string;
  lat: number;
  lon: number;
}

export interface RouteData {
  /** Path points in [lat, lon] order for Leaflet polylines and simulation interpolation. */
  coordinates: [number, number][];
  distanceKm: number;
  durationHours: number;
  avgSpeedKmh: number;
  source: 'LIVE_API' | 'FALLBACK';
  provider: string;
  fetchedAt: string;
  note: string;
}

export interface SimEvent {
  id: string;
  type: SimEventType;
  startSimTime: string;
  durationMinutes: number;
  severity: number;
  source: 'SIMULATED';
  label: string;
}

export interface Shipment {
  id: string;
  commodityId: CommodityId;
  variety: string;
  quantityKg: number;
  harvestDate: string;
  initialQuality: number;
  origin: GeoPoint;
  destination: GeoPoint;
  route: RouteData;
  plannedDeparture: string;
  seed: number;
  events: SimEvent[];
  status: ShipmentStatus;
}

export interface UncertaintyRange {
  p10: number;
  p50: number;
  p90: number;
}

export interface RiskFactor {
  label: string;
  detail: string;
  impact: 'high' | 'medium' | 'low';
}

export interface SourceMix {
  simulatedPct: number;
  estimatedPct: number;
  liveApiPct: number;
  fallbackPct: number;
}

export interface TwinSnapshot {
  snapshotId: string;
  shipmentId: string;
  simTime: string;
  position: {
    lat: number;
    lon: number;
    headingDeg: number;
    distanceCoveredKm: number;
    distanceRemainingKm: number;
    progress: number;
    source: 'SIMULATED';
  };
  speedKmh: number;
  eta: string;
  latestTemp: number | null;
  latestHumidity: number | null;
  tempValidity: ValidityStatus;
  consumedLife: number;
  qualityIndex: number;
  riskLevel: RiskLevel;
  remainingShelfLifeHours: UncertaintyRange;
  arrivalQualityIndex: UncertaintyRange;
  arrivalConsumedLife: UncertaintyRange;
  lossProbability: number;
  dataCompleteness: number;
  insufficientData: boolean;
  activeEvents: SimEvent[];
  topFactors: RiskFactor[];
  sourceMix: SourceMix;
  modelVersion: 'chillguard-ttq-1.0';
}

export interface CommodityConfig {
  id: CommodityId;
  name: string;
  tRefC: number;
  slRefDays: number;
  q10: number;
  setpointC: number;
  chillInjuryBelowC: number | null;
  priceQueryName: string;
  fallbackPricePerKg: number;
}

export interface MarketPriceRecord {
  state: string;
  district: string;
  market: string;
  commodity: string;
  variety: string;
  grade: string;
  arrivalDate: string;
  minPricePerKg: number;
  maxPricePerKg: number;
  modalPricePerKg: number;
  lat?: number;
  lon?: number;
  scope: 'Destination State' | 'All-India' | 'Fallback Default';
}

export interface SourceStatusChip {
  key: 'weather' | 'prices' | 'routing' | 'gps';
  label: string;
  source: DataSourceType;
  provider: string;
  fetchedAt: string;
  note: string;
}

export type ScenarioId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface ScenarioParams {
  rerouteMarketIndex: number;
  coldStorageDetourMinutes: number;
  coldStorageHoldHours: number;
  coldStorageSetpointC: number;
  earlySaleFraction: number;
  rescueFraction: number;
  rescueSafetyInspected: boolean;
}

export interface ScenarioResult {
  id: ScenarioId;
  name: string;
  description: string;
  arrivalTime: string;
  arrivalQualityIndex: UncertaintyRange;
  arrivalConsumedLife: UncertaintyRange;
  lossProbability: number;
  kgByBand: Record<RiskLevel | 'Loss', number>;
  expectedRevenueInr: number;
  logisticsCostInr: number;
  energyKwh: number;
  energyCostInr: number;
  emissionsProxyKgCo2e: number;
  storageCostInr: number;
  expectedLossInr: number;
  netValueInr: number;
  rescuedKg: number;
  feasible: boolean;
  humanReviewRequired: boolean;
  blockReasons: string[];
  confidenceLabel: string;
  qiTrajectory: { simTime: string; p50: number; p10: number; p90: number }[];
}

export interface AgentProposal {
  proposal_id: string;
  agent_name: string;
  input_snapshot_id: string;
  proposed_action: ScenarioId;
  proposed_label: string;
  supporting_evidence: string[];
  estimated_outcomes: {
    netValueInr: number;
    lossProbability: number;
    rescuedKg: number;
    energyKwh: number;
  };
  constraints_checked: { name: string; passed: boolean; detail: string }[];
  uncertainty: string;
  required_human_checks: string[];
  status: 'proposed' | 'objected' | 'blocked' | 'revised' | 'recommended';
  notes?: string;
}

export interface NegotiationRound {
  round: 1 | 2;
  title: string;
  proposals: AgentProposal[];
  disagreements: string[];
}

export interface OptimiserWeights {
  quality: number;
  economic: number;
  energy: number;
  social: number;
}

export interface AuditRecord {
  id: string;
  operator: 'Operator';
  timestamp: string;
  shipmentId: string;
  snapshotId: string;
  modelVersion: 'chillguard-ttq-1.0';
  sourceMix: SourceMix;
  chosenScenarioId: ScenarioId;
  chosenActionName: string;
  decisionStatus: 'approved' | 'rejected';
  weights: OptimiserWeights;
  requiredHumanChecks: string[];
  notes: string;
}

export interface RescuePartner {
  id: string;
  name: string;
  type: 'Community Kitchen' | 'Food Bank' | 'NGO';
  lat: number;
  lon: number;
  distanceKm: number;
  acceptedCommodities: CommodityId[];
  capacityKg: number;
  pickupWindow: string;
  verificationBadge: 'SAMPLE — unverified';
}

export interface RescueAllocation {
  partner: RescuePartner;
  allocatedKg: number;
}
