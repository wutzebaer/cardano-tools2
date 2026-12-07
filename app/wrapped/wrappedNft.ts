"use server";

import { answer, Answer, UserError } from "@cardano/answer";
import { assetNameFor } from "@cardano/metadata";
import { MintToken } from "@cardano/types";
import { uploadToIpfs } from "../mint/uploadToIpfs";
import Image from "./[address]/opengraph-image";
import { loadWrapped, wrappedYear } from "./wrappedLogic";

/** IPFS hashes of images already stored, by address and title: the same picture is not uploaded twice. */
const stored = new Map<string, string>();

/**
 * The year of an address as an NFT, ready for the mint form: the share image on IPFS, the title, the badges and
 * a few facts as properties. Nothing is minted here, the visitor mints it with their own wallet and policy.
 */
export async function prepareWrappedNft(input: string): Promise<Answer<MintToken>> {
  return answer(async () => {
    const year = wrappedYear();
    const data = await loadWrapped(input, year);
    if ("error" in data) throw new UserError(data.error);

    const key = `${data.stakeAddress}:${year}:${data.persona.title}:${data.badges.join(",")}`;
    let hash = stored.get(key);
    if (!hash) {
      const picture = await Image({ params: Promise.resolve({ address: encodeURIComponent(input) }) });
      const file = new File([await picture.arrayBuffer()], `cardano-wrapped-${year}.png`, { type: "image/png" });
      const uploaded = await uploadToIpfs(file);
      if (!uploaded.ok) throw new UserError(uploaded.error);
      hash = uploaded.value;
      stored.set(key, hash);
    }

    const title = data.persona.title.replace(/^The /, "");
    const properties = [
      { key: "year", value: String(year) },
      { key: "title", value: data.persona.title },
      { key: "badges", value: data.badges.join(", ") },
      { key: "address", value: data.name },
      { key: "website", value: "https://cardano-tools.io/wrapped" },
      ...data.facts.slice(0, 5).map((fact) => ({ key: fact.label.toLowerCase(), value: fact.value })),
    ].filter((property) => property.value);
    return {
      id: `wrapped-${year}`,
      standard: 222,
      assetName: assetNameFor(`Wrapped${year}${title}`),
      amount: "1",
      name: `Cardano Wrapped ${year}: ${data.persona.title}`,
      description: data.persona.text,
      image: `ipfs://${hash}`,
      mediaType: "image/png",
      ticker: "",
      url: "",
      decimals: "",
      files: [],
      properties,
      extra: {},
    };
  });
}
