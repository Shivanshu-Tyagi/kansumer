import { BrandsManager } from '../components/BrandsManager';

export function BrandProfile() {
  return (
    <div className="max-w-5xl space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Brands</h1>
        <p className="text-sm text-muted-foreground">
          The brands customers see on your storefront pages. Your company can run several. Each is reviewed separately from your seller KYC, and a product can only go live under a verified brand.
        </p>
      </div>
      <BrandsManager />
    </div>
  );
}
