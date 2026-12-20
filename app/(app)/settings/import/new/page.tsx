import { Steps, StepHeader, UploadForm } from "@/components/app/import-forms";
import { requireUser } from "@/lib/auth/session";

export const metadata = { title: "Mande o extrato · Prumo" };

export default async function NewImportPage({ searchParams }: { searchParams: Promise<{ account?: string }> }) {
  await requireUser();
  const { account } = await searchParams;
  return (
    <div className="grid gap-4">
      <StepHeader back="/settings/import" step={1} />
      <Steps step={1} />
      <div className="grid gap-1.5">
        <h1 className="text-2xl font-medium tracking-[-0.02em]">Mande o extrato</h1>
        <p className="text-[13px] leading-[19px] text-muted-foreground">O Prumo reconhece o banco, a conta e o período pelo arquivo.</p>
      </div>
      <UploadForm account={account && /^[0-9a-f-]{36}$/i.test(account) ? account : undefined} />
    </div>
  );
}
