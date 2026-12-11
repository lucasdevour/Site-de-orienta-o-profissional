import { authFetch } from './apiClient';

/**
 * Análise ATS e recomendações via proxy autenticado no backend (sem expor API Keys no navegador).
 */
export async function otimizarCurriculo(dadosCurriculo, descricaoVaga) {
  const response = await authFetch('/ia/otimizar-curriculo', {
    method: 'POST',
    body: JSON.stringify({ dadosCurriculo, descricaoVaga }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao analisar currículo com IA.');
  }

  const data = await response.json();
  return data.resultado;
}

/**
 * Motor Injobman + HireMe Brasil + Verificador Anti-Alucinação (via proxy seguro no backend).
 */
export async function gerarCurriculoSobMedidaIA(formData, vagaObj) {
  const response = await authFetch('/ia/gerar-sob-medida', {
    method: 'POST',
    body: JSON.stringify({
      curriculo: formData,
      vaga: vagaObj,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.detail || 'Erro ao gerar currículo sob medida.');
  }

  return await response.json();
}
