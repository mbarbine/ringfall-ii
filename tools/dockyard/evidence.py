"""Per-picture accounting. Analysis and reviewer notes cannot mutate the original solve."""
import csv
from collections import Counter, defaultdict
import hashlib
import json
import math
import os

from packet import JOINTS, read_job, crossing, direction_change, CROSSING_FRACTION, MIN_SHARED
from integrity import digest, load_json
from tracking import POLICY, evaluate

SCHEMA='frwf2.dockyard.source-ledger.v1'
VISIBLE=('manual_visible','interpolated_visible')


def identities(p):
    return {k:p[k] for k in ('source_sha256','candidate_sha256','job_fingerprint','clip_id','rights_ref','expires_at')}


def annotations(path, packet, pts):
    if path is None:
        return {}
    data=load_json(path)
    if (data['schema']!='frwf2.dockyard.annotations.v1' or any(data[k]!=v for k,v in identities(packet).items())
            or data['training_eligible'] is not False or data['source_kind']!=packet['native']['sourceKind']
            or not isinstance(data['points'],list) or not 1<=len(data['points'])<=30000):
        raise ValueError('Incompatible private review notes')
    actors=[a['id'] for a in packet['frames'][0]['actors']]
    editable={int(f['source']) for f in packet['frames'] if f['source'] is not None and f['source']%1==0}
    result={}
    for p in data['points']:
        t=p['source_frame']
        if (type(t) is not int or t not in editable or p['pts']!=pts[t] or p['actor'] not in actors
                or p['joint'] not in JOINTS or p['kind'] not in ('manual_visible','withhold')):
            raise ValueError('Invalid joint or frame in annotations')
        key=(t,p['actor'],p['joint'])
        xy=p['xy']
        if (key in result or (xy is not None if p['kind']=='withhold' else
                not isinstance(xy,list) or len(xy)!=2 or any(type(x) not in (int,float) or not 0<=x<=maxval
                for x,maxval in zip(xy,packet['size'])))):
            raise ValueError('Invalid or duplicate correction')
        result[key]=xy
    return result


def phase_at(frame,anchors):
    keys=sorted((n,name) for name,n in anchors.items())
    if frame<keys[0][0]:
        return 'outside_before'
    if frame>keys[-1][0]:
        return 'outside_after'
    current=max((n,k) for n,k in keys if n<=frame)
    if current[0]==frame:
        return current[1]
    return {'Impact':'Recovery','Reversal':'Reversed hold'}.get(current[1],current[1])


def trials(pts,anchors,guards,visible,unknown,actors,synthetic,size):
    """Sample deterministically without looking at the withheld location.

    Never test across a cut, ambiguous picture, contact window, absent actor
    assignment or rapid direction change. Occluded points are not holes.
    """
    eligible=[]
    blocked=Counter()
    diag=math.hypot(*size)
    events=[pts[n] for label,n in anchors.items() if label!='Approach']
    for n in range(1,len(pts)-1):
        phase=phase_at(n,anchors)
        if (phase not in ('Approach','Recovery') or any(k in guards for k in (n-1,n,n+1))
                or pts[n+1]-pts[n-1]>POLICY['max_span_s']
                or any(abs(pts[n]-t)<=POLICY['event_guard_s'] for t in events)):
            blocked['event_boundary_or_timing_frames']+=1
            continue
        for slot,actor in enumerate(actors):
            for joint in JOINTS:
                key=(n,actor,joint)
                left,right=(visible.get((t,actor,joint)) for t in [n-1,n+1])
                if left is None or right is None or key not in visible and key not in unknown:
                    blocked['unsupported_or_occluded_joint']+=1
                    continue
                # Consider the entire opposite skeleton, not just the same
                # joint. A sleeve can cover a hip during a crossing.
                other=actors[1-slot]
                predicted_time=(pts[n]-pts[n-1])/(pts[n+1]-pts[n-1])
                middle=[x+(y-x)*predicted_time for x,y in zip(left,right)]
                # Use the opposite actor at the held-out time. Never read
                # the target's true centre to decide whether to include it.
                def proximity(a,b,start,end):
                    return crossing(a,b,((visible.get((start,other,j)),visible.get((end,other,j))) for j in JOINTS),diag)
                if proximity(left,middle,n-1,n) or proximity(middle,right,n,n+1):
                    blocked['crossing_or_ambiguous_actor']+=1
                    continue
                if direction_change(left,right,visible.get((n-2,actor,joint)) if n-2 not in guards else None,
                                    visible.get((n+2,actor,joint)) if n+2 not in guards else None):
                    blocked['rapid_direction_change']+=1
                    continue
                shoulder=visible.get((n-1,actor,'chest'))
                hip=visible.get((n-1,actor,'pelvis'))
                scale=math.dist(shoulder,hip)/diag if shoulder and hip else None
                speed=math.dist(left,right)/(diag*(pts[n+1]-pts[n-1]))
                if speed>.75:
                    blocked['rapid_motion']+=1
                    continue
                truth=visible.get(key)
                eligible.append({'source_frame':n,'pts':pts[n],'actor':actor,'joint':joint,'phase':phase,
                                 'endpoints_px':[left,right],'truth_px':truth,
                                 'truth_kind':('synthetic' if synthetic else 'manual') if truth else 'absent',
                                 'speed_band':'under_0.15_diag_s' if speed<.15 else 'over_0.15_diag_s',
                                 'scale_band':'unknown' if scale is None else ('small' if scale<.05 else 'large')})
    def rank(r):
        seed='|'.join([r['actor'],r['joint'],str(r['source_frame'])]).encode()
        return (r['truth_px'] is not None,hashlib.sha256(seed).digest())
    schedule=defaultdict(list)
    for row in sorted(eligible,key=rank)[:POLICY['maximum_trials']]:
        schedule[row['source_frame']].append(row)
    return schedule,dict(blocked),len(eligible)


def build_ledger(dest, job, packet, *, source=None, notes=None):
    _,_,meta,guards,artifact=read_job(job)
    pts=meta['pts_s']
    synthetic=packet['native']['sourceKind']=='synthetic'
    actors=[a['id'] for a in packet['frames'][0]['actors']]
    anchors={k:round(packet['frames'][n]['source']) for k,n in packet['native']['anchors'].items()}
    guards.update(packet['held_frames'])
    corrections=annotations(notes,packet,pts)
    hashes={}
    def file(name):
        path=artifact('video',name)
        hashes[name]=digest(path)
        return path
    raw={}
    with file('keypoints.csv').open(newline='') as stream:
        for r in csv.DictReader(stream):
            if r['clip_id']!=packet['clip_id']:
                continue
            t=int(r['source_frame'])
            if r['actor'] not in actors or r['joint'] not in JOINTS:
                raise ValueError('Unsupported source actor or joint')
            key=(t,r['actor'],r['joint'])
            xy=[float(r[c]) for c in ('x_source_px','y_source_px')] if r['x_source_px'] and r['y_source_px'] else None
            status=r['image_status']
            if (key in raw or not 0<=t<len(pts) or abs(float(r['source_pts_s'])-pts[t])>1e-6
                    or (xy and any(not math.isfinite(v) for v in xy))):
                raise ValueError('Duplicate or invalid original keypoint')
            if status in VISIBLE and xy and any(not 0<=v<=limit for v,limit in zip(xy,packet['size'])):
                raise ValueError('Out of bounds image position')
            if (r['is_direct_manual_anchor_observation']=='True')!=(status=='manual_visible' and xy is not None):
                raise ValueError('Inconsistent manual landmark provenance')
            raw[key]=(status,xy)
    shots={}
    with file('edl.csv').open(newline='') as stream:
        for shot in csv.DictReader(stream):
            a,b=int(shot['start_frame']),int(shot['end_frame_exclusive'])
            if not 0<=a<b<=len(pts) or a!=len(shots):
                raise ValueError('Unaccounted shot boundary')
            if a:
                guards.add(a)
            for n in range(a,b):
                shots[n]=shot['shot_id']
    if len(shots)!=len(pts):
        raise ValueError('Incomplete shot ledger')
    visible,unknown={},set()
    before,reviewed,count,durations=Counter(),Counter(),Counter(),Counter()
    phases=defaultdict(Counter)
    per_joint=defaultdict(Counter)
    span=defaultdict(float)
    longest=defaultdict(float)
    rows_path=dest/'source-frames.jsonl'
    n=0
    with file('frames.csv').open(newline='') as frames,os.fdopen(os.open(rows_path,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600),'w') as stream:
        for raw_frame in csv.DictReader(frames):
            if (int(raw_frame['source_frame'])!=n or n>=len(pts)
                    or abs(float(raw_frame['pts_s'])-pts[n])>1e-6):
                raise ValueError('Invalid frame inventory')
            phase=phase_at(n,anchors)
            dt=pts[n+1]-pts[n] if n+1<len(pts) else None
            row={'frame':n,'pts':pts[n],'following_seconds':dt,'shot':shots[n],'phase':phase,
                 'clip':raw_frame['pose_reference_clip'] or None,'boundary':n in guards,'actors':{}}
            active=row['clip']==packet['clip_id']
            present=set()
            for actor in actors:
                samples=[]
                for joint in JOINTS:
                    key=(n,actor,joint)
                    status,xy=raw.get(key,('missing',None))
                    if not active and key in raw:
                        raise ValueError('Frame to clip assignment conflict')
                    kind='unknown'
                    if status in VISIBLE and xy:
                        kind='synthetic' if synthetic else 'manual' if status=='manual_visible' else 'inferred'
                        if kind in ('synthetic','manual'):
                            visible[key]=xy
                    elif active and status in ('not_supplied','missing') and n not in guards:
                        unknown.add(key)
                    entry={'basis':kind,'status':status,'xy':xy}
                    after=kind
                    if key in corrections:
                        corrected=corrections[key]
                        after=('synthetic' if synthetic else 'manual') if corrected else 'unknown'
                        entry['review']={'basis':after,'xy':corrected,
                                         'offset_px':math.dist(corrected,xy) if corrected and xy else None}
                    before[kind]+=1
                    reviewed[after]+=1
                    if kind!='unknown':
                        present.add(actor)
                    bucket=actor+'/'+joint
                    phases[phase][kind]+=1
                    per_joint[bucket][kind]+=1
                    durations[kind]+=dt or 0
                    span[bucket]=span[bucket]+(dt or 0) if kind=='unknown' else 0
                    longest[bucket]=max(longest[bucket],span[bucket])
                    samples.append(entry)
                row['actors'][actor]=samples
            count['both' if len(present)==2 else 'one' if present else 'none']+=1
            stream.write(json.dumps(row,allow_nan=False,separators=(',',':'))+'\n')
            n+=1
    if n!=len(pts) or sum(before.values())!=30*n:
        raise ValueError('Unaccounted source pictures')
    identity=identities(packet)
    report={**identity,'schema':SCHEMA,'training_eligible':False,'source_kind':packet['native']['sourceKind'],
            'actors':actors,'joints':list(JOINTS),'unit':'unique decoded actor-joint pictures, selected clip only',
            'frames':n,'original':before,'with_notes':reviewed,'pictures_with_any_visible':count,
            'actor_joint_seconds_to_last_pts':durations,'longest_unknown_s_to_last_pts':longest,
            'by_phase':phases,'by_joint':per_joint,'guards':sorted(guards),
            'edge_holds':packet.get('edge_holds',{}),'crossing_fraction':CROSSING_FRACTION,
            'minimum_shared_joints':MIN_SHARED,
            'time_base':meta['time_base'],'sample_aspect_ratio':meta['sample_aspect_ratio'],
            'display_rotation_degrees':meta['display_rotation_degrees'],'display_size':packet['size'],
            'anchors_nearest_picture':anchors,'missing_landmarks':[label for label in ('Approach','Both ready') if label not in anchors],
            'window_basis':'Explicit phase anchors only. Outside pictures retained. No inferred entry or recovery.',
            'coordinate_basis':'Display raster samples in pixels. PTS in seconds. Unknown final picture duration.',
            'uncertainty':{'confidence':None,'camera_calibration':None,'depth_measured':False,
                           'rotation_measured':False,'contact_measured':False,'near_sides':packet['near'],
                           'anatomy':'reviewer assignment','floor':'assumed'},
            'inputs':hashes,'annotations_sha256':digest(notes) if notes else None,'annotation_count':len(corrections),
            'notes_affect_motion':False,'rows_sha256':digest(rows_path)}
    if source:
        schedule,blocked,eligible=trials(pts,anchors,guards,visible,unknown,actors,synthetic,packet['size'])
        report['image_trials']={**evaluate(source,meta,schedule),'eligible':eligible,'blocked':blocked}
        if digest(source)!=packet['source_sha256']:
            raise ValueError('Media changed while decoding')
    return report

def verify_ledger(dest,packet):
    report=load_json(dest/'source-ledger.json')
    if (report['schema']!=SCHEMA or any(report[k]!=v for k,v in identities(packet).items())
            or report['frames']!=packet['decoded_frames'] or report['training_eligible'] is not False
            or report['notes_affect_motion'] is not False or report['joints']!=list(JOINTS)
            or report['source_kind']!=packet['native']['sourceKind']
            or report['rows_sha256']!=digest(dest/'source-frames.jsonl')):
        raise ValueError('Source ledger identity differs')
    actors=[a['id'] for a in packet['frames'][0]['actors']]
    prior=None
    count=0
    annotated=0
    raw,with_notes=Counter(),Counter()
    phases=defaultdict(Counter)
    with (dest/'source-frames.jsonl').open() as stream:
        for line in stream:
            row=json.loads(line)
            if (row['frame']!=count or list(row['actors'])!=actors
                    or not math.isfinite(row['pts']) or prior is not None and prior>=row['pts']):
                raise ValueError('Source clock or actor inventory differs')
            for points in row['actors'].values():
                if len(points)!=len(JOINTS):
                    raise ValueError('Incomplete source joint inventory')
                for p in points:
                    kind=p['basis']
                    if kind not in ('manual','inferred','unknown','synthetic') or (
                            kind!='unknown' and (kind=='synthetic')!=(report['source_kind']=='synthetic')):
                        raise ValueError('Unsupported source claim')
                    raw[kind]+=1
                    phases[row['phase']][kind]+=1
                    with_notes[p.get('review',p)['basis']]+=1
                    annotated+=int('review' in p)
            prior=row['pts']
            count+=1
    if (count!=report['frames'] or annotated!=report['annotation_count'] or raw!=report['original']
            or with_notes!=report['with_notes'] or phases!=report['by_phase']):
        raise ValueError('Source coverage totals differ')
    if 'image_trials' in report:
        tracking=report['image_trials']
        if (tracking['affects_motion'] is not False or tracking['training_eligible'] is not False or
                tracking['status']!=Counter(t['status'] for t in tracking['trials'])
                or tracking['matched_holdouts']['count']!=sum('error_px' in t for t in tracking['trials'])):
            raise ValueError('Unverified image proposals')
