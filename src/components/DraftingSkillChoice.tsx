import type { AuthoringSkillRecord } from './StrategyDraftPanel';

type Props = {
  id: string;
  skills: AuthoringSkillRecord[];
  value: string;
  onChange?: (value: string) => void;
  loading: boolean;
  busy: boolean;
  error?: string|null;
};

export function DraftingSkillChoice({id,skills,value,onChange,loading,busy,error}: Props) {
  const published = skills.filter(skill => skill.status === 'published' && skill.workflow === 'playbook-authoring');
  const selected = published.find(skill => skill.id === value);
  const unavailable = !!value && (!selected || !!error);
  if (!published.length && !value && !loading) return null;
  return <div className="skill-choice">
    <label className="sd-field" htmlFor={id}>
      Drafting skill
      <select id={id} value={value} disabled={busy || loading} onChange={event=>onChange?.(event.target.value)}>
        <option value="">{loading ? 'Loading skills…' : 'Built-in instructions'}</option>
        {unavailable && <option value={value} disabled>Selected skill unavailable</option>}
        {!error && published.map(skill=><option key={skill.id} value={skill.id}>{skill.name} · v{skill.revision}</option>)}
      </select>
    </label>
    {unavailable && !loading && <p role="alert">Choose a published skill or select built-in instructions to continue.</p>}
    {selected && !unavailable && <details key={selected.id}>
      <summary>View instructions</summary>
      <p className="skill-copy">{selected.instructions}</p>
    </details>}
  </div>;
}
