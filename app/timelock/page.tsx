import type { Metadata } from "next";
import { PageHeader } from "@components/ui";
import TimelockForm from "./TimelockForm";

export const metadata: Metadata = {
  title: "Cardano timelock",
  description: "Lock ADA and tokens at a Cardano native script until a date and take them back once it has passed, without any smart contract custody.",
  alternates: { canonical: "/timelock" },
};

export default function Page() {
  return (
    <>
      <PageHeader title="Timelock" art="timelock">Lock ADA and tokens away until a date, and take them back when it has passed</PageHeader>
      <TimelockForm />
    </>
  );
}
