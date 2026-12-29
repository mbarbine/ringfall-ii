"""Private join of a verified v2 job, its 2D observations and decoded video timestamps."""
import argparse
import csv
import json
import math
import os
from pathlib import Path
import sys
from collections import Counter, defaultdict

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'tools/refinement-video'))
from compare import _candidate
from motion import JOINTS, BONES
from integrity import contained, digest, load_json, require_live
from run import verify_job, fingerprint
from intake import boundary_flags


def read_job(folder):
    job = load_json(folder / 'job.json')
    if (set(job['stages']) - {'video', 'motion', 'comparison', 'review', 'native'}
            or not {'video', 'motion'} <= set(job['stages'])
            or job['training_eligible'] is not False or job['input_fingerprint'] != fingerprint(job['inputs'])
            or job['expires_at'] != job['inputs']['expires_at']):
        raise ValueError('Incomplete or conflicting job identity')
    verify_job(folder)
    def artifact(stage, name):
        path = contained(folder / stage, name)
        record = job['stages'][stage]['artifacts'][name]
        if digest(path) != record['sha256']:
            raise ValueError('Artifact digest mismatch')
        return path
    meta = load_json(artifact('video', 'metadata.json'))
    manifest = load_json(artifact('motion', 'manifest.json'))
    coverage = load_json(artifact('video', 'coverage.json'))
    shots = load_json(artifact('video', 'shots.json'))
    for record in (manifest, meta):
        if (record['source_sha256'] != job['inputs']['source_sha256'] or record['expires_at'] != job['expires_at']
                or record['training_eligible'] is not False):
            raise ValueError('Cross-wired source or deadline')
    if manifest['baseline_revision'] != job['baseline_revision']:
        raise ValueError('Roster mismatch')
    pts = meta['pts_s']
    if (len(pts) != meta['decoded_timestamp_count'] or not all(math.isfinite(t) for t in pts)
            or any(b <= a for a,b in zip(pts, pts[1:]))):
        raise ValueError('Invalid decoded clock')
    flags = boundary_flags(meta, shots, artifact('video','frames.csv'))
    guards = {c['frame'] for c in flags + coverage['camera_boundary_guards']}
    return job, manifest, meta, guards, artifact


def inspect_candidate(clip):
    """Qualify structure and temporal continuity separately from source fidelity."""
    names = _candidate(clip)
    if (clip['joint_order'] != JOINTS or clip['bone_indices'] != [list(e) for e in BONES]
            or clip['coordinate_system'] != dict(units='m', up='+Y', forward='+Z', handedness='right')
            or clip['native_game_validated'] is not False):
        raise ValueError('Unexpected rig or evidence claims')
    for f in clip['frames']:
        if f['synthetic'] and f['source_frame'] is not None:
            raise ValueError('Generated frame claims video')
        for a in f['actors']:
            rig = clip['rigs'][a['actor']]
            quats = a['bone_swing_quaternions_world_xyzw']
            if a['profile_id'] != rig['profile_id'] or len(quats)!=14:
                raise ValueError('Changed profile or swing inventory')
            for j,(u,v) in enumerate(BONES):
                length = math.dist(a['xyz'][u], a['xyz'][v])
                if (abs(length-rig['bone_lengths_m'][j]) > .0001 or len(quats[j])!=4
                        or abs(math.hypot(*quats[j])-1) > .0001):
                    raise ValueError('Bone length or swing normalization failed')
    evaluation = clip['evaluation']
    iterations = evaluation['iterations']
    before, after = [iterations[key]['joint_jerk_rms_m_s3'] for key in
                     ('iteration_1_fixed_lengths_and_floor', 'iteration_2_smoothed_body')]
    windows = evaluation.get('source_window_metrics') or {}
    pre = windows.get('unsmoothed_fixed_supported', {}).get('joint_jerk_rms_m_s3')
    post = windows.get('selected_supported', {}).get('joint_jerk_rms_m_s3')
    supported_delta = 100*(post/pre-1) if pre and post is not None else None
    return names, {'clip':clip['id'], 'supported_jerk_delta_pct':supported_delta, 'frames':len(clip['frames']), 'rms_jerk_before':before,
                   'rms_jerk_after':after,'delta_pct':100*(after/before-1) if before else None,
                   'comparison':'within this export, fixed lengths and floor to selected body',
                   'selection_scope':evaluation.get('selection_scope'),
                   'source_window_metrics':evaluation.get('source_window_metrics'),
                   'body_jerk_change_from_scaled_proxy_percent':evaluation.get('body_jerk_change_from_scaled_proxy_percent'),
                   'status':'hold for jerk review' if after>before or (pre is not None and post is not None and post>pre+1e-6) or clip['id']=='G02' else 'structural review only'}


def point_index(path, size, pts):
    points = {}
    with path.open(newline='') as stream:
        for r in csv.DictReader(stream):
            index = int(r['source_frame'])
            key = (index,r['actor'],r['joint'])
            if (key in points or not 0 <= index < len(pts) or not math.isfinite(float(r['source_pts_s']))
                    or abs(float(r['source_pts_s'])-pts[index])>1e-6):
                raise ValueError('Duplicate or misaligned source joint')
            value = None
            if r['image_status'] in ('manual_visible','interpolated_visible') and r['x_source_px'] and r['y_source_px']:
                x,y = float(r['x_source_px']),float(r['y_source_px'])
                if not 0<=x<=size[0] or not 0<=y<=size[1]:
                    raise ValueError('Invalid visible coordinates')
                value = (x,y,'manual' if r['image_status']=='manual_visible' else 'inferred',r['clip_id'])
            points[key] = value
    return points


def coverage(points, pts, names, clip_id=None, synthetic=False):
    """Unique video frames only. No double-counting duplicates on the candidate clock."""
    report={}
    for actor in names:
        for joint in JOINTS:
            samples=Counter()
            durations=Counter()
            gap_start=None
            longest=0
            for i,t in enumerate(pts):
                p=points.get((i,actor,joint))
                linked=p and (clip_id is None or p[3]==clip_id)
                kind=('synthetic' if synthetic else p[2]) if linked else 'missing'
                samples[kind]+=1
                # Last decoded picture has no known subsequent presentation boundary.
                durations[kind]+=pts[i+1]-t if i+1<len(pts) else 0
                if not linked and gap_start is None:
                    gap_start=t
                if gap_start is not None and (linked or i==len(pts)-1):
                    longest=max(longest,t-gap_start)
                    gap_start=None
            report[actor+'/'+joint]={'counts':samples,'seconds_to_last_pts':durations,
                                     'longest_missing_s_to_last_pts':longest}
    return report


def sample_point(points, pts, frame, name, joint, guards, max_gap):
    if frame is None:
        return None
    lo,hi = math.floor(frame),math.ceil(frame)
    a,b = [points.get((i,name,joint)) for i in (lo,hi)]
    if (not a or not b or a[3]!=b[3] or (lo!=hi and (hi in guards or pts[hi]-pts[lo]>max_gap))):
        return None
    u=frame-lo
    travel=math.dist(a[:2],b[:2])
    return {'x':a[0]+(b[0]-a[0])*u,'y':a[1]+(b[1]-a[1])*u,
            'endpoint_pts_s':[pts[lo],pts[hi]],'endpoint_basis':[a[2],b[2]],
            'correction_from_nearest_px':min(u,1-u)*travel,
            'endpoint_distance_px':travel,'upstream_interpolation_span_s':None,
            'kind':a[2] if lo==hi else 'inferred', 'span':[lo,hi], 'clip':a[3],
            'basis':'supplied' if lo==hi else 'linear between adjacent source samples',
            'duration_s':pts[hi]-pts[lo], 'confidence':None}


# A conservative, uncalibrated screen-space safety check. Overlap is a
# reason to abstain from filling, never evidence of a collision or a hit.
CROSSING_FRACTION=.025
MIN_SHARED=8


def crossing(a,b,others,diagonal):
    """Minimum simultaneous separation of two linear image segments.

    A wrist can cross a sleeve even when both endpoint distances are large.
    Hold too if the other actor is too poorly identified to test this.
    """
    shared=0
    limit=CROSSING_FRACTION*diagonal
    for left,right in others:
        if (left and math.dist(a[:2],left[:2])<=limit) or (right and math.dist(b[:2],right[:2])<=limit):
            return True
        if not left or not right:
            continue
        shared+=1
        x,y=a[0]-left[0],a[1]-left[1]
        dx,dy=b[0]-right[0]-x,b[1]-right[1]-y
        length=dx*dx+dy*dy
        t=max(0,min(1,-(x*dx+y*dy)/length)) if length else 0
        if math.hypot(x+t*dx,y+t*dy)<=limit:
            return True
    return shared<MIN_SHARED


def direction_change(a,b,before=None,after=None):
    d=(b[0]-a[0],b[1]-a[1])
    if math.hypot(*d)<2:
        return False
    for p,ref,sign in ((before,a,-1),(after,b,1)):
        if not p:
            continue
        v=((p[0]-ref[0])*sign,(p[1]-ref[1])*sign)
        if math.hypot(*v)>=2 and sum(x*y for x,y in zip(v,d))<0:
            return True
    return False


def abrupt(points, name, joint, lo, hi, a, b, guards, clip_id):
    def neighbour(n):
        p=points.get((n,name,joint))
        return p if p and p[3]==clip_id else None
    return direction_change(a,b,neighbour(lo-1) if lo not in guards else None,
                            neighbour(hi+1) if hi+1 not in guards else None)


def edge_hold(points,actor,joint,other,lo,hi,clip_id,pts,diagonal,guards,limit):
    """Check every source interval, including any skipped by the 60 Hz clock."""
    def source(n,who,key):
        p=points.get((n,who,key))
        return p if p and p[3]==clip_id else None
    for n in range(lo,hi):
        a,b=source(n,actor,joint),source(n+1,actor,joint)
        if not a or not b:
            return 'unsupported endpoint'
        span=pts[n+1]-pts[n]
        if n+1 in guards or not 0<span<=limit:
            return 'timing or shot'
        if math.dist(a[:2],b[:2])/(diagonal*span)>.9 or abrupt(points,actor,joint,n,n+1,a,b,guards,clip_id):
            return 'rapid direction or speed'
        if crossing(a,b,((source(n,other,j),source(n+1,other,j)) for j in JOINTS),diagonal):
            return 'ambiguous crossing'
    return None


def build(folder, clip_id, anchor, event, seat, actors, near, rights, max_gap=.05, excluded=(), contacts=(), synthetic=False):
    job,manifest,meta,guards,artifact=read_job(folder)
    if not rights.strip() or not 0<max_gap<=.1 or event not in ('slam','reversal') or seat not in (0,1):
        raise ValueError('Explicit rights and valid mapping required')
    if len(near)!=2 or any(s not in ('left','right','unknown') for s in near):
        raise ValueError('Unknown side assignment')
    files=[c for c in manifest['clips'] if c['id']==clip_id]
    if len(files)!=1:
        raise ValueError('Unknown or duplicate clip')
    path=artifact('motion',files[0]['clip_path'])
    clip=load_json(path)
    names,quality=inspect_candidate(clip)
    if (clip['expires_at']!=job['expires_at'] or clip['id']!=clip_id or clip['baseline_revision']!=job['baseline_revision']
            or sorted(actors)!=sorted(names) or not 0<=anchor<len(clip['frames'])):
        raise ValueError('Candidate and requested binding disagree')
    if clip['frames'][anchor]['synthetic'] or clip['frames'][anchor]['source_frame'] is None:
        raise ValueError('Event anchor must have source support')
    pts=meta['pts_s']
    size=[meta['display_width'],meta['display_height']]
    if any(type(j) is not int or not 0<=j<len(pts) for j in excluded):
        raise ValueError('Invalid excluded frame')
    guards.update(excluded)
    if any(type(c) is not int or not 0<=c<len(clip['frames']) for c in contacts):
        raise ValueError('Bad contact anchor')
    points=point_index(artifact('video','keypoints.csv'),size,pts)
    # Source linkage uses the decoded clock, never the nominal source fps.
    rows=[]
    phase_counts=defaultdict(Counter)
    holds=Counter()
    previous=None
    segment=0
    for i,f in enumerate(clip['frames']):
        source=f['source_frame']
        limit=min(max_gap,.04) if any(abs(i-c)<=5 for c in contacts) else max_gap
        timestamp=None
        hold=None
        if source is not None:
            if source<0 or source>len(pts)-1:
                raise ValueError('Reference outside the decoded video')
            lo,hi=math.floor(source),math.ceil(source)
            if (any(lo<g<=hi for g in guards) or (previous is not None and
                    (source<previous or any(previous<g<=source for g in guards))) or
                    lo in excluded or hi in excluded or pts[hi]-pts[lo]>limit):
                hold='Boundary or ambiguity · link held'
                source=None
            else:
                timestamp=pts[lo]+(pts[hi]-pts[lo])*(source-lo)
        if source is None:
            segment+=1
        preceding=previous
        previous=source
        row={'index':i,'phase':f['phase'],'source':source,'pts':timestamp,
             'time':None if timestamp is None else timestamp-pts[0],'synthetic':f['synthetic'],
             'hold':hold,'resample_limit_s':limit,'segment':segment if source is not None else None,'actors':[]}
        for slot,key in enumerate(actors):
            other=actors[1-slot]
            rejected={}
            a=f['actors'][names.index(key)]
            marks=[]
            for j,joint in enumerate(JOINTS):
                point=sample_point(points,pts,source,key,joint,guards,limit) if a['observed_2d_mask'][j] else None
                if point and point['clip']!=clip_id:
                    point=None
                if point and a['observation_2d_status'][j]!='manual_visible':
                    point['kind']='inferred'
                if point:
                    start=lo if preceding is None else min(lo,math.floor(preceding))
                    reason=edge_hold(points,key,joint,other,start,hi,clip_id,pts,math.hypot(*size),guards,limit)
                    if reason:
                        holds[reason]+=1
                        if source%1:
                            # The rejected interpolation never becomes guidance.
                            rejected[joint]=reason
                            point=None
                        else:
                            # Keep the actual observation, split the smoothing history.
                            point['break_before']=reason
                marks.append(point)
                phase_counts['/'.join([f['phase'],key,joint])][('synthetic' if synthetic else point['kind']) if point else 'missing']+=1
            row['actors'].append({'id':key,'xyz':a['xyz'],'points':marks,'fill':a['joint_fill_reason'],
                                  'rejected':rejected,'status':a['observation_2d_status'],'profile':a['profile_id'],
                                  'depth':a['xyz_status'],'support':a['support_assumption']})
        rows.append(row)
    if rows[anchor]['time'] is None:
        raise ValueError('Event anchor crosses a held boundary')
    require_live(job['expires_at'])
    return {'schema':'frwf2.dockyard.reference.v1','expires_at':job['expires_at'],'training_eligible':False,
            'job_fingerprint':job['input_fingerprint'],'rights_ref':rights,'source_sha256':meta['source_sha256'],'clip_id':clip_id,
            'candidate_sha256':digest(path),'revision':job['baseline_revision'],'near':near,
            'raster':{k:meta[k] for k in ['display_rotation_degrees','sample_aspect_ratio','coded_width','coded_height','time_base']},
            'size':size,'anchor':anchor,'event':event,'seat':seat,'quality':quality,'frames':rows,
            'source_coverage':coverage(points,pts,actors,clip_id,synthetic),'decoded_frames':len(pts),
            'phase_joint_counts':phase_counts,'basis':'manual temporal anchor, independent native clock',
            'edge_holds':dict(holds),'gap_ledger':clip['gap_ledger'],'max_interpolation_s':max_gap,'held_frames':sorted(excluded)}


def bind_native(data, spec):
    """Opt in to a specific pair, branch and phase map. Never infer a move from proximity."""
    if (spec['schema']!='frwf2.dockyard.binding.v1' or spec['clip']!=data['clip_id']
            or spec['source_sha256']!=data['source_sha256']
            or spec.get('candidate_sha256',data['candidate_sha256'])!=data['candidate_sha256']
            or spec['actors']!=[a['id'] for a in data['frames'][0]['actors']]
            or type(spec['seat']) is not int or spec['seat']!=data['seat']
            or spec['event']!=data['event'] or spec['rights_ref']!=data['rights_ref']
            or spec['near']!=data['near'] or 'unknown' in spec['near']
            or sorted(spec.get('hold',[]))!=data['held_frames']
            or type(spec['approach']) is not bool or spec['source_kind'] not in ('synthetic','authorized-video')
            or type(spec['yaw_degrees']) not in (int,float) or not -180<=spec['yaw_degrees']<=180):
        raise ValueError('Explicit matching anatomical, source, rights, orientation and route binding required')
    if (data['clip_id']=='G02' or data['quality']['status']!='structural review only'
            or not data['quality']['source_window_metrics']):
        raise ValueError('Candidate held. Review the post-support metrics and source inventory first')
    required=['Tie-up']+(['Lift','Impact'] if data['event']=='slam' else ['Reversal'])
    anchors=spec['anchors']
    optional=(['Approach'] if spec['approach'] else [])+['Both ready']
    if not set(required)<=set(anchors)<=set(required+optional) or anchors[required[-1]]!=data['anchor']:
        raise ValueError('Missing or mismatched event anchors')
    previous=-1
    previous_pts=-1
    for label in ['Approach',*required,'Both ready']:
        if label not in anchors:
            continue
        index=anchors[label]
        if type(index) is not int or not previous<index<len(data['frames']):
            raise ValueError('Anchors must be increasing in candidate ticks')
        frame=data['frames'][index]
        if (frame['synthetic'] or frame['hold'] or frame['time'] is None or frame['time']<=previous_pts
                or any(not any(actor['points']) for actor in frame['actors'])):
            raise ValueError('Each anchor needs two supported tracks with increasing source times')
        previous,previous_pts=index,frame['time']
    data['native']={'schema':'frwf2.dockyard.binding.v1','anchors':anchors,'approach':spec['approach'],
                    'targets':['chad','dale'],'yawRadians':math.radians(spec['yaw_degrees']),
                    'sourceKind':spec['source_kind'],'binding_sha256':fingerprint(spec)}
    data['basis']='reviewer phase anchors in candidate ticks, bounded piecewise lookup only'
    return data


def native_packet(folder, spec):
    return bind_native(build(folder,spec['clip'],spec['anchors']['Impact' if spec['event']=='slam' else 'Reversal'],
                             spec['event'],spec['seat'],spec['actors'],spec['near'],spec['rights_ref'],
                             spec.get('max_gap',.05),set(spec.get('hold',[])),
                             [v for k,v in spec['anchors'].items() if k not in ('Approach','Both ready')],
                             spec.get('source_kind')=='synthetic'),spec)


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('job',type=Path)
    ap.add_argument('--inventory',action='store_true')
    ap.add_argument('--native-binding',type=Path,help='Explicit anatomy and source-frame landmarks for fitted review')
    ap.add_argument('--clip')
    ap.add_argument('--event',choices=['slam','reversal'])
    ap.add_argument('--anchor',type=int)
    ap.add_argument('--seat',type=int,choices=[0,1])
    ap.add_argument('--actors',nargs=2,help='Explicit actor IDs in Chad and Dale order')
    ap.add_argument('--near',nargs=2,default=['unknown','unknown'])
    ap.add_argument('--rights-ref')
    ap.add_argument('--hold',type=int,nargs='*',default=[])
    ap.add_argument('--max-gap',type=float,default=.05)
    ap.add_argument('--out',type=Path)
    args=ap.parse_args()
    if args.inventory:
        job,manifest,_,_,artifact=read_job(args.job)
        for item in manifest['clips']:
            try:
                clip=load_json(artifact('motion',item['clip_path']))
                if clip['expires_at']!=job['expires_at'] or clip['id']!=item['id']:
                    raise ValueError('Wrong lifetime or identity')
                print(json.dumps(inspect_candidate(clip)[1]))
            except (ValueError,KeyError,TypeError,IndexError) as exc:
                print(json.dumps({'clip':item['id'],'status':'held','reason':str(exc)}))
        return
    if None in (args.clip,args.event,args.anchor,args.seat,args.actors,args.rights_ref,args.out):
        ap.error('Set clip, event, anchor, seat, actors, rights-ref and out')
    out=args.out.resolve()
    if out.is_relative_to(ROOT) or out.is_relative_to(args.job.resolve()) or args.out.is_symlink():
        raise ValueError('Use a new private file outside both the job and the checkout')
    data=build(args.job,args.clip,args.anchor,args.event,args.seat,args.actors,args.near,
               args.rights_ref,args.max_gap,set(args.hold))
    if args.native_binding:
        bind_native(data,load_json(args.native_binding))
    payload=json.dumps(data,allow_nan=False,separators=(',',':')).encode()
    if len(payload)>32*1024**2:
        raise ValueError('Packet exceeds review budget')
    require_live(data['expires_at'])
    with os.fdopen(os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stream:
        stream.write(payload)


if __name__=='__main__':
    main()
