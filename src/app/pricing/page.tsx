import { Frame } from "@/features/marketing/frame";
import { Builder } from "@/features/pricing/builder";
export const metadata = { title: "Pricing" };
export default function Pricing() {
  return (
    <Frame>
      <Builder />
    </Frame>
  );
}
