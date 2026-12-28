"""The municipalities where Adam works, as one small GeoJSON file for the portal's map.

usage: python fetch.py divisions division_area id,names,subtype,class,country,geometry
       python areas.py <dir with division_area.parquet> <output dir>
Data: (c) OpenStreetMap contributors, Overture Maps Foundation (ODbL).
"""
import json
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely.geometry import box, mapping

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
AREA = box(17.80, 59.32, 18.62, 59.60)
WANTED = {"Täby kommun": "taby", "Österåkers kommun": "osteraker", "Vallentuna kommun": "vallentuna", "Vaxholms kommun": "vaxholm", "Upplands Väsby kommun": "upplands-vasby"}

t = pq.read_table(SRC / "division_area.parquet")
rows = zip(t["names"].to_pylist(), t["subtype"].to_pylist(), t["class"].to_pylist(), shapely.from_wkb(t["geometry"].to_pylist()))
found = {WANTED[n["primary"]]: g for n, s, c, g in rows if s == "county" and c == "land" and n["primary"] in WANTED}
assert len(found) == len(WANTED), found.keys()


def feature(id, part, g):
    g = shapely.set_precision(g, 1e-4)
    return {"type": "Feature", "properties": {"id": id, "part": part}, "geometry": json.loads(json.dumps(mapping(g)), parse_float=lambda s: round(float(s), 4))}


feats = []
for id in WANTED.values():
    # Simplified together with its own water, so no hairline remains between neighbours at this scale.
    g = shapely.make_valid(found[id].simplify(0.0006))
    g = shapely.MultiPolygon([p for p in getattr(g, "geoms", [g]) if p.geom_type == "Polygon" and p.area > 1e-5])
    inside = shapely.make_valid(g.intersection(AREA))
    # The line leaves the map where the area does, instead of following the map's edge.
    line = g.boundary.intersection(AREA)
    feats += [feature(id, "ground", inside), feature(id, "border", line)]
    b, c = inside.bounds, inside.representative_point()
    print(f'  "{id}": {{ bounds: [{", ".join(f"{x:.3f}" for x in b)}], label: [{c.x:.3f}, {c.y:.3f}] }},')
p = OUT / "areas.json"
p.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":")))
print(p.stat().st_size // 1024, "KB")
