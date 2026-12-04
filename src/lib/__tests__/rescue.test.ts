import { describe, expect, it } from 'vitest';
import {
  allocateRescueMaxMin,
  computeJainsFairnessIndex,
  generateSampleRescuePartners,
} from '@/lib/rescue';

describe('Social Impact Rescue Allocation & Fairness', () => {
  it('generates deterministic SAMPLE partners within 3-25 km and 200-1500 kg', () => {
    const p1 = generateSampleRescuePartners('CG-2026-0001', 13.1, 79.1, 202601);
    const p2 = generateSampleRescuePartners('CG-2026-0001', 13.1, 79.1, 202601);

    expect(p1).toEqual(p2);
    expect(p1.length).toBeGreaterThanOrEqual(4);
    for (const partner of p1) {
      expect(partner.verificationBadge).toBe('SAMPLE — unverified');
      expect(partner.distanceKm).toBeGreaterThanOrEqual(3);
      expect(partner.distanceKm).toBeLessThanOrEqual(25);
      expect(partner.capacityKg).toBeGreaterThanOrEqual(200);
      expect(partner.capacityKg).toBeLessThanOrEqual(1500);
    }
  });

  it('enforces safety inspection, loss threshold, capacity, and distance limits', () => {
    const partners = generateSampleRescuePartners(
      'CG-2026-0001',
      13.1,
      79.1,
      202601
    );

    const blockedNoInspection = allocateRescueMaxMin({
      requestedKg: 600,
      partners,
      maxDistanceKm: 25,
      commodityId: 'tomato',
      safetyInspected: false,
      consumedLife: 0.2,
      insufficientData: false,
    });
    expect(blockedNoInspection.eligible).toBe(false);
    expect(blockedNoInspection.totalAllocatedKg).toBe(0);

    const blockedSpoiled = allocateRescueMaxMin({
      requestedKg: 600,
      partners,
      maxDistanceKm: 25,
      commodityId: 'tomato',
      safetyInspected: true,
      consumedLife: 0.92,
      insufficientData: false,
    });
    expect(blockedSpoiled.eligible).toBe(false);
    expect(blockedSpoiled.totalAllocatedKg).toBe(0);

    const maxDist = 12;
    const ok = allocateRescueMaxMin({
      requestedKg: 1000,
      partners,
      maxDistanceKm: maxDist,
      commodityId: 'tomato',
      safetyInspected: true,
      consumedLife: 0.1,
      insufficientData: false,
    });

    expect(ok.eligible).toBe(true);
    expect(ok.totalAllocatedKg).toBeLessThanOrEqual(1000);
    for (const item of ok.allocations) {
      expect(item.allocatedKg).toBeLessThanOrEqual(item.partner.capacityKg);
      if (item.partner.distanceKm > maxDist) {
        expect(item.allocatedKg).toBe(0);
      }
    }
  });

  it('computes Jains fairness index accurately', () => {
    expect(computeJainsFairnessIndex([200, 200, 200])).toBeCloseTo(1, 3);
    const uneven = computeJainsFairnessIndex([200, 400]);
    expect(uneven).toBeGreaterThan(0.5);
    expect(uneven).toBeLessThan(1);
    expect(computeJainsFairnessIndex([])).toBe(0);
  });
});
