"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { SIGNAL_META, ageLabel, colorFor, distanceKm, signalOf, type TrackedTrip } from "./signal";
import { geocode, type Coord } from "./geocode";

const TRUCK_SVG =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h12l3 4v7H3z"/><path d="M15 7v4h3"/><circle cx="7" cy="18" r="1.5"/><circle cx="17" cy="18" r="1.5"/></svg>';

function vehicleIcon(color: string, live: boolean) {
  return L.divIcon({
    className: "ft-divicon",
    html: `<div class="ft-veh${live ? " ft-pulse" : ""}" style="--c:${color}">${TRUCK_SVG}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function stopIcon(color: string, letter: "A" | "B") {
  return L.divIcon({
    className: "ft-divicon",
    html: `<div class="ft-stop ${letter === "B" ? "end" : "start"}" style="--c:${color}">${letter}</div>`,
    iconSize: [26, 26],
    iconAnchor: [13, 13],
  });
}

function vehiclePopup(trip: TrackedTrip, now: number, end: Coord | null): HTMLElement {
  const loc = trip.latestLocation!;
  const wrapper = document.createElement("div");
  wrapper.className = "min-w-52 text-sm";

  const addLine = (value: string, className = "") => {
    const element = document.createElement("p");
    element.className = className;
    element.textContent = value;
    wrapper.appendChild(element);
  };

  addLine(trip.driver.user.name, "font-semibold text-slate-900");
  addLine(`${trip.tripNumber} · ${trip.vehicle.registrationNumber}`, "mt-1 text-xs text-slate-500");
  addLine(`${trip.startLocation} → ${trip.endLocation}`, "mt-1 text-xs text-slate-600");
  addLine(
    `Speed ${loc.speedKph == null ? "—" : `${loc.speedKph.toFixed(0)} km/h`} · ${SIGNAL_META[signalOf(trip, now)].label}`,
    "mt-2 text-xs font-medium text-slate-700",
  );
  if (end) {
    addLine(`${distanceKm([loc.latitude, loc.longitude], end).toFixed(1)} km to ${trip.endLocation}`, "text-xs font-semibold text-blue-700");
  }
  addLine(`Last seen ${ageLabel(loc.recordedAt, now)}`, "text-xs text-slate-500");
  return wrapper;
}

function stopPopup(trip: TrackedTrip, letter: "A" | "B"): HTMLElement {
  const wrapper = document.createElement("div");
  wrapper.className = "text-sm";
  const title = document.createElement("p");
  title.className = "font-semibold text-slate-900";
  title.textContent = letter === "A" ? `Start · ${trip.startLocation}` : `Destination · ${trip.endLocation}`;
  const sub = document.createElement("p");
  sub.className = "mt-1 text-xs text-slate-500";
  sub.textContent = `${trip.tripNumber} · ${trip.driver.user.name} · ${trip.vehicle.registrationNumber}`;
  wrapper.append(title, sub);
  return wrapper;
}

export default function TrackingMap({
  trips,
  now,
  selectedId,
  onSelect,
}: {
  trips: TrackedTrip[];
  now: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const selectableRef = useRef<Map<string, L.Marker>>(new Map());
  const fitKeyRef = useRef("");
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  const [coords, setCoords] = useState<Record<string, Coord>>({});
  const requestedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const map = L.map(container, { scrollWheelZoom: true }).setView([20.5937, 78.9629], 5);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerRef.current = layer;

    return () => {
      selectableRef.current.clear();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, []);

  // Resolve every start and destination name once; results are cached in the browser.
  useEffect(() => {
    const names = new Set<string>();
    trips.forEach((t) => {
      names.add(t.startLocation);
      names.add(t.endLocation);
    });
    names.forEach((name) => {
      if (requestedRef.current.has(name)) return;
      requestedRef.current.add(name);
      void geocode(name).then((c) => {
        if (c) setCoords((prev) => ({ ...prev, [name]: c }));
      });
    });
  }, [trips]);

  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    selectableRef.current.clear();
    const points: Coord[] = [];

    trips.forEach((trip) => {
      const color = colorFor(trip.id);
      const start = coords[trip.startLocation] ?? null;
      const end = coords[trip.endLocation] ?? null;
      const loc = trip.latestLocation;

      if (start) {
        points.push(start);
        L.marker(start, { icon: stopIcon(color, "A") }).bindPopup(() => stopPopup(trip, "A")).addTo(layer);
      }
      if (end) {
        points.push(end);
        L.marker(end, { icon: stopIcon(color, "B") }).bindPopup(() => stopPopup(trip, "B")).addTo(layer);
      }
      if (start && end) {
        L.polyline([start, end], { color, weight: 3, dashArray: "6 8", opacity: 0.6 }).addTo(layer);
      }

      if (loc) {
        const position: Coord = [loc.latitude, loc.longitude];
        points.push(position);
        const live = signalOf(trip, now) === "live";
        const marker = L.marker(position, { icon: vehicleIcon(color, live), zIndexOffset: 500 })
          .bindPopup(() => vehiclePopup(trip, now, end))
          .on("click", () => onSelectRef.current(trip.id))
          .addTo(layer);
        selectableRef.current.set(trip.id, marker);
      } else if (start) {
        const marker = L.marker(start, { icon: stopIcon(color, "A") }).addTo(layer);
        selectableRef.current.set(trip.id, marker);
      }
    });

    const fitKey = `${trips.map((t) => t.id).sort().join(",")}|${points.length}`;
    if (fitKey !== fitKeyRef.current && points.length > 0) {
      fitKeyRef.current = fitKey;
      if (points.length === 1) map.setView(points[0], 13);
      else map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 13 });
    }
  }, [trips, now, coords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;
    const marker = selectableRef.current.get(selectedId);
    if (!marker) return;
    map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 13), { duration: 0.6 });
    marker.openPopup();
  }, [selectedId]);

  return (
    <>
      <style jsx global>{`
        .ft-divicon { background: transparent; border: 0; }
        .ft-veh {
          width: 34px; height: 34px; border-radius: 9999px;
          background: var(--c); border: 3px solid #fff;
          box-shadow: 0 2px 10px rgb(15 23 42 / 45%);
          display: flex; align-items: center; justify-content: center;
          position: relative; color: #fff;
        }
        .ft-veh svg { width: 16px; height: 16px; }
        .ft-pulse::after {
          content: ""; position: absolute; inset: -6px; border-radius: 9999px;
          border: 2px solid var(--c); animation: ft-ping 1.8s ease-out infinite;
        }
        @keyframes ft-ping {
          0% { transform: scale(0.8); opacity: 0.9; }
          100% { transform: scale(1.8); opacity: 0; }
        }
        .ft-stop {
          width: 26px; height: 26px; border-radius: 7px;
          border: 3px solid var(--c); background: #fff; color: var(--c);
          font: 700 12px/20px system-ui, sans-serif; text-align: center;
          box-shadow: 0 1px 6px rgb(15 23 42 / 35%);
        }
        .ft-stop.end { background: var(--c); color: #fff; }
      `}</style>
      <div ref={containerRef} className="h-full w-full" />
    </>
  );
}
