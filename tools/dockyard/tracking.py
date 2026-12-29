"""Optional leave-one-picture-out image test. Never writes into a motion track."""
from collections import deque, Counter, defaultdict
from fractions import Fraction
import math

import numpy as np
from scipy.signal import correlate2d
from video import decode_frames

# Frozen engineering limits in the bounded analysis raster. These are rejection
# criteria for an experiment, not learned confidence or performer calibration.
POLICY = dict(version=1, patch_radius=6, search_radius=9, min_texture=7, min_correlation=.80,
              min_uniqueness=.035, max_roundtrip_px=1.5, max_disagreement_px=2.5,
              max_displacement_fraction=.05, max_span_s=.085, event_guard_s=.08,
              analysis_long_edge=768, maximum_trials=240)


def raster(meta):
    """FFmpeg autorotates. Map display sample centers to a square pixel analysis raster."""
    text=meta['sample_aspect_ratio']
    if text in ('N/A','0:1',None):
        raise ValueError('Unknown sample aspect. Image trials require an explicit transform')
    ratio=Fraction(text.replace(':','/'))
    if not 1/16<=ratio<=16:
        raise ValueError('Invalid sample aspect')
    w,h=meta['display_width'],meta['display_height']
    width,height=(w,h*float(ratio)) if round(meta['display_rotation_degrees'])%180 else (w*float(ratio),h)
    gain=min(1.,POLICY['analysis_long_edge']/max(width,height))
    shape=[round(width*gain),round(height*gain)]
    if min(shape)<2*(POLICY['search_radius']+POLICY['patch_radius'])+1:
        raise ValueError('Insufficient image support for a patch')
    return shape,np.array([shape[0]/w,shape[1]/h])


def match(a,b,point,expected):
    """Zero-mean NCC with independent local-maximum and subpixel peak tests."""
    radius=POLICY['patch_radius']
    search=POLICY['search_radius']
    def window(image,location,r):
        x,y=map(round,location)
        if x-r<0 or y-r<0 or x+r>=image.shape[1] or y+r>=image.shape[0]:
            return None
        return image[y-r:y+r+1,x-r:x+r+1].astype(np.float64)
    patch=window(a,point,radius)
    region=window(b,expected,radius+search)
    if patch is None or region is None:
        return 'outside'
    if patch.std()<POLICY['min_texture']:
        return 'low_texture'
    patch-=patch.mean()
    ones=np.ones_like(patch)
    total=correlate2d(region,ones,'valid')
    energy=correlate2d(region**2,ones,'valid')-total**2/patch.size
    scores=correlate2d(region,patch,'valid')/np.sqrt(np.maximum(1e-9,energy)*np.sum(patch**2))
    y,x=np.unravel_index(scores.argmax(),scores.shape)
    high=float(scores[y,x])
    if high<POLICY['min_correlation']:
        return 'weak'
    if min(x,y,2*search-x,2*search-y)<1:
        return 'edge'
    yy,xx=np.indices(scores.shape)
    unique=high-float(scores[(xx-x)**2+(yy-y)**2>4].max())
    if unique<POLICY['min_uniqueness']:
        return 'ambiguous'
    def peak(a,b):
        v=2*(a+b-2*high)
        return 0 if v>=-1e-9 else np.clip((a-b)/v,-.5,.5)
    delta=np.array([x+peak(scores[y,x-1],scores[y,x+1]),y+peak(scores[y-1,x],scores[y+1,x])])-search
    return np.round(expected)+delta+(point-np.round(point)),high,unique


def predict(images, start, end, times):
    """Two independent endpoints, both inverse checks and an actual PTS interpolant."""
    a,b,c=images
    p,r=map(np.asarray,(start,end))
    dt=times[2]-times[0]
    if not times[0]<times[1]<times[2] or dt>POLICY['max_span_s']:
        return {'status':'timing'}
    if np.linalg.norm(r-p)>POLICY['max_displacement_fraction']*math.hypot(*a.shape):
        return {'status':'fast'}
    u=(times[1]-times[0])/dt
    seed=p+(r-p)*u
    estimates=[]
    for image,key in [(a,p),(c,r)]:
        forward=match(image,b,key,seed)
        if isinstance(forward,str):
            return {'status':forward}
        inverse=match(b,image,forward[0],key)
        if isinstance(inverse,str):
            return {'status':'reverse_'+inverse}
        miss=float(np.linalg.norm(inverse[0]-key))
        if miss>POLICY['max_roundtrip_px']:
            return {'status':'roundtrip','roundtrip_px':miss}
        estimates.append((forward[0],min(forward[1],inverse[1]),min(forward[2],inverse[2]),miss))
    difference=float(np.linalg.norm(estimates[0][0]-estimates[1][0]))
    if difference>POLICY['max_disagreement_px']:
        return {'status':'disagreement','disagreement_px':difference}
    blend=(1-u)*estimates[0][0]+u*estimates[1][0]
    return {'status':'proposal','prediction':blend,'disagreement_px':difference,
            'min_ncc':min(e[1] for e in estimates),'min_uniqueness':min(e[2] for e in estimates),
            'roundtrip_px':max(e[3] for e in estimates)}


def evaluate(source,meta,schedule):
    """Decode once, keeping three pictures at a time. Truth is withheld from the predictor."""
    shape,scale=raster(meta)
    rows=[]
    pictures=deque(maxlen=3)
    pts=meta['pts_s']
    count=0
    for end,image in enumerate(decode_frames(source,*shape)):
        count+=1
        pictures.append(image)
        if end<2 or end-1 not in schedule:
            continue
        times=pts[end-2:end+1]
        for test in schedule[end-1]:
            p,r=np.array(test['endpoints_px'])
            result=predict(pictures,(p+.5)*scale-.5,(r+.5)*scale-.5,times)
            row={**test,**result,'basis':'inferred 2D only','span_s':times[-1]-times[0],
                 'endpoint_frames':[end-2,end],'confidence':None}
            baseline=p+(r-p)*(times[1]-times[0])/(times[2]-times[0])
            row['linear_px']=baseline.tolist()
            if test['truth_px'] is not None:
                row['linear_error_px']=float(np.linalg.norm(baseline-test['truth_px']))
            if result['status']=='proposal':
                xy=(row.pop('prediction')+.5)/scale-.5
                # Constant velocity prior with adaptive innovation gain in raster units.
                # Never use withheld truth, or accept a rejected match.
                innovation=float(np.linalg.norm((xy-baseline)*scale))
                noise=.25+result['disagreement_px']**2+result['roundtrip_px']**2
                gain=innovation**2/(innovation**2+noise) if innovation<.5 else 1.
                adaptive=baseline+gain*(xy-baseline)
                row['adaptive_px']=adaptive.tolist()
                row['adaptive_gain']=gain
                row['proposed_px']=xy.tolist()
                row['offset_from_linear_px']=float(np.linalg.norm(xy-baseline))
                if test['truth_px'] is not None:
                    row['adaptive_error_px']=float(np.linalg.norm(adaptive-test['truth_px']))
                    row['error_px']=float(np.linalg.norm(xy-test['truth_px']))
            rows.append(row)
    if count!=len(pts):
        raise ValueError('Decoded count changed during the holdout')
    valid=[r for r in rows if 'error_px' in r]
    def metric(samples):
        errors=[s['error_px'] for s in samples]
        return {'count':len(errors),'median_px':float(np.median(errors)) if errors else None,
                'p90_px':float(np.percentile(errors,90)) if errors else None,
                'adaptive_median_px':float(np.median([s['adaptive_error_px'] for s in samples])) if samples else None,
                'adaptive_p90_px':float(np.percentile([s['adaptive_error_px'] for s in samples],90)) if samples else None,
                'linear_median_px':float(np.median([s['linear_error_px'] for s in samples])) if samples else None}
    cohorts=defaultdict(list)
    for row in valid:
        for key in ('actor','joint','phase','speed_band','scale_band','truth_kind'):
            cohorts[key+'/'+row[key]].append(row)
    return {'algorithm':'bidirectional zero-mean normalized cross-correlation','policy':POLICY,
            'raster':shape,'display_to_raster_scale':scale.tolist(),'pixel_mapping':'(px+0.5)*scale-0.5',
            'quality_units':'analysis pixels for roundtrip/disagreement, display sample pixels for holdout error',
            'status':dict(Counter(r['status'] for r in rows)),'matched_holdouts':metric(valid),
            'cohorts':{k:metric(v) for k,v in sorted(cohorts.items())},'trials':rows,
            'limits':'Patch agreement cannot establish body identity. No occluded or unsupported event truth.',
            'affects_motion':False,'training_eligible':False}
