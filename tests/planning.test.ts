import { describe, expect, it } from "vitest";

import * as p from "@/lib/domain/planning";

const item = (over: Partial<p.ItemLite> = {}): p.ItemLite => ({ amount_cents: null, estimated: false, done_at: null, done_by: null, payments: [], quotes: [], ...over });
const pay = (amount_cents: number, paid_by: string | null, due_on: string | null = null) => ({ amount_cents, due_on, paid_on: paid_by ? "2026-11-02" : null, paid_by });

describe("ready-made checklists", () => {
  it("suggests 19 items for a trip with the default chips", () => {
    const on = p.TEMPLATES.trip.filter((t) => t.on).map((t) => t.id);
    expect(p.templateItems("trip", on, "2027-03-12", "2026-11-25")).toHaveLength(19);
  });
  it("leaves a date that has passed empty", () => {
    const [tickets, , tours] = p.templateItems("trip", ["reservas"], "2027-03-12", "2027-01-10");
    expect(tickets.dueOn).toBeNull();
    expect(tours.dueOn).toBe("2027-02-10");
  });
});

describe("money", () => {
  it("takes the amount, the instalments above it, or the cheapest quote", () => {
    expect(p.itemCost(item({ amount_cents: 336000, payments: [pay(100800, "ana")] }))).toEqual({ cents: 336000, estimated: false });
    expect(p.itemCost(item({ amount_cents: 1000, estimated: true, payments: [pay(700, null), pay(700, null)] }))).toEqual({ cents: 1400, estimated: false });
    expect(p.itemCost(item({ quotes: [{ amount_cents: 110000, chosen: false }, { amount_cents: 98000, chosen: false }] }))).toEqual({ cents: 98000, estimated: true });
    expect(p.itemCost(item())).toEqual({ cents: null, estimated: false });
  });
  it("counts a done item as paid only when it has no instalments", () => {
    expect(p.itemPaid(item({ amount_cents: 5000, done_at: "x", done_by: "rafa" }))).toEqual([{ userId: "rafa", cents: 5000 }]);
    expect(p.itemPaid(item({ amount_cents: 5000, done_at: "x", done_by: "rafa", payments: [pay(2000, "ana"), pay(3000, null)] }))).toEqual([{ userId: "ana", cents: 2000 }]);
  });
  it("adds up paid, to pay and estimates, and says who evens out", () => {
    const totals = p.planningTotals(
      [item({ amount_cents: 336000, payments: [pay(100800, "ana"), pay(100800, null)] }), item({ amount_cents: 50000, done_at: "x", done_by: "rafa" })],
      [{ cost_cents: 9000, estimated: true, done_at: null, done_by: null }],
    );
    expect(totals).toMatchObject({ committedCents: 395000, paidCents: 150800, toPayCents: 244200, hasEstimates: true });
    expect(p.evenOut(totals.paidBy, "ana", "rafa")).toEqual({ from: "rafa", to: "ana", cents: 25400 });
    expect(p.evenOut(new Map([["ana", 100], ["rafa", 100]]), "ana", "rafa")).toBeNull();
  });
  it("splits without losing cents, a month apart", () => {
    const parts = p.splitInstalments(10000, 3, "2027-01-31");
    expect(parts.map((x) => x.amountCents)).toEqual([3334, 3333, 3333]);
    expect(parts.map((x) => x.dueOn)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
  });
  it("offers a goal that ends the month before, and none when there is no time", () => {
    expect(p.savingPlan(1000000, "2027-03-12", "2026-11-25")).toEqual({ monthlyCents: 333334, deadline: "2027-02-01" });
    expect(p.savingPlan(1000000, "2026-12-12", "2026-11-25")).toEqual({ monthlyCents: 1000000, deadline: "2026-12-01" });
    expect(p.savingPlan(1000000, "2026-11-30", "2026-11-25")).toBeNull();
    expect(p.savingPlan(null, "2027-03-12", "2026-11-25")).toBeNull();
  });
});

describe("progress", () => {
  it("names the instalments", () => {
    expect(p.instalmentStatus([pay(1, "ana"), pay(1, null), pay(1, null)])?.label).toBe("Em andamento · 1 de 3 parcelas");
    expect(p.instalmentStatus([pay(1, "ana")])?.label).toBe("Pago · 1 parcela");
    expect(p.instalmentStatus([])).toBeNull();
  });
  it("lists this week once per item, overdue first", () => {
    const entries = p.dueSoon(
      [
        { id: "hotel", done_at: null, due_on: "2026-12-05", payments: [{ id: "p", label: "2ª parcela", ...pay(1, null, "2026-12-05") }] },
        { id: "late", done_at: null, due_on: "2026-11-20", payments: [] },
        { id: "far", done_at: null, due_on: "2026-12-20", payments: [] },
        { id: "done", done_at: "x", due_on: "2026-12-01", payments: [] },
      ],
      "2026-12-01",
    );
    expect(entries.map((e) => [e.item.id, e.payment?.label ?? null])).toEqual([["late", null], ["hotel", "2ª parcela"]]);
  });
  it("counts people, not rows, of the guest list", () => {
    expect(p.guestCounts([{ people: 3, status: "yes" }, { people: 1, status: "no" }, { people: 2, status: "pending" }])).toEqual({ total: 6, yes: 3, pending: 2, no: 1 });
  });
});

describe("days", () => {
  it("covers the trip and days that already have a stop", () => {
    expect(p.planningDays("2027-03-12", "2027-03-14", ["2027-03-11", "2027-03-12"])).toEqual(["2027-03-11", "2027-03-12", "2027-03-13", "2027-03-14"]);
  });
  it("writes dates the way people read them", () => {
    expect(p.daysList(["2027-03-15", "2027-03-16", "2027-03-17"])).toBe("15, 16 e 17/03");
    expect(p.daysList(["2027-02-28", "2027-03-01"])).toBe("28/02 e 01/03");
    expect(p.rangeShort("2027-03-12", "2027-03-18")).toBe("12 a 18/03/2027");
    expect(p.rangeShort("2027-02-27", "2027-02-27")).toBe("Sáb, 27/02/2027");
    expect(p.rangeShort("2026-12-28", "2027-01-03")).toBe("28/12/2026 a 03/01/2027");
    expect(p.rangeLong("2027-03-12", "2027-03-18")).toBe("12 a 18 de março");
    expect(p.countdown("2027-03-12", "2027-03-18", "2026-11-25")).toBe("em 107 dias");
    expect(p.countdown("2027-03-12", "2027-03-18", "2027-03-13")).toBe("acontecendo agora");
  });
});

describe("maps and files", () => {
  it("builds a walking route without repeated points", () => {
    const url = new URL(p.mapRouteUrl(["Hotel, Barra", "Hotel, Barra", "Farol & Museu", "Pelourinho"])!);
    expect(url.searchParams.get("origin")).toBe("Hotel, Barra");
    expect(url.searchParams.get("waypoints")).toBe("Farol & Museu");
    expect(p.mapRouteUrl([])).toBeNull();
  });
  it("reads the type from the bytes", () => {
    expect(p.sniffFile(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(p.sniffFile(new TextEncoder().encode("%PDF-1.7"))).toBe("application/pdf");
    expect(p.sniffFile(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
});

describe("order of the checklist", () => {
  const all = ["a", "b", "c", "d"].map((id, position) => ({ id, position }));
  const after = (rows: typeof all, order: string[]) => {
    const change = new Map(p.movedPositions(rows, order).map((m) => [m.id, m.position]));
    return rows.map((r) => ({ ...r, position: change.get(r.id) ?? r.position })).sort((x, y) => x.position - y.position);
  };
  it("changes only the items between the old and the new place", () => {
    expect(p.movedPositions(all, ["b", "a", "c", "d"])).toEqual([{ id: "b", position: 0 }, { id: "a", position: 1 }]);
  });
  it("keeps the items that were not named where they are", () => {
    expect(after(all, ["d", "b"]).map((i) => i.id)).toEqual(["a", "d", "c", "b"]);
  });
  it("gives the same result when the save is repeated", () => {
    const order = ["d", "a", "b", "c"];
    expect(p.movedPositions(after(all, order), order)).toEqual([]);
  });
  it("ignores unknown and repeated ids, and undoes equal positions", () => {
    const tied = [{ id: "a", position: 0 }, { id: "b", position: 0 }, { id: "c", position: 5 }];
    expect(after(tied, ["b", "x", "b", "a"])).toEqual([{ id: "b", position: 0 }, { id: "a", position: 1 }, { id: "c", position: 5 }]);
  });
});
