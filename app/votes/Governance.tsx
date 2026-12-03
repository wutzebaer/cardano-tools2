import { Notice } from "@components/ui";
import GovernanceView from "./GovernanceView";
import { loadGovernance } from "./loadGovernance";

/** The proposals, and with an address how its representative and its pool voted on them. */
export default async function Governance({ input }: { input?: string }) {
  const data = await loadGovernance(input);
  return "error" in data ? <Notice tone="warning">{data.error}</Notice> : <GovernanceView data={data} />;
}
