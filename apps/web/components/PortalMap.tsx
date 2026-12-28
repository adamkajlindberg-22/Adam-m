"use client";
import { useEffect, useRef, useState } from "react";
import type { Map as MapLibre, Marker, StyleSpecification } from "maplibre-gl";
import { themes, type Light } from "@ljuset/design";
import { asset } from "@/lib/asset";
import { useNear, useReducedMotion } from "@/lib/hooks";
import { useLight } from "@/lib/light-store";
import { useWords } from "@/lib/words";
import css from "./PortalMap.module.css";

export interface MapPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

interface Props {
  points: MapPoint[];
  /** The point the camera is at. Undefined shows them all. */
  active?: string;
  onSelect?: (id: string) => void;
  /** Lets the visitor move the map. Zoom needs two fingers or the buttons, so the page always scrolls. */
  interactive?: boolean;
  /** Keeps the active point clear of a card that passes over the map: to the right of it, or below it on a phone. */
  besideCard?: boolean;
  className?: string;
}

const style = (light: Light): StyleSpecification => {
  const c = themes[light].map;
  const source = (name: string) => ({ type: "geojson" as const, data: new URL(asset(`map/${name}.json`), document.baseURI).href });
  return {
    version: 8,
    sources: {
      water: source("water"),
      forest: source("forest"),
      roads: source("roads"),
      buildings: source("buildings"),
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "forest", type: "fill", source: "forest", paint: { "fill-color": c.forest } },
      { id: "water", type: "fill", source: "water", paint: { "fill-color": c.water } },
      {
        id: "roads",
        type: "line",
        source: "roads",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": c.road,
          "line-opacity": ["match", ["get", "rank"], 4, 0.55, 1],
          "line-width": ["interpolate", ["exponential", 1.6], ["zoom"], 9, ["match", ["get", "rank"], 1, 1.4, 2, 0.9, 0.3], 16, ["match", ["get", "rank"], 1, 16, 2, 11, 3, 7, 3]],
        },
      },
      {
        id: "buildings",
        type: "fill-extrusion",
        source: "buildings",
        minzoom: 12.5,
        paint: {
          "fill-extrusion-color": c.building,
          "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 12.5, 0, 14.2, ["get", "h"]],
          "fill-extrusion-opacity": light === "night" || light === "dusk" ? 0.55 : 0.9,
        },
      },
    ],
  };
};

/** The library's own rules, fetched together with the map and not before. */
const styles = () =>
  new Promise<void>((done, fail) => {
    const href = asset("vendor/maplibre-gl.css");
    if (document.querySelector(`link[href="${href}"]`)) return done();
    const link = Object.assign(document.createElement("link"), { rel: "stylesheet", href, onload: () => done(), onerror: () => fail(new Error("map styles")) });
    document.head.append(link);
  });

const recolour = (map: MapLibre, light: Light) => {
  const c = themes[light].map;
  map.setPaintProperty("land", "background-color", c.land);
  map.setPaintProperty("forest", "fill-color", c.forest);
  map.setPaintProperty("water", "fill-color", c.water);
  map.setPaintProperty("roads", "line-color", c.road);
  map.setPaintProperty("buildings", "fill-extrusion-color", c.building);
  map.setPaintProperty("buildings", "fill-extrusion-opacity", light === "night" || light === "dusk" ? 0.55 : 0.9);
};

export function PortalMap({ points, active, onSelect, interactive, besideCard, className }: Props) {
  const { say } = useWords();
  // The map is built once, in the language the page had then.
  const words = useRef(say.map);
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const markers = useRef(new Map<string, Marker>());
  const near = useNear(box);
  const reduced = useReducedMotion();
  const light: Light = useLight()?.phase ?? "day";
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  const select = useRef(onSelect);
  const start = useRef({ light, points, active, interactive });
  useEffect(() => {
    select.current = onSelect;
    start.current = { light, points, active, interactive };
  });

  useEffect(() => {
    if (!near || !box.current) return;
    let gone = false;
    let made: MapLibre | undefined;
    const pins = markers.current;
    void (async () => {
      try {
        const [gl] = await Promise.all([import("maplibre-gl"), styles()]);
        if (gone || !box.current) return;
        gl.setWorkerUrl(new URL(asset("vendor/maplibre-gl-worker.js"), document.baseURI).href);
        const s = start.current;
        const at = s.points.find((p) => p.id === s.active);
        made = new gl.Map({
          container: box.current,
          style: style(s.light),
          interactive: !!s.interactive,
          cooperativeGestures: !!s.interactive,
          attributionControl: false,
          maxBounds: [17.8, 59.32, 18.62, 59.6],
          minZoom: 8.5,
          maxZoom: 16.5,
          pitch: at ? 55 : 30,
          center: at ? [at.lng, at.lat] : undefined,
          zoom: at ? 14.4 : undefined,
          bounds: at ? undefined : bounds(s.points),
          fitBoundsOptions: { padding: 70 },
          locale: { "CooperativeGesturesHandler.WindowsHelpText": words.current.windows, "CooperativeGesturesHandler.MacHelpText": words.current.mac, "CooperativeGesturesHandler.MobileHelpText": words.current.touch, "NavigationControl.ZoomIn": words.current.zoomIn, "NavigationControl.ZoomOut": words.current.zoomOut },
        });
        map.current = made;
        if (s.interactive) made.addControl(new gl.NavigationControl({ showCompass: false }), "bottom-right");
        for (const p of s.points) {
          const el = document.createElement(select.current ? "button" : "div");
          el.className = css.pin!;
          el.dataset.id = p.id;
          const dot = document.createElement("i");
          const name = document.createElement("span");
          name.textContent = p.label;
          el.append(dot, name);
          if (select.current) el.addEventListener("click", () => select.current?.(p.id));
          pins.set(p.id, new gl.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(made));
        }
        made.once("load", () => !gone && setState("ready"));
        made.on("error", (e) => console.warn("map", e.error?.message));
      } catch (error) {
        // No WebGL, or the file did not arrive. The addresses are in the list beside the map.
        console.warn("map", error);
        if (!gone) setState("failed");
      }
    })();
    return () => {
      gone = true;
      made?.remove();
      map.current = null;
      pins.clear();
    };
  }, [near]);

  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready") return;
    const p = points.find((x) => x.id === active);
    for (const [id, marker] of markers.current) marker.getElement().dataset.active = String(id === active);
    if (p) {
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      const offset: [number, number] = !besideCard ? [0, 0] : w >= 768 ? [Math.min(220, w * 0.16), 0] : [0, h * 0.24];
      const view = { center: [p.lng, p.lat] as [number, number], zoom: 14.6, pitch: 58, bearing: -18, offset };
      if (reduced) m.easeTo({ ...view, duration: 0 });
      else m.flyTo({ ...view, duration: 2600, curve: 1.5, essential: true });
    } else m.fitBounds(bounds(points)!, { padding: 70, pitch: 30, bearing: 0, duration: reduced ? 0 : 1800 });
  }, [active, points, reduced, state, besideCard]);

  useEffect(() => {
    if (map.current && state === "ready") recolour(map.current, light);
  }, [light, state]);

  return (
    <div className={`${css.map} ${className ?? ""}`} data-state={state}>
      <div ref={box} className={css.canvas} role="region" aria-label={say.homes.map} />
      {state === "failed" && <p className={css.failed}>{say.entrance.place.unavailable}</p>}
    </div>
  );
}

function bounds(points: MapPoint[]): [[number, number], [number, number]] | undefined {
  if (!points.length) return undefined;
  const lng = points.map((p) => p.lng);
  const lat = points.map((p) => p.lat);
  return [
    [Math.min(...lng), Math.min(...lat)],
    [Math.max(...lng), Math.max(...lat)],
  ];
}

