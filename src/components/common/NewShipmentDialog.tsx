'use client';

import { useEffect, useState } from 'react';
import { Loader2, Plus, X } from 'lucide-react';
import { COMMODITY_LIST } from '@/config/commodities';
import { buildFallbackRoute } from '@/config/demoShipments';
import { SourceBadge } from '@/components/common/SourceBadge';
import {
  CommodityId,
  GeoPoint,
  RouteData,
  Shipment,
  SourceFetchResult,
} from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

interface NewShipmentDialogProps {
  open: boolean;
  onClose: () => void;
}

export function NewShipmentDialog({ open, onClose }: NewShipmentDialogProps) {
  const shipments = useChillGuardStore((s) => s.shipments);
  const simTime = useChillGuardStore((s) => s.simTime);
  const addShipment = useChillGuardStore((s) => s.addShipment);
  const fetchLiveForShipment = useChillGuardStore((s) => s.fetchLiveForShipment);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);

  const [commodityId, setCommodityId] = useState<CommodityId>('tomato');
  const [variety, setVariety] = useState('Local Grade A');
  const [quantityKg, setQuantityKg] = useState(1200);
  const [harvestDate, setHarvestDate] = useState('2026-12-04');
  const [initialQuality, setInitialQuality] = useState(95);
  const [originPlace, setOriginPlace] = useState('Bengaluru');
  const [destPlace, setDestPlace] = useState('Chennai');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const [originRes, destRes] = await Promise.all([
        fetch(
          `/api/weather?mode=geocode&q=${encodeURIComponent(originPlace.trim())}`
        ).then((r) => r.json() as Promise<SourceFetchResult<GeoPoint>>),
        fetch(
          `/api/weather?mode=geocode&q=${encodeURIComponent(destPlace.trim())}`
        ).then((r) => r.json() as Promise<SourceFetchResult<GeoPoint>>),
      ]);

      if (!originRes?.data || !destRes?.data) {
        setErrorMsg('Could not resolve origin or destination coordinates.');
        setSubmitting(false);
        return;
      }

      const origin = originRes.data;
      const destination = destRes.data;

      let route: RouteData = buildFallbackRoute(origin, destination, simTime);
      try {
        const routeRes = (await fetch(
          `/api/routing?originLat=${origin.lat}&originLon=${origin.lon}&destLat=${destination.lat}&destLon=${destination.lon}&originName=${encodeURIComponent(
            origin.name
          )}&destName=${encodeURIComponent(destination.name)}`
        ).then((r) => r.json())) as SourceFetchResult<RouteData>;
        if (routeRes?.data) {
          route = routeRes.data;
        }
      } catch {
        // Keep fallback route
      }

      const nextNum = shipments.length + 1;
      const id = `CG-2026-${String(nextNum).padStart(4, '0')}`;
      // Start slightly before simTime (90m ago) so truck already has a visible live trail
      const departureIso = new Date(
        new Date(simTime).getTime() - 90 * 60_000
      ).toISOString();

      const newShipment: Shipment = {
        id,
        commodityId,
        variety: variety.trim() || 'Standard',
        quantityKg: Math.max(50, Math.min(10000, Number(quantityKg) || 1000)),
        harvestDate,
        initialQuality: Math.max(50, Math.min(100, Number(initialQuality) || 95)),
        origin,
        destination,
        route,
        plannedDeparture: departureIso,
        seed: 202600 + nextNum * 17,
        events: [],
        status: 'in_transit',
      };

      addShipment(newShipment);
      void fetchLiveForShipment(newShipment);
      setActiveScreen('shipment-twin');
      onClose();
    } catch {
      setErrorMsg('Failed to create shipment. Please check place names and retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-shipment-title"
      className="fixed inset-0 z-[1100] flex items-center justify-center bg-[#1B2326]/45 p-4"
    >
      <div className="w-full max-w-lg overflow-hidden rounded-lg border border-[#DDE4E5] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#DDE4E5] bg-[#F5F7F7] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-[#1F5C66]" strokeWidth={1.75} aria-hidden="true" />
            <h2
              id="new-shipment-title"
              className="text-sm font-semibold text-[#1B2326]"
            >
              Register New Perishable Shipment
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-md p-1.5 text-[#627075] transition-colors hover:bg-[#E7EDED] hover:text-[#1B2326] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ns-commodity"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Commodity
              </label>
              <select
                id="ns-commodity"
                value={commodityId}
                onChange={(e) => setCommodityId(e.target.value as CommodityId)}
                className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-2.5 text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              >
                {COMMODITY_LIST.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} (Setpoint {c.setpointC}°C)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ns-variety"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Variety
              </label>
              <input
                id="ns-variety"
                type="text"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                required
                className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>

            <div>
              <label
                htmlFor="ns-qty"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Quantity (kg)
              </label>
              <input
                id="ns-qty"
                type="number"
                min={50}
                max={10000}
                value={quantityKg}
                onChange={(e) => setQuantityKg(Number(e.target.value))}
                required
                className="tabular-nums h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>

            <div>
              <label
                htmlFor="ns-quality"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Initial Quality (0–100)
              </label>
              <input
                id="ns-quality"
                type="number"
                min={50}
                max={100}
                value={initialQuality}
                onChange={(e) => setInitialQuality(Number(e.target.value))}
                required
                className="tabular-nums h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>

            <div>
              <label
                htmlFor="ns-origin"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Origin City / Mandi (India)
              </label>
              <input
                id="ns-origin"
                type="text"
                value={originPlace}
                onChange={(e) => setOriginPlace(e.target.value)}
                placeholder="e.g. Bengaluru, Kolar, Nashik"
                required
                className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] placeholder:text-[#8E9BA0] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>

            <div>
              <label
                htmlFor="ns-dest"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Destination Market (India)
              </label>
              <input
                id="ns-dest"
                type="text"
                value={destPlace}
                onChange={(e) => setDestPlace(e.target.value)}
                placeholder="e.g. Chennai, Mumbai, Pune"
                required
                className="h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] placeholder:text-[#8E9BA0] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ns-harvest"
                className="mb-1 block font-medium text-[#4B585C]"
              >
                Harvest Date
              </label>
              <input
                id="ns-harvest"
                type="date"
                value={harvestDate}
                onChange={(e) => setHarvestDate(e.target.value)}
                required
                className="tabular-nums h-9 w-full rounded-md border border-[#CBD5D7] bg-white px-3 text-[#1B2326] focus:border-[#1F5C66] focus:outline-none focus:ring-2 focus:ring-[#1F5C66]/20"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#DDE4E5] bg-[#F5F7F7] px-3 py-2 text-[11px] text-[#627075]">
            <span>
              Places geocode via OpenWeatherMap (or built-in fallback hubs if
              key is empty); routes query OSRM.
            </span>
            <SourceBadge source="SIMULATED" detail="New shipment uses Virtual IoT" />
          </div>

          {errorMsg && (
            <div className="rounded-md border border-[#E8BDC5] bg-[#FBECEF] px-3 py-2 text-[#9F1D35]">
              {errorMsg}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#DDE4E5] bg-white px-4 font-medium text-[#1B2326] transition-colors hover:bg-[#F5F7F7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#1F5C66] px-4 font-medium text-white transition-colors hover:bg-[#153F46] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1F5C66] disabled:opacity-55"
            >
              {submitting && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>{submitting ? 'Geocoding & Creating...' : 'Create Shipment'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
