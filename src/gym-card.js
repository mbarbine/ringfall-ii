// src/gym-card.js
import { disciplines } from "./spotbook.js";

const punch={act:"punch"},kick={act:"kick"},jump={act:"jump"},grab={act:"grapple"};
const plunge={...kick,guard:true},mount={...punch,guard:true};
const catches=[grab,{...grab,z:-1},{...grab,z:1},{...grab,x:1}];
const drums=[punch,kick,punch],ribs=[kick,punch,kick];
const sequence=(first,gap,inputs)=>Object.fromEntries(inputs.map((press,i)=>[first+i*gap,press]));
const shot=(id,title,line,hint,end,script,options={})=>({id,title,line,hint,end,script,...options});

// Both seats send ordinary button edges. Use the same neutral opening as
// Quick match or the existing mat/apron starts. No animation or hit overrides.
export const sequences=[
  shot("sling","Turntable Sling","← + N  ›  J",
    "Call Punch while the grip settles. Swing them out wide.",145,
    {7:{act:"slam",x:-1},16:punch}),
  shot("drive","Crater Drive","↓ + N  ›  K  ›  U",
    "Tap Kick in the lift, then Fly as they fall for the senton.",161,
    {7:{act:"slam",z:1},37:kick,67:{act:"fly"}}),
  shot("breakfall","Breakfall","Match the lift  ›  counter",
    "Wait for Drive. Tap Kick to land on your feet, then Punch to counter.",151,
    {47:kick,91:punch},{rival:{7:{act:"slam",z:1},17:kick}}),
  shot("livewire","Rope reversal","Kick as the ropes stretch",
    "The rival attacks first. Tap Kick on the rebound or guard to brace.",128,
    {24:kick},{opening:"back",rival:{6:{act:"fly",x:1}}}),
  shot("comeback","Leap into range","Punch from outside the pocket",
    "Start with space. A neutral punch commits the jump at takeoff.",87,{6:punch},{opening:"space"}),
  shot("turbine","Turbine","Kick › Kick › Kick",
    "Land three neutral kicks using Capoeira. A fourth calls the heel finisher.",119,
    sequence(5,7,[kick,kick,kick]),{discipline:1}),
  shot("blackout","Blackout","Punch › Kick › Punch",
    "Land punch, kick and punch with Prison brawl.",109,sequence(5,7,[punch,kick,punch]),{discipline:3}),
  shot("hardline","Hardline headbutt","Headbutt","Watch the pullback, contact and recoil. Use H or D-pad Up.",86,{8:{act:"headbutt"}}),
  shot("skywheel","Skywheel","↑ + U  /  Fly","Spin through a high kick. Hold Up and tap Fly.",91,{8:{act:"fly",z:-1}}),
  shot("net","Air catch","Guard at contact  ›  Slam","Catch Skywheel with a late guard, then tap Slam within 16 ticks.",139,
    {24:{guard:true},32:{act:"slam"}},{rival:{8:{act:"fly",z:-1}}}),
  shot("cathedral","Cathedral Heel","↗ + U  /  Fly","Use either up diagonal and Fly for the somersault.",101,{8:{act:"fly",x:1,z:-1}}),
  shot("split","Split Decision","→ + U  /  Fly","Extend both boots together. A sidestep leaves you open.",92,{8:{act:"fly",x:1}}),
  shot("overcast","Overcast Elbow","← + U  /  Fly","Step through with the elbow. Shorter arc, faster landing.",85,{8:{act:"fly",x:-1}}),
  shot("orbit","Low Orbit","↓ + U  /  Fly","Sweep the lead leg instead of going high.",85,{8:{act:"fly",z:1}}),
  shot("butterfly","Butterfly","↘ + U  /  Fly","Use a down diagonal to turn sideways in the air.",94,{8:{act:"fly",x:1,z:1}}),
  shot("riot","Riot Act","Grab  ›  B  ›  H  ›  V  ›  ↓ + N",
    "Tie up, then book a slap, headbutt, knee and slam. A block ends the string.",186,
    {6:grab,10:{act:"smack"},16:{act:"headbutt"},22:{act:"kung"},27:{act:"slam",z:1}}),
  shot("senton","Blue Ridge Senton","Fly over a grounded rival",
    "When Fly changes to Senton, tap U. The other wrestler can roll clear.",129,
    {7:{act:"fly"}},{drill:"thunder"}),
  shot("pickup","Lift into powerbomb","N on the mat",
    "Stand near the fallen wrestler and select Lift bomb. Steer the carry or tap Dodge to cancel.",164,
    {...sequence(3,1,Array(8).fill({x:-1,z:1})),11:{act:"slam"}},{drill:"thunder"}),
  shot("fallout","Cutter into head plunge","Jump  ›  N  ›  H on descent",
    "Catch the other wrestler, then tap Headbutt just before the landing to book the plunge.",206,
    {4:jump,10:{act:"slam"},68:{act:"headbutt"}}),
  shot("slam","Drag into Crater Drop","M  ›  steer  ›  ↓ + N",
    "Drag into space, then hold Down and press Slam.",136,{7:{act:"drag"},37:{act:"slam",z:1}}),
  shot("switchback","Smack into kung kick","B  ›  ↑ + V",
    "Book the kick during the slap. Both moves use their normal range.",90,{6:{act:"smack"},10:{act:"kung",z:-1}}),
  ...[
    ["eagle","Eagle Arch",0,-1,"↑"],["whirl","Turntable",-1,0,"←"],
    ["press","Freight Elevator",1,-1,"↗"],["circuit","Full Circuit",-1,-1,"↖"],
    ["tide","Riptide",1,0,"→"],["overpass","Overpass",-1,1,"↙"],
    ["falls","Falls Cutter",1,1,"↘"],["crater","Crater Drop",0,1,"↓"]
  ].map(([id,title,x,z,arrow])=>shot(id,title,arrow+" + N","Hold the direction as you tap Slam. Keep the rival in reach.",135,
    {7:{act:"slam",x,z}})),
  shot("thunder","Cutter to Thunder Roll","Jump › 1 › 4 › Punch › Kick › Punch",
    "Take the catch early. Wait for the mount option after the landing, then alternate three taps.",214,
    {0:jump,4:grab,73:mount,...sequence(74,1,drums)}),
  shot("ten","Ten kicks","Kick × 10","Ten separate presses. The counter tracks blocks by the partner.",278,
    sequence(9,6,Array(10).fill(kick)),{guard:true,drill:"ten"}),
  ...disciplines.map((name,i)=>shot(["kung","capoeira","jiujitsu","brawl"][i],name,"Punch › Kick › Punch",
    "Same wrestlers, different style. Keep the stick centered for the style selection.",104,
    {7:punch,15:kick,25:punch},{discipline:i})),
  shot("wheel","Wheel kick","2","Let the pivot finish. Watch the free arm and supporting foot.",105,
    {8:{...kick,x:-1,z:-1,guard:true}}),
  shot("knee","Jumping knee","3","Start from standing and close the gap in the air.",90,{8:{...kick,x:-1,guard:true}}),
  shot("sweep","Sweep","4","Watch the lower leg give way, then the shoulders.",93,{8:{...kick,x:-1,z:1}}),
  shot("heel","Heel drop","Guard + 2","Hold Guard until the alternate row appears.",102,{8:{...kick,x:1,z:-1,guard:true}}),
  shot("boot","One-Two Boot","Punch › Punch › Kick","Keep the stick neutral. Each of the first two punches has to land.",112,
    sequence(7,8,[punch,punch,kick])),
  ...["Blue Ridge Cutter","Mill Wheel","Switchblade Toss","Quarry Drop"].map((name,i)=>
    shot(["cutter","mill","switch","quarry"][i],name,"Jump › "+(i+1),
      "Jump and select the catch before landing. The lift can still be reversed.",138,{4:jump,10:catches[i]})),
  shot("elbow","Jumping elbow drop","1","Get beside the downed wrestler and select Elbow drop.",96,{7:punch},{drill:"thunder"}),
  shot("leg","Jumping leg drop","2","Select Leg drop while the opponent is down.",106,{7:kick},{drill:"thunder"}),
  shot("plunge","Flying head plunge","3","Select Head plunge on the ground row.",110,{7:plunge},{drill:"thunder"}),
  shot("ribs","Rib Rattler","4 › Kick › Punch › Kick","Pounce, then alternate body, head and body.",135,
    {6:mount,...sequence(10,5,ribs)},{drill:"thunder"}),
  shot("drag","Hair drag","Grab","Approach the head and tap Grab. The partner has time to break the grip.",104,{7:grab},{drill:"thunder"}),
  shot("apron","Apron pull-out","Grab","From ringside, grab the boots by the apron.",98,{7:grab},{drill:"apron"})
];
