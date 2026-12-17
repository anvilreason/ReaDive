// The bar at rest. It only grows when there is something to show.
const compact = { width: 240, height: 42 };

// Snap a dragged bar to the nearest of the 4 screen edges (so it never floats
// stranded in the middle of the screen), OR fold into a corner ONLY when the
// bar's matching corner is within the small diagonal corner pocket (default 72px).
function snapToEdgeOrCorner(area, rect, cornerRadius = 72) {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const rightX = area.x + area.width;
  const bottomY = area.y + area.height;

  // Measure distance from each of the bar's own outer corners to the matching
  // screen corner so wide (240px) and compact bars behave identically.
  const corners = [
    {
      dock: "corner-tl",
      dist: Math.hypot(rect.x - area.x, rect.y - area.y),
      x: area.x,
      y: area.y,
    },
    {
      dock: "corner-tr",
      dist: Math.hypot(rect.x + rect.width - rightX, rect.y - area.y),
      x: rightX - rect.width,
      y: area.y,
    },
    {
      dock: "corner-bl",
      dist: Math.hypot(rect.x - area.x, rect.y + rect.height - bottomY),
      x: area.x,
      y: bottomY - rect.height,
    },
    {
      dock: "corner-br",
      dist: Math.hypot(
        rect.x + rect.width - rightX,
        rect.y + rect.height - bottomY,
      ),
      x: rightX - rect.width,
      y: bottomY - rect.height,
    },
  ];
  corners.sort((a, b) => a.dist - b.dist);
  if (corners[0].dist <= cornerRadius) {
    return {
      dock: corners[0].dock,
      x: Math.round(corners[0].x),
      y: Math.round(corners[0].y),
      width: rect.width,
      height: rect.height,
    };
  }

  const edges = [
    {
      dock: "edge-top",
      dist: Math.max(0, cy - area.y),
      x: Math.max(
        area.x + 8,
        Math.min(Math.round(rect.x), rightX - rect.width - 8),
      ),
      y: area.y,
    },
    {
      dock: "edge-bottom",
      dist: Math.max(0, bottomY - cy),
      x: Math.max(
        area.x + 8,
        Math.min(Math.round(rect.x), rightX - rect.width - 8),
      ),
      y: bottomY - rect.height,
    },
    {
      dock: "edge-left",
      dist: Math.max(0, cx - area.x),
      x: area.x,
      y: Math.max(
        area.y + 8,
        Math.min(Math.round(rect.y), bottomY - rect.height - 8),
      ),
    },
    {
      dock: "edge-right",
      dist: Math.max(0, rightX - cx),
      x: rightX - rect.width,
      y: Math.max(
        area.y + 8,
        Math.min(Math.round(rect.y), bottomY - rect.height - 8),
      ),
    },
  ];
  edges.sort((a, b) => a.dist - b.dist);
  return {
    dock: edges[0].dock,
    x: Math.round(edges[0].x),
    y: Math.round(edges[0].y),
    width: rect.width,
    height: rect.height,
  };
}

// Keep the bar's top center as its anchor. A panel that grows near a
// display edge may have to shift, but closing it should undo that shift.
// Dragging either size establishes a new anchor on the current display.
class BarBounds {
  constructor() {
    this.dockPos = "edge-top";
  }

  // At fractional scale Electron can report a larger size than we set.
  fit(screen, current, size = this.last ?? current) {
    const { bounds, workArea } = screen.getDisplayMatching(current);
    // Electron can return a display even when the bar's screen is gone.
    if (
      current.x + current.width <= bounds.x ||
      current.y + current.height <= bounds.y ||
      current.x >= bounds.x + bounds.width ||
      current.y >= bounds.y + bounds.height
    )
      return this.place(screen.getPrimaryDisplay().workArea, null, size);
    return this.place(workArea, current, size);
  }

  // Snap current window bounds to nearest edge or small corner zone.
  snap(screen, current) {
    const { workArea } = screen.getDisplayMatching(current);
    const snapped = snapToEdgeOrCorner(workArea, current);
    this.dockPos = snapped.dock;
    this.center = snapped.x + snapped.width / 2;
    this.top = snapped.y;
    this.last = {
      x: snapped.x,
      y: snapped.y,
      width: snapped.width,
      height: snapped.height,
    };
    return { ...this.last, dock: snapped.dock };
  }

  // Where the bar hangs, for a sheet that should line up with it.
  anchor() {
    return this.last && { center: this.center, top: this.last.y };
  }

  place(area, current, size = compact) {
    const within = (value, low, high) =>
      Math.min(high, Math.max(low, Math.ceil(value)));
    const isDockedShape =
      (size.width === 104 && size.height === 26) ||
      (size.width === 26 && size.height === 104) ||
      (size.width === 78 && size.height === 78) ||
      (size.width >= 40 && size.width <= 72 && size.height === compact.height);
    const width = within(
      size.width,
      isDockedShape ? size.width : 180,
      Math.min(area.width, 480),
    );
    const height = within(
      size.height,
      isDockedShape ? size.height : compact.height,
      area.height - 24,
    );
    if (!current) {
      this.center = area.x + area.width / 2;
      this.top = area.y + 7;
    } else if (current.x !== this.last?.x || current.y !== this.last?.y) {
      this.center = current.x + (this.last?.width ?? current.width) / 2;
      this.top = current.y;
    }
    let x = Math.max(
      area.x,
      Math.min(
        Math.round(this.center - width / 2),
        area.x + area.width - width,
      ),
    );
    let y = Math.max(
      area.y,
      Math.min(this.top, area.y + area.height - height),
    );
    // Keep docked edge/corner shapes pinned flush against their snapped edge or corner.
    if (isDockedShape && this.dockPos) {
      const rightX = area.x + area.width;
      const bottomY = area.y + area.height;
      if (
        this.dockPos === "edge-left" ||
        this.dockPos === "corner-tl" ||
        this.dockPos === "corner-bl"
      )
        x = area.x;
      if (
        this.dockPos === "edge-right" ||
        this.dockPos === "corner-tr" ||
        this.dockPos === "corner-br"
      )
        x = rightX - width;
      if (
        this.dockPos === "edge-top" ||
        this.dockPos === "corner-tl" ||
        this.dockPos === "corner-tr"
      )
        y = area.y;
      if (
        this.dockPos === "edge-bottom" ||
        this.dockPos === "corner-bl" ||
        this.dockPos === "corner-br"
      )
        y = bottomY - height;
    }
    this.last = { x, y, width, height };
    return this.last;
  }
}
module.exports = { compact, BarBounds, snapToEdgeOrCorner };
