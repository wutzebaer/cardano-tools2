"use client";

import { useBrowserFormat } from "@components/useBrowserFormat";
import { SellAsDrop } from "@/app/drop/CreateDrop";
import DropTokenEditor from "@/app/drop/DropTokenEditor";
import { DropToken } from "@cardano/dropScript";
import { assetNameFor } from "@cardano/metadata";
import { MintCosts, mintCosts, mintedAssetNameHex, MintFormat, MintProgress, mintTokens, PartialMintError } from "@cardano/mint";
import CostTable, { shown } from "@components/CostTable";
import { formatAda, formatLocale } from "@cardano/format";
import { explorerPolicyUrl, IS_MAINNET } from "@cardano/network";
import { MintPolicy, MintToken } from "@cardano/types";
import ConnectWallet from "@components/ConnectWallet";
import TxResult from "@components/TxResult";
import { ExternalLink, Notice, secondaryButtonClass, StepNumber } from "@components/ui";
import { ConnectedWallet } from "@components/useWallet";
import { CodeBracketIcon, ExclamationTriangleIcon, MinusIcon, PlusIcon } from "@heroicons/react/24/outline";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import MetadataEditor from "./MetadataEditor";
import PolicySelector from "./PolicySelector";
import RoyaltyPrompt, { RoyaltyStatus } from "./RoyaltyPrompt";
import TokenForm, { tokenErrors } from "./TokenForm";
import { usePolicies } from "./usePolicies";
import { buildWrappedBurn, buildWrappedCollection, buildWrappedMint, burnableTokenCount, prepareWrappedNft } from "../wrapped/wrappedNft";
import { signAndSubmitPrepared } from "@cardano/transaction";

interface MintResult {
  txHashes: string[];
  policy: MintPolicy;
  /** The tokens that were minted */
  tokens: MintToken[];
  format: MintFormat;
  /** Set when a mint of several transactions stopped on the way: how many tokens it left out, and why */
  stopped?: { left: number; reason: string };
}

/** Tokens listed with their link after a mint, a long list is cut there. */
const LISTED_TOKENS = 50;

/** A fungible token as the link of an AI agent describes it, e.g. `/mint?kind=fungible&name=Coin&amount=1000`. Checked by the form like typed values. */
function fungibleFromLink(params: URLSearchParams): MintToken {
  const token = newFungible(params.get("name")?.slice(0, 64) || "Token");
  const digits = (key: string) => (/^\d{1,19}$/.test(params.get(key) ?? "") ? params.get(key)! : "");
  return {
    ...token,
    amount: digits("amount") || token.amount,
    decimals: digits("decimals"),
    ticker: params.get("ticker")?.slice(0, 9) ?? "",
    description: params.get("description")?.slice(0, 500) ?? "",
    url: params.get("url")?.slice(0, 200) ?? "",
  };
}

function newFungible(name: string): MintToken {
  return {
    id: crypto.randomUUID(),
    standard: 333,
    assetName: assetNameFor(name),
    amount: "1",
    name,
    description: "",
    image: "",
    mediaType: "",
    ticker: "",
    url: "",
    decimals: "",
    files: [],
    properties: [],
    extra: {},
  };
}

function Minted({ result, onReset }: { result: MintResult; onReset: () => void }) {
  useBrowserFormat();
  return (
    <TxResult title={result.stopped ? "Mint stopped on the way" : "Mint submitted"} txHashes={result.txHashes} onReset={onReset} resetLabel="Mint more">
      {result.stopped ? (
        <Notice tone="warning">
          {result.tokens.length} token{result.tokens.length === 1 ? " is" : "s are"} minted, {result.stopped.left} {result.stopped.left === 1 ? "is" : "are"} not: {result.stopped.reason} Mint only the
          missing ones next time, a token minted twice exists twice.
        </Notice>
      ) : null}
      <ul className="flex flex-col gap-1 text-sm">
        {result.tokens.slice(0, LISTED_TOKENS).map((token) => (
          <li key={token.id}>
            <ExternalLink
              href={IS_MAINNET ? `https://pool.pm/${result.policy.policyId}.${mintedAssetNameHex(token, result.format)}` : explorerPolicyUrl(result.policy.policyId)}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              {token.name || token.assetName}
            </ExternalLink>
          </li>
        ))}
        {result.tokens.length > LISTED_TOKENS ? <li className="text-base-content/55">and {(result.tokens.length - LISTED_TOKENS).toLocaleString(formatLocale())} more</li> : null}
      </ul>
    </TxResult>
  );
}

type Policies = ReturnType<typeof usePolicies>;

function PolicyChoice({ wallet, selection, step, onRoyaltyStatus }: { wallet: ConnectedWallet; selection: Policies; step?: number; onRoyaltyStatus?: (status: RoyaltyStatus) => void }) {
  const policy = selection.selected;
  return (
    <PolicySelector keyHash={wallet.keyHash} selection={selection} step={step}>
      {policy && !selection.loading ? <RoyaltyPrompt key={policy.policyId} wallet={wallet} policy={policy} minted={selection.minted.has(policy.policyId)} onStatus={onRoyaltyStatus} /> : null}
    </PolicySelector>
  );
}

/** Said at the mint button, where the decision is made: the first mint of a policy settles whether its royalties count everywhere. */
const ROYALTY_WARNINGS: Record<RoyaltyStatus, string | null> = {
  open: "No royalty token yet. It has to be the first token of the policy: set royalties under “Policy” before you mint, afterwards it is too late.",
  pending: "The royalty token is not confirmed yet. Wait for it before you mint.",
  settled: null,
};

/** How the metadata of NFTs is stored, with what speaks for and against each. The site itself offers no page to change metadata. */
const FORMATS: { format: MintFormat; title: string; pros: string[]; cons: string[] }[] = [
  {
    format: "cip68",
    title: "CIP-68 · readable by smart contracts",
    pros: ["Metadata can still be changed while the policy is open", "Smart contracts can read it"],
    cons: ["A deposit of about 2 ₳ per token, back when you burn it"],
  },
  {
    format: "cip25",
    title: "CIP-25 · less ADA bound",
    pros: ["Costs only the fee", "The format every wallet and marketplace has known longest"],
    cons: ["Metadata is fixed with the mint", "Smart contracts cannot read it"],
  },
];

/**
 * `formats` lets the user choose how the metadata is stored. That is a choice for NFTs: a fungible token has one
 * reference output however much of it there is, so CIP-68 costs it next to nothing and is what wallets read.
 */
function MintButton({ wallet, selection, tokens, summary, disabled, royaltyStatus = "settled", formats, step, onMinted }: { wallet: ConnectedWallet; selection: Policies; tokens: MintToken[] | null; summary: string; disabled?: boolean; royaltyStatus?: RoyaltyStatus; formats?: boolean; step?: number; onMinted: (result: MintResult) => void }) {
  useBrowserFormat();
  const policy = selection.selected;
  const [minting, setMinting] = useState(false);
  const [progress, setProgress] = useState<MintProgress | null>(null);
  const [format, setFormat] = useState<MintFormat>("cip68");
  const royaltyWarning = ROYALTY_WARNINGS[royaltyStatus];
  // said before the wallet does: it shows the deposit as spent, which surprises those who expect only a fee
  const [costs, setCosts] = useState<MintCosts | null>(null);
  useEffect(() => {
    let cancelled = false;
    // waits for a pause in typing, the transaction is put together for it
    const timer = setTimeout(() => {
      (policy && tokens?.length ? mintCosts(wallet.connection, policy, tokens, wallet.keyHashes, format) : Promise.resolve(null))
        .catch(() => null)
        .then((found) => {
          if (!cancelled) setCosts(found);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [policy, tokens, wallet.connection, wallet.keyHashes, format]);
  const short = costs != null && costs.free < costs.needed;

  const mint = async () => {
    if (!policy || !tokens) return;
    setMinting(true);
    try {
      onMinted({ txHashes: await mintTokens(wallet.connection, policy, tokens, wallet.keyHashes, format, setProgress), policy, tokens, format });
    } catch (error) {
      // what is minted is shown as minted, so that nobody mints it a second time
      if (!(error instanceof PartialMintError)) throw error;
      onMinted({ txHashes: error.txHashes, policy, tokens: error.minted, format, stopped: { left: tokens.length - error.minted.length, reason: error.message } });
    } finally {
      setMinting(false);
      setProgress(null);
    }
  };

  return (
    <div className="surface flex flex-col gap-3 p-5">
      {step ? (
        <h3 className="flex items-center gap-3 text-base font-semibold tracking-tight">
          <StepNumber>{step}</StepNumber>
          Mint
        </h3>
      ) : null}
      {policy && royaltyWarning ? (
        <p className="flex items-start gap-2 border-l-2 border-warning/60 pl-3 text-sm text-warning">
          <ExclamationTriangleIcon className="mt-0.5 size-4 shrink-0" />
          {royaltyWarning}
        </p>
      ) : null}
      {formats ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {FORMATS.map((option) => (
            <button
              key={option.format}
              type="button"
              className={`flex flex-col gap-2 rounded-field border p-4 text-left transition-colors ${format === option.format ? "border-primary bg-primary/10" : "border-line bg-base-200 hover:border-line-strong"}`}
              onClick={() => setFormat(option.format)}
              aria-pressed={format === option.format}
            >
              <span className="flex items-center gap-2 font-semibold">
                <span className={`size-3 rounded-full border ${format === option.format ? "border-primary bg-primary" : "border-base-content/40"}`} />
                {option.title}
              </span>
              <ul className="flex flex-col gap-1 text-sm text-base-content/65">
                {option.pros.map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <PlusIcon className="mt-0.5 size-4 shrink-0 text-success" />
                    {text}
                  </li>
                ))}
                {option.cons.map((text) => (
                  <li key={text} className="flex items-start gap-2">
                    <MinusIcon className="mt-0.5 size-4 shrink-0 text-warning" />
                    {text}
                  </li>
                ))}
              </ul>
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex grow flex-col gap-2 text-sm text-base-content/55">
          <p>
            {summary}
            {costs && costs.transactions > 1 ? ` They take ${costs.transactions} transactions, which you sign one after another.` : ""}
          </p>
          {costs ? (
            <CostTable
              rows={[
                ...(costs.deposit > 0 ? [{ label: "Deposit for the metadata", hint: "back when you burn", lovelace: costs.deposit }] : []),
                { label: costs.transactions > 1 ? `Fees of ${costs.transactions} transactions` : "Transaction fee", lovelace: costs.fee, about: true },
                { label: "Leaves your wallet", lovelace: shown(costs.deposit) + shown(costs.fee), sum: true },
                { label: tokens && tokens.length > 1 ? "Minimum ADA beside the new tokens" : "Minimum ADA beside the new token", hint: "stays yours", lovelace: costs.kept },
                {
                  label: "Your wallet needs",
                  hint: short ? `only ${formatAda(Math.max(costs.free, 0))} are free` : undefined,
                  lovelace: shown(costs.deposit) + shown(costs.fee) + shown(costs.kept),
                  sum: true,
                  tone: short ? "error" : undefined,
                },
              ]}
            />
          ) : (
            <p>Your wallet shows the fee before signing.</p>
          )}
        </div>
        <button className="btn btn-primary" disabled={!tokens || !policy || minting || disabled} onClick={mint}>
          {minting ? <span className="loading loading-spinner loading-sm" /> : null}
          {progress && progress.batches > 1 ? (progress.state === "signing" ? `Sign ${progress.batch} of ${progress.batches}` : `Waiting for ${progress.batch} of ${progress.batches}`) : "Mint"}
        </button>
      </div>
    </div>
  );
}

type Target = "mint" | "drop";

const TARGETS: { target: Target; title: string; text: string }[] = [
  { target: "mint", title: "Mint now", text: "All tokens are minted into your wallet with this transaction. You pay the fees and decide later what to do with them." },
  { target: "drop", title: "Sell as a drop", text: "Nothing is minted now. Buyers pick a token on a page of its own and pay for the mint, tokens nobody buys never exist." },
];

/** NFTs are put together once, then either minted right away or put up for sale as a drop. */
function Nfts({ wallet }: { wallet: ConnectedWallet }) {
  const [tokens, setTokens] = useState<DropToken[] | null>(null);
  const [target, setTarget] = useState<Target>("mint");
  const [result, setResult] = useState<MintResult | null>(null);
  const selection = usePolicies(wallet);
  const [royaltyStatus, setRoyaltyStatus] = useState<RoyaltyStatus>("settled");
  const [lastStep, setLastStep] = useState<number>();

  // the mint writes the metadata as the editor made it, the same a drop of these tokens would sell
  const mintTokensList = useMemo(
    () =>
      tokens
        ? tokens.map(
            (token): MintToken => ({
              id: token.assetName,
              standard: 222,
              assetName: token.assetName,
              amount: "1",
              name: typeof token.metadata.name === "string" ? token.metadata.name : token.assetName,
              description: "",
              image: "",
              mediaType: "",
              ticker: "",
              url: "",
              decimals: "",
              files: [],
              properties: [],
              extra: {},
              metadata: token.metadata,
            })
          )
        : null,
    [tokens]
  );

  if (result) return <Minted result={result} onReset={() => setResult(null)} />;

  return (
    <div className="flex flex-col gap-6">
      <div className="surface flex flex-col gap-4 p-5">
        <h2 className="flex items-center gap-3 text-base font-semibold tracking-tight">
          <StepNumber>1</StepNumber>
          What do you want to do?
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {TARGETS.map((option) => (
            <button
              key={option.target}
              type="button"
              className={`flex flex-col gap-1 rounded-field border p-4 text-left transition-colors ${target === option.target ? "border-primary bg-primary/10" : "border-line bg-base-200 hover:border-line-strong"}`}
              onClick={() => setTarget(option.target)}
              aria-pressed={target === option.target}
            >
              <span className="flex items-center gap-2 font-semibold">
                <span className={`size-3 rounded-full border ${target === option.target ? "border-primary bg-primary" : "border-base-content/40"}`} />
                {option.title}
              </span>
              <span className="text-sm text-base-content/55">{option.text}</span>
            </button>
          ))}
        </div>
      </div>

      {target === "mint" ? <PolicyChoice wallet={wallet} selection={selection} step={2} onRoyaltyStatus={setRoyaltyStatus} /> : null}

      <div className="surface p-6">
        <DropTokenEditor onChange={setTokens} firstStep={target === "mint" ? 3 : 2} onNextStep={setLastStep} />
      </div>

      {target === "mint" ? (
        <MintButton
          wallet={wallet}
          selection={selection}
          tokens={mintTokensList}
          summary={tokens ? `Mints ${tokens.length} NFT${tokens.length === 1 ? "" : "s"} into your wallet.` : "Add the tokens above first."}
          royaltyStatus={royaltyStatus}
          formats
          step={lastStep}
          onMinted={setResult}
        />
      ) : (
        <SellAsDrop wallet={wallet} tokens={tokens} step={lastStep} />
      )}
    </div>
  );
}

/**
 * Fungible tokens have fields of their own (ticker, decimals, amount), so they keep their form. Its steps come in the
 * order of the NFT form: the policy first, then the tokens, then the mint.
 */
function Fungible({ wallet }: { wallet: ConnectedWallet }) {
  const params = useSearchParams();
  const [tokens, setTokens] = useState<MintToken[]>(() => [params.get("kind") === "fungible" ? fungibleFromLink(params) : newFungible("Token")]);
  const [editing, setEditing] = useState(false);
  const [result, setResult] = useState<MintResult | null>(null);
  const selection = usePolicies(wallet);

  const valid = tokens.length > 0 && tokens.every((token) => Object.keys(tokenErrors(token, tokens)).length === 0);

  if (result) {
    return (
      <Minted
        result={result}
        onReset={() => {
          setResult(null);
          setTokens([newFungible("Token")]);
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <PolicyChoice wallet={wallet} selection={selection} step={1} />

      <div className="surface flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <StepNumber>2</StepNumber>
            <div>
              <h3 className="text-base font-semibold leading-7 tracking-tight">Your token</h3>
              <p className="text-sm text-base-content/60">Its name, ticker and amount. It is minted into your wallet.</p>
            </div>
          </div>
          {editing ? null : (
            <button type="button" className={secondaryButtonClass} onClick={() => setEditing(true)}>
              <CodeBracketIcon className="size-4" />
              Edit metadata JSON
            </button>
          )}
        </div>
        {editing ? (
          // a fungible token is one token: of a list in the JSON the first one counts
          <MetadataEditor tokens={tokens} onApply={(applied) => setTokens(applied.slice(0, 1).map((token) => ({ ...token, standard: 333 })))} onClose={() => setEditing(false)} />
        ) : (
          tokens.map((token) => <TokenForm key={token.id} token={token} allTokens={tokens} onChange={(changed) => setTokens(tokens.map((t) => (t.id === changed.id ? changed : t)))} />)
        )}
      </div>

      <MintButton
        wallet={wallet}
        selection={selection}
        step={3}
        tokens={valid ? tokens : null}
        disabled={editing}
        summary="Mints your CIP-68 token with on-chain metadata."
        onMinted={setResult}
      />
    </div>
  );
}

/**
 * The year of an address from Cardano Wrapped as one NFT under the official policy of Cardano Tools. The server
 * builds and signs the mint, the wallet only adds its signature: nobody can mint a Wrapped with made-up numbers.
 */
function WrappedMint({ wallet, input }: { wallet: ConnectedWallet; input: string }) {
  const [nft, setNft] = useState<{ token: MintToken; policyId: string; minted: boolean; collectionReady: boolean; owner: boolean } | null>(null);
  const [error, setError] = useState<string>();
  const [minting, setMinting] = useState(false);
  const [txHash, setTxHash] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    prepareWrappedNft(input, wallet.stakeAddress).then((answer) => {
      if (cancelled) return;
      if (answer.ok) setNft(answer.value);
      else setError(answer.error);
    });
    return () => {
      cancelled = true;
    };
  }, [input, wallet.stakeAddress]);

  // tokens of earlier test policies and the own Wrapped in this wallet, offered for burning
  const [burnable, setBurnable] = useState({ retired: 0, own: 0 });
  useEffect(() => {
    let cancelled = false;
    Promise.resolve(wallet.connection.getUtxos())
      .then((utxos) => burnableTokenCount(utxos ?? []))
      .then((answer) => {
        if (!cancelled && answer.ok) setBurnable(answer.value);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [wallet.connection]);

  const burn = async (own: boolean) => {
    setMinting(true);
    setError(undefined);
    try {
      const [changeAddress, utxos] = await Promise.all([wallet.connection.getChangeAddress(), wallet.connection.getUtxos()]);
      const built = await buildWrappedBurn(changeAddress, utxos ?? [], own);
      if (!built.ok) throw new Error(built.error);
      await signAndSubmitPrepared(wallet.connection, built.value);
      setBurnable((count) => (own ? { ...count, own: 0 } : { ...count, retired: 0 }));
      setError(
        own
          ? "Your Wrapped is being burned. Once the transaction is on chain (about a minute), reload this page and mint it again: it keeps its number."
          : "The test tokens are being burned. It takes about a minute until the transaction is on chain."
      );
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setMinting(false);
    }
  };

  /** Once, by the wallet of the pool: the first token of the policy, with the name of the collection */
  const setUpCollection = async () => {
    setMinting(true);
    setError(undefined);
    try {
      const [changeAddress, utxos] = await Promise.all([wallet.connection.getChangeAddress(), wallet.connection.getUtxos()]);
      const built = await buildWrappedCollection(changeAddress, utxos ?? []);
      if (!built.ok) throw new Error(built.error);
      await signAndSubmitPrepared(wallet.connection, built.value);
      setError("The collection is being set up. Once the transaction is on chain (about a minute), reload this page and mint.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setMinting(false);
    }
  };

  const mint = async () => {
    setMinting(true);
    setError(undefined);
    try {
      const [changeAddress, utxos] = await Promise.all([wallet.connection.getChangeAddress(), wallet.connection.getUtxos()]);
      const built = await buildWrappedMint(input, changeAddress, utxos ?? []);
      if (!built.ok) throw new Error(built.error);
      setTxHash(await signAndSubmitPrepared(wallet.connection, built.value));
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setMinting(false);
    }
  };

  if (txHash && nft)
    return (
      <TxResult title="Your Cardano Wrapped is on its way" txHashes={[txHash]} onReset={() => setTxHash(null)} resetLabel="Back">
        <p className="text-sm text-base-content/65">
          Once it is on chain, &quot;{nft.token.name}&quot; is in your wallet, under the official policy <span className="font-mono text-xs break-all">{nft.policyId}</span>.
        </p>
      </TxResult>
    );

  return (
    <div className="surface flex flex-col gap-5 p-5 sm:p-6">
      <div>
        <h3 className="text-lg font-semibold">Mint your Cardano Wrapped</h3>
        <p className="text-sm text-base-content/60">
          Minted under the official policy of Cardano Tools: only cardano-tools.io can co-sign it, so a Wrapped NFT always shows the real numbers of its address. One per address and year,
          free of charge: you only pay the network fee and about 1.5 ADA that stays with the NFT.
        </p>
      </div>
      {nft ? (
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- the picture the NFT gets, served by this site */}
          <img src={`/wrapped/${encodeURIComponent(input)}/nft-image`} alt={nft.token.name} className="aspect-square w-full rounded-box border border-line" />
          <dl className="flex flex-col gap-2 text-sm">
            <div>
              <dt className="text-xs text-base-content/50 uppercase">Name</dt>
              <dd className="font-semibold">{nft.token.name}</dd>
            </div>
            {nft.token.properties.map((property) => (
              <div key={property.key}>
                <dt className="text-xs text-base-content/50 uppercase">{property.key}</dt>
                <dd className="break-words">{property.value}</dd>
              </div>
            ))}
            <div>
              <dt className="text-xs text-base-content/50 uppercase">Policy</dt>
              <dd className="font-mono text-xs break-all">{nft.policyId}</dd>
            </div>
          </dl>
        </div>
      ) : error ? null : (
        <p className="text-sm text-base-content/60">Drawing your year and storing the picture on IPFS…</p>
      )}
      {error ? <Notice tone="warning">{error}</Notice> : null}
      {burnable.retired > 0 ? (
        <button type="button" className={`${secondaryButtonClass} self-start`} disabled={minting} onClick={() => burn(false)}>
          Burn {burnable.retired} test token{burnable.retired === 1 ? "" : "s"} of an earlier Wrapped policy
        </button>
      ) : null}
      {nft && !nft.collectionReady ? (
        nft.owner ? (
          <button type="button" className="btn btn-primary self-start" disabled={minting} onClick={setUpCollection}>
            {minting ? "Waiting for your wallet…" : "Set up the collection (once)"}
          </button>
        ) : (
          <Notice tone="info">The collection is being set up. Minting opens in a little while.</Notice>
        )
      ) : nft?.minted ? (
        <div className="flex flex-col gap-3">
          <Notice tone="info">
            This Wrapped is already minted. There is one per address and year. To get one with the numbers of today, burn it and mint it again: it keeps its number, you get
            back the ADA it holds less the fee.
          </Notice>
          {burnable.own > 0 ? (
            <button type="button" className={`${secondaryButtonClass} self-start`} disabled={minting} onClick={() => burn(true)}>
              {minting ? "Waiting for your wallet…" : "Burn my Wrapped to mint it again"}
            </button>
          ) : null}
        </div>
      ) : nft ? (
        <button type="button" className="btn btn-primary self-start" disabled={minting} onClick={mint}>
          {minting ? "Waiting for your wallet…" : "Mint my Wrapped"}
        </button>
      ) : null}
    </div>
  );
}

function Mint({ wallet }: { wallet: ConnectedWallet }) {
  const wrapped = useSearchParams().get("wrapped");
  if (wrapped) return <WrappedMint wallet={wallet} input={wrapped.slice(0, 200)} />;
  return <MintKinds wallet={wallet} />;
}

function MintKinds({ wallet }: { wallet: ConnectedWallet }) {
  const [kind, setKind] = useState<"nft" | "fungible">(useSearchParams().get("kind") === "fungible" ? "fungible" : "nft");
  return (
    <div className="flex flex-col gap-6">
      <div className="join">
        {(["nft", "fungible"] as const).map((option) => (
          <button key={option} type="button" className={`btn btn-sm join-item border-line ${kind === option ? "btn-primary" : "bg-base-300"}`} onClick={() => setKind(option)}>
            {option === "nft" ? "NFTs" : "Fungible token"}
          </button>
        ))}
      </div>
      {kind === "nft" ? <Nfts wallet={wallet} /> : <Fungible wallet={wallet} />}
    </div>
  );
}

export default function MintForm() {
  return <ConnectWallet message="Connect a wallet to mint tokens or to sell them as a drop.">{(wallet) => (
        <Suspense>
          <Mint wallet={wallet} />
        </Suspense>
      )}</ConnectWallet>;
}
