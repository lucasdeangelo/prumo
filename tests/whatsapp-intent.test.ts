import { describe, expect, it } from "vitest";

import { draftFromAi, parseMessage } from "../lib/domain/whatsapp-intent";

const today = "2026-11-04";

describe("WhatsApp message parsing", () => {
  it("parses expenses with Brazilian amounts and connectors", () => {
    expect(parseMessage("gastei 45,90 no mercado", today)).toEqual({
      kind: "transaction",
      draft: { type: "debit", amountCents: 4590, description: "Mercado", date: today, tagHint: null },
    });
    expect(parseMessage("Paguei R$ 1.200 de aluguel", today)).toMatchObject({ draft: { amountCents: 120000, description: "Aluguel" } });
    expect(parseMessage("-30 uber", today)).toMatchObject({ draft: { type: "debit", amountCents: 3000, description: "Uber" } });
  });

  it("parses incomes, date hints and hashtags", () => {
    expect(parseMessage("recebi 3500 salário ontem", today)).toMatchObject({
      draft: { type: "credit", amountCents: 350000, description: "Salário", date: "2026-11-03" },
    });
    expect(parseMessage("gastei 80 farmácia dia 28 #saude", today)).toMatchObject({
      draft: { amountCents: 8000, description: "Farmácia", date: "2026-10-28", tagHint: "saude" },
    });
    expect(parseMessage("comprei tênis 299,90 em 02/11", today)).toMatchObject({
      draft: { amountCents: 29990, description: "Tênis", date: "2026-11-02" },
    });
  });

  it("recognizes commands and link codes", () => {
    expect(parseMessage("ajuda", today)).toEqual({ kind: "help" });
    expect(parseMessage("site", today)).toEqual({ kind: "site" });
    expect(parseMessage("Link do app", today)).toEqual({ kind: "site" });
    expect(parseMessage("lista site", today)).toEqual({ kind: "lists", name: "site" });
    expect(parseMessage("saldo", today)).toEqual({ kind: "query", query: "balance" });
    expect(parseMessage("Resumo do mês", today)).toEqual({ kind: "query", query: "summary" });
    expect(parseMessage("próximas contas", today)).toEqual({ kind: "query", query: "upcoming" });
    expect(parseMessage("vincular ab12-cd34", today)).toEqual({ kind: "link", code: "AB12CD34" });
  });

  it("sends ambiguous messages with numbers to the AI fallback", () => {
    expect(parseMessage("almoço com a equipe ficou 62 conto", today)).toEqual({ kind: "needs_ai" });
    expect(parseMessage("bom dia", today)).toEqual({ kind: "unknown" });
  });
});

describe("Shopping list commands", () => {
  it("shows all lists or one by name", () => {
    expect(parseMessage("listas", today)).toEqual({ kind: "lists" });
    expect(parseMessage("Minhas listas", today)).toEqual({ kind: "lists" });
    expect(parseMessage("lista de compras", today)).toEqual({ kind: "lists" });
    expect(parseMessage("lista Compra do mês", today)).toEqual({ kind: "lists", name: "Compra do mês" });
    expect(parseMessage("lista do mercado", today)).toEqual({ kind: "lists", name: "mercado" });
  });

  it("creates lists, guessing the kind and the space", () => {
    expect(parseMessage("nova lista feira", today)).toEqual({ kind: "new_list", name: "Feira", listKind: "market", space: null, items: [] });
    expect(parseMessage("criar lista de Presentes da minha mãe", today)).toMatchObject({ name: "Presentes da minha mãe", listKind: "diverse", space: null });
    expect(parseMessage("nova lista minha farmácia", today)).toMatchObject({ name: "Farmácia", space: "meu" });
    expect(parseMessage("adicionar lista viagem nossa", today)).toMatchObject({ name: "Viagem", space: "nosso" });
    expect(parseMessage("nova lista mercado: arroz, 2 feijão e 1kg de carne", today)).toEqual({
      kind: "new_list",
      name: "Mercado",
      listKind: "market",
      space: null,
      items: [
        { name: "Arroz", quantity: null },
        { name: "Feijão", quantity: "2" },
        { name: "Carne", quantity: "1kg" },
      ],
    });
  });

  it("adds items to a list by name", () => {
    expect(parseMessage("adicionar arroz, 2 leite na lista mercado", today)).toEqual({
      kind: "add_items",
      list: "mercado",
      items: [
        { name: "Arroz", quantity: null },
        { name: "Leite", quantity: "2" },
      ],
    });
    expect(parseMessage("coloca pão na lista da padaria", today)).toMatchObject({ kind: "add_items", list: "padaria", items: [{ name: "Pão" }] });
    expect(parseMessage("lista mercado: café\nAçúcar", today)).toMatchObject({ kind: "add_items", list: "mercado", items: [{ name: "Café" }, { name: "Açúcar" }] });
  });

  it("leaves expenses alone", () => {
    expect(parseMessage("comprei 30 no mercado", today)).toMatchObject({ kind: "transaction" });
    expect(parseMessage("gastei 12 na padaria", today)).toMatchObject({ kind: "transaction" });
  });
});

describe("AI draft validation", () => {
  it("accepts a well-formed draft", () => {
    expect(draftFromAi({ tipo: "saida", valor: 62, descricao: "Almoço equipe", categoria: "alimentação", data: null }, today)).toEqual({
      type: "debit", amountCents: 6200, description: "Almoço equipe", date: today, tagHint: "alimentação",
    });
    expect(draftFromAi({ tipo: "entrada", valor: "1.500,00", descricao: "freela" }, today)?.amountCents).toBe(150000);
  });

  it("rejects malformed or implausible output and clamps odd dates", () => {
    expect(draftFromAi({ tipo: "transfer", valor: 1, descricao: "x" }, today)).toBeNull();
    expect(draftFromAi({ tipo: "saida", valor: -5, descricao: "x" }, today)).toBeNull();
    expect(draftFromAi({ tipo: "saida", valor: 10, descricao: "" }, today)).toBeNull();
    expect(draftFromAi("DROP TABLE", today)).toBeNull();
    expect(draftFromAi({ tipo: "saida", valor: 10, descricao: "x", data: "2030-01-01" }, today)?.date).toBe(today);
  });
});

describe("investments and goals on WhatsApp", () => {
  it("lists them with or without a possessive", () => {
    expect(parseMessage("investimentos", today)).toEqual({ kind: "query", query: "investments" });
    expect(parseMessage("Meus investimentos", today)).toEqual({ kind: "query", query: "investments" });
    expect(parseMessage("carteira", today)).toEqual({ kind: "query", query: "investments" });
    expect(parseMessage("patrimônio", today)).toEqual({ kind: "query", query: "investments" });
    expect(parseMessage("metas", today)).toEqual({ kind: "query", query: "goals" });
    expect(parseMessage("minhas metas", today)).toEqual({ kind: "query", query: "goals" });
    expect(parseMessage("metas do casal", today)).toEqual({ kind: "query", query: "goals" });
  });

  it("picks one by name", () => {
    expect(parseMessage("investimento CDB Nubank", today)).toEqual({ kind: "query", query: "investments", arg: "cdb nubank" });
    expect(parseMessage("rendimento do tesouro", today)).toEqual({ kind: "query", query: "investments", arg: "tesouro" });
    expect(parseMessage("meta viagem", today)).toEqual({ kind: "query", query: "goals", arg: "viagem" });
    expect(parseMessage("meta da reforma", today)).toEqual({ kind: "query", query: "goals", arg: "reforma" });
  });

  it("keeps money messages as transactions", () => {
    expect(parseMessage("recebi 50 rendimento", today).kind).toBe("transaction");
    expect(parseMessage("gastei 30 investimento curso", today).kind).toBe("transaction");
  });
});
