"""Build the illustrated atlas background from the bundled PMTiles.

Run with Python packages pmtiles and mapbox-vector-tile installed.
The atlas uses an equirectangular screen projection. Keep atlas-layout.js as
the source of the crop and keep the screen dimensions in sync with atlas.js.
"""
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
from math import asinh, cos, pi, radians, tan
import gzip
import re
import sys

from mapbox_vector_tile import decode
from pmtiles.reader import MemorySource, Reader
import numpy as np
from shapely.geometry import Polygon, box, shape
from shapely.ops import linemerge, unary_union
from shapely import make_valid, transform

ROOT = Path(__file__).resolve().parents[1]
REGIONS = {
    'tokio': (720, ('tokio',), 'tokyo'),
    'kioto': (880, ('kioto',), 'kyoto'),
    'kansai': (720, ('osaka', 'kobe', 'nara', 'minoh'), 'kansai'),
}
region = sys.argv[1]
HEIGHT, archive_names, filename = REGIONS[region]
WIDTH = 1320
layout = (ROOT / 'maps/atlas-layout.js').read_text()
pattern = rf'{region}:.*?bounds: \[([^\]]+)\]'
south, west, north, east = map(float, re.search(pattern, layout, re.S)[1].split(','))
lat_center, lon_center = (south + north) / 2, (west + east) / 2
aspect = cos(radians(lat_center))
scale = min((WIDTH - 135) / ((east - west) * aspect), (HEIGHT - 108) / (north - south))
frame = box(0, 0, WIDTH, HEIGHT)
zoom = 13
count = 2**zoom

def tile_x(longitude):
    return (longitude + 180) / 360 * count

def tile_y(latitude):
    return (1 - asinh(tan(radians(latitude))) / pi) / 2 * count

def tile_projection(tile_x_index, tile_y_index, extent, z=zoom):
    tile_count = 2**z
    def project(x, y):
        lon = (tile_x_index + x / extent) / tile_count * 360 - 180
        lat = np.degrees(np.arctan(np.sinh(pi * (1 - 2 * (tile_y_index + y / extent) / tile_count))))
        return WIDTH / 2 + (lon - lon_center) * aspect * scale, HEIGHT / 2 - (lat - lat_center) * scale
    return project

def parts(geom, type_name):
    if geom.is_empty:
        return
    if geom.geom_type == type_name:
        yield geom
    elif hasattr(geom, 'geoms'):
        for part in geom.geoms:
            yield from parts(part, type_name)

def path(points, close=False):
    pts = []
    for x, y in points:
        point = (round(x, 1), round(y, 1))
        if not pts or pts[-1] != point:
            pts.append(point)
    if len(pts) < (3 if close else 2):
        return ''
    return 'M' + ' '.join(f'{x:g},{y:g}' for x, y in pts) + ('Z' if close else '')

def classify(layer, feature):
    props = feature['properties']
    kind, detail = props.get('kind'), props.get('kind_detail', '')
    geom_type = feature['geometry']['type']
    if layer == 'landuse':
        if kind in {'park','garden','wood','forest','grass','cemetery','recreation_ground','zoo'}:
            return 'green'
        if kind in {'residential','commercial','industrial','university','school','pedestrian'}:
            return 'urban'
    if layer == 'water':
        if 'Polygon' in geom_type and kind not in {'fountain','swimming_pool'}:
            return 'water'
        if 'LineString' in geom_type and kind in {'river','canal','stream'}:
            return 'stream'
    if layer == 'roads':
        if kind == 'rail' and detail in {'rail','light_rail','monorail'}:
            return 'rail'
        if detail.endswith('_link'):
            return None
        if kind == 'highway' or detail in {'trunk','primary'}:
            return 'main'
        if kind in {'major_road','minor_road'}:
            return 'minor'
    return None

def polygon_data(geoms, min_area, tolerance):
    valid = [make_valid(g) if not g.is_valid else g for g in geoms]
    merged = unary_union(valid).intersection(frame).simplify(tolerance, preserve_topology=True)
    chunks = []
    for polygon in parts(merged, 'Polygon'):
        if polygon.area < min_area:
            continue
        chunks.append(path(polygon.exterior.coords, close=True))
        chunks += [path(ring.coords, close=True) for ring in polygon.interiors if Polygon(ring).area >= min_area]
    return ''.join(chunks)

def line_data(geoms, min_length, tolerance):
    unique = unary_union(geoms)
    if unique.geom_type in {'MultiLineString','GeometryCollection'}:
        lines = list(parts(unique, 'LineString'))
        unique = linemerge(lines) if lines else unique
    clipped = unique.intersection(frame).simplify(tolerance, preserve_topology=False)
    return ''.join(path(line.coords) for line in parts(clipped, 'LineString') if line.length >= min_length)

def build():
    archives = [
        Reader(MemorySource(b''.join(p.read_bytes() for p in sorted((ROOT/'geo').glob(name+'-*.part')))))
        for name in archive_names
    ]

    @lru_cache(maxsize=64)
    def read_tile(z, x, y):
        for archive in archives:
            raw = archive.get(z, x, y)
            if raw:
                return decode(gzip.decompress(raw), default_options={'y_coord_down': True})
        return {}

    lon_span = WIDTH / (scale * aspect) / 2
    lat_span = HEIGHT / scale / 2
    groups = defaultdict(list)
    coverage = []
    for x in range(int(tile_x(lon_center-lon_span)), int(tile_x(lon_center+lon_span))+1):
        for y in range(int(tile_y(lat_center+lat_span)), int(tile_y(lat_center-lat_span))+1):
            child_projection = tile_projection(x, y, 1)
            tile_frame = box(*child_projection(0,0), *child_projection(1,1))
            for z in range(zoom, 8, -1):
                parent_x, parent_y = x >> (zoom-z), y >> (zoom-z)
                tile = read_tile(z, parent_x, parent_y)
                if tile:
                    break
            if not tile:
                continue
            coverage.append(tile_frame)
            extent = next(iter(tile.values()))['extent']
            project = tile_projection(parent_x, parent_y, extent, z)
            for layer in ('landuse','water','roads'):
                for feature in tile.get(layer, {}).get('features', []):
                    group = classify(layer, feature)
                    if not group:
                        continue
                    geo = transform(shape(feature['geometry']), project, interleaved=False)
                    if not geo.is_valid:
                        geo = make_valid(geo)
                    cropped = geo.intersection(tile_frame)
                    if not cropped.is_empty:
                        groups[group].append(cropped)

    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {WIDTH} {HEIGHT}">',
           '<title>Calles, parques y agua</title>',
           '<desc>Extracto del mapa Protomaps de la guía, basado en OpenStreetMap y Natural Earth.</desc>',
           '<defs><pattern id="ripples" width="25" height="15" patternUnits="userSpaceOnUse"><path d="M2 4q2 -1 5 0m8 6q2 -1 5 0" stroke="#6f9da8" fill="none" opacity=".27" stroke-width=".65"/></pattern></defs>']
    partial = not unary_union(coverage).covers(frame)
    if partial:
        # Blend the edge of the data into the paper where an outer district
        # falls outside every bundled archive.
        outline = unary_union(coverage).buffer(-5)
        mask_path = ''.join(path(p.exterior.coords, close=True) for p in parts(outline, 'Polygon'))
        svg += ['<defs><filter id="soft-edge"><feGaussianBlur stdDeviation="11"/></filter>',
                '<mask id="coverage" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">',
                f'<path fill="white" filter="url(#soft-edge)" d="{mask_path}"/></mask></defs>',
                '<g mask="url(#coverage)">']
    if region == 'tokio':
        soil, green, water, bank = '#e4d5b6', '#bfce9a', '#a6cdd6', ''
        road, street, rail, river = '#be9a70', '#c6ac88', '#847f73', '#80aebc'
    else:
        soil, green, water = '#e2cfac', '#c6d4a1', '#9fcbd6'
        bank = ' stroke="#7eaab6" stroke-width=".65" stroke-opacity=".78"'
        road, street, rail, river = '#a68259', '#bc9e76', '#737470', '#72a8bb'
    for name, color, area, tolerance in (
        ('urban',soil,10,.65),('green',green,3,.65),('water',water,2,.52),
    ):
        data = polygon_data(groups[name],area,tolerance)
        shore = bank if name == 'water' else ''
        svg.append(f'<path id="{name}" fill="{color}" fill-rule="evenodd"{shore} d="{data}"/>')
    svg.append('<clipPath id="water-clip"><use href="#water" clip-rule="evenodd"/></clipPath>')
    svg.append(f'<rect width="{WIDTH}" height="{HEIGHT}" fill="url(#ripples)" clip-path="url(#water-clip)"/>')
    for name, color, weight, length, tolerance, extra in (
        ('stream',river,1.0,4,.55,''),
        ('minor',street,.55,7,.85,'stroke-opacity=".60"'),
        ('main',road,1.08,7,.7,'stroke-opacity=".66"'),
        ('rail',rail,.74,12,.75,'stroke-opacity=".54" stroke-dasharray="3 3"'),
    ):
        data = line_data(groups[name],length,tolerance)
        svg.append(f'<path fill="none" stroke="{color}" stroke-width="{weight}" stroke-linecap="round" stroke-linejoin="round" {extra} d="{data}"/>')
    if partial:
        svg.append('</g>')
    svg.append('</svg>')
    (ROOT / f'media/{filename}-atlas-base.svg').write_text('\n'.join(svg)+'\n')

if __name__ == '__main__':
    build()
