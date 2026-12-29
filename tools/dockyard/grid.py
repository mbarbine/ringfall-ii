"""Fixed cell luminance, edge-aware reconstruction and innovation filtering.
Only scalar differences leave the decoder. No image or pose reconstruction export.
"""
import numpy as np
from video import decode_frames

def restore(x):
    # Four-neighbor range kernel. Recenter to preserve grid mean.
    x=x.astype(np.float32)
    p=np.pad(x,1,mode='edge')
    total=x.copy()
    weight=np.ones_like(x)
    for y in (p[:-2,1:-1],p[2:,1:-1],p[1:-1,:-2],p[1:-1,2:]):
        w=.5/(1+((x-y)/10)**2)
        total+=w*y
        weight+=w
    out=total/weight
    return np.clip(out+(x-out).mean(),0,255)

def stream(images,pts,boundaries):
    previous=None
    count=0
    for n,image in enumerate(images):
        count+=1
        x=image.astype(np.float32)
        z=restore(x)
        if n==0 or n in boundaries or pts[n]-pts[n-1]>.085:
            state=z
            variance=4.
            yield None
        else:
            # Larger innovations admit rapid changes. Small ones retain history.
            innovation=z-state
            prior=variance+30*(pts[n]-pts[n-1])+innovation**2*.5
            gain=prior/(prior+16)
            variance=(1-gain)*prior
            state=state+gain*innovation
            yield [round(float(np.abs(d).mean()),4) for d in (x-previous,state-last)]
        previous,last=x,state
    if count!=len(pts):
        raise ValueError('Incomplete cell stream')

def trace(source,data):
    cuts={f['frame'] for f in data['flags']}
    images=decode_frames(source,64,36)
    return list(stream(images,data['pts_s'],cuts))
