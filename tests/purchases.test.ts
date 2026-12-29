import { describe, expect, it } from "vitest";

import { dateToInstant, instantToDate } from "@/lib/domain/dates";
import {
  cheapest,
  cleanProductUrl,
  itemDetail,
  listTotals,
  nextDayOfMonth,
  parseProductPage,
  plannedForMonth,
  priceChange,
  priceRange,
  priceTextToCents,
  rankDebits,
  readyMonth,
  storeInitials,
  storeName,
  weekdaysInMonth,
} from "@/lib/domain/purchases";
import { isPublicAddress } from "@/lib/integrations/product-page";

describe("planned for the month", () => {
  it("counts each weekday of the month", () => {
    expect(weekdaysInMonth("2026-11", 6)).toBe(4); // sábados de novembro/2026: 7, 14, 21, 28
    expect(weekdaysInMonth("2026-11", 0)).toBe(5); // domingos: 1, 8, 15, 22, 29
    expect(weekdaysInMonth("2026-02", 0)).toBe(4);
  });

  it("adds fixas, semanais per week, grandes at the monthly saving and the reserve", () => {
    const result = plannedForMonth(
      [
        { kind: "fixed", status: "active", budget_cents: 92000, monthly_saving_cents: null, weekday: null },
        { kind: "weekly", status: "active", budget_cents: 12000, monthly_saving_cents: null, weekday: 6 },
        { kind: "big", status: "active", budget_cents: 389900, monthly_saving_cents: 30000, weekday: null },
        { kind: "big", status: "bought", budget_cents: 100000, monthly_saving_cents: 50000, weekday: null },
        { kind: "unforeseen", status: "active", budget_cents: 15990, monthly_saving_cents: null, weekday: null },
      ],
      15000,
      "2026-11",
    );
    expect(result).toEqual({ fixed: 92000, weekly: 48000, unforeseen: 15000, big: 30000, total: 185000 });
  });

  it("finds the next day of a fixed plan, also in short months", () => {
    expect(nextDayOfMonth("2026-11-04", 5)).toBe("2026-11-05");
    expect(nextDayOfMonth("2026-11-06", 5)).toBe("2026-12-05");
    expect(nextDayOfMonth("2027-02-10", 31)).toBe("2027-02-28");
  });

  it("tells when the money for a big purchase is ready", () => {
    expect(readyMonth(179900, 45000, "2026-11-05")).toBe("mar/2027");
    expect(readyMonth(0, null, "2026-11-05")).toBe("nov/2026");
    expect(readyMonth(1000, null, "2026-11-05")).toBeNull();
  });
});

describe("links and prices", () => {
  it("picks the cheapest link and the price range under a ceiling", () => {
    const links = [{ id: "a", price_cents: 158900 }, { id: "b", price_cents: 124900 }, { id: "c", price_cents: null }, { id: "d", price_cents: 219000 }];
    expect(cheapest(links)?.id).toBe("b");
    expect(priceRange(links, 190000)).toEqual({ min: 124900, max: 219000, count: 3, fits: 2 });
  });

  it("compares the lowest price now with 30 days ago", () => {
    const points = [
      { checked_on: "2026-10-01", price_cents: 419900 },
      { checked_on: "2026-10-01", price_cents: 429900 },
      { checked_on: "2026-10-20", price_cents: 409900 },
      { checked_on: "2026-11-04", price_cents: 389900 },
    ];
    expect(priceChange(points, "2026-11-04")).toBe(-30000);
    expect(priceChange(points.slice(3), "2026-11-04")).toBeNull();
  });

  it("reads Brazilian and dotted prices", () => {
    expect(priceTextToCents("R$ 3.899,00")).toBe(389900);
    expect(priceTextToCents("3899.90")).toBe(389990);
    expect(priceTextToCents("1.249")).toBe(124900);
    expect(priceTextToCents(159.9)).toBe(15990);
    expect(priceTextToCents("grátis")).toBeNull();
  });

  it("names stores", () => {
    expect(storeName("https://www.magazineluiza.com.br/geladeira/p/123")).toBe("Magalu");
    expect(storeName("https://produto.mercadolivre.com.br/MLB-1")).toBe("Mercado Livre");
    expect(storeName("https://www.lojadobairro.com.br/x")).toBe("Lojadobairro");
    expect(storeInitials("Casas Bahia")).toBe("CB");
    expect(storeInitials("Magalu")).toBe("Ma");
  });

  it("accepts only plain web links", () => {
    expect(cleanProductUrl("mercadolivre.com.br/geladeira#reviews")).toBe("https://mercadolivre.com.br/geladeira");
    expect(cleanProductUrl("javascript:alert(1)")).toBeNull();
    expect(cleanProductUrl("https://user:pass@loja.com/x")).toBeNull();
    expect(cleanProductUrl("ftp://loja.com/x")).toBeNull();
  });

  it("reads the product from JSON-LD first", () => {
    const html = `<html><head><title>Loja</title>
      <meta property="og:title" content="OG nome">
      <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Geladeira Frost Free 480 L &amp; inox","image":["/img/g.jpg"],"offers":[{"@type":"Offer","price":"3949.00"},{"@type":"Offer","price":3899}]}]}</script>
      </head></html>`;
    expect(parseProductPage(html, "https://www.amazon.com.br/dp/1")).toEqual({
      title: "Geladeira Frost Free 480 L & inox",
      imageUrl: "https://www.amazon.com.br/img/g.jpg",
      priceCents: 389900,
      store: "Amazon",
    });
  });

  it("falls back to Open Graph tags, and never keeps an insecure image", () => {
    const html = `<meta content="Fogão 5 bocas" property="og:title"><meta property="og:image" content="javascript:x"><meta property="product:price:amount" content="1249.00">`;
    expect(parseProductPage(html, "https://loja.com.br/fogao")).toEqual({ title: "Fogão 5 bocas", imageUrl: null, priceCents: 124900, store: "Loja" });
  });
});

describe("fetching pasted links", () => {
  it("refuses internal addresses, Tailscale included", () => {
    for (const address of ["127.0.0.1", "10.0.0.5", "192.168.1.10", "172.20.0.1", "100.67.161.104", "169.254.169.254", "::1", "fd7a:115c:a1e0::1", "::ffff:127.0.0.1", "0.0.0.0"]) {
      expect(isPublicAddress(address), address).toBe(false);
    }
    expect(isPublicAddress("8.8.8.8")).toBe(true);
    expect(isPublicAddress("2606:4700:4700::1111")).toBe(true);
  });
});

describe("lists and debits", () => {
  it("adds up a list", () => {
    const totals = listTotals([
      { status: "cart", estimate_cents: 5580, price_cents: null },
      { status: "todo", estimate_cents: 3490, price_cents: null },
      { status: "bought", estimate_cents: 30000, price_cents: 29900 },
      { status: "gift", estimate_cents: 20000, price_cents: null },
    ]);
    expect(totals).toEqual({ count: 4, estimateCents: 38970, doneCount: 2, doneCents: 35480, gifts: 1, leftCount: 1, leftCents: 3490 });
  });

  it("says who bought an item and when, in the day of São Paulo", () => {
    const item = { quantity: "2 jogos", note: null, bought_at: "2026-12-13T01:30:00Z" }; // 22:30 of the 12th
    expect(itemDetail({ ...item, status: "bought" }, "Ana")).toBe("2 jogos · Ana comprou em 12/12");
    expect(itemDetail({ ...item, status: "bought" })).toBe("2 jogos · comprado em 12/12");
    expect(itemDetail({ ...item, quantity: null, status: "gift", note: "Tia Lúcia" })).toBe("Tia Lúcia, em 12/12");
    expect(itemDetail({ ...item, quantity: null, status: "gift" })).toBe("Ganhamos em 12/12");
    expect(itemDetail({ ...item, bought_at: null, status: "todo" })).toBe("2 jogos");
    expect(instantToDate(dateToInstant("2026-12-12"))).toBe("2026-12-12");
  });

  it("ranks the debit that matches the purchase first", () => {
    const debits = [
      { id: "uber", amount_cents: 2340, transaction_date: "2026-11-05", merchant: "Uber" },
      { id: "atacadao", amount_cents: 91870, transaction_date: "2026-11-05", merchant: "Atacadão" },
      { id: "assai", amount_cents: 87460, transaction_date: "2026-10-28", merchant: "Assaí" },
      { id: "old", amount_cents: 94000, transaction_date: "2026-09-01", merchant: "Atacadão" },
    ];
    expect(rankDebits(debits, { date: "2026-11-05", cents: 94000 }).map((d) => d.id)).toEqual(["atacadao", "assai"]);
  });
});
