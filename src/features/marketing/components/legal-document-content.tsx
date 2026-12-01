export interface LegalDocumentSectionItem {
  body: string
  id: string
  title: string
}

export interface LegalDocumentContentProps {
  intro: string
  sections: LegalDocumentSectionItem[]
}

export function LegalDocumentContent({ intro, sections }: LegalDocumentContentProps) {
  return (
    <div className="flex flex-col gap-8">
      <p className="text-primary text-base text-pretty">{intro}</p>

      {sections.map(section => (
        <section key={section.id} aria-labelledby={section.id} className="flex flex-col gap-2">
          <h2
            className="font-heading text-h3 text-primary font-semibold text-balance"
            id={section.id}
          >
            {section.title}
          </h2>
          <p className="text-body text-pretty">{section.body}</p>
        </section>
      ))}
    </div>
  )
}
