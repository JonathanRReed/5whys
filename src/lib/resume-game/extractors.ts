import { abortable } from '../abortable';
import { MAX_RESUME_TEXT, RESUME_IMPORT_MS, ResumeLimitError } from '../resume-doc/limits';

export async function extractTextFromFile(
  file: File,
  signal = AbortSignal.timeout(RESUME_IMPORT_MS)
): Promise<string> {
  signal.throwIfAborted();
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('File too large. Maximum size is 5MB.');
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'txt' || ext === 'md' || ext === 'markdown' || ext === 'text') {
    const text = await abortable(file.text(), signal);
    if (text.length > MAX_RESUME_TEXT) {
      throw new ResumeLimitError(
        'This file contains too much text. Upload only your resume or paste the text.'
      );
    }
    return text;
  }

  if (ext === 'docx') {
    return extractDocx(file, signal);
  }

  if (ext === 'pdf') {
    return extractPdf(file, signal);
  }

  throw new Error('Unsupported file type. Use PDF, DOCX, TXT, or Markdown.');
}

/** What happened and what to do next, in the shape of the PDF messages. */
const DAMAGED_DOCX =
  'Could not open this Word file. It may be damaged, or it may not be a .docx. Save it again from Word or Google Docs, or paste the resume text.';

async function extractDocx(file: File, signal: AbortSignal): Promise<string> {
  try {
    // The same ZIP, expansion, and text limits as the structured reader: a
    // file that reader refused for its size is refused here too.
    const { readDocxDocumentXml } = await abortable(import('../resume-doc/docx'), signal);
    const xml = await readDocxDocumentXml(
      new Uint8Array(await abortable(file.arrayBuffer(), signal)),
      signal
    );
    if (!xml) throw new Error(DAMAGED_DOCX);

    // Strip XML tags and normalize whitespace
    const text = xml
      .replace(/<w:p>/g, '\n')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/\s+/g, ' ')
      .replace(/\n /g, '\n')
      .replace(/ \n/g, '\n')
      .trim();

    if (text.length > MAX_RESUME_TEXT) {
      throw new ResumeLimitError('This DOCX contains too much text.');
    }

    if (text.length < 20) {
      throw new Error(
        'DOCX extracted very little text. Try: (1) Re-save in Word, (2) Use .txt format, or (3) Copy-paste text directly.'
      );
    }

    return text;
  } catch (err) {
    signal.throwIfAborted();
    if (
      err instanceof ResumeLimitError ||
      (err instanceof Error &&
        (err.message === DAMAGED_DOCX || err.message.startsWith('DOCX extracted')))
    ) {
      throw err;
    }
    // A broken ZIP directory or unreadable XML means nothing to a student.
    throw new Error(DAMAGED_DOCX, { cause: err });
  }
}

async function extractPdf(file: File, signal: AbortSignal): Promise<string> {
  const { readPdfText } = await abortable(import('./pdf-extractor'), signal);
  return readPdfText(file, signal);
}
