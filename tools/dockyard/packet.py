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
    guards = {c['frame'] for c in shots['cuts'] + coverage['camera_boundary_guards']}
    guards.update(meta['gap_candidate_frames'])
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
    return names, {'clip':clip['id'], 'frames':len(clip['frames']), 'rms_jerk_before':before,
                   'rms_jerk_after':after,'delta_pct':100*(after/before-1) if before else None,
                   'comparison':'within this export, fixed lengths and floor to selected body',
                   'selection_scope':evaluation.get('selection_scope'),
                   'source_window_metrics':evaluation.get('source_window_metrics'),
                   'body_jerk_change_from_scaled_proxy_percent':evaluation.get('body_jerk_change_from_scaled_proxy_percent'),
                   'status':'hold for jerk review' if after>before or clip['id']=='G02' else 'structural review only'}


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


def coverage(points, pts, names):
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
                kind=p[2] if p else 'missing'
                samples[kind]+=1
                # Last decoded picture has no known subsequent presentation boundary.
                durations[kind]+=pts[i+1]-t if i+1<len(pts) else 0
                if not p and gap_start is None:
                    gap_start=t
                if gap_start is not None and (p or i==len(pts)-1):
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
    return {'x':a[0]+(b[0]-a[0])*u,'y':a[1]+(b[1]-a[1])*u,
            'kind':a[2] if lo==hi else 'inferred', 'span':[lo,hi], 'clip':a[3],
            'basis':'supplied' if lo==hi else 'linear between adjacent source samples',
            'duration_s':pts[hi]-pts[lo], 'confidence':None}


def build(folder, clip_id, anchor, event, seat, actors, near, rights, max_gap=.05, excluded=()):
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
    points=point_index(artifact('video','keypoints.csv'),size,pts)
    # Source linkage uses the decoded clock, never the nominal source fps.
    rows=[]
    phase_counts=defaultdict(Counter)
    previous=None
    for i,f in enumerate(clip['frames']):
        source=f['source_frame']
        timestamp=None
        hold=None
        if source is not None:
            if source<0 or source>len(pts)-1:
                raise ValueError('Reference outside the decoded video')
            lo,hi=math.floor(source),math.ceil(source)
            if (any(lo<g<=hi for g in guards) or (previous is not None and
                    (source<previous or any(previous<g<=source for g in guards))) or
                    lo in excluded or hi in excluded or pts[hi]-pts[lo]>max_gap):
                hold='Boundary or ambiguity · link held'
                source=None
            else:
                timestamp=pts[lo]+(pts[hi]-pts[lo])*(source-lo)
        previous=f['source_frame']
        row={'index':i,'phase':f['phase'],'source':source,'pts':timestamp,
             'time':None if timestamp is None else timestamp-pts[0],'synthetic':f['synthetic'],
             'hold':hold,'actors':[]}
        for key in actors:
            a=f['actors'][names.index(key)]
            marks=[]
            for j,joint in enumerate(JOINTS):
                point=sample_point(points,pts,source,key,joint,guards,max_gap) if a['observed_2d_mask'][j] else None
                if point and a['observation_2d_status'][j]!='manual_visible':
                    point['kind']='inferred'
                marks.append(point)
                phase_counts['/'.join([f['phase'],key,joint])][point['kind'] if point else 'missing']+=1
            row['actors'].append({'id':key,'xyz':a['xyz'],'points':marks,'fill':a['joint_fill_reason'],
                                  'depth':a['xyz_status'],'support':a['support_assumption']})
        rows.append(row)
    if rows[anchor]['time'] is None:
        raise ValueError('Event anchor crosses a held boundary')
    require_live(job['expires_at'])
    return {'schema':'frwf2.dockyard.reference.v1','expires_at':job['expires_at'],'training_eligible':False,
            'rights_ref':rights,'source_sha256':meta['source_sha256'],'clip_id':clip_id,
            'candidate_sha256':digest(path),'revision':job['baseline_revision'],'near':near,
            'size':size,'anchor':anchor,'event':event,'seat':seat,'quality':quality,'frames':rows,
            'source_coverage':coverage(points,pts,actors),'decoded_frames':len(pts),
            'phase_joint_counts':phase_counts,'basis':'manual temporal anchor, independent native clock',
            'gap_ledger':clip['gap_ledger'],'max_interpolation_s':max_gap,'held_frames':sorted(excluded)}


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('job',type=Path)
    ap.add_argument('--inventory',action='store_true')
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
    payload=json.dumps(data,allow_nan=False,separators=(',',':')).encode()
    if len(payload)>32*1024**2:
        raise ValueError('Packet exceeds review budget')
    require_live(data['expires_at'])
    with os.fdopen(os.open(out,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),'wb') as stream:
        stream.write(payload)


if __name__=='__main__':
    main()
