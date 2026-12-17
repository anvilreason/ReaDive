const { execFile } = require("node:child_process");
const { promisify } = require("node:util");

// Shortcuts are stored the way Electron writes them, such as “Control+Space”,
// standalone function keys such as “F8”, or macOS left/right modifier taps
// such as “RightOption”, “RightCommand”, or “RightCommand+RightOption”.
const modifiers = ["Command", "Control", "Alt", "Shift", "Super"];
const named = ["Space", "Enter", "Tab", "Up", "Down", "Left", "Right"];

const MAC_SIDED_MODIFIERS = {
  LeftCommand: { code: 55, solo: "左 ⌘ Command", short: "左 ⌘" },
  RightCommand: { code: 54, solo: "右 ⌘ Command", short: "右 ⌘" },
  LeftControl: { code: 59, solo: "左 ⌃ Control", short: "左 ⌃" },
  RightControl: { code: 62, solo: "右 ⌃ Control", short: "右 ⌃" },
  LeftOption: { code: 58, solo: "左 ⌥ Option", short: "左 ⌥" },
  RightOption: { code: 61, solo: "右 ⌥ Option", short: "右 ⌥" },
  LeftShift: { code: 56, solo: "左 ⇧ Shift", short: "左 ⇧" },
  RightShift: { code: 60, solo: "右 ⇧ Shift", short: "右 ⇧" },
};
const ALL_MAC_MOD_CODES = Object.values(MAC_SIDED_MODIFIERS).map((m) => m.code);
const FUNCTION_KEY = /^F(?:[1-9]|1\d|2[0-4])$/;

function parse(value, platform = process.platform) {
  if (typeof value !== "string" || !value) return null;
  const parts = value.split("+");
  if (parts.some((p) => !p)) return null;

  // macOS sided modifier solo tap or sided-modifier chord (e.g. RightOption,
  // RightCommand, RightCommand+RightOption). Explicitly distinguishes left vs right.
  if (
    platform === "darwin" &&
    parts.every((p, i) => MAC_SIDED_MODIFIERS[p] && parts.indexOf(p) === i)
  ) {
    return { keys: [], key: null, nativeMods: parts };
  }

  // Standalone function keys (F1 - F24) work globally without conflicting with typing.
  if (parts.length === 1 && FUNCTION_KEY.test(parts[0])) {
    return { keys: [], key: parts[0] };
  }

  const keys = [...parts];
  const key = keys.pop();
  if (
    !keys.length ||
    keys.some((k, i) => !modifiers.includes(k) || keys.indexOf(k) !== i) ||
    !(named.includes(key) || /^(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4]))$/.test(key))
  )
    return null;
  // Shift alone would catch ordinary typing. Windows keeps its own key.
  if (keys.every((k) => k === "Shift") && !key.startsWith("F")) return null;
  if (keys.includes(platform === "darwin" ? "Super" : "Command")) return null;
  if (platform === "win32" && keys.includes("Super")) return null;
  return { keys, key };
}

// The words printed on the person's own keyboard.
function labels(value, platform = process.platform) {
  const parsed = parse(value, platform);
  if (!parsed) return [];
  if (parsed.nativeMods) {
    if (parsed.nativeMods.length === 1) {
      return [MAC_SIDED_MODIFIERS[parsed.nativeMods[0]].solo];
    }
    return parsed.nativeMods.map((m) => MAC_SIDED_MODIFIERS[m].short);
  }
  const mac = platform === "darwin";
  const names = mac
    ? { Command: "⌘", Control: "⌃", Alt: "⌥", Shift: "⇧" }
    : { Control: "Ctrl" };
  return [...parsed.keys, parsed.key].map((k) => names[k] || k);
}

// Lazy-loaded macOS ApplicationServices bindings for left/right modifier tap detection.
let macInputApi = null;
function loadMacInputApi() {
  if (macInputApi !== null) return macInputApi;
  if (process.platform !== "darwin") {
    macInputApi = false;
    return false;
  }
  try {
    const koffi = require("koffi");
    const lib = koffi.load(
      "/System/Library/Frameworks/ApplicationServices.framework/ApplicationServices",
    );
    const keyState = lib.func("bool CGEventSourceKeyState(int stateID, uint16 key)");
    const sinceEvent = lib.func(
      "double CGEventSourceSecondsSinceLastEventType(int stateID, uint32 eventType)",
    );
    macInputApi = {
      isDown: (code) => !!keyState(0, code),
      secondsSinceOtherInput: () =>
        Math.min(
          sinceEvent(0, 10), // kCGEventKeyDown
          sinceEvent(0, 1), // kCGEventLeftMouseDown
          sinceEvent(0, 3), // kCGEventRightMouseDown
        ),
    };
  } catch {
    macInputApi = false;
  }
  return macInputApi;
}

/**
 * Watches macOS physical left/right modifier keycodes via CGEventSourceKeyState
 * and fires `onTrigger` only on a clean tap-and-release of the exact target
 * modifier(s) without any other modifier, regular key, or mouse click pressed.
 */
function createMacModifierWatcher(
  nativeMods,
  onTrigger,
  {
    api = loadMacInputApi(),
    pollMs = 20,
    maxHoldMs = 750,
    now = () => Date.now(),
    autoStart = true,
  } = {},
) {
  if (!api) return null;
  const targetCodes = nativeMods.map((m) => MAC_SIDED_MODIFIERS[m]?.code).filter(Number.isInteger);
  if (!targetCodes.length) return null;
  const targetSet = new Set(targetCodes);
  const otherModCodes = ALL_MAC_MOD_CODES.filter((c) => !targetSet.has(c));

  let tracking = false;
  let armed = false;
  let contaminated = false;
  let startedAt = 0;

  function poll() {
    const downCount = targetCodes.reduce(
      (count, code) => count + (api.isDown(code) ? 1 : 0),
      0,
    );
    const otherModDown = otherModCodes.some((code) => api.isDown(code));

    if (!tracking) {
      if (downCount > 0) {
        tracking = true;
        startedAt = now();
        if (otherModDown) {
          contaminated = true;
          armed = false;
        } else {
          contaminated = false;
          armed = downCount === targetCodes.length;
        }
      }
      return false;
    }

    const elapsedMs = now() - startedAt;
    if (otherModDown) {
      contaminated = true;
    } else if (!contaminated && elapsedMs > 5) {
      const sinceOther = api.secondsSinceOtherInput();
      // If a regular keyDown or mouse click occurred after we began holding
      // the target modifier, treat this as a normal shortcut combo, not a tap.
      if (Number.isFinite(sinceOther) && sinceOther < elapsedMs / 1000 - 0.005) {
        contaminated = true;
      }
    }

    if (!contaminated && downCount === targetCodes.length) {
      armed = true;
    }

    if (downCount === 0) {
      const shouldFire = armed && !contaminated && elapsedMs <= maxHoldMs;
      tracking = false;
      armed = false;
      contaminated = false;
      startedAt = 0;
      if (shouldFire) {
        onTrigger();
        return true;
      }
    }
    return false;
  }

  let timer = null;
  if (autoStart) {
    timer = setInterval(poll, pollMs);
    timer.unref?.();
  }
  return {
    poll,
    stop() {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      tracking = false;
      armed = false;
      contaminated = false;
    },
  };
}

// macOS accepts a shortcut that the system already uses, then never delivers
// it. Read the system's own list, so we don't promise keys that do nothing.
const flags = {
  Shift: 1 << 17,
  Control: 1 << 18,
  Alt: 1 << 19,
  Command: 1 << 20,
};
const codes = {
  Space: 49,
  Tab: 48,
  Enter: 36,
  Left: 123,
  Right: 124,
  Down: 125,
  Up: 126,
};
const owners = { 60: "input", 61: "input", 64: "Spotlight", 65: "Finder" };
const standard = {
  64: { code: 49, flags: flags.Command },
  65: { code: 49, flags: flags.Command | flags.Alt },
};
async function systemShortcuts(run = promisify(execFile)) {
  const list = new Map(Object.entries(standard));
  try {
    const { stdout } = await run(
      "/bin/sh",
      [
        "-c",
        "/usr/bin/defaults export com.apple.symbolichotkeys - | /usr/bin/plutil -convert json -o - -",
      ],
      { timeout: 2000 },
    );
    const saved = JSON.parse(stdout).AppleSymbolicHotKeys || {};
    for (const [id, entry] of Object.entries(saved)) {
      const [, code, mask] = entry?.value?.parameters || [];
      if (!entry?.enabled) list.delete(id);
      else if (Number.isInteger(code) && Number.isInteger(mask))
        list.set(id, { code, flags: mask });
    }
  } catch {
    // Without the list, assume the keys Apple ships.
  }
  return list;
}
async function conflict(value, platform = process.platform, run) {
  if (platform !== "darwin") return null;
  const parsed = parse(value, platform);
  const code = codes[parsed?.key];
  if (code === undefined) return null;
  const mask = parsed.keys.reduce((sum, k) => sum | flags[k], 0);
  const all = flags.Shift | flags.Control | flags.Alt | flags.Command;
  for (const [id, entry] of await systemShortcuts(run))
    if (entry.code === code && (entry.flags & all) === mask)
      return owners[id] || "system";
  return null;
}

const standards = ["Control+Space", "Alt+Space", "Control+Alt+Space"];
// Holds the one shortcut that opens ReaDive from any app.
class Hotkey {
  constructor(
    globalShortcut,
    toggle,
    { platform, run, createWatcher = createMacModifierWatcher } = {},
  ) {
    Object.assign(this, { globalShortcut, toggle, platform, run, createWatcher });
    this.platform ??= process.platform;
    this.current = null;
    this.nativeWatcher = null;
  }
  register(value) {
    const parsed = parse(value, this.platform);
    if (!parsed) return false;
    if (parsed.nativeMods) {
      this.nativeWatcher?.stop();
      this.nativeWatcher = this.createWatcher(parsed.nativeMods, () =>
        this.toggle(),
      );
      return !!this.nativeWatcher;
    }
    try {
      return this.globalShortcut.register(value, () => this.toggle());
    } catch {
      return false;
    }
  }
  async start(saved) {
    const wanted = parse(saved, this.platform) ? [saved] : [];
    for (const value of [...new Set([...wanted, ...standards])]) {
      if (value !== saved && (await conflict(value, this.platform, this.run)))
        continue;
      if (this.register(value)) {
        this.current = value;
        // Say so when the keys they picked stopped being available.
        this.lost = !!wanted.length && value !== saved;
        return value;
      }
    }
    return null;
  }
  // While someone presses new keys, the old ones must not hide the window.
  pause() {
    if (this.nativeWatcher) {
      this.nativeWatcher.stop();
      this.nativeWatcher = null;
    }
    if (this.current && !parse(this.current, this.platform)?.nativeMods) {
      this.globalShortcut.unregister(this.current);
    }
  }
  resume() {
    if (!this.current) return;
    if (parse(this.current, this.platform)?.nativeMods) {
      if (!this.nativeWatcher) this.register(this.current);
      return;
    }
    if (!this.globalShortcut.isRegistered(this.current))
      this.register(this.current);
  }
  stop() {
    this.pause();
  }
  async change(value) {
    if (!parse(value, this.platform)) {
      this.resume();
      return { error: "unsuitable" };
    }
    const owner = await conflict(value, this.platform, this.run);
    this.pause();
    if (owner || !this.register(value)) {
      this.resume();
      return { error: "taken", owner };
    }
    this.current = value;
    this.lost = false;
    return { value };
  }
}
module.exports = {
  Hotkey,
  parse,
  labels,
  conflict,
  createMacModifierWatcher,
  MAC_SIDED_MODIFIERS,
};
