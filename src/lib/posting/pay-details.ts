const DOLLAR_FIGURE = /\$\s?\d[\d,]*(?:\.\d+)?(?:\s*(k|m|mm|b|bn|million|billion|thousand)\b)?/gi;

/** Words that make a figure what the applicant is paid. */
const PAY_WORDS =
  /\b(?:salary|salaries|wages?|compensation|stipends?|hourly|per\s+hour|an\s+hour|(?:base|starting|hourly)\s+pay|pay\s+(?:rate|range|band|scale)|bonus(?:es)?|commission|tips|overtime|per\s+diem|allowance|reimburse(?:d|ment)?|relocation|you\s+(?:will\s+)?(?:earn|make|receive)|paid\s+(?:at|weekly|biweekly|monthly|hourly))\b/i;

/** A rate written after a figure: "$45,000 a year", "$19/hr", "$600 weekly". */
const RATE_AFTER =
  /^\s*(?:(?:-|–|to)\s*\$?\s?\d[\d,]*(?:\.\d+)?\s*k?\s*)?(?:(?:\/\s*|per\s+|an?\s+|each\s+)(?:hour|hr|year|yr|annum|week|wk|month|mo)\b|(?:hourly|annually|yearly|weekly|biweekly|monthly)\b)/i;

/** Money the job handles rather than money the applicant earns. */
const BUSINESS_MONEY =
  /\b(?:budgets?|p\s*&\s*l|revenue|sales|invoices?|spend(?:ing)?|portfolio|purchas(?:e|es|ing)|contracts?|funding|grants?|costs?|savings|inventory|assets|accounts?|deals?|transactions?|payments?|expenses?|donations?|fundrais\w*|vendors?|suppliers?|bills?)\b/i;

/**
 * A dollar figure that is pay: it sits next to a pay word ("Salary range:
 * $44,000 to $48,000 per year", "$18 an hour"), or has a rate after it and
 * no sign that the money is the business's. "Own the budget and P&L, about
 * $30M a year" and "Process invoices up to $5,000" are duties, not pay.
 */
export function mentionsPay(text: string): boolean {
  const figures = [...text.matchAll(DOLLAR_FIGURE)];
  if (figures.length === 0) return false;
  if (PAY_WORDS.test(text)) return true;
  if (BUSINESS_MONEY.test(text)) return false;
  return figures.some((figure) => {
    // Nobody this site is for is paid in millions.
    if (/^(?:m|mm|b|bn|million|billion)$/i.test(figure[1] ?? '')) return false;
    return RATE_AFTER.test(text.slice((figure.index ?? 0) + figure[0].length));
  });
}
