import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { downloadCsv } from '../utils/downloadCsv';

interface ExportButtonProps {
  /** API path, e.g. '/products/export' */
  path: string;
  /** Current filters — the export contains every row that matches, not just the visible page */
  params?: Record<string, any>;
  fallbackName: string;
  label?: string;
}

export function ExportButton({ path, params = {}, fallbackName, label = 'Export CSV' }: ExportButtonProps) {
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    try {
      await downloadCsv(path, params, fallbackName);
      toast.success('Export downloaded');
    } catch {
      toast.error('Export failed — please try again');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button variant="outline" onClick={run} disabled={busy}>
      {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Download className="h-4 w-4 mr-2" />}
      {busy ? 'Preparing…' : label}
    </Button>
  );
}
