import { venueBooking } from "./circuit.js";
import { federationCup, houseSpots } from "./house.js";
import { fighters, venues } from "./league.js";

// The scouting ring is outside the gate interaction radius. No new booking ID.
export const gateRange = 2.8;
export const scoutRange = .76;
const scoutOffset = 3.7;
// The Cup's eastern shoulder is occupied by the Underground facade.
export const scoutingPost = (gate) => ({
  gate, x: gate.x + (gate.id === "cup" ? -scoutOffset : scoutOffset), z: gate.z,
});
export const nearScoutingPost = (post, x, z) => Math.hypot(x - post.x, z - post.z) < scoutRange;
export const obstructsScoutingPost = (post, x, z) =>
  Math.abs(x - post.x) < .75 && Math.abs(z - (post.z - 1.05)) < .22;

export function scoutingBrief(id, gate, visit = {}) {
  const isCup = gate.id === "cup";
  const title = isCup ? "Federation Cup" : venues[gate.id].name;
  const booking = isCup ? federationCup(id, visit) : venueBooking(id, gate.id);
  if (!booking) {
    const houses = Object.keys(houseSpots);
    const earned = houses.filter((venue) => visit.spots?.includes(venue)).length;
    return { title, ready: false, line: `Locked · ${earned}/${houses.length} House Spots earned` };
  }
  const format = isCup ? "Two out of three falls" :
    booking.format === "brawl" ? "Last wrestler standing" : "One on one";
  const goal = isCup ? "Cup challenge" :
    visit.spots?.includes(gate.id) ? "House Spot earned" : houseSpots[gate.id].goal;
  return {
    title,
    ready: true,
    line: [fighters[booking.ids[1]].name, format, booking.difficulty, goal].join(" · "),
  };
}
