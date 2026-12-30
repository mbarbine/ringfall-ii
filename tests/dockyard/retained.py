"""Score retained lift review geometry. Always keep the authoritative baseline."""
import argparse
import hashlib
import json
import math
from pathlib import Path
import statistics
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / 'tools' / 'dockyard'))
from movement import POINTS, compile_track

FIXTURES = HERE / 'fixtures'
IMPACT_TICK = 95  # Standard Dockyard Slam, approach, first seat.


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def vector(v, length):
    if not isinstance(v, list) or len(v) != length or any(
            type(x) not in (float, int) or not math.isfinite(x) for x in v):
        raise ValueError('Invalid numeric vector')
    return v


def validate(packet, proof):
    if (proof.get('schema') != 'frwf2.movement.audit.v1'
            or proof.get('notes_sha256') != packet['notes_sha256']
            or proof.get('training_eligible') is not False
            or proof.get('runtime_promoted') is not False
            or proof.get('venue') not in ('dome', 'yard')
            or proof.get('fps', 60) != 60 or proof.get('source_sha256') is not None
            or proof.get('intake') is not None):
        raise ValueError('Incorrect audit identity or scope')
    rows = proof['rows']
    if not isinstance(rows, list) or len(rows) != len(packet['samples']):
        raise ValueError('Incomplete movement audit')
    for t, (frame, idx, before, after) in enumerate(rows):
        expected = max(0, IMPACT_TICK + t - packet['marker'] * 2)
        if (type(frame) is not int or type(idx) is not int
                or frame != packet['samples'][t]['frame'] or idx != expected):
            raise ValueError(f'Wrong frame or baseline tick at sample {t}')
        for p in (before, after):
            if any(len(p[k]) != 2 for k in ('bones', 'boots', 'hands')):
                raise ValueError('Expected two roles')
            for b in p['bones']:
                for name in POINTS:
                    vector(b[name], 3)
            for boot in p['boots']:
                vector(boot, 2)
            for hand in p['hands']:
                if len(hand) > 2 or any(x < 0 for x in vector(hand, len(hand))):
                    raise ValueError('Invalid hand gaps')
            if len(p['hits']) != len(p['hands'][0]):
                raise ValueError('Grip and triangle inventory differ')
            for region, gap, crossed in p['hits']:
                vector([gap], 1)
                if (not isinstance(region, str) or not region or gap < 0
                        or type(crossed) is not bool or crossed != (gap == 0)):
                    raise ValueError('Invalid triangle result')
        if [h[0] for h in before['hits']] != [h[0] for h in after['hits']]:
            raise ValueError('Different contact regions')


def projection(packet, rows, holdout, column):
    scale, center, floor, _, _, zoom = packet['calibration']
    anchors = {f for role in packet['raw'].values() for seq in role.values() for f, *_ in seq}
    absolute, relative = {}, {}
    for key, points in holdout.items():
        f = int(key)
        if not 0 <= f < packet['cut'] or f in anchors:
            raise ValueError('Holdout overlaps a fitted or post-cut frame')
        # First sample of the frame, not the interpolated half-step.
        b = rows[2*f][column]['bones'][1]
        root = vector(points['pelvis'], 2)
        pixels, offsets = [], []
        for name, xy in points.items():
            x, y, _ = b[name]
            uv = [center + scale*x, floor - scale*y]
            pixels.append(math.dist(uv, vector(xy, 2)) / zoom)
            # Remove translation for both the prediction and the withheld note.
            # Exclude the root's trivially zero residual.
            if name != 'pelvis':
                delta = [scale*(x - b['pelvis'][0]), -scale*(y - b['pelvis'][1])]
                offsets.append(math.dist(delta, [xy[0]-root[0], xy[1]-root[1]]) / zoom)
        absolute[key] = statistics.fmean(pixels)
        relative[key] = statistics.fmean(offsets)
    return dict(by_frame_px=absolute, mean_px=statistics.fmean(absolute.values()),
                root_relative_by_frame_px=relative,
                root_relative_mean_px=statistics.fmean(relative.values()))


def metrics(packet, rows, holdout, column):
    result = projection(packet, rows, holdout, column)
    samples = [row[column] for row in rows]
    valid = [frame < packet['cut'] and idx > 0 for frame, idx, *_ in rows]
    # Match refinement-video.motion._window_kinematics for the two actors'
    # eight constrained channels. Never bridge a masked-out tick.
    jerk, windows = [], 0
    for t in range(3, len(rows)):
        if not all(valid[t-3:t+1]):
            continue
        windows += 1
        for role in (0, 1):
            for key in POINTS:
                group = [p['bones'][role][key] for p in samples[t-3:t+1]]
                jerk.extend(((d-c)-(c-b) - ((c-b)-(b-a))) * packet['fps']**3
                            for a,b,c,d in zip(*group))
    result['jerk'] = math.sqrt(statistics.fmean(x*x for x in jerk))
    result['jerk_window_count'] = windows
    boots, hands, surfaces = [], [], {}
    for tick, p in enumerate(samples):
        if not valid[tick]:
            continue
        boots.extend(abs(value)*1000 for value in p['boots'][0])
        hands.extend(value*1000 for value in p['hands'][0])
        for name, gap, crossed in p['hits']:
            surfaces.setdefault(name, []).append((gap*1000, crossed))
    result.update(support_abs_mm=statistics.fmean(boots), grip_samples=len(hands),
                  mean_gap_mm=statistics.fmean(hands) if hands else None,
                  surfaces={name: dict(count=len(v), mean_mm=statistics.fmean(g for g,_ in v),
                                       crossings=sum(hit for _,hit in v))
                            for name, v in surfaces.items()})
    return result


def score(packet, proof, holdout):
    validate(packet, proof)
    before, after = (metrics(packet, proof['rows'], holdout, col) for col in (2, 3))
    holds = [k for k in ('mean_px', 'root_relative_mean_px', 'jerk', 'support_abs_mm')
             if after[k] > before[k]]
    for name, old in before['surfaces'].items():
        new = after['surfaces'][name]
        if new['crossings'] > old['crossings'] or new['mean_mm'] > old['mean_mm'] + 1:
            holds.append(name)
    if not before['surfaces']:
        holds.append('no bearing evidence')
    return dict(schema='frwf2.movement.score.v1', venue=proof['venue'], notes_sha256=packet['notes_sha256'],
                baseline=before, candidate=after, regressions=holds, keep_baseline=True,
                training_eligible=False, runtime_promoted=False,
                units='Weak-perspective image error in display px, component RMS jerk in m/s^3, gaps in mm.',
                limits='Manual holdouts, authored depth and floor, scripted grip windows. Zero gap may indicate penetration.')


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('audit', type=Path)
    cli.add_argument('--movement', type=Path, help='Optional portable movement packet to check against the fixture')
    args = cli.parse_args()
    try:
        packet = compile_track(None, FIXTURES / 'inverted-lift.asc')
        if args.movement and read(args.movement) != json.loads(json.dumps(packet)):
            raise ValueError('Movement file differs from retained fixture')
        report = score(packet, read(args.audit), read(FIXTURES / 'holdout.json'))
        report['audit_sha256'] = hashlib.sha256(args.audit.read_bytes()).hexdigest()
        print(json.dumps(report, indent=2, allow_nan=False))
    except (OSError, IndexError, KeyError, ValueError, TypeError, OverflowError) as error:
        cli.error(str(error))
