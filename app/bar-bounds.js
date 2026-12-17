// The bar at rest. It only grows when there is something to show.
const compact = { width: 240, height: 42 };
const EDGE_INSET = 6;

// Snap a bar strictly to the nearest of the 4 screen edges (top, bottom, left, right).
// Corners intentionally snap to the nearest straight edge (never corner brackets).
function snapToEdge(area, rect, inset = EDGE_INSET) {
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const rightX = area.x + area.width;
  const bottomY = area.y + area.height;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(Math.round(v), hi));

  const edges = [
    {
      dock: "edge-top",
      dist: Math.max(0, cy - area.y),
      x: clamp(rect.x, area.x + inset, Math.max(area.x + inset, rightX - rect.width - inset)),
      y: area.y + inset,
    },
    {
      dock: "edge-bottom",
      dist: Math.max(0, bottomY - cy),
      x: clamp(rect.x, area.x + inset, Math.max(area.x + inset, rightX - rect.width - inset)),
      y: bottomY - rect.height - inset,
    },
    {
      dock: "edge-left",
      dist: Math.max(0, cx - area.x),
      x: area.x + inset,
      y: clamp(rect.y, area.y + inset, Math.max(area.y + inset, bottomY - rect.height - inset)),
    },
    {
      dock: "edge-right",
      dist: Math.max(0, rightX - cx),
      x: rightX - rect.width - inset,
      y: clamp(rect.y, area.y + inset, Math.max(area.y + inset, bottomY - rect.height - inset)),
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

// Keep the bar's anchor rock-steady along its docked edge so hovering/expanding/
// collapsing never slides the window out from under the user's pointer.
class BarBounds {
  constructor() {
    this.dockPos = null;
    this.centerY = null;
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

  // Snap current window bounds to nearest of the 4 edges and lock edge anchor.
  snap(screen, current) {
    const { workArea } = screen.getDisplayMatching(current);
    const snapped = snapToEdge(workArea, current, EDGE_INSET);
    this.dockPos = snapped.dock;
    this.center = snapped.x + snapped.width / 2;
    this.centerY = snapped.y + snapped.height / 2;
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
    const isDockedPill =
      (size.width === 52 && size.height === 18) ||
      (size.width === 18 && size.height === 42);
    const width = within(
      size.width,
      isDockedPill ? size.width : 180,
      Math.min(area.width, 480),
    );
    const height = within(
      size.height,
      isDockedPill ? size.height : compact.height,
      area.height - 24,
    );
    if (!current) {
      this.center = area.x + area.width / 2;
      this.top = area.y + 7;
      this.centerY = this.top + height / 2;
    } else if (!this.dockPos && (current.x !== this.last?.x || current.y !== this.last?.y)) {
      this.center = current.x + (this.last?.width ?? current.width) / 2;
      this.top = current.y;
      this.centerY = current.y + (this.last?.height ?? current.height) / 2;
    }

    const rightX = area.x + area.width;
    const bottomY = area.y + area.height;

    let x = Math.max(
      area.x,
      Math.min(
        Math.round(this.center - width / 2),
        rightX - width,
      ),
    );
    let y = Math.max(
      area.y,
      Math.min(this.top, bottomY - height),
    );

    // When snapped to an edge, ALWAYS keep that edge pinned so expanding on hover
    // or collapsing back to the micro-pill strictly keeps the hovered zone covered.
    if (this.dockPos) {
      const clampX = (v) =>
        Math.max(area.x + EDGE_INSET, Math.min(Math.round(v), rightX - width - EDGE_INSET));
      const clampY = (v) =>
        Math.max(area.y + EDGE_INSET, Math.min(Math.round(v), bottomY - height - EDGE_INSET));
      const cy = this.centerY ?? this.top + height / 2;
      if (this.dockPos === "edge-top") {
        x = clampX(this.center - width / 2);
        y = area.y + EDGE_INSET;
      } else if (this.dockPos === "edge-bottom") {
        x = clampX(this.center - width / 2);
        y = bottomY - height - EDGE_INSET;
      } else if (this.dockPos === "edge-left") {
        x = area.x + EDGE_INSET;
        y = clampY(cy - height / 2);
      } else if (this.dockPos === "edge-right") {
        x = rightX - width - EDGE_INSET;
        y = clampY(cy - height / 2);
      }
    }

    this.last = { x, y, width, height };
    return this.last;
  }
}

module.exports = {
  compact,
  EDGE_INSET,
  BarBounds,
  snapToEdge,
  snapToEdgeOrCorner: snapToEdge,
};
