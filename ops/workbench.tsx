import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import './workbench.css';

type Style = 'agenda' | 'ledger' | 'journal' | 'board' | 'queue' | 'studio';
type Heading = { node: HTMLElement; text: string };
const marks: Record<Style, string> = {
  agenda: 'M5 5h22v22H5zM5 12h22M10 3v5M22 3v5M11 19l3 3 6-6',
  ledger: 'M5 26h22M9 20v-5M16 20V6M23 20v-9',
  journal: 'M16 8Q10 4 4 6v19q6-2 12 2 6-4 12-2V6q-6-2-12 2v19',
  board: 'M5 5h22v22H5zM11 11v10M16 11v4M21 11v7',
  queue: 'M6 8h20M6 16h12M6 24h8M21 22l2 2 5-7',
  studio: 'M4 15 16 4l12 11-12 12zM10 15l6-5 6 5-6 5z',
};

export function Workbench({ name, tone, layout, children }: {
  name: string; tone: string; layout: Style; children: ReactNode;
}) {
  const body = useRef<HTMLDivElement>(null);
  const [sections, setSections] = useState<Heading[]>([]);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const root = body.current!;
    const index = () => {
      const headings = [...root.querySelectorAll<HTMLElement>('h2')]
        .filter(node => !node.closest('article,li,dialog'))
        .map(node => ({ node, text: node.textContent || '' }));
      setSections(headings);
    };
    index();
    const observer = new MutationObserver(index);
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, []);
  return <div className="workbench" data-layout={layout} data-compact={compact}
    style={{ '--ink': tone } as CSSProperties}>
    <div className="workbench-bar">
      <strong><svg width="33" height="33" viewBox="0 0 32 32" fill="none" stroke="currentColor"
        strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={marks[layout]} /></svg>{name}</strong>
      {sections.length > 1 && <select aria-label="Jump to section" value="" onChange={event => {
        const heading = sections[Number(event.target.value)].node;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
        heading.scrollIntoView({ block: 'start' });
      }}>
        <option disabled value="">Jump to section</option>
        {sections.map(({ text }, index) => <option value={index} key={index}>{text}</option>)}
      </select>}
      <button type="button" aria-pressed={compact} onClick={() => setCompact(!compact)}>Compact</button>
    </div>
    <div ref={body}>{children}</div>
  </div>;
}
