"use client";
import { useEffect, useRef, useState } from "react";
import type { FilterSpecification, Map as MapLibre, Marker, StyleSpecification } from "maplibre-gl";
import { themes, type Light } from "@ljuset/design";
import { AREA_IDS, AREAS, type AreaId } from "@/lib/areas";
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

/** West, south, east and north of what the map's own files cover. */
export const MAP_AREA: [number, number, number, number] = [17.8, 59.32, 18.62, 59.6];
/** All five areas, with a little of what surrounds them. */
const WHOLE: [number, number, number, number] = [17.83, 59.36, 18.52, 59.59];

interface Props {
  points: MapPoint[];
  /** The point the camera is at. Undefined shows them all. */
  active?: string;
  onSelect?: (id: string) => void;
  /** Lets the visitor move the map. Zoom needs two fingers or the buttons, so the page always scrolls. */
  interactive?: boolean;
  /** Keeps the points clear of a card that lies on the map: to the right of it, or above it on a phone. */
  besideCard?: boolean;
  /** Draws Adam's areas. One of them can be lifted out, and the camera then shows the whole of it. */
  areas?: boolean;
  area?: AreaId;
  /** Seen from high up. The map only has houses around the homes Adam has out, so anywhere else it is water and forest that say where one is. */
  high?: boolean;
  /** Seen straight from above, for placing something. The camera then stays where Adam puts it. */
  flat?: boolean;
  /** Tells where the map was pressed. */
  onPick?: (lat: number, lng: number) => void;
  className?: string;
}

const chosen = (area?: AreaId) => ["all", ["==", ["get", "part"], "ground"], ["==", ["get", "id"], area ?? ""]] as FilterSpecification;

const style = (light: Light, areas?: boolean, area?: AreaId): StyleSpecification => {
  const c = themes[light].map;
  const source = (name: string) => ({ type: "geojson" as const, data: new URL(asset(`map/${name}.json`), document.baseURI).href });
  return {
    version: 8,
    sources: {
      water: source("water"),
      forest: source("forest"),
      roads: source("roads"),
      buildings: source("buildings"),
      ...(areas && { areas: source("areas") }),
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": c.land } },
      { id: "forest", type: "fill", source: "forest", paint: { "fill-color": c.forest } },
      ...(areas ? [{ id: "area", type: "fill" as const, source: "areas", filter: chosen(area), paint: { "fill-color": themes[light].accent, "fill-opacity": 0.38 } }] : []),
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
      ...(areas ? [{ id: "borders", type: "line" as const, source: "areas", filter: ["==", ["get", "part"], "border"] as FilterSpecification, paint: { "line-color": themes[light].ink, "line-opacity": 0.55, "line-width": 1.25, "line-dasharray": [3, 2.5] } }] : []),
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
  if (map.getLayer("area")) {
    map.setPaintProperty("area", "fill-color", themes[light].accent);
    map.setPaintProperty("borders", "line-color", themes[light].ink);
  }
  map.setPaintProperty("buildings", "fill-extrusion-color", c.building);
  map.setPaintProperty("buildings", "fill-extrusion-opacity", light === "night" || light === "dusk" ? 0.55 : 0.9);
};

export function PortalMap({ points, active, onSelect, interactive, besideCard, areas, area, high, flat, onPick, className }: Props) {
  const { say } = useWords();
  // The map is built once, in the language the page had then.
  // The drawing itself is the region a screen reader finds, so the name is given to it and not to the box around it.
  const words = useRef({ ...say.map, title: areas ? say.agentPage.areaMap : say.homes.map });
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const library = useRef<typeof import("maplibre-gl")>(null);
  const markers = useRef(new Map<string, { marker: Marker; name: HTMLElement }>());
  const moved = useRef(false);
  const near = useNear(box);
  const reduced = useReducedMotion();
  const light: Light = useLight()?.phase ?? "day";
  const [state, setState] = useState<"waiting" | "ready" | "failed">("waiting");
  const answer = useRef({ onSelect, onPick });
  const start = useRef({ light, points, active, interactive, flat, areas, area });
  useEffect(() => {
    answer.current = { onSelect, onPick };
    start.current = { light, points, active, interactive, flat, areas, area };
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
          style: style(s.light, s.areas, s.area),
          interactive: !!s.interactive,
          cooperativeGestures: !!s.interactive,
          attributionControl: false,
          maxBounds: MAP_AREA,
          minZoom: 8.5,
          maxZoom: 16.5,
          pitch: s.flat || s.areas || (besideCard && !at) ? 0 : at ? 55 : 30,
          center: at ? [at.lng, at.lat] : undefined,
          zoom: at ? (high ? 12.2 : 14.4) : undefined,
          bounds: at ? undefined : s.areas ? WHOLE : (bounds(s.points) ?? MAP_AREA),
          fitBoundsOptions: { padding: s.areas || !s.points.length ? 0 : besideCard ? clear(box.current) : 70 },
          locale: { "Map.Title": words.current.title, "CooperativeGesturesHandler.WindowsHelpText": words.current.windows, "CooperativeGesturesHandler.MacHelpText": words.current.mac, "CooperativeGesturesHandler.MobileHelpText": words.current.touch, "NavigationControl.ZoomIn": words.current.zoomIn, "NavigationControl.ZoomOut": words.current.zoomOut },
        });
        map.current = made;
        library.current = gl;
        if (s.interactive) made.addControl(new gl.NavigationControl({ showCompass: false }), "bottom-right");
        if (s.areas)
          for (const id of AREA_IDS) {
            const el = document.createElement("div");
            el.className = css.area!;
            el.dataset.id = id;
            el.textContent = AREAS[id].name;
            // The list beside the map says the same.
            el.setAttribute("aria-hidden", "true");
            new gl.Marker({ element: el, anchor: "center" }).setLngLat([...AREAS[id].label]).addTo(made);
          }
        made.on("click", (e) => answer.current.onPick?.(e.lngLat.lat, e.lngLat.lng));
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
      moved.current = false;
      pins.clear();
    };
  }, [near]);

  // The pins follow the list: a filter takes some away, an edit moves one.
  const pressable = !!onSelect;
  useEffect(() => {
    const m = map.current;
    const gl = library.current;
    if (!m || !gl || state !== "ready") return;
    const pins = markers.current;
    for (const [id, { marker }] of pins) {
      if (points.some((p) => p.id === id)) continue;
      marker.remove();
      pins.delete(id);
    }
    for (const p of points) {
      let pin = pins.get(p.id);
      if (!pin) {
        const el = document.createElement(pressable ? "button" : "div");
        el.className = css.pin!;
        el.dataset.id = p.id;
        const name = document.createElement("span");
        el.append(document.createElement("i"), name);
        if (pressable)
          el.addEventListener("click", (e) => {
            e.stopPropagation();
            answer.current.onSelect?.(p.id);
          });
        pin = { marker: new gl.Marker({ element: el, anchor: "bottom" }).setLngLat([p.lng, p.lat]).addTo(m), name };
        pins.set(p.id, pin);
      }
      pin.name.textContent = p.label;
      pin.name.hidden = !p.label;
      pin.marker.setLngLat([p.lng, p.lat]);
      pin.marker.getElement().dataset.active = String(p.id === active);
    }
  }, [points, active, pressable, state]);

  // Two homes in the same street say their names over each other from high up. The one the page is about goes first, the other is a dot until the camera comes closer.
  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready") return;
    const settle = () => {
      const taken: DOMRect[] = [];
      const pins = [...markers.current].sort(([a], [b]) => Number(b === active) - Number(a === active));
      for (const [, { marker }] of pins) delete marker.getElement().dataset.crowded;
      for (const [, { marker, name }] of pins) {
        const box = name.getBoundingClientRect();
        if (!box.width) continue;
        if (taken.some((t) => box.left < t.right + 4 && box.right > t.left - 4 && box.top < t.bottom + 4 && box.bottom > t.top - 4)) marker.getElement().dataset.crowded = "true";
        else taken.push(box);
      }
    };
    const frame = requestAnimationFrame(settle);
    m.on("moveend", settle);
    return () => {
      cancelAnimationFrame(frame);
      m.off("moveend", settle);
    };
  }, [active, points, state]);

  useEffect(() => {
    const m = map.current;
    if (!m || state !== "ready" || flat) return;
    const p = points.find((x) => x.id === active);
    // The map was made with everything in view. Flying there again would only cost the phone work.
    const there = !moved.current && !p && !area;
    moved.current = true;
    if (areas) {
      m.setFilter("area", chosen(area));
      if (there) return;
      const [w, s, e, n] = area ? AREAS[area].bounds : WHOLE;
      const camera = m.cameraForBounds([w, s, e, n], { padding: area ? 28 : 0, pitch: 0, bearing: 0 });
      if (camera) m.flyTo({ ...camera, pitch: 0, bearing: 0, duration: reduced ? 0 : 1800, essential: true });
      for (const el of m.getContainer().querySelectorAll<HTMLElement>(`.${css.area}`)) el.dataset.active = String(el.dataset.id === area);
      return;
    }
    if (p) {
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      const offset: [number, number] = !besideCard ? [0, 0] : w >= 768 ? [Math.min(220, w * 0.16), 0] : [0, h * -0.16];
      const view = { center: [p.lng, p.lat] as [number, number], zoom: high ? 12.4 : 14.6, pitch: high ? 52 : 58, bearing: -18, offset };
      if (reduced) m.easeTo({ ...view, duration: 0 });
      else m.flyTo({ ...view, duration: 2600, curve: 1.5, essential: true });
    } else if (!there) m.fitBounds(bounds(points) ?? MAP_AREA, { padding: besideCard ? clear(m.getContainer()) : 70, pitch: besideCard ? 0 : 30, bearing: 0, duration: reduced ? 0 : 1800 });
  }, [active, points, reduced, state, besideCard, high, flat, areas, area]);

  useEffect(() => {
    if (map.current && state === "ready") recolour(map.current, light);
  }, [light, state]);

  return (
    <div className={`${css.map} ${className ?? ""}`} data-state={state} data-pick={!!onPick || undefined} data-beside={besideCard || undefined}>
      <div ref={box} className={css.canvas} />
      {state === "failed" && <p className={css.failed}>{say.entrance.place.unavailable}</p>}
    </div>
  );
}

/** Where the pins have room when a card lies on the map: all but the lower left corner, or the upper half of a phone. */
function clear({ clientWidth: w, clientHeight: h }: HTMLElement) {
  return w >= 768 ? { top: 90, bottom: 60, left: 120, right: 120 } : { top: 70, bottom: h * 0.42, left: 36, right: 36 };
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

