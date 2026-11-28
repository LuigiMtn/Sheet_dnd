import { SKILLS, signedSkillBonus, skillBonus, type CharacterAttributes, type SkillId, type SkillState, type SkillsState } from '../lib/skills'

type Props = {
  attributes: CharacterAttributes
  proficiencyBonus: number
  skills: SkillsState
  onChange: (id: SkillId, state: SkillState) => void
}

const ABILITY_GROUPS = [
  { key: 'strength', label: 'Força', short: 'FOR' },
  { key: 'dexterity', label: 'Destreza', short: 'DES' },
  { key: 'constitution', label: 'Constituição', short: 'CON' },
  { key: 'intelligence', label: 'Inteligência', short: 'INT' },
  { key: 'wisdom', label: 'Sabedoria', short: 'SAB' },
  { key: 'charisma', label: 'Carisma', short: 'CAR' },
] as const

export default function SkillsSection({ attributes, proficiencyBonus, skills, onChange }: Props) {
  return <fieldset className="sheet-section skills-section">
    <legend>Perícias</legend>
    <div className="skill-ability-groups">
      {ABILITY_GROUPS.map(group => {
        const groupedSkills = SKILLS.filter(skill => skill.attribute === group.key)
        return <section className="skill-ability-group" key={group.key} aria-labelledby={`skills-${group.key}`}>
          <h3 id={`skills-${group.key}`}><span>{group.label}</span><span className="skill-group-ability">{group.short}</span></h3>
          {groupedSkills.length === 0
            ? <p className="skill-group-empty">Nenhuma perícia associada a este atributo.</p>
            : <div className="skills-column">{groupedSkills.map(skill => {
        const state = skills[skill.id]
        const bonus = skillBonus(skill, state, attributes, proficiencyBonus)
        return <article className="skill-card" key={skill.id}>
          <div className="skill-card-heading">
            <div className="skill-card-name">
              <strong>{skill.name}</strong>
              <span>{skill.englishName}</span>
            </div>
            <strong className="skill-total" aria-live="polite">{signedSkillBonus(bonus)}</strong>
          </div>
          <div className="skill-proficiency-controls">
            <label className="skill-proficiency-check"><input
              type="checkbox"
              checked={state.proficiency !== 'none'}
              aria-label={`Proficiência em ${skill.name}`}
              onChange={event => onChange(skill.id, {
                ...state,
                proficiency: event.target.checked ? 'proficient' : 'none',
              })}
            />Proficiência</label>
            <label className={`skill-proficiency-check skill-expertise-check${state.proficiency === 'none' ? ' is-disabled' : ''}`}><input
              type="checkbox"
              checked={state.proficiency === 'expertise'}
              disabled={state.proficiency === 'none'}
              aria-label={`Expertise em ${skill.name}`}
              onChange={event => onChange(skill.id, {
                ...state,
                proficiency: event.target.checked ? 'expertise' : 'proficient',
              })}
            />Expertise</label>
          </div>
          <details className="skill-adjustment-details">
            <summary>Ajuste adicional <span>{signedSkillBonus(state.otherBonus)}</span></summary>
            <label>Ajuste numérico de {skill.name}
              <input aria-label={`Ajuste adicional de ${skill.name}`} type="number" step="any" value={state.otherBonus} onChange={event => onChange(skill.id, { ...state, otherBonus: event.target.value === '' ? 0 : Number(event.target.value) })} />
            </label>
          </details>
        </article>
      })}</div>}
        </section>
      })}
    </div>
  </fieldset>
}
