import { TELEGRAM_URL } from "@cardano/pool";
import { EpochBar } from "@components/EpochProgress";

/** The line above a page on a wide screen: the running epoch on the left, contact on the right. The wallet is at the bottom of the sidebar. */
export default function TopBar() {
  return (
    <div className="mx-auto hidden w-full max-w-6xl items-center justify-between gap-4 px-12 pt-6 lg:flex print:hidden">
      <EpochBar />
      <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="btn btn-sm shrink-0 border-line bg-base-200 font-semibold hover:border-line-strong">
        Contact
      </a>
    </div>
  );
}
