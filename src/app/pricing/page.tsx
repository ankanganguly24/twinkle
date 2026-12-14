import { Frame } from "@/features/marketing/frame";
import { Plans } from "@/features/pricing/plans";

export const metadata = { title: "Pricing" };

export default function Pricing() {
  return (
    <Frame>
      <Plans standalone />
    </Frame>
  );
}
