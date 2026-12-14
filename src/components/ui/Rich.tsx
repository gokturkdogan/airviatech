/**
 * Copy with the live site's bold runs kept: `**text**` renders as <strong>.
 * Everything else is plain text, so the strings stay CMS-friendly.
 */
export function Rich({ text, strongClassName = "font-semibold text-white" }: { text: string; strongClassName?: string }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <strong key={i} className={strongClassName}>
            {part}
          </strong>
        ) : (
          part
        ),
      )}
    </>
  );
}

/** The same copy without the bold markers (metadata, aria labels). */
export const plain = (text: string) => text.replace(/\*\*(.+?)\*\*/g, "$1");
