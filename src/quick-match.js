// src/quick-match.js
// Quick Match is a predictable local card, independent of advanced desk modes.
export function quickMatchOptions(card) {
  return {ids:card.ids.slice(0,2),designs:card.designs.slice(0,2),seed:card.seed,
    mode:"singles",venue:"dome",format:"standard",difficulty:"normal",opening:"space",closeStart:true,
    ...(card.movementTuning?{movementTuning:{...card.movementTuning}}:{}),
    ...(card.adrenaline?{adrenaline:{...card.adrenaline}}:{})};
}

// Quick Match starts from its first visible frame without a hidden input gate.
// Preserve the existing wait-for-player behavior for other local openings.
export function waitForOpeningInput(match,cmd,{mobile=false,quick=false}={}) {
  return !quick && (mobile || !!match.options.closeStart) && !match.tick &&
    match.options.mode!=="training" && !cmd.act && !cmd.x && !cmd.z && !cmd.guard &&
    (!cmd.run || match.options.opening==="rush");
}
