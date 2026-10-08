import { Fragment, type ReactNode } from 'react';

// Turns **bold** into <strong>.
function renderBold(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
    const boldMatch = part.match(/^\*\*(.*?)\*\*$/);
    if (boldMatch) return <strong key={`${keyPrefix}-${index}`}>{boldMatch[1]}</strong>;
    return <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>;
  });
}

// Shows an AI reply nicely: keeps line breaks, turns "- " / "* " / "1. "
// lines into bullet points, supports **bold**, and drops markdown leftovers
// (headings, table borders, <br>) that would otherwise appear as raw symbols.
export function renderFormattedText(text: string): ReactNode {
  const lines = text
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => !/^\s*\|?\s*:?-{3,}/.test(line)); // table divider rows

  return lines.map((rawLine, index) => {
    let line = rawLine.replace(/^#{1,6}\s+/, ''); // headings → plain text
    if (/^\s*\|/.test(line)) {
      // a table row: show its cells separated by " · "
      line = line.split('|').map((cell) => cell.trim()).filter(Boolean).join(' · ');
    }

    const bullet = line.match(/^\s*(?:[-*•]|\d+[.)])\s+(.*)$/);
    const isLast = index === lines.length - 1;

    if (bullet) {
      return (
        <span key={index} className="flex gap-1.5">
          <span aria-hidden="true">•</span>
          <span>{renderBold(bullet[1], String(index))}</span>
        </span>
      );
    }
    return (
      <Fragment key={index}>
        {renderBold(line, String(index))}
        {!isLast && <br />}
      </Fragment>
    );
  });
}
