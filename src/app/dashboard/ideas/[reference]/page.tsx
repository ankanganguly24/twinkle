import { SessionPage } from "@/features/account/session";

export default async function Page({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = await params;
  return <SessionPage screen="ideas" referenceId={reference} />;
}
