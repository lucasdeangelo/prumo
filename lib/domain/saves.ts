/**
 * What the person already saw happen and the server still has to record: a checked item, a removed
 * row, a switch. One at a time, in order, without holding the navigation. Only what the server
 * accepts twice with the same result belongs here (set to X, delete), because a save is retried.
 */
export const IN_PLACE = "_inPlace";

export type Save = () => Promise<unknown>;
export type SavesState = {
  pending: number;
  /** Stopped after the retries; waits for the person or for the connection. */
  stuck: boolean;
  /** Tickets up to this one are already in the data on the screen. */
  confirmed: number;
  /** Ticket of the last save that ended; above `confirmed`, the screens need fresh data. */
  saved: number;
};

export const NO_SAVES: SavesState = { pending: 0, stuck: false, confirmed: 0, saved: 0 };
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function createSaves(waits = [0, 800, 2500]) {
  let queue: Array<{ ticket: number; save: Save }> = [];
  let state = NO_SAVES;
  let last = 0;
  let running = false;
  const listeners = new Set<() => void>();
  const set = (next: Partial<SavesState>) => {
    state = { ...state, ...next, pending: queue.length };
    listeners.forEach((listener) => listener());
  };

  async function attempt(save: Save) {
    for (const ms of waits) {
      if (ms) await sleep(ms);
      try {
        await save();
        return true;
      } catch {
        // No connection or the server failed: try again.
      }
    }
    return false;
  }

  async function run() {
    if (running) return;
    running = true;
    set({ stuck: false });
    while (queue.length) {
      const current = queue[0];
      const ok = await attempt(current.save);
      if (queue[0] !== current) continue; // discarded meanwhile
      if (!ok) {
        set({ stuck: true });
        break;
      }
      queue = queue.slice(1);
      set({ saved: current.ticket });
    }
    running = false;
  }

  return {
    /** Returns the ticket: the tapped value stands until `confirmed` reaches it. */
    add(save: Save) {
      last += 1;
      queue = [...queue, { ticket: last, save }];
      set({});
      if (!state.stuck) void run();
      return last;
    },
    retry() {
      if (queue.length) void run();
    },
    /** Gives up on what was not saved; the screens go back to what the server has. */
    discard() {
      queue = [];
      set({ stuck: false, saved: last });
    },
    /** A refresh that started after `ticket` was saved is on the screen. */
    confirm(ticket: number) {
      if (ticket > state.confirmed) set({ confirmed: ticket });
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    get: () => state,
  };
}

export const saves = createSaves();
