"""Image-only review and conservative discontinuity flags shared with annotated jobs.

Use the existing v2 decoder and measurement writer. A review window is an
uncertain human bookmark. It creates no rig link, landmark, clip or authority.
"""
from collections import Counter, defaultdict
import csv
import math
from pathlib import Path
import re
from statistics import median

from integrity import digest, inventory, load_json, require_live, verify_reference
from video import run_video
import grid

SCHEMA = 'frwf2.dockyard.intake.v1'
SOURCE = 'frwf2.dockyard.source-windows.v1'
DECISIONS = {'training_eligible': False, 'rights_verified': False,
             'pose_frames': 0, 'rig_binding': None, 'mode': 'image-only'}
RULE = {'version': 1, 'neighbors': 5, 'min_delta': 18, 'histogram': .10,
        'ratio': 2.0, 'luma_pulse': 20, 'max_local_s': .25}


def boundary_flags(meta, shots, frames_path):
    """Return flags *before* frames. Do not turn a possible flash into permission to interpolate."""
    clock = meta['pts_s']
    if not clock or any(not math.isfinite(t) for t in clock) or any(b <= a for a,b in zip(clock,clock[1:])):
        raise ValueError('Invalid video clock')
    result = defaultdict(set)
    delta, hist, means = [], [], []
    with frames_path.open(newline='', encoding='utf-8') as stream:
        for n, frame in enumerate(csv.DictReader(stream)):
            if n >= len(clock) or int(frame['source_frame']) != n or float(frame['pts_s']) != clock[n]:
                raise ValueError('Frame evidence does not match decoded PTS')
            if frame['cut_candidate'] not in ('True', 'False'):
                raise ValueError('Unknown upstream cut label')
            if frame['cut_candidate'] == 'True':
                result[n].add('v2-image-change')
            means.append(float(frame['mean_gray_0_255']))
            delta.append(float(frame['mean_abs_frame_delta_0_255']) if n else 0.)
            hist.append(float(frame['histogram_bhattacharyya_distance']) if n else 0.)
            if not (0 <= means[-1] <= 255 and 0 <= delta[-1] <= 255 and 0 <= hist[-1] <= 1):
                raise ValueError('Out-of-domain image measurements')
    if len(delta) != len(clock):
        raise ValueError('Incomplete measurement ledger')
    for cut in shots['cuts']:
        result[cut['frame']].add('v2-peak')
    for n in meta['gap_candidate_frames']:
        result[n].add('timestamp-gap')
    # A hard camera change between similarly lit views may fail the absolute
    # histogram test. Compare against local motion on either side. Require
    # three adjacent deltas and reject a neighborhood crossing a time gap.
    gaps = set(meta['gap_candidate_frames'])
    for n in range(1,len(clock)):
        if delta[n] >= RULE['min_delta'] and hist[n] >= RULE['histogram']:
            for direction in (-1,1):
                neighbors = []
                for step in range(1,RULE['neighbors']+1):
                    j = n + direction * step
                    if (not 1 <= j < len(clock) or abs(clock[j]-clock[n]) > RULE['max_local_s']
                            or j in gaps or max(j,j-direction) in gaps):
                        break
                    neighbors.append(delta[j])
                if len(neighbors) >= 3 and delta[n] >= RULE['ratio'] * median(neighbors):
                    result[n].add('local-image-change')
                    break
        if n+1 >= len(clock) or n in gaps or n+1 in gaps or clock[n+1]-clock[n-1] > .12:
            continue
        a,b,c = means[n-1:n+2]
        excursion = min(b-a,b-c)
        if excursion >= RULE['luma_pulse'] and abs(a-c) <= max(12,excursion/2):
            result[n].add('possible-flash')
            result[n+1].add('possible-flash-return')
    if any(type(n) is not int or not 0 <= n < len(clock) for n in result):
        raise ValueError('Invalid image boundary')
    return [{'frame': n, 'reasons': sorted(result[n])} for n in sorted(result)]


def validate_spec(spec, count=None):
    if (not isinstance(spec,dict)
            or set(spec) != {'schema','source_sha256','size','expires_at','windows'}
            or spec['schema'] != SOURCE or not re.fullmatch('[a-f0-9]{64}',spec['source_sha256'])
            or not isinstance(spec['size'],list) or len(spec['size']) != 2
            or any(type(v) is not int or not 0 < v <= 32768 for v in spec['size'])
            or not isinstance(spec['windows'],list) or len(spec['windows']) > 128):
        raise ValueError('Use a digest, decoded size and explicitly supplied review windows')
    require_live(spec['expires_at'])
    previous, seen = 0, set()
    for window in spec['windows']:
        if (not isinstance(window,dict)
                or set(window) != {'id','start','end','marker','uncertainty'}
                or not re.fullmatch('[A-Za-z0-9_-]{1,48}',window['id']) or window['id'] in seen
                or any(type(window[k]) is not int for k in ['start','end','marker','uncertainty'])):
            raise ValueError('Invalid or duplicate review bookmark')
        start,end,m,u = (window[k] for k in ('start','end','marker','uncertainty'))
        if not (previous <= start <= m-u <= m <= m+u < end and u >= 1 and (count is None or end <= count)):
            raise ValueError('Bookmarks require ordered non-overlapping intervals and positive uncertainty')
        previous = end
        seen.add(window['id'])


def empty_bundle(spec):
    return {'schema':'frwf2.motion-reference.bundle.v1','training_eligible':False,
            'private_raw_reference_delete_no_later_than_utc':spec['expires_at'],
            'source':{'sha256':spec['source_sha256'],'resolution':spec['size'],
                      'annotation_resolution':spec['size']},'clips':[]}


def inspect_intake(root, spec):
    out = root/'video'
    meta, summary, shots, coverage = (load_json(out/(name+'.json')) for name in
                                     ('metadata','summary','shots','coverage'))
    pts = meta['pts_s']
    n = len(pts)
    validate_spec(spec,n)
    if (any(x['source_sha256'] != spec['source_sha256'] or x['expires_at'] != spec['expires_at']
            or x['training_eligible'] is not False for x in (summary,meta))
            or load_json(root/'reference'/'manifest.json') != empty_bundle(spec)
            or [meta['display_width'],meta['display_height']] != spec['size']
            or n != meta['decoded_timestamp_count'] or n != summary['decoded_frames_measured']
            or coverage != summary['pose_coverage'] or coverage['training_eligible'] is not False
            or any(coverage[key] != n for key in ('full_video_frames','unannotated_frames','measured_image_frames'))
            or any(coverage[key] for key in ('pose_reference_frames','automatically_inferred_pose_frames',
                                            'measured_3d_frames','complete_movements_established'))
            or summary['clips'] or (out/'keypoints.csv').stat().st_size or any((out/'clips').iterdir())):
        raise ValueError('Unexpected source identity or pose claim')
    with (out/'frames.csv').open(newline='',encoding='utf-8') as stream:
        for frame in csv.DictReader(stream):
            if (frame['pose_coverage_status'] != 'unannotated_no_pose_claim' or frame['pose_reference_clip']
                    or any(frame[k] != '0' for k in ('pose_actor_count','manual_visible_joint_count',
                                                     'interpolated_visible_joint_count','occluded_unobserved_joint_count'))
                    or frame['complete_movement_established'] != 'False' or frame['depth_is_measured'] != 'False'):
                raise ValueError('Unsupported landmark claim in image-only mode')
    flags = boundary_flags(meta,shots,out/'frames.csv')
    counts = Counter(reason for row in flags for reason in row['reasons'])
    cells=load_json(root/'cells.json')
    cuts={f['frame'] for f in flags}
    if len(cells)!=n:
        raise ValueError('Cell clock mismatch')
    for i,pair in enumerate(cells):
        reset=i==0 or i in cuts or pts[i]-pts[i-1]>.085
        if (pair is not None if reset else not isinstance(pair,list) or len(pair)!=2 or
                any(type(v) not in (int,float) or not 0<=v<=255 for v in pair)):
            raise ValueError('Invalid cell measurement')
    return {**spec,'cells':cells,'schema':SCHEMA,**DECISIONS,'pts_s':pts, 'flags':flags,'rule':RULE,
            'raster':{key:meta[key] for key in ('sample_aspect_ratio','display_rotation_degrees')},
            'counts':dict(counts), 'upstream_peaks':len(shots['cuts']),
            'duplicate_candidates':summary['duplicate_downsample_candidates'],
            'window_basis':'manual review cues, zero-based frames, exclusive end, symmetric uncertainty in frames'}


def measure(root, source, spec, write, revision):
    validate_spec(spec)
    (root/'reference').mkdir(mode=0o700)
    write(root/'review.json',spec)
    write(root/'reference'/'manifest.json',empty_bundle(spec))
    verify_reference(root/'reference',source)
    run_video(source,root/'reference',root/'video')
    out=root/'video'
    meta=load_json(out/'metadata.json')
    flags=boundary_flags(meta,load_json(out/'shots.json'),out/'frames.csv')
    write(root/'cells.json',grid.trace(source,{'pts_s':meta['pts_s'],'flags':flags}),32*1024*1024)
    if digest(source) != spec['source_sha256']:
        raise ValueError('Source changed during image measurement')
    write(root/'intake.json',inspect_intake(root,spec),32*1024*1024)
    require_live(spec['expires_at'])
    write(root/'intake-receipt.json',{'schema':SCHEMA,**DECISIONS,'revision':revision,
          'expires_at':spec['expires_at'],'source_sha256':spec['source_sha256'],
          'artifacts':inventory(root),'tools':tool_hashes()})
    return verify_intake(root)


def tool_hashes():
    import video
    return {p.name:digest(p) for p in (Path(video.__file__),Path(grid.__file__),Path(__file__),Path(__file__).with_name('pipeline.py'))}


def verify_intake(root):
    receipt = load_json(root/'intake-receipt.json')
    require_live(receipt['expires_at'])
    if (root.is_symlink() or root.stat().st_mode & 0o077 or receipt['schema'] != SCHEMA
            or any(receipt[k] != v for k,v in DECISIONS.items())
            or inventory(root,exclude={'intake-receipt.json'}) != receipt['artifacts']
            or receipt['tools'] != tool_hashes()):
        raise ValueError('Changed intake artifacts, scope or tools')
    spec, data = load_json(root/'review.json'),load_json(root/'intake.json')
    if (receipt['source_sha256'] != spec['source_sha256'] or receipt['expires_at'] != spec['expires_at']
            or data != inspect_intake(root,spec)):
        raise ValueError('Mismatched intake')
    require_live(spec['expires_at'])
    return {'mode':'image-only','source_sha256':spec['source_sha256'],'revision':receipt['revision'],
            'frames':len(data['pts_s']),'windows':len(data['windows']),'flags':len(data['flags']),
            'counts':data['counts'],'pose_frames':0,'training_eligible':False}
