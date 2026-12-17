import { NavigationTracker } from "@components/BackToBrowse";
import ErrorBoundary from "@components/ErrorBoundary";
import ErrorToast from "@components/ErrorToast";
import { IS_MAINNET, NETWORK } from "@cardano/network";
import { POOL_TICKER, TELEGRAM_URL } from "@cardano/pool";
import { SITE_URL } from "@cardano/site";
import { ArrowRightStartOnRectangleIcon, BookOpenIcon, BuildingLibraryIcon, CalculatorIcon, CheckBadgeIcon, CodeBracketIcon, CpuChipIcon, DocumentTextIcon, FireIcon, GiftIcon, HomeIcon, NoSymbolIcon, LockClosedIcon, PaperAirplaneIcon, RectangleStackIcon, ScaleIcon, RocketLaunchIcon, ShieldCheckIcon, ShoppingBagIcon, SparklesIcon, Squares2X2Icon, WalletIcon } from "@heroicons/react/24/outline";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import packageJson from "../package.json";
import Navbar from "@components/Navbar";
import TopBar from "@components/TopBar";
import NavLink from "@components/NavLink";
import SidebarHeader from "@components/SidebarHeader";
import StakeNow from "@components/StakeNow";
import StateProvider from "@components/StateProvider";
import SyncBanner from "@components/SyncBanner";
import DrawerCloser from "@components/DrawerCloser";
import VisitBeacon from "@components/VisitBeacon";
import WalletDialog from "@components/WalletDialog";
import WalletOverview from "@components/WalletOverview";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // absolute addresses for preview images, which other sites fetch
  metadataBase: new URL(SITE_URL),
  // the site's name after every page title, so search results and tabs say where the page is from
  title: { default: "Cardano Tools", template: "%s · Cardano Tools" },
  description: "Free Cardano toolbox: mint and burn NFTs and tokens, check your staking, report staking rewards for taxes and reward your delegators, straight from your wallet",
  applicationName: "Cardano Tools",
  openGraph: { siteName: "Cardano Tools", type: "website" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="antialiased">
        <NavigationTracker />
        <VisitBeacon />
        <DrawerCloser />
        <ErrorToast />
        <WalletDialog />
        <StateProvider>
          <div className="drawer lg:drawer-open">
            <input id="my-drawer-2" type="checkbox" className="drawer-toggle" />
            <div className="drawer-content flex min-h-dvh flex-col">
              <Navbar />
              <TopBar />
              <SyncBanner />
              <main className="mx-auto w-full max-w-6xl grow px-4 py-5 sm:px-8 sm:py-8 lg:px-12 lg:py-10">
                <ErrorBoundary>{children}</ErrorBoundary>
              </main>
            </div>
            <div className="drawer-side z-40 print:hidden">
              <label htmlFor="my-drawer-2" aria-label="close sidebar" className="drawer-overlay"></label>

              {/* as high as the window: the logo above and the stake button and footer below always stay in sight, only the menu between them scrolls */}
              <aside className="flex h-dvh w-72 flex-col gap-4 border-r border-line bg-base-100 p-4">
                <SidebarHeader version={packageJson.version} />

                <nav className="-mx-4 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-4 [scrollbar-width:thin]">
                  <NavLink href="/" icon={<HomeIcon className="size-5" />}>
                    Home
                  </NavLink>
                  {/* grouped by who a tool is for: everybody who holds ADA, collectors, token creators, pool operators */}
                  <p className="section-label mb-1 mt-4 px-3">Your ADA</p>
                  <NavLink href="/check" icon={<ShieldCheckIcon className="size-5" />}>
                    Staking check
                  </NavLink>
                  <NavLink href="/wrapped" icon={<SparklesIcon className="size-5" />}>
                    Wrapped
                  </NavLink>
                  <NavLink href="/votes" icon={<ScaleIcon className="size-5" />}>
                    Governance
                  </NavLink>
                  <NavLink href="/treasury" icon={<BuildingLibraryIcon className="size-5" />}>
                    Treasury
                  </NavLink>
                  <NavLink href="/tax" icon={<CalculatorIcon className="size-5" />}>
                    Rewards report
                  </NavLink>
                  <NavLink href="/statement" icon={<DocumentTextIcon className="size-5" />}>
                    Wallet statement
                  </NavLink>
                  <NavLink href="/gift" icon={<GiftIcon className="size-5" />}>
                    Gift link
                  </NavLink>
                  <NavLink href="/timelock" icon={<LockClosedIcon className="size-5" />}>
                    Timelock
                  </NavLink>
                  <NavLink href="/tidy" icon={<RectangleStackIcon className="size-5" />}>
                    Tidy wallet
                  </NavLink>
                  <NavLink href="/close" icon={<ArrowRightStartOnRectangleIcon className="size-5" />}>
                    Close wallet
                  </NavLink>

                  <p className="section-label mb-1 mt-4 px-3">Tokens</p>
                  <NavLink href="/browse" icon={<Squares2X2Icon className="size-5" />}>
                    Browse
                  </NavLink>
                  <NavLink href="/my" icon={<WalletIcon className="size-5" />}>
                    My wallet
                  </NavLink>

                  <p className="section-label mb-1 mt-4 px-3">For creators</p>
                  <NavLink href="/mint" icon={<RocketLaunchIcon className="size-5" />}>
                    Mint &amp; drop
                  </NavLink>
                  <NavLink href="/drop" icon={<ShoppingBagIcon className="size-5" />}>
                    My drops
                  </NavLink>
                  <NavLink href="/collection" icon={<CheckBadgeIcon className="size-5" />}>
                    Get verified
                  </NavLink>
                  <NavLink href="/burn" icon={<FireIcon className="size-5" />}>
                    Burn
                  </NavLink>

                  <p className="section-label mb-1 mt-4 px-3">For pool operators</p>
                  <NavLink href="/rewards" icon={<GiftIcon className="size-5" />}>
                    Reward stakers
                  </NavLink>
                  <NavLink href="/retired-pools" icon={<NoSymbolIcon className="size-5" />}>
                    Retired pools
                  </NavLink>

                  <p className="section-label mb-1 mt-4 px-3">For developers</p>
                  <NavLink href="/koios" icon={<CodeBracketIcon className="size-5" />}>
                    Koios API
                  </NavLink>
                  <NavLink href="/submit" icon={<PaperAirplaneIcon className="size-5" />}>
                    Submit API
                  </NavLink>
                  <NavLink href="/mcp" icon={<CpuChipIcon className="size-5" />}>
                    MCP server for AI
                  </NavLink>

                  <p className="section-label mb-1 mt-4 px-3">This site</p>
                  <NavLink href="/guides" icon={<BookOpenIcon className="size-5" />}>
                    Guides
                  </NavLink>
                  <NavLink
                    href="/pool"
                    icon={
                      <Image
                        className="size-5 rounded-full object-cover"
                        src="/images/cardano-tools-pool.png"
                        alt=""
                        priority
                        width={20}
                        height={20}
                      />
                    }
                  >
                    [{POOL_TICKER}] Pool
                  </NavLink>
                </nav>

                <div className="flex flex-col gap-3 border-t border-line pt-4">
                  {IS_MAINNET ? (
                    <StakeNow />
                  ) : (
                    <p className="rounded-field border border-warning/40 px-3 py-2 text-center text-xs text-warning">{NETWORK.name} testnet</p>
                  )}
                  <WalletOverview />
                  <div className="flex flex-wrap gap-x-3 gap-y-1 px-1 text-[11px] text-base-content/45">
                    <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" className="hover:text-base-content">
                      Contact
                    </a>
                    <a href="https://github.com/wutzebaer/cardano-tools2" target="_blank" rel="noopener noreferrer" className="hover:text-base-content">
                      GitHub
                    </a>
                    <Link href="/legal/terms" className="hover:text-base-content">
                      Terms
                    </Link>
                    <Link href="/legal/privacy" className="hover:text-base-content">
                      Privacy
                    </Link>
                    <Link href="/legal/imprint" className="hover:text-base-content">
                      Imprint
                    </Link>
                  </div>
                </div>
              </aside>
            </div>
          </div>
        </StateProvider>
      </body>
    </html>
  );
}
