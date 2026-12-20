import { describe, expect, it } from "vitest";

import {
  applyCsvMapping,
  bankFromText,
  decodeStatement,
  detectFormat,
  guessCsvMapping,
  matchExisting,
  parseCsv,
  parseCsvTable,
  parseOfx,
  parsePdfLines,
  parseSignedAmount,
  parseStatementDate,
  statementTotals,
} from "../lib/domain/statement";

// Fictional statement in the SGML flavour Brazilian banks export (no closing tags on values).
const OFX = `OFXHEADER:100
DATA:OFXSGML
VERSION:102
ENCODING:USASCII
CHARSET:1252

<OFX>
<SIGNONMSGSRSV1><SONRS><FI><ORG>Banco Inter S.A.<FID>077</FI></SONRS></SIGNONMSGSRSV1>
<BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>BRL
<BANKACCTFROM><BANKID>077<ACCTID>1233381-5<ACCTTYPE>CHECKING</BANKACCTFROM>
<BANKTRANLIST><DTSTART>20261001000000[-3:BRT]<DTEND>20261031235959[-3:BRT]
<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261005000000[-3:BRT]<TRNAMT>3200.00<FITID>A1<MEMO>Salário Empresa</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261012<TRNAMT>-214.60<FITID>A2<NAME>PAO DE ACUCAR<MEMO>Compra no débito</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261018<TRNAMT>-31,20<FITID>A3<MEMO>UBER *TRIP</STMTTRN>
<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20261018<TRNAMT>-31,20<FITID>A3<MEMO>UBER *TRIP</STMTTRN>
</BANKTRANLIST>
<LEDGERBAL><BALAMT>1442.20<DTASOF>20261031</LEDGERBAL>
</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>`;

describe("statement values", () => {
  it("reads Brazilian amounts with their sign", () => {
    expect(parseSignedAmount("-1.234,56")).toBe(-123456);
    expect(parseSignedAmount("1234.56")).toBe(123456);
    expect(parseSignedAmount("R$ -42,90")).toBe(-4290);
    expect(parseSignedAmount("-R$ 42,90")).toBe(-4290);
    expect(parseSignedAmount("(42,90)")).toBe(-4290);
    expect(parseSignedAmount("42,90 D")).toBe(-4290);
    expect(parseSignedAmount("42,90 C")).toBe(4290);
    expect(parseSignedAmount("42,90-")).toBe(-4290);
    expect(parseSignedAmount("1.500")).toBe(150000);
    expect(parseSignedAmount("Pix")).toBeNull();
  });

  it("reads statement dates", () => {
    expect(parseStatementDate("31/10/2026")).toBe("2026-10-31");
    expect(parseStatementDate("31/10/26")).toBe("2026-10-31");
    expect(parseStatementDate("2026-10-31T10:00:00")).toBe("2026-10-31");
    expect(parseStatementDate("20261031120000[-3:BRT]")).toBe("2026-10-31");
    expect(parseStatementDate("31/10", 2026)).toBe("2026-10-31");
    expect(parseStatementDate("31/10")).toBeNull();
    expect(parseStatementDate("31/02/2026")).toBeNull();
  });

  it("decodes Windows-1252 files and tells the format", () => {
    const latin = new Uint8Array([0x53, 0x61, 0x6c, 0xe1, 0x72, 0x69, 0x6f]); // "Salário" in 1252
    expect(decodeStatement(latin)).toBe("Salário");
    expect(detectFormat(new TextEncoder().encode(OFX), "x.ofx")).toBe("ofx");
    expect(detectFormat(new TextEncoder().encode("%PDF-1.7 ..."), "x.pdf")).toBe("pdf");
    expect(detectFormat(new TextEncoder().encode("Data;Valor\n01/10/2026;10,00"), "x.csv")).toBe("csv");
    expect(bankFromText("Extrato-Inter-out2026.ofx")).toBe("Inter");
    expect(bankFromText("extrato_mp_set.csv")).toBe("Mercado Pago");
    expect(bankFromText("relatorio.csv")).toBeNull();
  });
});

describe("OFX", () => {
  it("recognizes bank, account, period, balance and lines", () => {
    const s = parseOfx(OFX);
    expect(s.bankName).toBe("Inter");
    expect(s.accountLast4).toBe("3815");
    expect(s.periodStart).toBe("2026-10-01");
    expect(s.periodEnd).toBe("2026-10-31");
    expect(s.balanceCents).toBe(144220);
    expect(s.entries.map((e) => e.amountCents)).toEqual([320000, -21460, -3120, -3120]);
    expect(s.entries[1].description).toBe("PAO DE ACUCAR · Compra no débito");
    // A repeated FITID keeps both lines with distinct refs.
    expect(new Set(s.entries.map((e) => e.ref)).size).toBe(4);
  });

  it("gives the same refs when the file is read again", () => {
    expect(parseOfx(OFX).entries.map((e) => e.ref)).toEqual(parseOfx(OFX).entries.map((e) => e.ref));
  });
});

describe("CSV", () => {
  it("uses the header when it names the columns", () => {
    const s = parseCsv('Data;Histórico;Valor;Saldo\n03/09/2026;"Pix recebido; Lucas";150,00;460,75\n05/09/2026;Pagamento iFood;-42,90;417,85\n', "extrato_mp.csv");
    expect(s.knownLayout).toBe(true);
    expect(s.bankName).toBe("Mercado Pago");
    expect(s.entries).toHaveLength(2);
    expect(s.entries[0].description).toBe("Pix recebido; Lucas");
    expect(s.balanceCents).toBe(41785);
    expect(statementTotals(s.entries, s.balanceCents).consistent).toBe(true);
  });

  it("flips card exports that list purchases as positive", () => {
    const s = parseCsv("date,title,amount\n2026-10-03,Padaria,12.50\n2026-10-10,Pagamento recebido,-300.00\n", "nubank.csv");
    expect(s.entries.map((e) => e.amountCents)).toEqual([-1250, 30000]);
  });

  it("guesses unknown columns from the content and asks to confirm", () => {
    const table = parseCsvTable("03/09/2026,Pix recebido Lucas,150.00,460.75\n05/09/2026,Pagamento iFood,-42.90,417.85\n08/09/2026,Rendimento,0.61,418.46\n");
    const { mapping, known } = guessCsvMapping(table);
    expect(known).toBe(false);
    expect(mapping).toEqual({ header: false, date: 0, description: 1, amount: 2, balance: 3, invert: false });
    const entries = applyCsvMapping(table, mapping!);
    expect(entries).toHaveLength(3);
    expect(statementTotals(entries, 41846)).toMatchObject({ inCents: 15061, outCents: 4290, startCents: 31075, consistent: true });
  });

  it("notices a missing line through the balances", () => {
    const table = parseCsvTable("Data;Descrição;Valor;Saldo\n01/10/2026;A;-10,00;90,00\n03/10/2026;C;-5,00;70,00\n");
    const entries = applyCsvMapping(table, guessCsvMapping(table).mapping!);
    expect(statementTotals(entries, 7000).consistent).toBe(false);
  });
});

describe("PDF lines", () => {
  it("reads dated lines, continues the date and skips balances", () => {
    const lines = [
      "Banco Inter · Extrato da conta 1233381-5",
      "Período: 01/10/2026 a 31/10/2026",
      "05/10 Salário Empresa R$ 3.200,00 R$ 4.404,50",
      "12/10 Pão de Açúcar -R$ 214,60 R$ 4.189,90",
      "Uber Trip -R$ 31,20 R$ 4.158,70",
      "Saldo do dia R$ 4.158,70",
      "Saldo final R$ 1.442,20",
    ];
    const s = parsePdfLines(lines, "extrato.pdf", "2026-11-05");
    expect(s.bankName).toBe("Inter");
    expect(s.periodEnd).toBe("2026-10-31");
    expect(s.entries.map((e) => [e.date, e.amountCents])).toEqual([["2026-10-05", 320000], ["2026-10-12", -21460], ["2026-10-12", -3120]]);
    expect(s.entries.some((e) => e.uncertain)).toBe(false);
    expect(s.balanceCents).toBe(144220);
  });

  it("guesses the direction from the words when no amount has a sign", () => {
    const s = parsePdfLines(["03/09/2026 PIX RECEBIDO LUCAS 150,00", "05/09/2026 PAGAMENTO IFOOD 42,90"], "x.pdf", "2026-09-30");
    expect(s.entries.map((e) => [e.amountCents, e.uncertain])).toEqual([[15000, true], [-4290, true]]);
  });
});

describe("already in the Prumo", () => {
  it("matches the same ref first, then the same amount within two days, once each", () => {
    const entries = parseOfx(OFX).entries;
    const facts = [
      { id: "x", date: "2026-10-05", amountCents: 320000, ref: entries[0].ref, label: "Salário", source: "import" },
      { id: "w", date: "2026-10-17", amountCents: -3120, ref: null, label: "uber", source: "whatsapp" },
      { id: "far", date: "2026-10-25", amountCents: -21460, ref: null, label: "mercado", source: "manual" },
    ];
    const matched = matchExisting(entries, facts);
    expect(matched.map((m) => m.existing?.id ?? null)).toEqual(["x", null, "w", null]);
  });
});
