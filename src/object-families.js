// src/object-families.js
// Object family material data: a leaf module with no imports, so the
// league, environment and environment-moves modules can all read it
// without an import cycle.
// How much condition a unit of force removes, and how much persistent
// debris a break leaves behind, per object family.
export const objectFamilies = Object.freeze({
  chair:   { name: "Folding chair",    mass: 6,  material: "steel",   durability: 34, debris: 3, portable: true },
  bin:     { name: "Galvanized bin",   mass: 4,  material: "tin",     durability: 26, debris: 2, portable: true },
  ladder:  { name: "Steel ladder",     mass: 11, material: "steel",   durability: 52, debris: 2, portable: true },
  case:    { name: "Equipment case",   mass: 14, material: "plywood", durability: 58, debris: 4, portable: true },
  pallet:  { name: "Timber pallet",    mass: 9,  material: "timber",  durability: 30, debris: 5, portable: false },
  rail:    { name: "Steel barricade",  mass: 18, material: "steel",   durability: 66, debris: 2, portable: false },
  steps:   { name: "Ring steps",       mass: 22, material: "steel",   durability: 74, debris: 2, portable: false },
  door:    { name: "Backstage door",   mass: 13, material: "timber",  durability: 44, debris: 4, portable: false },
  speaker: { name: "Speaker stack",    mass: 16, material: "plywood", durability: 48, debris: 4, portable: false },
  lamp:    { name: "Work light",       mass: 5,  material: "glass",   durability: 18, debris: 3, portable: false },
  table:   { name: "Table",            mass: 8,  material: "timber",  durability: 36, debris: 6, portable: false },
  post:    { name: "Ring post",        mass: 30, material: "steel",   durability: 90, debris: 0, portable: false },
  apron:   { name: "Ring apron",       mass: 40, material: "timber",  durability: 96, debris: 0, portable: false },
  wall:    { name: "Venue wall",       mass: 60, material: "masonry", durability: 120, debris: 2, portable: false },
});

// Venue hazard fixtures: the fixed pieces a fighter can be sent into.
// Ring venues get posts and an apron edge; open venues get walls. Every
// venue also gets a door where the layout has one (backstage always).
const venueFixtures = (venue) => {
  const v = venues[venue];
  if (!v) return [];
  const fixtures = [];
  if (v.ring) {
    for (const [i, sx] of [-1, 1].entries())
      for (const sz of [-1, 1])
        fixtures.push({ id: `post_${i}_${sz > 0 ? 1 : 0}`, kind: "post", x: sx * v.x, z: sz * v.z, fixture: true });
    fixtures.push({ id: "apron_north", kind: "apron", x: 0, z: v.z + 0.4, fixture: true });
    fixtures.push({ id: "apron_south", kind: "apron", x: 0, z: -v.z - 0.4, fixture: true });
  } else {
    fixtures.push({ id: "wall_north", kind: "wall", x: 0, z: -v.z - 0.6, fixture: true });
    fixtures.push({ id: "wall_south", kind: "wall", x: 0, z: v.z + 0.6, fixture: true });
    fixtures.push({ id: "door_east", kind: "door", x: v.x + 0.6, z: 0, fixture: true });
  }
  if (venue === "backstage") fixtures.push({ id: "door_west", kind: "door", x: -v.x - 0.6, z: 1.5, fixture: true });
  return fixtures;
};
