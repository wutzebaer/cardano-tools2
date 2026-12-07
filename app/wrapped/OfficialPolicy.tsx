import CopyButton from "@components/CopyButton";
import { connection } from "next/server";
import { wrappedPolicyId } from "./wrappedNft";

/**
 * The official policy ID of a year, so buyers and marketplaces can tell a real Wrapped from a copy with the same name
 * and picture. Worked out from the policy key at request time, so a new year shows its own policy.
 */
export default async function OfficialPolicy({ year }: { year: number }) {
  await connection();
  const policyId = await wrappedPolicyId(year);
  if (!policyId) return null;
  return (
    <section className="surface flex flex-col gap-2 p-5">
      <p className="text-sm font-medium">Official policy of Cardano Wrapped {year}</p>
      <code className="text-xs break-all text-base-content/80">{policyId}</code>
      <div className="flex flex-wrap items-center gap-2">
        <CopyButton text={policyId}>Copy policy ID</CopyButton>
        <a href={`https://pool.pm/policy/${policyId}`} target="_blank" rel="noopener noreferrer" className="link text-sm">
          See all on pool.pm
        </a>
      </div>
      <p className="text-xs text-base-content/55">
        A Wrapped under any other policy is not from cardano-tools.io. The policy locks on February 1, {year + 1}: after that nobody can mint under it, us included.
      </p>
    </section>
  );
}
