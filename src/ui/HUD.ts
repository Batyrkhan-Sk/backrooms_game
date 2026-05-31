/**
 * Minimal diegetic-ish UI. No minimap, no compass, no objective markers — per
 * the design rules. Just a start/pause overlay and a faint, occasional status
 * line that grows more unreliable as sanity drops.
 */
export class HUD {
  private overlay: HTMLDivElement;
  private title: HTMLDivElement;
  private hint: HTMLDivElement;
  private status: HTMLDivElement;
  private debug: HTMLDivElement;

  onStart: (() => void) | null = null;

  constructor(root: HTMLElement) {
    this.overlay = document.createElement("div");
    Object.assign(this.overlay.style, {
      position: "fixed",
      inset: "0",
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      justifyContent: "center",
      gap: "1.2rem",
      background: "radial-gradient(circle at center, rgba(20,18,8,0.7), rgba(0,0,0,0.95))",
      color: "#cdbf7e",
      textAlign: "center",
      zIndex: "10",
      transition: "opacity 0.6s",
      cursor: "pointer",
    } as CSSStyleDeclaration);

    this.title = document.createElement("div");
    this.title.textContent = "LEVEL 0";
    Object.assign(this.title.style, {
      fontSize: "4rem",
      letterSpacing: "1.2rem",
      textIndent: "1.2rem",
      textShadow: "0 0 18px rgba(201,180,88,0.6)",
    } as CSSStyleDeclaration);

    this.hint = document.createElement("div");
    this.hint.innerHTML =
      "You have no-clipped out of reality.<br/><br/>" +
      "<b>WASD</b> move &nbsp; <b>Mouse</b> look &nbsp; <b>Shift</b> run &nbsp; <b>C</b> crouch<br/><br/>" +
      "<span style='opacity:0.7'>click to begin</span>";
    Object.assign(this.hint.style, {
      fontSize: "1rem",
      lineHeight: "1.6",
      maxWidth: "560px",
      opacity: "0.85",
    } as CSSStyleDeclaration);

    this.overlay.append(this.title, this.hint);
    root.appendChild(this.overlay);

    this.overlay.addEventListener("click", () => this.onStart?.());

    // Faint status line, bottom-left.
    this.status = document.createElement("div");
    Object.assign(this.status.style, {
      position: "fixed",
      left: "18px",
      bottom: "14px",
      color: "rgba(205,191,126,0.5)",
      fontSize: "0.8rem",
      fontFamily: "Courier New, monospace",
      zIndex: "6",
      pointerEvents: "none",
      textShadow: "0 0 6px rgba(0,0,0,0.8)",
      transition: "opacity 1s",
    } as CSSStyleDeclaration);
    root.appendChild(this.status);

    // Hidden-by-default debug readout (toggle with backquote).
    this.debug = document.createElement("div");
    Object.assign(this.debug.style, {
      position: "fixed",
      right: "10px",
      top: "10px",
      color: "rgba(160,255,160,0.65)",
      fontSize: "0.72rem",
      fontFamily: "Courier New, monospace",
      whiteSpace: "pre",
      textAlign: "right",
      zIndex: "6",
      pointerEvents: "none",
      display: "none",
    } as CSSStyleDeclaration);
    root.appendChild(this.debug);
    window.addEventListener("keydown", (e) => {
      if (e.code === "Backquote") {
        this.debug.style.display = this.debug.style.display === "none" ? "block" : "none";
      }
    });
  }

  showStart(): void {
    this.overlay.style.opacity = "1";
    this.overlay.style.pointerEvents = "auto";
    this.overlay.style.display = "flex";
  }

  hideStart(): void {
    this.overlay.style.opacity = "0";
    this.overlay.style.pointerEvents = "none";
    setTimeout(() => (this.overlay.style.display = "none"), 600);
  }

  showPaused(): void {
    this.title.textContent = "— paused —";
    this.hint.innerHTML = "<span style='opacity:0.7'>click to return</span>";
    this.showStart();
  }

  setStatus(text: string): void {
    this.status.textContent = text;
  }

  setDebug(text: string): void {
    if (this.debug.style.display !== "none") this.debug.textContent = text;
  }
}
