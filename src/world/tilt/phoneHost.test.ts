import { describe, expect, it, vi } from "vitest";
import { createPhoneHost } from "./phoneHost";
import type { PhoneState } from "./phone";

/** A phone as the host sees it: a state, and who hears of its changes. `to` changes the state and tells them. */
function stub(state: PhoneState) {
  const subs = new Set<() => void>();
  const p = {
    state,
    disposed: false,
    subscribe: (fn: () => void) => {
      subs.add(fn);
      return () => void subs.delete(fn);
    },
    to(s: PhoneState) {
      if (p.state === s) return;
      p.state = s;
      for (const fn of [...subs]) fn();
    },
    /** As the real phone's `dispose`: it turns off, which its subscribers hear. */
    dispose() {
      p.disposed = true;
      p.to("off");
    },
    subs,
  };
  return p;
}

describe("the phone host", () => {
  it("makes one phone, and gives the same one back until it is dropped", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    const make = vi.fn(() => stub("waiting"));
    const a = host.ensure("ask", make);
    expect(host.ensure("ask", make)).toBe(a);
    expect(make).toHaveBeenCalledTimes(1);
    expect(make).toHaveBeenCalledWith("ask");
    expect(host.current()).toBe(a);
    expect(host.state()).toBe("waiting");
  });

  it("reads off with no phone", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    expect(host.state()).toBe("off");
    expect(host.current()).toBeNull();
  });

  it("follows the second phone after a remount (React's strict mode: mount, dispose, drop, mount)", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    const heard: PhoneState[] = [];
    host.watch(() => heard.push(host.state()));

    const first = host.ensure("ask", () => stub("waiting"));
    expect(heard).toEqual(["waiting"]);
    first.dispose();
    host.drop(first);
    expect(host.current()).toBeNull();
    const second = host.ensure("ask", () => stub("waiting"));
    expect(second).not.toBe(first);
    expect(host.current()).toBe(second);
    expect(heard).toEqual(["waiting", "off", "off", "waiting"]);

    second.to("ask");
    expect(host.state()).toBe("ask");
    expect(heard.at(-1)).toBe("ask");
    expect(first.subs.size).toBe(0); // let go of: nothing it does reaches the watchers
  });

  it("follows the second phone even when its state equals the first's", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    let calls = 0;
    host.watch(() => calls++);

    const first = host.ensure("ask", () => stub("waiting"));
    host.drop(first); // dropped without a change of state: still "waiting"
    const second = host.ensure("ask", () => stub("waiting"));
    expect(calls).toBe(3); // made, dropped, made: each told, though the state read "waiting", "off", "waiting"
    expect(host.state()).toBe("waiting");

    first.to("on"); // the old phone changing tells no one, and is not what the host reads
    expect(calls).toBe(3);
    expect(host.state()).toBe("waiting");
    second.to("ask");
    expect(calls).toBe(4);
    expect(host.state()).toBe("ask");
  });

  it("ignores a drop of a phone that is not the current one", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    const first = host.ensure("listen", () => stub("waiting"));
    host.drop(first);
    const second = host.ensure("listen", () => stub("on"));
    let calls = 0;
    host.watch(() => calls++);
    host.drop(first);
    expect(host.current()).toBe(second);
    expect(calls).toBe(0);
  });

  it("stops telling a watcher that has gone", () => {
    const host = createPhoneHost<ReturnType<typeof stub>>();
    let calls = 0;
    const stop = host.watch(() => calls++);
    const p = host.ensure("ask", () => stub("waiting"));
    stop();
    p.to("ask");
    host.drop(p);
    expect(calls).toBe(1);
  });
});
