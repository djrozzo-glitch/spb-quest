"""Convert an OpenStreetMap API map extract to the Sikeyrosa game's local metre grid."""
import argparse
import json
import math
import re
import xml.etree.ElementTree as ET

# East and south are positive. The origin is near the west end of Sikeyrosa.
LAT, LON = 60.03454, 30.3219
BOUNDS = (30.3108, 60.0314, 30.3466, 60.0396)
LON_METRES = 111320 * math.cos(math.radians(LAT))


def metres(lon, lat):
    return [round((lon - LON) * LON_METRES, 1), round((LAT - lat) * 111320, 1)]


def tags(element):
    return {tag.get('k'): tag.get('v') for tag in element.findall('tag')}


def polygon_contains(point, ring):
    x, y = point
    inside = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            inside = not inside
    return inside


def stitch(parts):
    remaining = [part[:] for part in parts]
    while remaining:
        ring = remaining.pop()
        while ring[0] != ring[-1]:
            for i, part in enumerate(remaining):
                if ring[-1] == part[0]:
                    ring.extend(part[1:])
                elif ring[-1] == part[-1]:
                    ring.extend(part[-2::-1])
                else:
                    continue
                remaining.pop(i)
                break
            else:
                break
        if ring[0] == ring[-1] and len(ring) >= 4:
            yield ring


def number(value):
    match = re.fullmatch(r'([0-9]+(?:\.[0-9]+)?)\s*(?:m)?', (value or '').strip())
    return float(match.group(1)) if match else None


def area_kind(t):
    if t.get('building') not in (None, 'no', 'construction'):
        return 'building'
    if t.get('natural') == 'water' or t.get('waterway') == 'riverbank' or t.get('landuse') == 'reservoir':
        return 'water'
    if t.get('natural') in ('wood', 'scrub'):
        return 'wood'
    if t.get('leisure') in ('playground', 'pitch', 'fitness_station', 'park', 'track'):
        return t['leisure']
    if t.get('natural') in ('grassland', 'wetland', 'heath') or t.get('landuse') in ('grass', 'meadow', 'recreation_ground', 'flowerbed'):
        return 'grass'
    if t.get('amenity') == 'parking':
        return 'parking'
    if t.get('highway') in ('pedestrian', 'footway') and t.get('area') == 'yes':
        return 'plaza'
    return None


def line_kind(t):
    if t.get('highway') in ('footway', 'path', 'pedestrian', 'steps', 'track', 'cycleway'):
        if t.get('footway') == 'crossing' or t.get('cycleway') == 'crossing':
            return 'crossing'
        return t['highway']
    if t.get('highway') in ('primary', 'primary_link', 'secondary', 'secondary_link', 'tertiary', 'tertiary_link',
                            'unclassified', 'residential', 'living_street', 'service'):
        return 'road'
    if t.get('railway') == 'tram' and t.get('tunnel') != 'yes':
        return 'tram'
    if t.get('barrier') in ('fence', 'wall', 'retaining_wall', 'hedge'):
        return t['barrier']
    if t.get('natural') == 'tree_row':
        return 'tree_row'
    return None


def point_kind(t):
    if t.get('barrier') in ('gate', 'lift_gate', 'swing_gate', 'entrance', 'wicket_gate'):
        return 'gate'
    if t.get('railway') == 'subway_entrance':
        return 'metro'
    if t.get('highway') == 'bus_stop':
        return 'stop'
    if t.get('highway') in ('street_lamp', 'traffic_signals', 'crossing'):
        return t['highway']
    if t.get('natural') == 'tree':
        return 'tree'
    if t.get('amenity') in ('bench', 'shelter', 'waste_basket', 'telephone'):
        return t['amenity']
    return None


def render_width(t):
    explicit = number(t.get('width'))
    if explicit:
        return min(28, max(.6, explicit))
    lanes = number(t.get('lanes'))
    kind = t['highway']
    default = {'primary': 10, 'secondary': 8, 'tertiary': 7, 'service': 4.1}
    fallback = default.get(kind.removesuffix('_link'), 5.5)
    if t.get('oneway') == 'yes':
        fallback = min(fallback, 4.7)
    if t.get('service') == 'parking_aisle':
        fallback = 3.5
    return min(20, lanes * 3.15 + .65) if lanes else fallback


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('osm_xml')
    parser.add_argument('output')
    parser.add_argument('--retrieved', required=True, help='Date of the source snapshot, YYYY-MM-DD')
    args = parser.parse_args()
    root = ET.parse(args.osm_xml).getroot()
    low_x, low_z = metres(BOUNDS[0], BOUNDS[3])
    high_x, high_z = metres(BOUNDS[2], BOUNDS[1])

    def nearby(point, buffer=0):
        x, z = point
        return low_x - buffer <= x <= high_x + buffer and low_z - buffer <= z <= high_z + buffer

    nodes = {n.get('id'): metres(float(n.get('lon')), float(n.get('lat'))) for n in root.findall('node')}
    ways = {w.get('id'): [nd.get('ref') for nd in w.findall('nd')] for w in root.findall('way')}
    buildings, areas, lines, points = [], [], [], []
    relation_members = set()

    def append_area(osm_id, t, rings):
        kind = area_kind(t)
        if kind == 'building':
            building = {'id': osm_id, 'rings': rings, 'kind': t['building']}
            for source, key in [('name', 'name'), ('addr:housenumber', 'number'), ('addr:street', 'street'),
                                ('building:material', 'material'), ('building:colour', 'colour'), ('roof:shape', 'roof')]:
                if source in t:
                    building[key] = t[source]
            for source, key in [('building:levels', 'levels'), ('height', 'height')]:
                value = number(t.get(source))
                if value and value > 0:
                    building[key] = value
            buildings.append(building)
        else:
            entry = {'id': osm_id, 'kind': kind, 'rings': rings}
            if kind == 'water' and t.get('name'):
                entry['name'] = t['name']
            areas.append(entry)

    for relation in root.findall('relation'):
        t = tags(relation)
        if t.get('type') != 'multipolygon' or not area_kind(t):
            continue
        members = [m for m in relation.findall('member') if m.get('type') == 'way' and m.get('ref') in ways]
        outer = list(stitch([ways[m.get('ref')] for m in members if m.get('role') != 'inner']))
        inner = list(stitch([ways[m.get('ref')] for m in members if m.get('role') == 'inner']))
        valid = [[nodes[i] for i in ring] for ring in outer if all(i in nodes for i in ring)]
        holes = [[nodes[i] for i in ring] for ring in inner if all(i in nodes for i in ring)]
        for outer_ring in valid:
            if any(nearby(p, 30) for p in outer_ring):
                append_area('relation/' + relation.get('id'), t, [outer_ring, *[h for h in holes if polygon_contains(h[0], outer_ring)]])
                relation_members.update(m.get('ref') for m in members)

    for way in root.findall('way'):
        osm_id = way.get('id')
        refs, t = ways[osm_id], tags(way)
        if len(refs) < 2 or any(ref not in nodes for ref in refs):
            continue
        path = [nodes[ref] for ref in refs]
        if not any(nearby(p, 30) for p in path):
            continue
        if refs[0] == refs[-1] and len(refs) >= 4 and area_kind(t) and osm_id not in relation_members:
            append_area('way/' + osm_id, t, [path])
        kind = line_kind(t)
        if not kind or t.get('area') == 'yes':
            continue
        parts, part = [], []
        for p in path:
            if nearby(p, 45):
                if not part or part[-1] != p:
                    part.append(p)
            elif part:
                parts.append(part)
                part = []
        if part:
            parts.append(part)
        for part in parts:
            if len(part) < 2:
                continue
            entry = {'id': 'way/' + osm_id, 'kind': kind, 'points': part}
            if kind == 'road':
                entry['width'] = render_width(t)
            if kind in ('fence', 'wall', 'retaining_wall', 'hedge'):
                if height := number(t.get('height')):
                    entry['height'] = min(6, max(.25, height))
                if fence_type := t.get('fence_type'):
                    entry['fenceType'] = fence_type
            if name := t.get('name'):
                entry['name'] = name
            lines.append(entry)

    for node in root.findall('node'):
        t, osm_id = tags(node), node.get('id')
        if (kind := point_kind(t)) and nearby(nodes[osm_id]):
            entry = {'id': 'node/' + osm_id, 'kind': kind, 'at': nodes[osm_id]}
            if kind == 'gate':
                default = {'lift_gate': 3.6, 'wicket_gate': 1.45, 'entrance': 1.65}
                entry['width'] = min(8, max(1, number(t.get('width')) or default.get(t['barrier'], 2.4)))
            if name := t.get('name'):
                entry['name'] = name
            points.append(entry)

    result = {'retrieved': args.retrieved, 'bounds': [low_x, low_z, high_x, high_z],
              'buildings': buildings, 'areas': areas, 'lines': lines, 'points': points}
    with open(args.output, 'w', encoding='utf8') as target:
        json.dump(result, target, ensure_ascii=False, separators=(',', ':'))
        target.write('\n')
    print({key: len(result[key]) for key in ('buildings', 'areas', 'lines', 'points')})


if __name__ == '__main__':
    main()
