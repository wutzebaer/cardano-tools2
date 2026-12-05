import Image from "next/image";
import Link from "next/link";

/** The logo and name; in the sidebar with the version small below the name. */
const SidebarHeader = ({ version }: { version?: string }) => {
  return (
    <Link href="/" className="flex items-center gap-3 px-2 py-1">
      <Image
        src="/images/cardano-tools-logo.svg"
        alt="Cardano Tools logo"
        width={577}
        height={524}
        className="h-8 w-auto lg:h-14"
        loading="eager"
      />
      <span className="flex flex-col">
        <span className="text-base font-semibold tracking-tight lg:text-xl">Cardano Tools</span>
        {version ? (
          <span className="text-[11px] leading-tight text-base-content/45" title="Version">
            v{version}
          </span>
        ) : null}
      </span>
    </Link>
  );
};

export default SidebarHeader;
