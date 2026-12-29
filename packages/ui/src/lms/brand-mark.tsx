import nexoraLogo from '../assets/nexora-logo.jpg';

export interface BrandLogoProps {
  siteName?: string;
  size?: 'sm' | 'md' | 'lg';
  dark?: boolean;
  iconOnly?: boolean;
}

export function BrandLogo({
  siteName = 'Nexora',
  size = 'md',
  dark = false,
  iconOnly = false,
}: BrandLogoProps) {
  if (iconOnly) {
    return (
      <img
        src={nexoraLogo}
        alt={`${siteName} logo`}
        className="h-full w-full object-contain p-0.5"
      />
    );
  }
  const iconBox =
    size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-10 w-10' : 'h-8 w-8';
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-xl';

  return (
    <span className="inline-flex items-center gap-2.5">
      <span
        className={`brand-logo-box flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] border ${
          dark ? 'border-white/15 bg-white' : 'border-[#d1d7dc] bg-white'
        } ${iconBox}`}
      >
        <img
          src={nexoraLogo}
          alt={`${siteName} logo`}
          className="h-full w-full object-contain p-0.5"
        />
      </span>
      <span
        className={`font-bold tracking-[-0.03em] ${textSize} ${
          dark ? 'text-white' : 'text-[#1c1d1f]'
        }`}
      >
        {siteName}
      </span>
    </span>
  );
}
