/** A coloured dot + words. Colour is reserved for things that need an admin's attention. */
export function DotLabel({ label, dot, text, className = 'text-sm' }: { label: string; dot: string; text?: string; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 whitespace-nowrap ${className} ${text || ''}`}>
      <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}
