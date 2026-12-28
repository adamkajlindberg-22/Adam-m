/** The municipalities where Adam works. Written by tools/map/areas.py together with public/map/areas.json. */
export const AREAS = {
  taby: { name: "Täby", bounds: [17.982, 59.412, 18.154, 59.511], label: [18.071, 59.462] },
  osteraker: { name: "Österåker", bounds: [18.122, 59.4, 18.62, 59.6], label: [18.418, 59.5] },
  vallentuna: { name: "Vallentuna", bounds: [17.968, 59.486, 18.437, 59.6], label: [18.152, 59.543] },
  vaxholm: { name: "Vaxholm", bounds: [18.122, 59.352, 18.45, 59.451], label: [18.292, 59.4] },
  "upplands-vasby": { name: "Upplands Väsby", bounds: [17.8, 59.457, 18.015, 59.576], label: [17.899, 59.517] },
} as const satisfies Record<string, { name: string; bounds: [number, number, number, number]; label: [number, number] }>;
export type AreaId = keyof typeof AREAS;
export const AREA_IDS = Object.keys(AREAS) as AreaId[];
