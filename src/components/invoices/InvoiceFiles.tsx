'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { MAX_FILES, type InvoiceFile } from '@/lib/invoices/shared';
import { invoicesApi } from '@/lib/invoices/client';
import { FileThumb, ImageViewer, openFile } from './FileViewer';

interface Props {
  files: InvoiceFile[];
  /** Wordt één keer opgeroepen met alle gelukte uploads van een selectie. Geeft een foutmelding of null terug. */
  onAdd: (files: InvoiceFile[]) => Promise<string | null> | string | null;
  onRemove: (file: InvoiceFile) => void;
  onUploadingChange?: (uploading: boolean) => void;
  onError: (message: string) => void;
  disabled?: boolean;
}

/** Foto's en PDF's van een factuur: toevoegen (camera of bestand), bekijken en verwijderen. */
export function InvoiceFiles({ files, onAdd, onRemove, onUploadingChange, onError, disabled }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  const images = files.filter((f) => f.kind === 'image').map((f) => f.url);
  const busy = progress !== null;

  const handleFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (selected.length === 0) return;

    const room = MAX_FILES - files.length;
    if (selected.length > room) {
      onError(`Maximaal ${MAX_FILES} bestanden per factuur`);
      if (room <= 0) return;
    }
    const batch = selected.slice(0, Math.max(room, 0));

    setProgress({ done: 0, total: batch.length });
    onUploadingChange?.(true);
    const uploaded: InvoiceFile[] = [];
    for (let i = 0; i < batch.length; i++) {
      const result = await invoicesApi.upload(batch[i]);
      if ('error' in result) onError(result.error);
      else uploaded.push(result.file);
      setProgress({ done: i + 1, total: batch.length });
    }
    if (uploaded.length > 0) {
      const error = await onAdd(uploaded);
      if (error) onError(error);
    }
    setProgress(null);
    onUploadingChange?.(false);
  };

  return (
    <div className="space-y-3">
      {files.length > 0 && (
        <div className="flex flex-wrap gap-3 pt-2">
          {files.map((f) => (
            <FileThumb
              key={f.url}
              file={f}
              disabled={disabled || busy}
              onOpen={() => openFile(f, setViewing)}
              onRemove={() => onRemove(f)}
            />
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={disabled || busy} onClick={() => cameraRef.current?.click()}>
          📷 Foto nemen
        </Button>
        <Button type="button" variant="secondary" size="sm" disabled={disabled || busy} onClick={() => pickerRef.current?.click()}>
          📎 Bestand kiezen
        </Button>
        {progress && (
          <span className="text-sm text-indigo-700">
            Uploaden… {progress.done}/{progress.total}
          </span>
        )}
      </div>

      <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={handleFiles} />
      <input ref={pickerRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={handleFiles} />

      <ImageViewer images={images} current={viewing} onClose={() => setViewing(null)} onChange={setViewing} />
    </div>
  );
}
