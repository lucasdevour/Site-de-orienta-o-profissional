export default function ResumeLivePreview({ data, templateId = '1' }) {
  const accentColor =
    templateId === '4' ? '#1e3a8a'
    : templateId === '5' ? '#065f46'
    : templateId === '7' ? '#4f46e5'
    : templateId === '10' ? '#2563eb'
    : '#111827';

  const alignCenter = ['1', '3', '4', '7', '8'].includes(String(templateId));

  const contatos = [
    [data.cidade, data.estado].filter(Boolean).join(' - '),
    data.tel1,
    data.email,
    data.linkedin
  ].filter(Boolean).join('  •  ');

  const sectionTitle = (title) => (
    <div style={{
      fontSize: '0.74rem',
      fontWeight: 800,
      textTransform: 'uppercase',
      color: accentColor,
      borderBottom: `1.5px solid ${accentColor}`,
      paddingBottom: '2px',
      marginTop: '10px',
      marginBottom: '5px',
      letterSpacing: '0.04em'
    }}>
      {title}
    </div>
  );

  const renderBullets = (texto) => {
    if (!texto) return null;
    const linhas = texto.split('\n').map((l) => l.replace(/^[•\-*]\s*/, '').trim()).filter(Boolean);
    if (linhas.length === 0) return null;
    return (
      <ul style={{ margin: '2px 0 6px 14px', padding: 0, fontSize: '0.7rem', lineHeight: 1.38, color: '#334155' }}>
        {linhas.map((l, i) => <li key={i} style={{ marginBottom: '2px' }}>{l}</li>)}
      </ul>
    );
  };

  return (
    <div style={{
      background: '#ffffff',
      color: '#1e293b',
      borderRadius: '10px',
      padding: '22px 24px',
      boxShadow: '0 14px 36px rgba(0, 0, 0, 0.45)',
      fontFamily: 'Arial, sans-serif',
      minHeight: '540px',
      border: '1px solid #e2e8f0'
    }}>
      {/* Cabeçalho A4 */}
      <div style={{ textAlign: alignCenter ? 'center' : 'left', marginBottom: '8px' }}>
        <div style={{ fontSize: '1.15rem', fontWeight: 800, color: accentColor, textTransform: 'uppercase' }}>
          {data.nome || 'SEU NOME COMPLETO'}
        </div>
        <div style={{ fontSize: '0.69rem', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
          {contatos || 'Cidade - UF  •  (00) 00000-0000  •  seu@email.com'}
        </div>
      </div>

      {data.objetivo && (
        <>
          {sectionTitle('Objetivo Profissional')}
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0f172a' }}>{data.objetivo}</div>
        </>
      )}

      {data.resumo && (
        <>
          {sectionTitle('Resumo Profissional')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, color: '#334155', textAlign: 'justify' }}>
            {data.resumo}
          </div>
        </>
      )}

      {data.habilidades && (
        <>
          {sectionTitle('Habilidades e Competências')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, color: '#334155' }}>{data.habilidades}</div>
        </>
      )}

      {(data.empresa1 || data.cargo1 || data.empresa2 || data.cargo2 || data.empresa3 || data.cargo3) && (
        <>
          {sectionTitle('Experiência Profissional')}
          {[1, 2, 3].map((idx) => {
            const emp = data[`empresa${idx}`];
            const car = data[`cargo${idx}`];
            const per = data[`periodo${idx}`];
            const func = data[`funcoes${idx}`];
            if (!emp && !car && !func) return null;
            return (
              <div key={idx} style={{ marginBottom: '6px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700, color: '#0f172a' }}>
                  <span>{emp || 'Empresa'}</span>
                  <span style={{ fontWeight: 400, fontStyle: 'italic', color: '#64748b' }}>{per}</span>
                </div>
                {car && <div style={{ fontSize: '0.71rem', fontWeight: 600, color: '#334155' }}>{car}</div>}
                {renderBullets(func)}
              </div>
            );
          })}
        </>
      )}

      {data.formacao && (
        <>
          {sectionTitle('Formação Acadêmica')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', color: '#334155' }}>
            {data.formacao}
          </div>
        </>
      )}

      {data.cursos && (
        <>
          {sectionTitle('Cursos e Certificações')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', color: '#334155' }}>
            {data.cursos}
          </div>
        </>
      )}

      {data.idiomas && (
        <>
          {sectionTitle('Idiomas')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', color: '#334155' }}>
            {data.idiomas}
          </div>
        </>
      )}

      {data.adicionais && (
        <>
          {sectionTitle('Informações Adicionais')}
          <div style={{ fontSize: '0.71rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', color: '#334155' }}>
            {data.adicionais}
          </div>
        </>
      )}
    </div>
  );
}
