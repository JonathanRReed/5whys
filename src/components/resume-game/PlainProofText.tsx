type Props = {
  label: string;
  text: string;
  testId?: string;
};

export default function PlainProofText({ label, text, testId }: Props) {
  return (
    <label className="block space-y-1">
      <span className="block font-sans text-sm text-muted-foreground">{label}</span>
      <Textarea
        readOnly
        rows={3}
        value={text}
        data-testid={testId}
        className="field-sizing-fixed resize-y text-base leading-relaxed"
      />
    </label>
  );
}

import { Textarea } from '../ui/textarea';
