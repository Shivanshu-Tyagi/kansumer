import React from 'react';
import { Upload, FileText, Trash2, ExternalLink, Loader2, CheckCircle2, RefreshCw } from 'lucide-react';
import type { DocumentType } from '../../types/onboarding';
import { DOCUMENT_META } from '../../data/onboardingConstants';
import { fileUrl, isPdf } from '../../utils/onboardingUtils';
import { Button } from '../ui/button';
import { cn } from '../ui/utils';

interface Props {
  type: DocumentType;
  url?: string;
  required?: boolean;
  uploading?: boolean;
  disabled?: boolean;
  imagesOnly?: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
  className?: string;
}

const MAX_MB = 5;

export function DocumentUpload({
  type,
  url,
  required,
  uploading,
  disabled,
  imagesOnly,
  onUpload,
  onRemove,
  className,
}: Props) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = React.useState('');
  const [dragOver, setDragOver] = React.useState(false);
  const meta = DOCUMENT_META[type];
  const accept = imagesOnly ? 'image/jpeg,image/png,image/webp' : 'image/jpeg,image/png,image/webp,application/pdf';

  const pick = (file?: File | null) => {
    setLocalError('');
    if (!file) return;
    const okType = imagesOnly ? file.type.startsWith('image/') : file.type.startsWith('image/') || file.type === 'application/pdf';
    if (!okType) {
      setLocalError(imagesOnly ? 'Please upload a JPG / PNG / WEBP image' : 'Only JPG, PNG, WEBP or PDF files are allowed');
      return;
    }
    if (file.size > MAX_MB * 1024 * 1024) {
      setLocalError(`File is too large (max ${MAX_MB}MB)`);
      return;
    }
    onUpload(file);
  };

  const href = fileUrl(url);
  const pdf = isPdf(url);

  return (
    <div
      data-doc-type={type}
      className={cn(
        'rounded-xl border bg-white p-4 transition-colors',
        url ? 'border-[var(--success)]/25' : dragOver ? 'border-[var(--info)]/40 bg-[var(--info)]/5' : 'border-border',
        className,
      )}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (!disabled) pick(e.dataTransfer.files?.[0]);
      }}
    >
      <div className="flex items-start gap-4">
        {/* preview */}
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-secondary/50">
          {uploading ? (
            <Loader2 className="h-5 w-5 animate-spin text-[var(--info)]" />
          ) : url ? (
            pdf ? (
              <FileText className="h-7 w-7 text-[var(--destructive)]" />
            ) : (
              <img src={href} alt={meta.label} className="h-full w-full object-cover" />
            )
          ) : (
            <Upload className="h-5 w-5 text-muted-foreground" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-foreground">
              {meta.label}
              {required && <span className="ml-0.5 text-[var(--destructive)]">*</span>}
            </p>
            {url && !uploading && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--success)]/5 px-2 py-0.5 text-[11px] font-medium text-[var(--success)]">
                <CheckCircle2 className="h-3 w-3" /> Uploaded
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">{meta.hint}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            {imagesOnly ? 'JPG, PNG or WEBP' : 'JPG, PNG, WEBP or PDF'} · up to {MAX_MB}MB · drag & drop supported
          </p>
          {localError && <p className="mt-1 text-xs text-[var(--destructive)]">{localError}</p>}

          <div className="mt-3 flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={accept}
              className="hidden"
              onChange={(e) => {
                pick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <Button
              type="button"
              size="sm"
              variant={url ? 'outline' : 'default'}
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
            >
              {url ? <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> : <Upload className="mr-1.5 h-3.5 w-3.5" />}
              {url ? 'Replace' : 'Upload'}
            </Button>
            {url && (
              <>
                <Button type="button" size="sm" variant="ghost" asChild>
                  <a href={href} target="_blank" rel="noreferrer">
                    <ExternalLink className="mr-1.5 h-3.5 w-3.5" /> View
                  </a>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="text-[var(--destructive)] hover:bg-[var(--destructive)]/5 hover:text-[var(--destructive)]"
                  disabled={disabled || uploading}
                  onClick={onRemove}
                >
                  <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Remove
                </Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
