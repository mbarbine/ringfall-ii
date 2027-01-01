// src/room-formats.js
// Join order is also the simulation slot order. Even slots share the red corner.
export const roomFormats = [
  {kind:"online", mode:"online", size:2, label:"One on one"},
  {kind:"online-royale-3", mode:"royale", size:3, label:"Battle royal"},
  {kind:"online-tag", mode:"tag", size:4, label:"Tornado Tag"},
  {kind:"online-royale-5", mode:"royale", size:5, label:"Battle royal"},
  {kind:"online-trios", mode:"tag", size:6, label:"Three-on-three tag"},
];
export const maxRoomPlayers = roomFormats.at(-1).size;
export const roomFormat = kind => roomFormats.find(entry=>entry.kind===kind);
export const roomBySize = size => roomFormats.find(entry=>entry.size===size);
export const extendedRoom = size => size!==2 && size!==4;
