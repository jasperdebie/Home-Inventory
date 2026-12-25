'use client';

import { useEffect, useState } from 'react';
import type { InvoiceFile } from '@/lib/invoices/shared';

interface ThumbProps {
  file: InvoiceFile;
  onOpen: () => void;
  onRemove?: () => void;
  disabled?: boolean;
}

/** Miniatuur van een factuurbestand: foto of PDF-tegel, optioneel met verwijderknop. */
export function FileThumb({ file, onOpen, onRemove, disabled }: ThumbProps) {
  return (
    <div className="relative h-24 w-24 shrink-0">
      <button
        type="button"
        onClick={onOpen}
        className="h-full w-full overflow-hidden rounded-lg border border-gray-200 bg-gray-50 hover:border-indigo-300"
        aria-label={file.kind === 'pdf' ? 'PDF openen' : 'Foto bekijken'}
      >
        {file.kind === 'pdf' ? (
          <span className="flex h-full flex-col items-center justify-center gap-1 text-indigo-700">
            <span className="text-3xl">📄</span>
            <span className="text-xs font-medium">PDF openen</span>
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={file.url} alt="Factuur" className="h-full w-full object-cover" loading="lazy" />
        )}
      </button>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          disabled={disabled}
          aria-label="Bestand verwijderen"
          className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white text-sm text-gray-600 shadow ring-1 ring-gray-200 hover:text-red-600 disabled:opacity-50"
        >
          ✕
        </button>
      )}
    </div>
  );
}

/** Opent een bestand: PDF in een nieuw tabblad, foto schermvullend. */
export function openFile(file: InvoiceFile, showImage: (url: string) => void) {
  if (file.kind === 'pdf') window.open(file.url, '_blank', 'noopener');
  else showImage(file.url);
}

interface ImageViewerProps {
  images: string[];
  current: string | null;
  onClose: () => void;
  onChange: (url: string) => void;
}

/** Schermvullende fotoweergave. Tikken op de foto zoomt in/uit; pijlen bladeren. */
export function ImageViewer({ images, current, onClose, onChange }: ImageViewerProps) {
  const [zoomed, setZoomed] = useState(false);
  const index = current ? images.indexOf(current) : -1;

  // Bij een andere foto of bij sluiten weer volledig tonen.
  const go = (url: string) => {
    setZoomed(false);
    onChange(url);
  };
  const close = () => {
    setZoomed(false);
    onClose();
  };

  useEffect(() => {
    if (!current) return;
    const onKey = (e: KeyboardEvent) => {
      const target =
        e.key === 'ArrowLeft' && index > 0 ? images[index - 1]
          : e.key === 'ArrowRight' && index < images.length - 1 ? images[index + 1]
            : null;
      if (e.key !== 'Escape' && !target) return;
      setZoomed(false);
      if (target) onChange(target);
      else onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, index, images, onClose, onChange]);

  if (!current) return null;

  const navButton = 'rounded-full bg-white/15 px-4 py-2 text-white hover:bg-white/25 disabled:opacity-30';

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/95" role="dialog" aria-modal="true">
      <div className="flex items-center justify-between gap-2 p-3 text-sm text-white">
        <span>
          {images.length > 1 ? `${index + 1} / ${images.length}` : ''}
          <span className="ml-2 text-white/60">Tik op de foto om in te zoomen</span>
        </span>
        <div className="flex gap-2">
          <a href={current} target="_blank" rel="noopener" className={navButton}>
            Openen
          </a>
          <button type="button" onClick={close} className={navButton} aria-label="Sluiten">
            ✕
          </button>
        </div>
      </div>
      <div className={`flex-1 ${zoomed ? 'overflow-auto' : 'flex items-center justify-center overflow-hidden'}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={current}
          alt="Factuur"
          onClick={() => setZoomed((z) => !z)}
          className={zoomed ? 'max-w-none w-[250%] cursor-zoom-out' : 'max-h-full max-w-full object-contain cursor-zoom-in'}
        />
      </div>
      {images.length > 1 && (
        <div className="flex justify-center gap-4 p-3">
          <button type="button" className={navButton} disabled={index <= 0} onClick={() => go(images[index - 1])}>
            ← Vorige
          </button>
          <button
            type="button"
            className={navButton}
            disabled={index >= images.length - 1}
            onClick={() => go(images[index + 1])}
          >
            Volgende →
          </button>
        </div>
      )}
    </div>
  );
}
