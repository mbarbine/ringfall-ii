"""Compile sparse ASCII movement goals. No measurement of 3D, rig authority or training."""
import argparse
from bisect import bisect_left, bisect_right
import hashlib
import json
import math
import os
from pathlib import Path

POINTS = ('pelvis', 'chest', 'leftFoot', 'rightFoot', 'leftShin', 'rightShin', 'leftHand', 'rightHand')


def _portable_channel(xs, ys, clock, sigma):
    """Dependency-free PCHIP and Gaussian nearest-edge filter for the retained fixture."""
    h = [b-a for a,b in zip(xs,xs[1:])]
    slopes = [(b-a)/step for a,b,step in zip(ys,ys[1:],h)]

    def endpoint(a,b,u,v):
        d = ((2*a+b)*u-a*v)/(a+b)
        if d*u <= 0:
            return 0.
        return 3*u if u*v <= 0 and abs(d) > 3*abs(u) else d

    if len(xs) == 2:
        tangent = slopes*2
    else:
        tangent = [endpoint(h[0],h[1],slopes[0],slopes[1])]
        for a,b,u,v in zip(h,h[1:],slopes,slopes[1:]):
            tangent.append(0. if u*v <= 0 else 3*(a+b)/((2*b+a)/u+(2*a+b)/v))
        tangent.append(endpoint(h[-1],h[-2],slopes[-1],slopes[-2]))
    values = []
    for t in clock:
        k = max(0, min(len(xs)-2,bisect_right(xs,t)-1))
        u = max(0., min(1., (t-xs[k])/h[k]))
        values.append(ys[k]+(ys[k+1]-ys[k])*u*u*(3-2*u) +
                      h[k]*u*(1-u)*((1-u)*tangent[k]-u*tangent[k+1]))
    radius = round(4*sigma)
    kernel = [(i,math.exp(-.5*(i/sigma)**2)) for i in range(-radius,radius+1)]
    norm = sum(w for _,w in kernel)
    return [sum(w*values[max(0,min(len(values)-1,j+i))] for i,w in kernel)/norm
            for j in range(len(values))]


def _resample(times, coords, clock, portable):
    if portable:
        return list(zip(*(_portable_channel(times,ys,clock,1.8) for ys in zip(*coords))))
    from scipy.ndimage import gaussian_filter1d
    from motion import SMOOTHING_SIGMAS, resample_pts
    return gaussian_filter1d(resample_pts(times,coords,clock),SMOOTHING_SIGMAS[-1],
                             axis=0,mode='nearest').tolist()


def compile_track(data, path):
    """Use verified intake PTS, or the explicitly retained relative-clock fixture."""
    portable = data is None
    raw = path.read_bytes()
    lines = raw.decode('ascii').splitlines()
    if not lines:
        raise ValueError('Empty movement notes')
    sha,window,cut,*fields = lines[0].split()
    calibration = list(map(float,fields))
    scale,cx,ground,offset_x,offset_y,zoom = calibration
    cut = int(cut)
    if not all(math.isfinite(x) for x in calibration) or min(scale,zoom)<=0:
        raise ValueError('Invalid image calibration')
    if portable:
        if sha!='DERIVED' or window!='Late-slam':
            raise ValueError('Only the retained fixture uses relative frame numbers')
        w = dict(id=window,start=0,end=63,marker=54)
        pts = [n/30 for n in range(w['end'])]
        flags = {}
    else:
        if sha=='DERIVED' or sha!=data['source_sha256']:
            raise ValueError('Wrong source')
        w = next((w for w in data['windows'] if w['id']==window),None)
        pts = data['pts_s']
        flags = {r['frame']:r['reasons'] for r in data['flags']}
    if not w or not w['start']<cut<=w['end']:
        raise ValueError('Unknown window or invalid cut')
    keys = {role:{name:[] for name in POINTS} for role in ('A','B')}
    for line in lines[1:]:
        if not line.strip() or line.lstrip().startswith('#'):
            continue
        role,name,*tokens = line.split()
        if role not in keys or name not in keys[role]:
            raise ValueError('Unknown actor or channel')
        seq = keys[role][name]
        for token in tokens:
            frame,basis,x,y,z = token.split(',')
            f = int(frame)
            xyz = list(map(float,(x,y,z)))
            if (not w['start']<=f<w['end'] or seq and f<=seq[-1][0] or
                    basis not in ('O','I','A') or f>=cut and basis!='A' or
                    not all(math.isfinite(v) and abs(v)<100000 for v in xyz)):
                raise ValueError('Invalid, duplicate or cross-cut annotation')
            seq.append((f,basis,xyz))
    bounds = {(s[0][0],s[-1][0]) if len(s)>=2 else None for r in keys.values() for s in r.values()}
    if None in bounds or len(bounds)!=1:
        raise ValueError('Explicitly bound each channel over the same interval')
    first,last = bounds.pop()
    if first>=cut or pts[last]-pts[first]>30:
        raise ValueError('Use a single bounded shot')
    if any('timestamp-gap' in flags.get(i,[]) for i in range(first,last+1)):
        raise ValueError('Split at timestamp gaps')
    clock = [pts[first]+j/60 for j in range(1+math.floor((pts[last]-pts[first])*60+1e-4))]
    samples = []
    for t in clock:
        i = bisect_right(pts,t+1e-6)-1
        samples.append(dict(pts=round(t,7),frame=i,flags=flags.get(i,[]),actors=[]))
    for channels in keys.values():
        for row in samples:
            row['actors'].append({})
        for name,seq in channels.items():
            times = [pts[s[0]] for s in seq]
            coords = [((x-cx)/scale,(ground-y)/scale,z/100) for _,_,(x,y,z) in seq]
            values = _resample(times,coords,clock,portable)
            for j,row in enumerate(samples):
                k = min(len(times)-1,bisect_left(times,clock[j]-1e-6))
                a = k if abs(times[k]-clock[j])<1e-6 else max(0,k-1)
                basis = 'interpolated'
                if seq[k][1]=='A' or seq[a][1]=='A' or row['frame']>=cut:
                    basis = 'authored'
                elif a==k:
                    basis = 'image-proxy' if seq[k][1]=='O' else 'occluded-estimate'
                elif times[k]-times[a]>.25:
                    basis = 'long-gap-prior'
                xyz = [round(v,6) for v in values[j]]
                if not all(math.isfinite(v) and abs(v)<=6 for v in xyz):
                    raise ValueError('Out-of-range rig goal')
                row['actors'][-1][name] = dict(xyz=xyz,basis=basis,anchors=[seq[a][0],seq[k][0]])
    packet = dict(schema='frwf2.movement.derived.v1' if portable else 'frwf2.movement.review.v1',
                  window=window,marker=w['marker'],cut=cut,training_eligible=False,runtime_promoted=False,
                  depth='authored',confidence=None,fps=60,raw=keys,calibration=calibration,
                  notes_sha256=hashlib.sha256(raw).hexdigest(),samples=samples)
    if not portable:
        packet['intake'] = data
    return packet


if __name__=='__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--derived',type=Path,required=True)
    parser.add_argument('--out',type=Path,required=True)
    args = parser.parse_args()
    packet = compile_track(None,args.derived)
    os.umask(0o077)
    with args.out.open('x',encoding='ascii') as out:
        json.dump(packet,out,allow_nan=False,separators=(',',':'))
        out.write('\n')
    print(json.dumps({'frames':len(packet['samples']),'training_eligible':False}))
