"""Turns raw Overture layers into three small GeoJSON files for the portal's own map style.

usage: python build.py <dir with parquet files> <output dir>
Data: (c) OpenStreetMap contributors, Overture Maps Foundation (ODbL). ESA WorldCover for land cover.
"""
import json
import sys
from pathlib import Path

import pyarrow.parquet as pq
import shapely
from shapely.geometry import box, mapping
from shapely.ops import linemerge, unary_union

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
AREA = box(17.80, 59.32, 18.62, 59.60)
COS = 0.509  # cos(59.4 deg): one degree east is half a degree north on the ground


def load(name):
    t = pq.read_table(SRC / f"{name}.parquet")
    cols = {c: t[c].to_pylist() for c in t.column_names if c not in ("geometry", "bbox")}
    geo = shapely.from_wkb(t["geometry"].to_pylist())
    return cols, geo


def rounded(g, nd=5):
    return json.loads(json.dumps(mapping(shapely.set_precision(g, 10**-nd))), parse_float=lambda s: round(float(s), nd))


def write(name, feats):
    p = OUT / f"{name}.json"
    p.write_text(json.dumps({"type": "FeatureCollection", "features": feats}, separators=(",", ":")))
    print(name, len(feats), "features", p.stat().st_size // 1024, "KB")


def polys(g):
    g = shapely.make_valid(g)
    return [p for p in getattr(g, "geoms", [g]) if p.geom_type in ("Polygon", "MultiPolygon")]


cols, geo = load("water")
keep = []
for st, cl, g in zip(cols["subtype"], cols["class"], geo):
    if g.geom_type.endswith("Polygon") and st in ("ocean", "lake", "river", "water", "reservoir", "physical", "canal"):
        if st == "physical" and cl not in ("bay", "strait"):
            continue
        keep += polys(g.intersection(AREA))
water = unary_union(keep)
print("water share of area", round(water.area / AREA.area, 3))
parts = [p for p in polys(water) for p in getattr(p, "geoms", [p])]
parts = [p for p in parts if p.area > 6e-6]
simp = []
for p in parts:
    q = shapely.make_valid(p.simplify(0.00011))
    for r in polys(q):
        for s in getattr(r, "geoms", [r]):
            holes = [h for h in s.interiors if shapely.Polygon(h).area > 1.2e-7]
            simp.append(shapely.Polygon(s.exterior, holes))
write("water", [{"type": "Feature", "properties": {}, "geometry": rounded(p)} for p in simp])

cols, geo = load("land_cover")
forest = unary_union([p for st, g in zip(cols["subtype"], geo) if st == "forest" for p in polys(g.intersection(AREA))])
forest = shapely.make_valid(forest.simplify(0.00035)).difference(water)
fp = [p for q in polys(forest) for p in getattr(q, "geoms", [q]) if p.area > 8e-6]
fp = [shapely.Polygon(p.exterior, [h for h in p.interiors if shapely.Polygon(h).area > 6e-6]) for p in fp]
write("forest", [{"type": "Feature", "properties": {}, "geometry": rounded(p, 4)} for p in fp])

cols, geo = load("segment")
rank = {"motorway": 1, "trunk": 1, "primary": 2, "secondary": 2, "tertiary": 3, "standard_gauge": 4, "light_rail": 4, "narrow_gauge": 4}
by = {}
for cl, g in zip(cols["class"], geo):
    if cl in rank and g.geom_type == "LineString":
        by.setdefault(rank[cl], []).append(g.intersection(AREA))
feats = []
for r, ls in sorted(by.items()):
    ls = [x for g in ls for x in getattr(g, "geoms", [g]) if x.geom_type == "LineString" and not x.is_empty]
    m = linemerge(ls)
    m = shapely.simplify(m, 0.0001)
    lines = [l for l in getattr(m, "geoms", [m]) if l.length > (0.0012 if r < 3 else 0.004)]
    feats.append({"type": "Feature", "properties": {"rank": r}, "geometry": rounded(shapely.MultiLineString(lines))})
write("roads", feats)

# Buildings only near the listings, so the camera has something to land in. Coordinates come from a file
# that stays outside version control: [[lon, lat], ...]
pts = json.loads((SRC / "points.json").read_text()) if (SRC / "points.json").exists() else []
if pts:
    from shapely import affinity

    zone = unary_union([affinity.scale(shapely.Point(x, y).buffer(0.0052), 1 / COS, 1) for x, y in pts])
    cols, geo = load("building")
    feats = []
    for h, n, g in zip(cols["height"], cols["num_floors"], geo):
        if not g.intersects(zone):
            continue
        g = g.simplify(0.000008)
        if g.is_empty or g.area < 3e-9:
            continue
        # Unknown heights get two storeys. Measured heights are kept as they are.
        feats.append({"type": "Feature", "properties": {"h": round(h or (n or 2) * 3.1, 1)}, "geometry": rounded(g, 6)})
    write("buildings", feats)
