import { TERMS } from '../lib/peer';

export default function TermSwitch({
  value,
  onChange,
  options,
  label = 'Evaluation period',
}) {
  const list = options ?? TERMS;
  return (
    <div className="segmented" role="group" aria-label={label}>
      {list.map((t) => (
        <button key={t} type="button" aria-pressed={t === value} onClick={() => onChange(t)}>
          {t}
        </button>
      ))}
    </div>
  );
}
