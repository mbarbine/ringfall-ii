// src/render-lab-scene.js
import * as T from "three";
import {deckGeometry,deckResponse} from "./deck.js";
import {federationPrint} from "./canvas-print.js";
import {venues} from "./league.js";
const venue=venues.dome;
export function fixture(width,height) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x191922);
  scene.add(new T.HemisphereLight(0xfff0e1,0x42495c,1.32));
  const key = new T.DirectionalLight(0xffe7d1,3.1);
  key.position.set(-4,10,6);
  scene.add(key);
  const rim = new T.DirectionalLight(0x88b5ed,2.8);
  rim.position.set(2,4,-5);
  scene.add(rim);
  const root = new T.Group();
  scene.add(root);
  const cloth = new T.MeshStandardMaterial({color:0xbfb3a1,roughness:.92});
  const print = federationPrint(venue,false);
  const ink = new T.MeshStandardMaterial({map:print,transparent:true,roughness:.94,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  const surface = deckGeometry(new T.PlaneGeometry(2*venue.x,2*venue.z,48,36),venue);
  const mat = new T.Mesh(surface,cloth);
  const mark = new T.Mesh(surface,ink);
  for (const deck of [mat,mark]) {
    deck.rotation.x=-Math.PI/2;
    root.add(deck);
  }
  mark.position.y = .002;
  const posts = new T.BoxGeometry(.2,1.8,.2), postMat = new T.MeshStandardMaterial({
    color:0x717681,roughness:.43,metalness:.65});
  const braid = new T.MeshStandardMaterial({color:venue.color,roughness:.45});
  const ropeX = new T.CylinderGeometry(.037,.037,2*venue.x,12);
  const ropeZ = new T.CylinderGeometry(.037,.037,2*venue.z,12);
  for (const x of [-venue.x,venue.x]) for(const z of [-venue.z,venue.z]){
    const post = new T.Mesh(posts,postMat);
    post.position.set(x,.78,z);
    root.add(post);
  }
  for(const y of [.48,.91,1.36]) for(const side of [-1,1]){
    const alongX = new T.Mesh(ropeX,braid);
    alongX.rotation.z=Math.PI/2;
    alongX.position.set(0,y,side*venue.z);
    const alongZ = new T.Mesh(ropeZ,braid);
    alongZ.rotation.x=Math.PI/2;
    alongZ.position.set(side*venue.x,y,0);
    root.add(alongX,alongZ);
  }
  const camera = new T.PerspectiveCamera(34,width/height,.05,100);
  const cue = [{t:0,deck:[.7,-.6,1.3]}];
  return {
    scene,camera,
    advance(frame,orbit=true,events=null,reduced=false) {
      if(orbit){
        const yaw = frame*.012;
        camera.position.set(Math.sin(yaw)*15,7.1,Math.cos(yaw)*15);
        camera.lookAt(0,.45,0);
      }
      const response=events===null?deckResponse(venue,cue,frame%88,false):deckResponse(venue,events,frame,reduced);
      for(const plane of [mat,mark]) for(let i=0;i<response.length;i++)
        plane.morphTargetInfluences[i]=response[i];
    },
    close() {
      for(const asset of [cloth,print,ink,surface,posts,postMat,braid,ropeX,ropeZ])asset.dispose();
    }
  };
}

