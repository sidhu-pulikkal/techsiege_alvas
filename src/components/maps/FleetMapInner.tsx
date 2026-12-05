'use client';

import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { memo, useEffect, useRef } from 'react';
import { COMMODITIES } from '@/config/commodities';
import { RiskLevel, Shipment, TwinSnapshot } from '@/lib/types';

interface FleetMapItem {
  shipment: Shipment;
  snapshot: TwinSnapshot;
}

interface FleetEntry {
  routeRef: Shipment['route'];
  polyline: L.Polyline;
  origin: L.Marker;
  dest: L.Marker;
  truck: L.Marker;
  styleKey: string;
  iconKey: string;
  popupKey: string;
}

const RISK_COLORS: Record<RiskLevel, string> = {
  Good: '#1F7A54',
  Watch: '#9A6700',
  'At risk': '#C05621',
  Critical: '#B91C1C',
};

function createTruckIcon(risk: RiskLevel, headingDeg: number, selected: boolean) {
  const color = RISK_COLORS[risk];
  const border = selected ? '#153F46' : '#FFFFFF';
  const size = selected ? 32 : 26;
  const safeHeading = Number.isFinite(headingDeg) ? headingDeg : 0;
  return L.divIcon({
    className: 'chillguard-truck-icon',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};border:2px solid ${border};box-shadow:0 1px 4px rgba(27,35,38,0.28);display:flex;align-items:center;justify-content:center;">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" style="transform:rotate(${safeHeading}deg)">
        <path d="M12 3l6 15-6-3-6 3 6-15z" fill="#FFFFFF"/>
      </svg>
    </div>`,
  });
}

function createPinIcon(color: string) {
  return L.divIcon({
    className: 'chillguard-pin-icon',
    iconSize: [12, 12],
    iconAnchor: [6, 6],
    html: `<div style="width:12px;height:12px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;box-shadow:0 1px 3px rgba(27,35,38,0.24);"></div>`,
  });
}

function createPopupElement(lines: { text: string; bold?: boolean; muted?: boolean }[]) {
  const wrapper = document.createElement('div');
  wrapper.className = 'space-y-1 text-xs text-[#1B2326]';
  for (const line of lines) {
    const row = document.createElement('div');
    if (line.bold) row.className = 'font-semibold text-[#1B2326]';
    if (line.muted) row.className = 'text-[11px] text-[#627075]';
    row.textContent = line.text;
    wrapper.appendChild(row);
  }
  return wrapper;
}

function FleetMapInner({
  items,
  selectedShipmentId,
  onSelectShipment,
}: {
  items: FleetMapItem[];
  selectedShipmentId: string;
  onSelectShipment: (id: string) => void;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const entriesRef = useRef<Map<string, FleetEntry>>(new Map());
  const onSelectRef = useRef(onSelectShipment);

  useEffect(() => {
    onSelectRef.current = onSelectShipment;
  }, [onSelectShipment]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const mapNode = document.createElement('div');
    mapNode.className = 'cg-map-surface h-[340px] w-full rounded-md';
    host.appendChild(mapNode);

    const map = L.map(mapNode, {
      center: [16.8, 76.5],
      zoom: 5,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    const entries = entriesRef.current;
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      entries.clear();
      group.clearLayers();
      map.remove();
      mapNode.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;

    const entries = entriesRef.current;
    const activeIds = new Set(items.map((it) => it.shipment.id));

    for (const [id, entry] of entries.entries()) {
      const currentItem = items.find((it) => it.shipment.id === id);
      if (!activeIds.has(id) || currentItem?.shipment.route !== entry.routeRef) {
        group.removeLayer(entry.polyline);
        group.removeLayer(entry.origin);
        group.removeLayer(entry.dest);
        group.removeLayer(entry.truck);
        entries.delete(id);
      }
    }

    for (const { shipment, snapshot } of items) {
      const isSelected = shipment.id === selectedShipmentId;
      const color = RISK_COLORS[snapshot.riskLevel];
      const commodity = COMMODITIES[shipment.commodityId];
      const styleKey = `${isSelected}:${color}:${shipment.route.source}`;
      const iconKey = `${snapshot.riskLevel}:${snapshot.position.headingDeg}:${isSelected}`;
      const progressPct = Math.round(snapshot.position.progress * 100);
      const popupKey = `${snapshot.riskLevel}:${snapshot.qualityIndex.toFixed(1)}:${
        snapshot.latestTemp?.toFixed(1) ?? 'N/A'
      }:${snapshot.speedKmh}:${progressPct}`;

      let entry = entries.get(shipment.id);

      if (!entry) {
        const polyline = L.polyline(shipment.route.coordinates, {
          color: isSelected ? color : '#3E667D',
          weight: isSelected ? 3.5 : 2,
          opacity: isSelected ? 0.9 : 0.45,
          dashArray: shipment.route.source === 'FALLBACK' ? '6 6' : undefined,
        }).addTo(group);

        const origin = L.marker([shipment.origin.lat, shipment.origin.lon], {
          icon: createPinIcon('#3E667D'),
          title: `Origin: ${shipment.origin.name}`,
        })
          .bindPopup(
            createPopupElement([{ text: `Origin: ${shipment.origin.name}`, bold: true }])
          )
          .addTo(group);

        const dest = L.marker(
          [shipment.destination.lat, shipment.destination.lon],
          {
            icon: createPinIcon('#153F46'),
            title: `Destination: ${shipment.destination.name}`,
          }
        )
          .bindPopup(
            createPopupElement([
              { text: `Destination: ${shipment.destination.name}`, bold: true },
            ])
          )
          .addTo(group);

        const truck = L.marker([snapshot.position.lat, snapshot.position.lon], {
          icon: createTruckIcon(
            snapshot.riskLevel,
            snapshot.position.headingDeg,
            isSelected
          ),
          title: `${shipment.id} - ${commodity.name}`,
        })
          .on('click', () => onSelectRef.current(shipment.id))
          .bindPopup(
            createPopupElement([
              { text: `${shipment.id} - ${commodity.name}`, bold: true },
              {
                text: `Status: ${snapshot.riskLevel} (QI ${snapshot.qualityIndex.toFixed(1)})`,
              },
              {
                text: `Temp: ${snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C | Speed ${snapshot.speedKmh} km/h`,
              },
              {
                text: `Position: SIMULATED (${progressPct}% route complete)`,
                muted: true,
              },
            ])
          )
          .addTo(group);

        entry = {
          routeRef: shipment.route,
          polyline,
          origin,
          dest,
          truck,
          styleKey,
          iconKey,
          popupKey,
        };
        entries.set(shipment.id, entry);
      } else {
        entry.truck.setLatLng([snapshot.position.lat, snapshot.position.lon]);

        if (entry.styleKey !== styleKey) {
          entry.polyline.setStyle({
            color: isSelected ? color : '#3E667D',
            weight: isSelected ? 3.5 : 2,
            opacity: isSelected ? 0.9 : 0.45,
          });
          entry.styleKey = styleKey;
        }

        if (entry.iconKey !== iconKey) {
          entry.truck.setIcon(
            createTruckIcon(
              snapshot.riskLevel,
              snapshot.position.headingDeg,
              isSelected
            )
          );
          entry.iconKey = iconKey;
        }

        if (entry.popupKey !== popupKey) {
          entry.truck.setPopupContent(
            createPopupElement([
              { text: `${shipment.id} - ${commodity.name}`, bold: true },
              {
                text: `Status: ${snapshot.riskLevel} (QI ${snapshot.qualityIndex.toFixed(1)})`,
              },
              {
                text: `Temp: ${snapshot.latestTemp?.toFixed(1) ?? 'N/A'}°C | Speed ${snapshot.speedKmh} km/h`,
              },
              {
                text: `Position: SIMULATED (${progressPct}% route complete)`,
                muted: true,
              },
            ])
          );
          entry.popupKey = popupKey;
        }
      }
    }
  }, [items, selectedShipmentId]);

  return (
    <div
      ref={hostRef}
      className="h-[340px] w-full overflow-hidden rounded-md border border-[#DDE4E5] bg-[#EDF1F1]"
    />
  );
}

export default memo(FleetMapInner);
