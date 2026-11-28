'use client';

import React, { useState } from 'react';
import { validateKbUploadFile } from '@/lib/admin-api';

export function FileUploader({
  onFilesSelected,
  disabled = false,
  accept = '.pdf,.docx,.txt,.md,.json',
  maxLabel = 'PDF, DOCX, TXT, MD, JSON up to 15 MB per file',
}: {
  onFilesSelected: (files: File[]) => void;
  disabled?: boolean;
  accept?: string;
  maxLabel?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const valid: File[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const err = validateKbUploadFile(f);
      if (err) {
        setError(err);
        return;
      }
      valid.push(f);
    }
    setError(null);
    onFilesSelected(valid);
  };

  return (
    <div className="space-y-2">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!disabled) processFiles(e.dataTransfer.files);
        }}
        className={`flex flex-col items-center justify-center p-6 rounded-xl border-2 border-dashed text-center transition-colors cursor-pointer ${
          dragging
            ? 'border-brass bg-brass/10'
            : 'border-border bg-paper hover:border-brass/70'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
      >
        <span className="text-sm font-sans font-semibold text-ink">
          Drop files here or click to browse
        </span>
        <span className="text-xs font-sans text-ink-muted mt-1">{maxLabel}</span>
        <input
          type="file"
          multiple
          accept={accept}
          disabled={disabled}
          onChange={(e) => {
            processFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </label>
      {error && (
        <p role="alert" className="text-xs font-sans text-vermillion">
          {error}
        </p>
      )}
    </div>
  );
}
