import images from "./data/venue-images.json" with { type: "json" };
export function setVenuePlate(venue) {
  const entry = images[venue];
  if (!entry) return;
  const style = document.documentElement.style;
  const supports = CSS.supports(
    "background-image",
    'image-set(url("a.avif") type("image/avif"),url("a.webp") type("image/webp"))',
  );
  const pair = (avif, webp) =>
    supports
      ? 'image-set(url("' +
        avif +
        '") type("image/avif"),url("' +
        webp +
        '") type("image/webp"))'
      : 'url("' + webp + '")';
  style.setProperty("--small-plate", pair(entry.avif640, entry.webp640));
  style.setProperty(
    "--large-plate",
    pair(entry.avif1280, "/kit/" + venue + ".webp"),
  );
}
