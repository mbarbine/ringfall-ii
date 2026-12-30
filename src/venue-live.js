// src/venue-live.js
import { crowdHeat } from "./crowd.js";
import { venues } from "./league.js";
import {arenaSignage} from "./arena-signage.js";
import {fitSignageLine} from "./signage-type.js";
// Repaint the arena's existing screen only when its actual broadcast message changes.
export function liveVenue(arena, m) {
  const board = arena.houseBoard;
  if (!board || arena.venueId !== m.options.venue) return;
  const cue=arenaSignage(m),venue=venues[m.options.venue];
  const {title}=cue,sub=cue.sub+(cue.score&&cue.kind!=="score"?" · "+cue.score:"");
  const category=cue.kind==="result"?"FINAL":cue.count!=null?"OFFICIAL":cue.priority?"LIVE CALL":"FIGHT NIGHT";
  const line=[title,sub,category,cue.venue].join("|");
  board.userData.cue={kind:cue.kind,title,sub,short:cue.short,slot:cue.slot,team:cue.team,count:cue.count,t:cue.t,event:cue.event?.n??null,priority:cue.priority};
  if (board.userData.line !== line) {
    const map = board.material.map,
      g = map.image.getContext("2d");
    g.fillStyle = "#11161e";
    g.fillRect(0, 0, 1024, 192);
    g.fillStyle="#ffffff05";
    for(let x=170;x<1024;x+=56){g.beginPath();g.moveTo(x,0);g.lineTo(x+24,0);g.lineTo(x-48,192);g.lineTo(x-72,192);g.fill();}
    const accent="#"+venue.accent.toString(16).padStart(6,"0");
    g.fillStyle=accent;g.fillRect(0,0,1024,5);g.fillRect(0,0,168,192);
    g.fillStyle="#10141c";g.fillRect(12,16,144,160);
    g.fillStyle="#f7ead3";
    fitSignageLine(g,"FRWF",84,75,123,{size:43,minSize:36,weight:"italic 900",align:"center"});
    g.fillStyle=accent;
    fitSignageLine(g,category,84,116,123,{size:23,minSize:16,weight:"800",align:"center"});
    g.fillStyle="#b0b7bb";
    fitSignageLine(g,"VIRGINIA",84,151,123,{size:17,minSize:15,weight:"700",align:"center"});
    g.fillStyle="#c7b69a";
    fitSignageLine(g,cue.venue,194,35,796,{size:22,minSize:19,weight:"800"});
    g.fillStyle=cue.count!=null?"#ffe6a5":cue.kind==="miss"||cue.kind==="block"?"#bbd7e7":"#fff3df";
    const headline=fitSignageLine(g,title,192,116,802,{size:82,minSize:42,weight:"italic 900"});
    g.fillStyle=accent;g.fillRect(195,134,796,2);
    g.fillStyle="#e0e4e7";
    const subtitle=fitSignageLine(g,sub,196,168,796,{size:29,minSize:20,weight:"700"});
    map.needsUpdate = true;
    board.userData.line=line;
    board.userData.signageLines={headline,subtitle};
    board.userData.signagePaints=(board.userData.signagePaints??0)+1;
  }
  const lamps = arena.houseLamps, reduced = !!arena.minimizeMotion?.matches;
  // Receipt identity changes on replay replacement and on the native rolling
  // event window, even when a corrected frame has the same match tick.
  const events=m.events,eventCount=events?.length,latest=events?.[eventCount-1];
  const changedEvents=!reduced && (lamps?.events!==events || lamps?.eventCount!==eventCount || lamps?.latest!==latest);
  if (lamps?.objects !== m.objects || lamps?.tick !== m.tick || lamps?.reduced !== reduced || changedEvents) {
    const fade = (kind) => {
      const at = m.objects?.find((o) => o.kind === kind)?.brokenAt;
      return at == null ? 0 : Math.min(1, Math.max(0, (m.tick - at) / 27));
    };
    const heat=reduced?0:crowdHeat(events,m.tick)/100;
    const cheer=heat*heat;
    const left=fade("lampLeft"),right=fade("lampRight");
    arena.key.intensity = 3.1 - left*.97 + .21*heat;
    arena.rim.intensity = 2.8 - right*1.36 + .67*cheer;
    if (arena.truss) {
      arena.truss.color.setRGB(1-.19*cheer,.75+.14*cheer,.46+.52*cheer);
      arena.halo.opacity=.64+.36*heat;
    }
    arena.houseLamps = { objects: m.objects, tick: m.tick, reduced, events, eventCount, latest };
  }
}
