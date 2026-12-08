// Rafal logo (crimson lockup), used in the login card and app header.
// Served from public/brand/ so it travels with the repository to any hosting.
const LOGO_URL = "/__l5e/assets-v1/733618d4-1f20-422f-91fb-d10ce08c92f0/brand--rafal-logo.png";

export function BrandMark({ className = "" }: { className?: string; compact?: boolean }) {
  return <img src={LOGO_URL} alt="رافال للطاقة المتجددة" className={`w-auto object-contain dark:brightness-125 ${className}`} />;
}
