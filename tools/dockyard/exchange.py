"""Bind the upstream native solve and reuse its GLB exporter without a parallel fitter."""
import json
import math
import os
from pathlib import Path
import subprocess
import tempfile

from packet import ROOT, JOINTS
from integrity import contained, digest, load_json
from native_run import native_pipeline, verify_native_job, validate_native_job

UPSTREAM = ROOT/'tools/refinement-video'
THREE = Path(__file__).with_name('three-r188.json')


def ordered_profiles(clip, packet):
    """native_run uses one near side per unique profile, in original actor order."""
    directions = {a['id']:(a['profile'],side) for a,side in zip(packet['frames'][0]['actors'],packet['near'])}
    by_profile = {}
    for actor in clip['frames'][0]['actors']:
        profile,side = directions[actor['actor']]
        if profile!=actor['profile_id'] or by_profile.setdefault(profile,side)!=side:
            raise ValueError('Conflicting anatomical assignments for a shared fitted profile')
    return list(by_profile),list(by_profile.values())


def native_link(folder, packet, *, included):
    """Read exactly the inventory checked by the upstream verifier."""
    job = load_json(folder/'job.json')
    validate_native_job(job,folder,completed=True)
    inputs = job['inputs']
    definition = inputs['candidate']
    if (job['expires_at']!=packet['expires_at']
            or inputs['upstream']['input_fingerprint']!=packet['job_fingerprint']
            or definition['sha256']!=packet['candidate_sha256'] or definition['clip_id']!=packet['clip_id']
            or definition['frame_count']!=len(packet['frames'])):
        raise ValueError('Native source is from a different candidate, run or expiry')
    artifacts = job['deliverables']
    path = contained(folder,artifacts['candidate'])
    audit_path = contained(folder,artifacts['audit'])
    audit = load_json(audit_path)
    candidate = load_json(path)
    identity = digest(path)
    if (candidate['schema']!='frwf2.native-retarget-candidate.v1' or candidate['fps']!=60
            or candidate['source_candidate_sha256']!=packet['candidate_sha256']
            or candidate['id']!=packet['clip_id'] or candidate['expires_at']!=packet['expires_at']
            or candidate['source_joint_order']!=list(JOINTS) or len(candidate['frames'])!=len(packet['frames'])
            or candidate['coordinate_system']!={'up':'+Y','forward':'+Z','units':'m','handedness':'right'}
            or audit['candidate_sha256']!=identity or audit['evaluated_frames']!=len(packet['frames'])
            or audit['native_fk_agreement_pass'] is not True or audit['fitted_segment_invariance_pass'] is not True
            or any(r[k] is not False for r in (audit,candidate)
                   for k in ('native_contact_validated','training_eligible','replacement_eligible','runtime_promoted'))):
        raise ValueError('Invalid native pose, provenance or audit identity')
    summary = {'schema':job['schema'],'included':included,'job':job['input_fingerprint'],
               'job_sha256':digest(folder/'job.json'),'revision':inputs['native_sources']['revision'],
               'motion_sha256':identity,'audit_sha256':digest(audit_path),
               'authored_floor_support':inputs['settings']['authored_floor_support'],
               'cpu_floor_clearance':audit['native_cpu_floor_clearance_pass'],
               'rig_receipts':candidate['fitted_rig_receipt_sha256'],
               'basis':'Upstream fitted FK guide. Local orientations and depth are inferred or authored.',
               'measured3d':False,'training_eligible':False,'native_contact_validated':False}
    return candidate,summary


def attach(packet, candidate, summary, *, verify=False):
    """Keep the original proxy and the upstream FK side by side, masked identically."""
    mapping = {}
    for a,side in zip(packet['frames'][0]['actors'],packet['near']):
        rig = candidate['rigs'][a['id']]
        receipt = rig['fitted_rig_receipt']
        if (rig['profile_id']!=a['profile'] or receipt['near_side']!=side
                or receipt['source_identity']['revision']!=summary['revision']):
            raise ValueError('Wrong native source identity or anatomical side')
        mapping[a['id']] = [rig['native_joint_order'].index(receipt['canonical_to_native'][j]) for j in JOINTS]
    for frame,row in zip(candidate['frames'],packet['frames'],strict=True):
        if (frame['frame']!=row['index'] or frame['synthetic']!=row['synthetic']
                or (row['source'] is not None and row['source']!=frame['source_frame'])):
            raise ValueError('Native source changes the candidate clock')
        actors = {a['actor']:a for a in frame['actors']}
        for a in row['actors']:
            solved = actors[a['id']]
            xyz = [solved['world_xyz_m'][k] for k in mapping[a['id']]]
            if (solved['profile_id']!=a['profile'] or len(solved['joint_provenance'])!=46
                    or any(p['native_position_measured'] is not False or p['native_rotation_measured'] is not False
                           for p in solved['joint_provenance'])
                    or any(len(v)!=3 or not all(math.isfinite(x) for x in v) for v in xyz)):
                raise ValueError('Unqualified native evidence or joint order')
            if verify and a['fittedXYZ']!=xyz:
                raise ValueError('Derived guide differs from the upstream fitted source')
            a['fittedXYZ']=xyz
    if verify and packet.get('nativeSource')!=summary:
        raise ValueError('Native source inventory changed')
    packet['nativeSource']=summary


def source_solve(job, packet, dest, profiles, near, manifest, *, existing=None, support=False):
    folder=existing if existing else dest/'source-native'
    if existing is None:
        native_pipeline(job,folder,clip=packet['clip_id'],repo=ROOT,source_manifest=manifest,
                        three_manifest=THREE,near_sides=near,authored_floor_support=support)
    verify_native_job(folder)
    candidate,summary=native_link(folder,packet,included=existing is None)
    inputs=load_json(folder/'job.json')['inputs']
    if (profiles!=inputs['candidate']['profiles'] or near!=inputs['settings']['near_sides']
            or support!=summary['authored_floor_support']
            or inputs['upstream']['job_receipt_sha256']!=digest(job/'job.json')):
        raise ValueError('Source profiles, assumptions or original job bytes differ')
    attach(packet,candidate,summary)
    return summary


def run_tool(name, *args):
    subprocess.run(['node',UPSTREAM/name,*args],cwd=ROOT,check=True,stdout=subprocess.DEVNULL)


def write_audit(directory, dest, i):
    directory.mkdir(mode=0o700)
    audit=load_json(dest/f'{i}-report.json')['skin']['transfer']
    files=[directory/'native-skin-audit.json',directory/'native-skin-frames.jsonl']
    files[0].write_text(json.dumps(audit,allow_nan=False)+'\n')
    with files[1].open('x') as stream:
        for row in load_json(dest/f'{i}-transfer-skin.json'):
            stream.write(json.dumps(row,allow_nan=False)+'\n')
    (directory/'SHA256SUMS').write_text(''.join(f'{digest(f)}  {f.name}\n' for f in files))


def export_glbs(dest, count, targets, near, fit=None):
    """Re-use native-review-build's capsule, pinned exporter and importer check.

    Its standalone source viewer describes rest fingers and a proxy target.
    Retain only the portable animation and its checks for game takes.
    """
    with tempfile.TemporaryDirectory(dir=dest) as tmp:
        work=Path(tmp)
        if fit is None:
            fit=work/'fit'
            run_tool('native-fit.mjs','--repo',ROOT,'--source-manifest',dest/'native-source.json',
                     '--three-manifest',THREE,'--ids',','.join(targets),'--near-sides',','.join(near),'--out',fit)
        for i in range(count):
            audit=work/f'audit-{i}'
            result=work/f'export-{i}'
            write_audit(audit,dest,i)
            run_tool('native-review-build.mjs','--retarget',dest/f'{i}-transfer-native.json','--fit',fit,
                     '--audit',audit,'--out',result,'--three',ROOT/'node_modules/three','--dependency-manifest',THREE)
            summary=load_json(result/'native-review-summary.json')
            for filename in (summary['candidate_id']+'-native-skinned.glb','native-glb-roundtrip.json','native-review-cpu.json'):
                file=contained(result,filename)
                record=next(r for r in summary['outputs'] if r['path']==filename)
                if digest(file)!=record['sha256'] or record['bytes']!=file.stat().st_size:
                    raise ValueError('Changed exported bytes')
                fd=os.open(dest/f'{i}-{filename}',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
                with os.fdopen(fd,'wb') as stream:
                    stream.write(file.read_bytes())
            # Do not claim a retained HTML file or confuse its descriptions with game provenance.
            summary['outputs']=[r for r in summary['outputs'] if not r['path'].endswith('.html')]
            summary['scope']='Dockyard portable animation only. Static capsule morphs and no shader effects.'
            fd=os.open(dest/f'{i}-export.json',os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
            with os.fdopen(fd,'w') as stream:
                json.dump(summary,stream,allow_nan=False)


def verify_export(dest, i, entries, candidate, expires):
    summary=load_json(dest/f'{i}-export.json')
    test=load_json(dest/f'{i}-native-glb-roundtrip.json')
    files={candidate['id']+'-native-skinned.glb','native-glb-roundtrip.json','native-review-cpu.json'}
    if (summary['candidate_sha256']!=entries[f'{i}-transfer-native.json']['sha256']
            or summary['candidate_id']!=candidate['id'] or summary['frame_count']!=candidate['frame_count']
            or summary['glb_roundtrip']!=test or test['passed'] is not True or test['loop'] is not False
            or test['expires_at']!=expires or test['final_pose_hold_s']!=1/60
            or any(summary[key] is not False for key in ('native_contact_validated','training_eligible','replacement_eligible'))
            or len(summary['outputs'])!=3 or {r['path'] for r in summary['outputs']}!=files
            or any(entries[f"{i}-{r['path']}"]!={'sha256':r['sha256'],'bytes':r['bytes']} for r in summary['outputs'])):
        raise ValueError('Portable animation, sampled re-import or source digest differs')
