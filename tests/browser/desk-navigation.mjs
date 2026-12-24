// tests/browser/desk-navigation.mjs
// Existing gameplay cases follow the same disclosure a person uses, without changing their booking or assertions.
export async function openDeskSection(page,id="custom-match") {
  const section=page.locator("#"+id);
  if(await section.getAttribute("open")===null)
    await section.locator(":scope > summary").click();
}
