import { cupQualified, houseSpots } from "./house.js";

// A foyer noticeboard and waypoint: never a booking or save location.
export const bookingDesk = Object.freeze({ x: -4.4, z: 2.2 });
export const nearBookingDesk = (x, z) =>
  Math.hypot(x - bookingDesk.x, z - bookingDesk.z) < 1.18;
export const obstructsBookingDesk = (x, z) =>
  Math.abs(x - bookingDesk.x) < 1.34 &&
  Math.abs(z - (bookingDesk.z - 1.06)) < .24;

export function nextTrainingMat(visit, stations) {
  return stations.find(({ id }) => !visit?.drills?.includes(id));
}

export function bookingDeskBrief(visit, drills) {
  const houses = Object.keys(houseSpots);
  const earned = houses.filter((venue) => visit?.spots?.includes(venue));
  const drillsCleared = drills.filter((id) => visit?.drills?.includes(id)).length;
  const crowns = Number.isSafeInteger(visit?.cups) && visit.cups > 0 ? visit.cups : 0;
  const target = !cupQualified(visit)
    ? houses.find((venue) => !earned.includes(venue))
    : crowns && drillsCleared < drills.length ? "gym" : "cup";
  return {
    target,
    houseTally: earned.length + "/" + houses.length + " House Spots",
    trainingTally: drillsCleared + "/" + drills.length + " mats cleared",
    crownTally: crowns ? crowns + (crowns === 1 ? " crown" : " crowns") : "No cup crown",
  };
}
