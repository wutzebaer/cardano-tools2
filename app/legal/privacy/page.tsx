import { PageHeader } from "@components/ui";
import { CONTACT_EMAIL, LegalHeading, LegalText } from "../Legal";

export const metadata = { title: "Privacy", alternates: { canonical: "/legal/privacy" } };

export default function Page() {
  return (
    <>
      <PageHeader title="Privacy Policy" />
      <LegalText lang="en">
        <p>Cardano Tools works without user accounts and without cookies, and it does not follow what a single visitor does. This page explains which data is processed nevertheless.</p>

        <LegalHeading>Controller</LegalHeading>
        <p>
          Peter Großmann, email{" "}
          <a className="link" href={`mailto:${CONTACT_EMAIL}`}>
            {CONTACT_EMAIL}
          </a>
          .
        </p>

        <LegalHeading>Visiting the site</LegalHeading>
        <p>
          The site runs on a server of Hetzner Online GmbH in Germany. For every request the server logs the IP address, the time, the requested address and the identification of the browser. The logs serve the secure operation of the site and the search for errors (Art. 6 (1) (f) GDPR). They are not analysed, not combined with other data and are overwritten automatically once they reach a fixed size.
        </p>

        <LegalHeading>Visitor count</LegalHeading>
        <p>
          The site counts how many visitors it has per day, which of its pages are opened and how many transactions of which kind are sent from it. For this your browser reports each page it opens to the server of the site. To count a visitor only once a day, the server forms a short hash from your IP address, the identification of your browser and a random key. The key is replaced every day and the hashes of the day before are deleted with it, so a visitor is not recognised the day after. The IP address itself is not stored for the count, no cookie is set and nothing goes to other providers. Of a transaction the server notes its kind and its hash, which is public on the blockchain, not who sent it. The count shows which tools are used (Art. 6 (1) (f) GDPR).
        </p>

        <LegalHeading>Wallet and blockchain data</LegalHeading>
        <p>
          If you connect a wallet or enter an address, that address is sent to the server of the site so that it can look up the related tokens, transactions and rewards on the public Cardano blockchain. These lookups are not stored permanently and are not assigned to a user. The private keys of your wallet never leave the wallet; every transaction is confirmed there one by one.
        </p>
        <p>
          Transactions created through this site are, like all transactions, public and permanent on the blockchain. They can neither be changed nor deleted. Your wallet submits the signed transaction to the network itself; the site does not pass it on to any other service.
        </p>

        <LegalHeading>Uploaded files</LegalHeading>
        <p>
          Images and other files you upload when minting are published on the IPFS network. They are publicly available from then on and can be copied by other participants of the network; they cannot be reliably deleted. Therefore do not upload files that contain personal data.
        </p>

        <LegalHeading>Browser storage</LegalHeading>
        <p>
          The site keeps some information in the local storage of your browser: the wallet you selected last, the minting policies you created or imported (for imported ones including the signing key) and the addresses you last used for a wallet statement. This information stays on your device, is not transferred to the server and can be deleted in the settings of your browser. The site does not set cookies.
        </p>

        <LegalHeading>Third-party services</LegalHeading>
        <p>
          The server of the site fetches prices from Kraken and information about token collections from Anvil. Neither your IP address nor your wallet address is passed on. Token images are delivered by the server of the site, even if they originally come from the IPFS network or from other addresses. The site does not embed fonts, scripts or statistics services of other providers. Only when you follow a link to another site does that site&apos;s privacy policy apply.
        </p>

        <LegalHeading>Alerts on Telegram</LegalHeading>
        <p>
          If you ask the Telegram bot of the site (@CardanoToolsBot) to watch an address, the server stores the id of your Telegram chat, the stake addresses you named, since when it watches them and which alerts it has already sent you. If you ask it for the message about moving to a quantum-safe address, it stores the id of your chat for that. It uses this only to send you the messages you asked for (Art. 6 (1) (b) GDPR). The bot does not store your name, your phone number or the content of your messages. The command /stop deletes your subscriptions and with them this data. Messages to and from the bot pass through Telegram, whose terms and privacy policy apply to that.
        </p>

        <LegalHeading>Contact</LegalHeading>
        <p>
          If you write by email or Telegram, your details are used only to answer your request (Art. 6 (1) (f) GDPR) and are deleted as soon as they are no longer needed. For Telegram, the terms of Telegram apply in addition.
        </p>

        <LegalHeading>Your rights</LegalHeading>
        <p>
          You have the right of access, rectification, erasure, restriction of processing and data portability as well as the right to object to processing (Art. 15 to 21 GDPR). An email to the address above is sufficient. Data on the blockchain and on the IPFS network is beyond my control and cannot be deleted by me. You may also lodge a complaint with a data protection supervisory authority, for example the Hessian Commissioner for Data Protection and Freedom of Information.
        </p>

        <p>Last updated on December 29, 2026</p>
      </LegalText>
    </>
  );
}
