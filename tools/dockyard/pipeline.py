"""Offline bridge from a verified refinement-video job to fitted Dockyard motion."""
import argparse
import hashlib
import json
import math
import os
from pathlib import Path
from datetime import datetime, timezone, timedelta
import subprocess
import sys

from packet import ROOT, JOINTS, read_job, native_packet, inspect_candidate
from baseline import from_catalog
from intake import measure, verify_intake
from integrity import contained, digest, inventory, load_json, require_live
from native_rig import inspect_native_rig
from evidence import build_ledger, verify_ledger
from exchange import ordered_profiles, source_solve, native_link, attach, export_glbs, verify_export
from run import pipeline, verify_job, fingerprint

SCHEMA = 'frwf2.dockyard.review-package.v1'
TARGETS = ['chad', 'dale']
TOOL = Path(__file__).resolve().parent


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, text=True).strip()


def write(path, value, limit=None):
    data = json.dumps(value, allow_nan=False, separators=(',', ':')).encode() + b'\n'
    if limit and len(data)>limit:
        raise ValueError('Reference exceeds viewer budget')
    with os.fdopen(os.open(path, os.O_CREAT|os.O_EXCL|os.O_WRONLY, 0o600), 'wb') as stream:
        stream.write(data)


def new_folder(path, inputs):
    out = path.resolve()
    if (path.is_symlink() or any((p/'.git').exists() for p in [out, *out.parents])
            or any(out.is_relative_to(p.resolve()) for p in inputs if p)):
        raise ValueError('Use a fresh private destination outside checkouts and inputs')
    out.mkdir(mode=0o700)
    return out


def runtime_manifest(revision):
    paths = []
    for row in git('ls-tree','-r',revision,'--','src').splitlines():
        meta, name = row.split('\t')
        mode, kind, blob = meta.split()
        if mode not in ('100644','100755') or kind!='blob':
            raise ValueError('Unsupported source entry')
        paths.append(dict(path=name,gitBlob=blob))
    return dict(schema='frwf2.exact-source-runtime-fixture.v1',revision=revision,
                tree=git('rev-parse',revision+'^{tree}'),modules=paths,
                roots=['src/simulation.js','src/match-telemetry.js','src/actors.js','src/ensemble.js'])


def fitting_manifest(runtime, ids):
    revision=runtime['revision']
    fighters=load_json(ROOT/'src/data/visuals.json')['fighters']
    if any(name not in fighters or not fighters[name]['model'].startswith('/characters/')
           or '..' in fighters[name]['model'] or not fighters[name]['model'].endswith('.glb') for name in ids):
        raise ValueError('Invalid source fighter or model path')
    def entry(name):
        return {'path':name,'gitBlob':git('rev-parse',revision+':'+name)}
    return {**runtime,'schema':'frwf2.exact-source-native-rig-fixture.v1','complete':True,
            'roots':['src/actors.js','src/league.js'],
            'modules':[entry('package.json'),*runtime['modules']],
            'assets':[entry('public'+fighters[name]['model']) for name in ids]}


def write_pins(out, revision, donor):
    runtime=runtime_manifest(revision)
    ids=TARGETS+(['chelsea','wrecking_ball'] if donor else [])
    write(out/'runtime.json',runtime)
    write(out/'native-source.json',fitting_manifest(runtime,ids))
    return runtime


def pinned_inputs(revision, near, donor):
    catalog = ROOT/'src/data/catalog.json'
    baseline = from_catalog(catalog, revision)
    if baseline['catalog_blob']!=git('rev-parse',revision+':src/data/catalog.json'):
        raise ValueError('Dirty sizing catalogue')
    fighters = load_json(ROOT/'src/data/visuals.json')['fighters']
    profiles = {p['id']:p for p in baseline['roster']}
    rigs = []
    for i, name in enumerate(TARGETS+(['chelsea','wrecking_ball'] if donor else [])):
        model = 'public'+fighters[name]['model']
        if not model.startswith('public/characters/') or '..' in model or not model.endswith('.glb'):
            raise ValueError('Unexpected character path')
        rig = inspect_native_rig(ROOT/model, git('rev-parse',revision+':'+model), profiles[name],
                                 near[i] if i<2 else 'left')
        if rig['canonical_joint_order']!=list(JOINTS):
            raise ValueError('Different canonical skeleton')
        rigs.append(rig)
    return baseline, rigs


def tool_receipt():
    paths = [p for root in [TOOL,ROOT/'tools/refinement-video'] for p in root.iterdir()
             if p.suffix in ('.js','.mjs','.html','.css','.py')]
    paths.append(TOOL/'three-r188.json')
    paths.extend(ROOT/'tools'/name for name in ('grip-continuity.mjs','grip-sequence.mjs','segment-triangle-distance.mjs'))
    paths.append(ROOT/'package.json')
    pkg = ROOT/'node_modules/three/package.json'
    version = load_json(pkg)['version']
    if version!=load_json(ROOT/'package.json')['dependencies']['three']:
        raise ValueError('Use the exact project Three version')
    return {'source_sha256':{str(p.relative_to(ROOT)):digest(p) for p in sorted(paths)},
            'three':version, 'node':subprocess.check_output(['node','--version'],text=True).strip(),
            'python':sys.version.split()[0], 'three_module_sha256':digest(pkg.parent/'build/three.module.js'),
            'dirty_tools':bool(git('status','--porcelain','--','tools/dockyard','tools/refinement-video',
                                    'tools/grip-continuity.mjs','tools/grip-sequence.mjs'))}


def resolve_binding(spec, folder):
    """Map optional original video landmarks to actual v2 output indices, with residuals."""
    if ('anchors' in spec)==('source_frames' in spec):
        raise ValueError('Supply one set of candidate or decoded-frame anchors')
    if 'anchors' in spec:
        return spec
    _, manifest, meta, _, artifact = read_job(folder)
    rows = [r for r in manifest['clips'] if r['id']==spec['clip']]
    if len(rows)!=1:
        raise ValueError('Unknown candidate')
    clip = load_json(artifact('motion',rows[0]['clip_path']))
    supported = [f for f in clip['frames'] if not f['synthetic'] and f['source_frame'] is not None]
    anchors, errors = {}, {}
    for label, source in spec['source_frames'].items():
        if not supported or type(source) is not int or not 0<=source<len(meta['pts_s']):
            raise ValueError('Unsupported source landmark')
        nearest = min(supported,key=lambda f:abs(f['source_frame']-source))
        errors[label] = nearest['source_frame']-source
        if abs(errors[label])>1:
            raise ValueError('No candidate within one decoded picture of '+label)
        anchors[label] = nearest['frame']
    return {**spec,'anchors':anchors,'source_frame_residuals':errors}


def execute(out, **kwargs):
    # Upstream tools also create sidecars. Establish a private mask before
    # any of those writers run, including when invoked via the Python API.
    previous=os.umask(0o077)
    try:
        return _execute(out,**kwargs)
    finally:
        os.umask(previous)


def _execute(out, *, job=None, source=None, reference=None, binding=None, suite=False,
            support_hints=None, render_media=True, control_expiry=None,
            native_job=None, authored_floor_support=False, export_glb=False, probe_gaps=False, annotations=None,
            surface_fit=False):
    if bool(binding)!=bool(job or reference) or (job and reference) or (reference and not source):
        raise ValueError('Supply either a verified job or source and reference with a binding')
    if (suite and binding) or (not reference and support_hints) or (source and not binding):
        raise ValueError('Incompatible private inputs or suite')
    if binding and (type(binding.get('seat')) is not int or binding['seat'] not in (0,1)
                    or binding.get('near') not in (['left','left'],['left','right'],['right','left'],['right','right'])):
        raise ValueError('Two reviewed anatomical assignments are required')
    if binding and control_expiry is not None:
        raise ValueError('Only scripted controls can select their own deadline')
    if not binding and (native_job or authored_floor_support):
        raise ValueError('Native source stages require a bound video candidate')
    if (probe_gaps and not source) or (annotations and not binding):
        raise ValueError('Image tests need matching media. Notes require a binding')
    if surface_fit and binding and binding['event']!='slam':
        raise ValueError('The experimental wrist offsets only apply to a Slam')
    dest = new_folder(out,[job,reference,source,native_job,annotations])
    fit=None
    revision = git('rev-parse','HEAD')
    runtime = write_pins(dest,revision,not binding)
    receipt = tool_receipt()
    catalog, rigs = pinned_inputs(revision,binding['near'] if binding else ['left','left'],not binding)
    write(dest/'rigs.json',rigs)
    write(dest/'baseline.json',catalog)
    # Native candidates, including brand new scripted controls, must have a
    # nonrenewing deadline. Real jobs always inherit their exact original one.
    lifetime = None if binding else control_expiry or (datetime.now(timezone.utc)+timedelta(days=1)).isoformat()
    advisory = None
    if binding:
        if source and digest(source)!=binding['source_sha256']:
            raise ValueError('Video digest differs from the binding')
        if reference:
            job=dest/'job'
            # Preserve the upstream illustrative replay as its own five-stage
            # control. Its normalized anchors do not drive the Dockyard tape.
            pipeline(source,reference,dest/'baseline.json',job,render_media=render_media,
                     native_repo=ROOT,native_manifest=dest/'runtime.json',
                     comparison_clip_id=binding['clip'],support_hints_path=support_hints)
        header,manifest,_,artifact_guards,artifact=read_job(job)
        binding=resolve_binding(binding,job)
        packet=native_packet(job,binding)
        lifetime=packet['expires_at']
        require_live(lifetime)
        ledger=build_ledger(dest,job,packet,source=source if probe_gaps else None,notes=annotations)
        write(dest/'source-ledger.json',ledger)
        source_clip=next(c for c in manifest['clips'] if c['id']==binding['clip'])
        raw=load_json(artifact('motion',source_clip['clip_path']))
        profiles,near=ordered_profiles(raw,packet)
        source_pin=dest/'native-source.json'
        if set(profiles)!=set(TARGETS):
            source_pin=dest/'guide-source.json'
            write(source_pin,fitting_manifest(runtime,profiles))
        native=source_solve(job,packet,dest,profiles,near,source_pin,
                            existing=native_job,support=authored_floor_support)
        # Reuse the very same fitted mesh capsule when identities agree.
        if export_glb:
            folder=native_job or dest/'source-native'
            source_job=load_json(folder/'job.json')
            pins=source_job['inputs']['native_sources']
            if (pins['source_manifest_sha256']==digest(dest/'native-source.json')
                    and pins['three_manifest_sha256']==digest(TOOL/'three-r188.json')
                    and set(profiles)==set(TARGETS)
                    and all(near[profiles.index(p)]==binding['near'][i] for i,p in enumerate(TARGETS))):
                fit=contained(folder,source_job['stages']['native-fit']['path']+'/native-fitting-summary.json').parent
        write(dest/'binding.json',binding)
        write(dest/'reference.json',packet,32*1024**2)
        cases=[dict(seat=binding['seat'],reversal=binding['event']=='reversal',approach=binding['approach'],packet=True)]
        advisory={'native':native,'job_fingerprint':header['input_fingerprint'],'job_revision':header['baseline_revision'],
                  'source_sha256':packet['source_sha256'],'video_rechecked':source is not None,
                  'job_included':reference is not None,'guards':sorted(artifact_guards),
                  'inventory':[inspect_candidate(load_json(artifact('motion',c['clip_path'])))[1]
                               for c in manifest['clips']]}
    else:
        cases=[dict(seat=s,reversal=r,approach=a,packet=False) for a in [True,False]
               for s in [0,1] for r in [False,True]]
        if not suite:
            cases=cases[:2]
    for case in cases:
        case['surfaceFit']=surface_fit and not case['reversal']
    write(dest/'cases.json',cases)
    require_live(lifetime)
    subprocess.run(['node',str(TOOL/'execute.mjs'),str(dest),lifetime],cwd=ROOT,check=True)
    if job:
        verify_job(job)
        require_live(lifetime)
    if export_glb:
        export_glbs(dest,len(cases),TARGETS,binding['near'] if binding else ['left','left'],fit=fit)
    if git('rev-parse','HEAD')!=revision or tool_receipt()!=receipt:
        raise ValueError('Checkout changed during review')
    manifest={'schema':SCHEMA,'revision':revision,'tree':runtime['tree'],'training_eligible':False,
              'replacement_eligible':False,'tools':receipt,'cases':cases,'expires_at':lifetime,
              'upstream':advisory,'export_glb':export_glb,'artifacts':inventory(dest)}
    write(dest/'package.json',{**manifest,'fingerprint':fingerprint(manifest)})
    return verify(dest)


def verify_case(out, i, case, receipt, entries):
    names=['episode','report','motion','engine-native','engine-skin','guide-native','guide-skin','transfer-native','transfer-skin']
    files={name:f'{i}-{name}.json' for name in names}
    if not all(name in entries for name in files.values()):
        raise ValueError('Missing fitted review artifact')
    def data(name):
        return load_json(out/files[name])
    report,episode,motion=data('report'),data('episode'),data('motion')
    proof=report['proof']
    n=proof['stateSamplesMatched']
    expiry=receipt['expires_at']
    revision=receipt['revision']
    if (type(n) is not int or not 1<=n<=421 or proof['schema']!='frwf2.native-replay-proof.v1'
            or proof['deterministic'] is not True or proof['revision']!=revision
            or proof['samples']!=n or proof['ticks']!=n-1 or report['playback']['testedTicks']!=n
            or report['guided']['playback']['testedTicks']!=n or report['guided']['metrics']['ticks']!=n
            or report['guided']['source']['kind']!=report['source']['kind']
            or report['schema']!='frwf2.dockyard.fitted-review.v1'
            or episode['schema']!='frwf2.dockyard.episode.v1' or episode['source']!='engine-simulation'
            or motion['schema']!='frwf2.dockyard.fitted-track.v1'
            or report['motion_sha256']!=entries[files['motion']]['sha256']
            or report['source']!=motion['source'] or report['source']['measured3d'] is not False
            or episode['participants']!=TARGETS or [r['id'] for r in motion['rigs']]!=TARGETS
            or any(len(r['order'])!=46 or len(set(r['order']))!=46 for r in motion['rigs'])
            or any(record['training_eligible'] is not False or record['revision']!=revision
                   or record['hz']!=60 for record in (report,motion,episode))
            or any(record['replacement_eligible'] is not False or record['expires_at']!=expiry
                   or record['episode_sha256']!=episode['sha256'] for record in (report,motion))
            or episode['options']!=report['options'] or report['seat']!=case['seat']
            or any(episode[k]!=case[k] for k in ('reversal','approach','seat'))
            or episode['ready']!=report['ready'] or episode['marks']!=report['marks']
            or episode['beat']!=report['beat'] or n!=len(episode['samples']) or n!=len(motion['samples'])):
        raise ValueError('Incomplete or conflicting fitted review case')
    policy='experimental-surface' if case['surfaceFit'] else 'preserve-goals'
    changes=[edit for sample in motion['samples'] for p in sample['participants'] for edit in p['edits']
             if edit['basis']=='experimental-surface-fit']
    if (report['gripPolicy']!=policy or motion['gripPolicy']!=policy or case['surfaceFit']!=bool(changes)
            or ('experimental wrist offsets' in report['comparison']['holds'])!=case['surfaceFit']):
        raise ValueError('Unreviewed grip policy change')
    if changes:
        fit=report['comparison']['surfaceFit']
        if (fit['samples']!=len(changes) or fit['authoredGoalsPreserved'] is not False
                or abs(fit['maxWristM']-max(math.hypot(*e['offset']) for e in changes))>1e-8
                or fit['maxPalmM']!=max(e['palmM'] for e in changes)):
            raise ValueError('Unreported experimental offset')
    # The JS exporter appends its own payload hash as the final field. Check
    # original bytes without reserializing floating-point values in Python.
    raw=(out/files['episode']).read_bytes()
    suffix=(',"sha256":"'+episode['sha256']+'"}\n').encode()
    if not raw.endswith(suffix) or hashlib.sha256(raw[:-len(suffix)]+b'}').hexdigest()!=episode['sha256']:
        raise ValueError('Incorrect episode payload')
    if case['packet']:
        packet=load_json(out/'reference.json')
        if (packet['event']!=('reversal' if case['reversal'] else 'slam')
                or packet['seat']!=case['seat'] or packet['native']['approach']!=case['approach']
                or report['source']['nativeSource']!=packet['nativeSource']
                or report['source']['binding']!=packet['native'] or report['source']['candidate']!=packet['candidate_sha256']
                or report['source']['source']!=packet['source_sha256']
                or report['source']['job']!=packet['job_fingerprint'] or sum(report['source']['counts'].values())!=30*n):
            raise ValueError('Different source linkage')
    elif report['source']['kind']!='scripted-donor':
        raise ValueError('Control includes a different motion source')
    for t,(a,b) in enumerate(zip(episode['samples'],motion['samples'])):
        if (a['tick']!=t or b['tick']!=t or a['authority']!=b['authority'] or a['phase']!=b['phase']
                or [p['id'] for p in b['participants']]!=TARGETS
                or any(p['id']!=p['local']['id'] or len(p['local']['bones'])!=46 for p in b['participants'])):
            raise ValueError('Missing tick, actor or authority link')
    for label in ('engine','guide','transfer'):
        audit=report['skin'][label]
        name=label+'-native'
        candidate,rows=data(name),data(label+'-skin')
        protected=('training_eligible','replacement_eligible','runtime_promoted','native_contact_validated',
                   'native_skin_animation_validated','source_fidelity_validated')
        if (audit['schema']!='frwf2.native-skin-audit.v1' or audit['source_revision']!=revision
                or audit['source_tree']!=receipt['tree'] or audit['evaluated_frames']!=n or len(rows)!=2*n
                or audit['actor_frame_samples']!=2*n or audit['native_fk_agreement_pass'] is not True
                or audit['fitted_segment_invariance_pass'] is not True or audit['native_fitted_skin_cpu_evaluated'] is not True
                or audit['candidate_sha256']!=entries[files[name]]['sha256']
                or candidate['schema']!='frwf2.native-retarget-candidate.v1'
                or candidate['frame_count']!=n or len(candidate['frames'])!=n
                or candidate['fitted_rig_receipt_sha256']!=audit['fitted_rig_receipt_sha256']
                or any(x['expires_at']!=expiry or x['fps']!=60 or any(x[k] is not False for k in protected)
                       for x in (candidate,audit))
                or audit['evaluated_vertices']!=sum(r['evaluated_vertices'] for r in rows)
                or any(r['frame']!=j//2 or r['profile_id']!=TARGETS[j%2] or r['training_eligible'] is not False
                       or r['expires_at']!=expiry or r['native_contact_validated'] is not False for j,r in enumerate(rows))):
            raise ValueError('Inconsistent portable native candidate or skin audit')
        video = case['packet'] and label!='engine'
        origin = packet['candidate_sha256'] if video else episode['sha256']
        if candidate['source_candidate_sha256']!=origin or candidate['episode_sha256']!=episode['sha256']:
            raise ValueError('Wrong portable source identity')
        for t,f in enumerate(candidate['frames']):
            sample=motion['samples'][t]
            linked=(video and packet['native']['sourceKind']=='authorized-video' and sample['sourceFrame'] is not None
                    and any(a['guide'] for a in sample['participants']))
            if (f['frame']!=t or f['synthetic'] is not (not linked)
                    or f['source_frame']!=(sample['sourceFrame'] if linked else None)
                    or f['source_time_s']!=(sample['pts'] if linked else None)
                    or len(f['actors'])!=2 or any(len(a['joint_provenance'])!=46 or any(
                        j['native_position_measured'] is not False or j['native_rotation_measured'] is not False
                        for j in a['joint_provenance']) for a in f['actors'])):
                raise ValueError('Portable candidate claims unverified source support')
        if label=='transfer' and receipt['export_glb']:
            verify_export(out,i,entries,candidate,expiry)
    return n


def verify(out):
    if (out.is_symlink() or not out.is_dir() or out.stat().st_mode&0o077
            or (out/'package.json').is_symlink() or not (out/'package.json').is_file()):
        raise ValueError('Expected a private real package directory')
    receipt=load_json(out/'package.json')
    identity=receipt.pop('fingerprint')
    if (receipt['schema']!=SCHEMA or receipt['training_eligible'] is not False
            or receipt['replacement_eligible'] is not False or not receipt['cases']
            or identity!=fingerprint(receipt)):
        raise ValueError('Invalid package identity')
    entries=inventory(out)
    del entries['package.json']
    if entries!=receipt['artifacts']:
        raise ValueError('Different package contents')
    if any((out/name).stat().st_mode&0o077 for name in entries):
        raise ValueError('Package files must be private')
    upstream=receipt['upstream']
    if upstream:
        require_live(receipt['expires_at'])
        packet=load_json(out/'reference.json')
        if (packet['expires_at']!=receipt['expires_at'] or packet['training_eligible'] is not False
                or upstream['job_fingerprint']!=packet['job_fingerprint']
                or upstream['source_sha256']!=packet['source_sha256']
                or fingerprint(load_json(out/'binding.json'))!=packet['native']['binding_sha256']):
            raise ValueError('Wrong upstream binding')
        if upstream['job_included']:
            verify_job(out/'job')
        verify_ledger(out,packet)
        source=upstream['native']
        if source!=packet['nativeSource'] or source['measured3d'] is not False or source['training_eligible'] is not False:
            raise ValueError('Wrong native source linkage')
        if source['included']:
            candidate,native_identity=native_link(out/'source-native',packet,included=True)
            attach(packet,candidate,native_identity,verify=True)
    else:
        require_live(receipt['expires_at'])
    cases=receipt['cases']
    if type(receipt['export_glb']) is not bool or sum(p.endswith('-export.json') for p in entries)!=(len(cases) if receipt['export_glb'] else 0):
        raise ValueError('Wrong portable export inventory')
    if load_json(out/'cases.json')!=cases or len(cases) not in ([1] if upstream else [2,8]):
        raise ValueError('Wrong review inventory')
    seen=set()
    for case in cases:
        if (set(case)!={'seat','reversal','approach','packet','surfaceFit'} or type(case['seat']) is not int or case['seat'] not in [0,1] or case['packet'] is not bool(upstream)
                or any(type(case[k]) is not bool for k in ('approach','reversal','surfaceFit'))
                or (case['reversal'] and case['surfaceFit']) or (case['seat'],case['reversal'],case['approach']) in seen):
            raise ValueError('Invalid or duplicate case')
        seen.add((case['seat'],case['reversal'],case['approach']))
    if not upstream and (len({c['surfaceFit'] for c in cases if not c['reversal']})!=1
                         or (len(cases)==2 and any(c['seat'] or not c['approach'] for c in cases))):
        raise ValueError('Inconsistent control lineup')
    for name in ['runtime.json','native-source.json','native-verification.json']:
        source=load_json(out/name)
        if source['revision']!=receipt['revision'] or source['tree']!=receipt['tree']:
            raise ValueError('Inconsistent source or tree')
    samples=sum(verify_case(out,i,c,receipt,entries) for i,c in enumerate(cases))
    require_live(receipt['expires_at'])
    return {'fingerprint':identity,'revision':receipt['revision'],'cases':len(receipt['cases']),
            'samples':samples,'scope':'local package integrity, no signature or new replay'}


def main():
    os.umask(0o077)
    parser=argparse.ArgumentParser(description=__doc__)
    for key in ['out','job','binding','source','reference','verify','support-hints','native-job','annotations']:
        parser.add_argument('--'+key,type=Path)
    parser.add_argument('--measure-only',type=Path,help='Review-window JSON for image-only intake without a motion claim')
    parser.add_argument('--surface-fit',action='store_true',help='Separate Slam study allowing wrist offsets. Always held.')
    parser.add_argument('--suite',action='store_true')
    parser.add_argument('--authored-floor-support',action='store_true',help='Apply the upstream authored support pass to the source take')
    parser.add_argument('--probe-gaps',action='store_true',help='Run bounded image trials without affecting the solve')
    parser.add_argument('--export-glb',action='store_true',help='Export and re-import each retargeted game take')
    parser.add_argument('--control-expiry',help='Explicit original deadline for a new scripted control only')
    parser.add_argument('--no-review-media',action='store_true')
    parser.add_argument('--track-intake', type=Path, help='Verified image-only job for local ASCII movement review')
    args=parser.parse_args()
    if args.track_intake:
        from movement import compile_track
        if not (args.annotations and args.source and args.out) or any(
                v for k,v in vars(args).items() if k not in ('source','out','annotations','track_intake')):
            parser.error('Use --track-intake JOB --annotations ASCII --source VIDEO --out NEW_DIRECTORY')
        verify_intake(args.track_intake)
        data=load_json(args.track_intake/'intake.json')
        if digest(args.source)!=data['source_sha256']:
            raise ValueError('Wrong original footage')
        track=compile_track(data,args.annotations)
        require_live(data['expires_at'])
        out=new_folder(args.out,[args.source,args.annotations,args.track_intake])
        write(out/'movement.json',track,32*1024*1024)
        print(json.dumps({'frames':len(track['samples']),'training_eligible':False,
                          'sha256':digest(out/'movement.json')}))
        return
    if args.measure_only:
        if (not args.source or not args.out or
                any(v for k,v in vars(args).items() if k not in ('source','out','measure_only'))):
            parser.error('Use only --measure-only SPEC --source FILE --out NEW_DIRECTORY')
        out=new_folder(args.out,[args.source,args.measure_only])
        print(json.dumps(measure(out,args.source.resolve(),load_json(args.measure_only),write,git('rev-parse','HEAD'))))
        return
    if args.verify:
        check=verify_intake if (args.verify/'intake-receipt.json').exists() else verify
        print(json.dumps(check(args.verify)))
        return
    if not args.out:
        parser.error('Set --out to a new private directory')
    result=execute(args.out,job=args.job,source=args.source,reference=args.reference,
                   binding=load_json(args.binding) if args.binding else None,suite=args.suite,
                   support_hints=args.support_hints,render_media=not args.no_review_media,control_expiry=args.control_expiry,
                   native_job=args.native_job,annotations=args.annotations,probe_gaps=args.probe_gaps,surface_fit=args.surface_fit,
                   authored_floor_support=args.authored_floor_support,export_glb=args.export_glb)
    print(json.dumps(result))


if __name__=='__main__':
    main()
