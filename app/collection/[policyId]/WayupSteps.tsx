"use client";

import { WAYUP_DISCORD_INVITE, WAYUP_TICKET_CHANNEL } from "@cardano/wayup";
import CopyButton from "@components/CopyButton";
import { ExternalLink, inputClass, secondaryButtonClass, StepNumber, textareaClass } from "@components/ui";
import { ArrowDownTrayIcon } from "@heroicons/react/24/outline";
import { ReactNode, useEffect, useState } from "react";

type Answers = { name: string; description: string; website: string; x: string; discord: string };

const storageKey = (policyId: string) => `verify:${policyId}`;

/**
 * The way to the verified badge on Wayup. Wayup takes it in a ticket on its Discord, where a bot asks for each answer:
 * no link can fill them in, so every answer is ready here with its own copy button. What the creator types is kept in
 * this browser, so that a second visit, after the ticket, finds it again.
 */
export default function WayupSteps({ policyId, picture, ...found }: { policyId: string; picture?: string } & Answers) {
  const [answers, setAnswers] = useState<Answers>(found);

  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey(policyId)) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the browser's storage is only there after the first render
      if (stored && typeof stored === "object") setAnswers((current) => ({ ...current, ...stored }));
    } catch {
      // nothing kept, or nothing readable: the answers found stay
    }
  }, [policyId]);

  const change = (key: keyof Answers) => (value: string) =>
    setAnswers((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(storageKey(policyId), JSON.stringify(next));
      return next;
    });

  return (
    <section className="surface flex flex-col gap-6 p-5">
      <div>
        <h2 className="text-lg font-semibold text-white">Get the badge on Wayup</h2>
        <p className="text-sm text-base-content/60">
          Wayup verifies collections in a support ticket on its Discord. You need a Discord account and the official links of your project. Keep this page open next to Discord.
        </p>
      </div>

      <Step number={1} title="Join the Wayup Discord">
        <p>Click the button and accept the invite. Already a member? Go on with step 2.</p>
        <ExternalLink href={WAYUP_DISCORD_INVITE}>Open the Wayup Discord</ExternalLink>
      </Step>

      <Step number={2} title="Open a ticket">
        <p>
          Click the button below. Discord shows the channel <b>#create-ticket</b> with one message. Click the button <b>Create ticket</b> under it. A new channel named <b>ticket-</b> and a number appears in the list on the left: click it.
        </p>
        <ExternalLink href={WAYUP_TICKET_CHANNEL}>Open #create-ticket</ExternalLink>
      </Step>

      <Step number={3} title="Start the verification">
        <p>
          In your ticket, type <Code>/verify</Code> into the message field. Discord opens a small list above it: click <b>verify</b>, then press Enter.
        </p>
        <CopyButton text="/verify">Copy /verify</CopyButton>
      </Step>

      <Step number={4} title="Answer the bot">
        <p>The bot asks for the following, one after the other. For each question, click Copy here and paste it in Discord (Ctrl+V, on a Mac ⌘+V). Check the answers first: you can change them here.</p>
        <div className="flex flex-col gap-3">
          <Answer label="Policy ID" value={policyId} />
          <Answer label="Collection name" value={answers.name} onChange={change("name")} missing="Type the name of the collection" />
          <Answer label="Description" value={answers.description} onChange={change("description")} multiline missing="Two or three sentences about the collection" />
          <Answer label="Website" value={answers.website} onChange={change("website")} missing="https://…" optional />
          <Answer label="X (Twitter)" value={answers.x} onChange={change("x")} missing="https://x.com/…" optional />
          <Answer label="Discord" value={answers.discord} onChange={change("discord")} missing="https://discord.gg/…" optional />
          <div className="flex flex-col gap-2 rounded-field border border-line bg-base-300 p-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="text-xs text-base-content/55">Picture (logo)</p>
              {picture ? (
                <p className="text-sm">When the bot asks for an image, download this one and drag the file into Discord.</p>
              ) : (
                <p className="text-sm text-warning">No picture found for this collection. Use a square picture of it, at least 400 × 400 pixels.</p>
              )}
            </div>
            {picture ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element -- a picture of the collection, shown as it is */}
                <img src={picture} alt="" width={56} height={56} className="size-14 rounded-field object-cover" />
                <a href={picture} download={`collection-${policyId.slice(0, 8)}`} target="_blank" rel="noopener noreferrer" className={secondaryButtonClass}>
                  <ArrowDownTrayIcon className="size-4" />
                  Download
                </a>
              </>
            ) : null}
          </div>
          <p className="text-[12px] text-base-content/50">
            The bot may also ask for a banner, a wide picture for the top of the collection page. Upload one if you have it. For the links, use the official accounts of the project, the ones its NFTs are announced on.
          </p>
        </div>
      </Step>

      <Step number={5} title="Wait for Wayup">
        <p>Wayup answers in your ticket. Come back to this page: once the collection is verified, the first line of the checklist turns green.</p>
      </Step>
    </section>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <StepNumber>{number}</StepNumber>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-2 text-sm text-base-content/70">
        <h3 className="text-base font-semibold text-white">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-base-300 px-1.5 py-0.5 font-mono text-white">{children}</code>;
}

function Answer({ label, value, onChange, missing, multiline, optional }: { label: string; value: string; onChange?: (value: string) => void; missing?: string; multiline?: boolean; optional?: boolean }) {
  const empty = !value.trim();
  return (
    <div className="flex w-full flex-col gap-2 rounded-field border border-line bg-base-300 p-3 sm:flex-row sm:items-start">
      <label className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="text-xs text-base-content/55">
          {label}
          {optional ? " (if you have one)" : ""}
        </span>
        {onChange ? (
          multiline ? (
            <textarea className={`${textareaClass} min-h-20 bg-base-200`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={missing} />
          ) : (
            <input className={`${inputClass} bg-base-200`} value={value} onChange={(e) => onChange(e.target.value)} placeholder={missing} />
          )
        ) : (
          <span className="break-all font-mono text-xs text-white">{value}</span>
        )}
        {empty && !optional ? <span className="text-[11px] text-warning">Needed by the bot</span> : null}
      </label>
      {empty ? null : (
        <span className="sm:pt-5">
          <CopyButton text={value.trim()}>Copy</CopyButton>
        </span>
      )}
    </div>
  );
}
