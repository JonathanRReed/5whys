import type * as React from 'react';
import { MAX_RESUME_PDF_PAGES, MAX_RESUME_TEXT } from '../../lib/resume-doc/limits';
import { MAX_RESUME_FILE_MB } from '../../lib/resume-game';
import { cn } from '../../lib/utils';
import ConfirmButton from '../shared/ConfirmButton';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';

type Props = {
  resumeText: string;
  scanComplete: boolean;
  importingFile: string | null;
  onCancelImport: () => void;
  status: string | null;
  fileError?: string | null;
  storageNotice: string | null;
  needsRescan: boolean;
  /** "Analyze resume" is the filled button on this screen. */
  analyzeIsNext: boolean;
  onTextChange: (value: string) => void;
  onFileUpload: (file: File) => Promise<void>;
  onScan: () => void;
  onLoadSample: (id?: string) => void;
  onClear: () => void;
  placeholder: string;
  onStartBlank?: () => void;
  /** Hidden while the start-from-nothing form takes its place. */
  hidden?: boolean;
  /** When there is more than one sample, the choice between them. */
  samples?: readonly { id: string; label: string }[];
  /** The box holds the visitor's own resume, so a sample asks before replacing it. */
  replacesOwn?: boolean;
  /** Put back the resume a sample replaced. Offered while the sample is untouched. */
  undoSample?: () => void;
  /** A structured copy of an upload is still held, even if the box is empty. */
  hasSavedCopy?: boolean;
};

const LINK =
  'min-h-11 px-0 text-sm text-foreground underline decoration-border underline-offset-4 hover:decoration-foam focus-visible:ring-2 focus-visible:ring-ring';

/** One sample, as a quiet link. Over the visitor's own resume it arms first and names the loss. */
function SampleButton({
  label,
  replacesOwn,
  onLoad,
  guide,
}: {
  label: string;
  replacesOwn: boolean;
  onLoad: () => void;
  guide?: string;
}) {
  if (replacesOwn) {
    return (
      <span data-guide={guide}>
        <ConfirmButton
          tone="neutral"
          confirmLabel={`Replace your resume with the ${label.toLowerCase()} sample?`}
          onConfirm={onLoad}
          // A link at rest, like the others; the armed state keeps its full button.
          className="min-h-11 not-data-armed:border-transparent not-data-armed:bg-transparent not-data-armed:px-0 not-data-armed:underline not-data-armed:decoration-border not-data-armed:underline-offset-4"
        >
          {label}
        </ConfirmButton>
      </span>
    );
  }
  return (
    <Button type="button" variant="link" className={LINK} data-guide={guide} onClick={onLoad}>
      {label}
    </Button>
  );
}

export default function ResumeInput({
  resumeText,
  scanComplete,
  importingFile,
  onCancelImport,
  status,
  fileError,
  storageNotice,
  needsRescan,
  analyzeIsNext,
  onTextChange,
  onFileUpload,
  onScan,
  onLoadSample,
  onClear,
  placeholder,
  onStartBlank,
  samples,
  hidden,
  replacesOwn = false,
  undoSample,
  hasSavedCopy = false,
}: Props) {
  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = '';
    if (file) await onFileUpload(file);
  };

  const hasText = Boolean(resumeText.trim());
  const canClear = resumeText.length > 0 || scanComplete || Boolean(importingFile) || hasSavedCopy;

  return (
    <section hidden={hidden} aria-labelledby="resume-input-title" className="space-y-4">
      <div className="space-y-1">
        <h2 id="resume-input-title" className="text-2xl font-semibold">
          Upload or paste resume
        </h2>
        <p className="text-sm text-muted-foreground">
          Paste the text below, or upload the file. It is read on this device.
        </p>
      </div>
      <Textarea
        id="resume-paste-text"
        aria-label="Paste resume text"
        value={resumeText}
        onChange={(event) => onTextChange(event.target.value)}
        placeholder={placeholder}
        className="min-h-[220px] rounded-md border-border bg-card px-4 py-3 text-foreground placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-foam dark:bg-card"
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="lg"
          variant={analyzeIsNext ? 'default' : 'outline'}
          data-guide="resume-analyze"
          onClick={onScan}
          // Narrow enough on a phone that Clear stays on this row.
          className="min-h-11 max-sm:px-4"
          disabled={!hasText || Boolean(importingFile)}
          aria-describedby="resume-analyze-state"
        >
          Analyze resume
        </Button>
        <span className="inline-flex">
          <input
            id="resume-upload"
            type="file"
            accept=".txt,.md,.markdown,.text,.docx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,text/plain,text/markdown"
            onChange={handleFileChange}
            aria-label="Upload resume file (PDF, DOCX, TXT, or Markdown)"
            aria-describedby="resume-upload-limits"
            className="peer sr-only"
          />
          <label
            htmlFor="resume-upload"
            data-press=""
            className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground transition-colors duration-150 hover:bg-overlay/40 peer-focus-visible:ring-2 peer-focus-visible:ring-ring sm:px-5"
          >
            Upload a file
          </label>
        </span>
        {canClear && (
          <ConfirmButton
            tone="neutral"
            confirmLabel="Clear resume and scores?"
            onConfirm={onClear}
            className="min-h-11 border-border bg-transparent not-data-armed:hover:bg-overlay/40"
          >
            Clear
          </ConfirmButton>
        )}
      </div>
      {importingFile && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 wrap-anywhere text-sm text-foreground" role="status">
            Reading {importingFile}
          </p>
          <Button type="button" size="sm" variant="outline" onClick={onCancelImport}>
            Cancel import
          </Button>
        </div>
      )}
      {fileError && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-love" role="alert">
            {fileError}
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => document.getElementById('resume-paste-text')?.focus()}
          >
            Paste resume text
          </Button>
        </div>
      )}
      {/* Why the button waits, or that the scores are behind. Otherwise only heard. */}
      <p
        id="resume-analyze-state"
        className={cn(
          'text-sm',
          needsRescan && scanComplete
            ? 'text-gold'
            : hasText || importingFile || fileError
              ? 'sr-only'
              : 'text-muted-foreground'
        )}
      >
        {needsRescan && scanComplete
          ? 'Resume changed. Press "Analyze resume" to update scores.'
          : scanComplete
            ? 'Analysis complete'
            : hasText
              ? 'Ready to analyze'
              : onStartBlank
                ? 'Paste a resume, upload one, build one, or try a sample to analyze it.'
                : 'Paste a resume, upload one, or try the sample to analyze it.'}
      </p>
      <p id="resume-upload-limits" className="max-w-[68ch] text-xs text-muted-foreground">
        PDF, Word, or text file up to {MAX_RESUME_FILE_MB} MB, with up to {MAX_RESUME_PDF_PAGES} PDF
        pages and {MAX_RESUME_TEXT.toLocaleString('en-US')} characters of text. For a scanned PDF,
        paste the text.
      </p>
      {undoSample && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-muted-foreground">The sample took the place of your resume.</p>
          <Button type="button" variant="outline" className="min-h-11" onClick={undoSample}>
            Put my resume back
          </Button>
        </div>
      )}
      {/* Always in the page, so a reader hears each new message arrive. */}
      <p className={status ? 'text-sm text-foam' : 'sr-only'} role="status">
        {status}
      </p>
      {storageNotice && !status ? <p className="text-sm text-gold">{storageNotice}</p> : null}

      <div className="flex flex-col gap-1 border-t border-border pt-3 text-sm text-muted-foreground">
        {onStartBlank && (
          <div className="flex flex-wrap items-center gap-x-3">
            <Button
              type="button"
              variant="link"
              className={LINK}
              data-guide="resume-blank"
              onClick={onStartBlank}
            >
              I do not have a resume yet
            </Button>
            <span>Build one from a few short questions.</span>
          </div>
        )}
        {samples && samples.length > 1 ? (
          <fieldset className="flex flex-wrap items-center gap-x-3">
            <legend className="sr-only">Try a sample</legend>
            <span aria-hidden="true">Try a sample:</span>
            {samples.map((sample, index) => (
              <SampleButton
                key={sample.id}
                label={sample.label}
                replacesOwn={replacesOwn}
                guide={index === samples.length - 1 ? 'resume-sample' : undefined}
                onLoad={() => onLoadSample(sample.id)}
              />
            ))}
          </fieldset>
        ) : (
          <div>
            <SampleButton
              label="Try sample"
              replacesOwn={replacesOwn}
              guide="resume-sample"
              onLoad={() => onLoadSample()}
            />
          </div>
        )}
      </div>
    </section>
  );
}
