import { ColumnsForm, Steps, StepHeader } from "@/components/app/import-forms";
import { importColumns } from "@/lib/mobile/screens/imports";

export const metadata = { title: "Qual coluna é qual? · Prumo" };

export default async function ImportColumnsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  const d = await importColumns(await params, await searchParams);
  return (
    <div className="grid gap-4">
      <StepHeader back={`/settings/import/${d.id}`} step={1} />
      <Steps step={1} />
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Qual coluna é qual?</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">
          Não conhecemos o formato de <b className="font-medium text-foreground">{d.fileName}</b>. Indique uma vez e o Prumo lembra nas próximas importações desta conta.
        </p>
      </div>

      <section className="grid gap-2.5 rounded-2xl border border-border bg-card p-3">
        <span className="text-xs text-muted-foreground">Primeiras linhas do arquivo</span>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {d.columns.map((c) => (
                  <th key={c.index} className="max-w-[110px] truncate border-b border-border px-1.5 py-2 text-left font-medium text-muted-foreground">{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {d.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="max-w-[110px] truncate whitespace-nowrap border-b border-border px-1.5 py-2">{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <ColumnsForm id={d.id} columns={d.columns} mapping={d.mapping} preview={d.preview} />
    </div>
  );
}
