export function withYoungFighters(base) {
  return {
    ...base,
    holly_claw: base.holly_claw ?? base.chad,
    chad_young: base.chad,
    dale_young: base.dale,
    sonny_young: base.sonny,
  };
}
