/**
 * Keyboard + pointer-lock mouse input. Owns the pointer lock lifecycle and
 * exposes a simple polling API plus accumulated mouse delta per frame.
 */
export class Input {
  private keys = new Set<string>();
  private mouseDX = 0;
  private mouseDY = 0;
  locked = false;

  onLockChange: ((locked: boolean) => void) | null = null;

  constructor(private element: HTMLElement) {
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
    document.addEventListener("mousemove", this.handleMouseMove);
    // Lost focus should release all keys so we don't "stick" moving.
    window.addEventListener("blur", () => this.keys.clear());
  }

  requestLock(): void {
    this.element.requestPointerLock();
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.code);
  };
  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerLockChange = () => {
    this.locked = document.pointerLockElement === this.element;
    if (!this.locked) this.keys.clear();
    this.onLockChange?.(this.locked);
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.locked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  isDown(code: string): boolean {
    return this.keys.has(code);
  }

  /** Returns and clears the accumulated mouse movement for this frame. */
  consumeMouse(): { dx: number; dy: number } {
    const out = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return out;
  }
}
