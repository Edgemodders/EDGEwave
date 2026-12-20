// Every click on a button shows at once, for 0.1 s, a hand's or a script's: media/buttons.css, EDGEfx's file taken as
// it is, has the states and this script in its header.
export function showHits(): void {
  const show = (e: MouseEvent) => {
    const b = (e.target as Element | null)?.closest?.("button");
    if (!b || b.disabled) return;
    b.classList.add("hit");
    setTimeout(() => b.classList.remove("hit"), 100);
  };
  // In the capture phase: the menu and the dialog stop their clicks before they reach the document.
  document.addEventListener("click", show, true);
}
