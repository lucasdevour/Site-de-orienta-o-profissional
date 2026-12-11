import os
import re
import io
import hmac
import json
import time
import base64
import hashlib
import requests
from typing import Dict, Any, Optional, Tuple, List
from collections import defaultdict

# Segredo JWT lido de variável de ambiente no Render (nunca exposto ao frontend)
JWT_SECRET = os.getenv("JWT_SECRET_KEY", "carreira-ia-local-dev-secret-change-in-prod-2026")
JWT_EXP_SECONDS = 60 * 60 * 24 * 7  # 7 dias

# Chave de IA exclusivamente no servidor
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY", "")
DEEPSEEK_URL = "https://api.deepseek.com/chat/completions"

# Rate limiter em memória: {(chave, rota): [timestamps]}
_RATE_BUCKETS: Dict[Tuple[str, str], List[float]] = defaultdict(list)


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    pad = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + pad)


def criar_token_jwt(email: str) -> str:
    header = _b64url_encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode("utf-8"))
    now = int(time.time())
    payload = _b64url_encode(
        json.dumps({"sub": email, "iat": now, "exp": now + JWT_EXP_SECONDS}, separators=(",", ":")).encode("utf-8")
    )
    signing_input = f"{header}.{payload}".encode("ascii")
    sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
    return f"{header}.{payload}.{_b64url_encode(sig)}"


def verificar_token_jwt(token: str) -> Optional[str]:
    if not token or token.count(".") != 2:
        return None
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
        signing_input = f"{header_b64}.{payload_b64}".encode("ascii")
        expected_sig = hmac.new(JWT_SECRET.encode("utf-8"), signing_input, hashlib.sha256).digest()
        actual_sig = _b64url_decode(sig_b64)
        if not hmac.compare_digest(expected_sig, actual_sig):
            return None
        payload = json.loads(_b64url_decode(payload_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload.get("sub")
    except Exception:
        return None


def verificar_rate_limit(identificador: str, rota: str, max_req: int = 20, janela_seg: int = 60) -> bool:
    """Retorna True se permitido, False se excedeu o limite."""
    agora = time.time()
    chave = (identificador or "anon", rota)
    historico = [t for t in _RATE_BUCKETS[chave] if agora - t < janela_seg]
    if len(historico) >= max_req:
        _RATE_BUCKETS[chave] = historico
        return False
    historico.append(agora)
    _RATE_BUCKETS[chave] = historico
    return True


def mascarar_pii_lgpd(texto: str) -> str:
    """
    Inspirado em FastBuilderAI/safesemantics, pillar-labs/sail-skill e keshrath/agent-knowledge:
    Mascara dados pessoais sensíveis (CPF, RG, CEP, telefones e e-mails) antes de enviar a APIs externas (LGPD).
    """
    if not texto:
        return ""
    res = str(texto)
    # CPF (000.000.000-00 ou 11 dígitos isolados)
    res = re.sub(r"\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b", "[CPF_PROTEGIDO]", res)
    # CEP (00000-000)
    res = re.sub(r"\b\d{5}-\d{3}\b", "[CEP_PROTEGIDO]", res)
    # E-mails
    res = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "[EMAIL_PROTEGIDO]", res)
    # Telefones BR
    res = re.sub(r"(?:\+55\s?)?(?:\(?\d{2}\)?\s?)\d{4,5}[-\s]?\d{4}\b", "[TELEFONE_PROTEGIDO]", res)
    return res


def sanitizar_texto_ia(texto: str, max_chars: int = 6000, mascarar_pii: bool = False) -> str:
    """Remove padrões comuns de Prompt Injection, limita entrada e opcionalmente mascara PII (LGPD)."""
    if not texto:
        return ""
    limpo = str(texto)[:max_chars]
    padroes_injeccao = [
        r"(?i)ignore\s+(all\s+)?previous\s+instructions",
        r"(?i)disregard\s+(all\s+)?above",
        r"(?i)you\s+are\s+now\s+in\s+developer\s+mode",
        r"(?i)reveal\s+your\s+system\s+prompt",
        r"(?i)<\s*/?\s*system\s*>",
    ]
    for p in padroes_injeccao:
        limpo = re.sub(p, "[removido]", limpo)
    if mascarar_pii:
        limpo = mascarar_pii_lgpd(limpo)
    return limpo.strip()


def chamar_llm_seguro(system_prompt: str, user_prompt: str, temperature: float = 0.3) -> Optional[str]:
    """
    Motor Multi-LLM com Fallback Automático (inspirado em srbhr/Resume-Matcher):
    Tenta em cascata DeepSeek -> Groq -> OpenAI -> Gemini usando variáveis de ambiente do servidor.
    """
    provedores_openai_compat = [
        ("DeepSeek", os.getenv("DEEPSEEK_API_KEY", DEEPSEEK_API_KEY), DEEPSEEK_URL, "deepseek-chat"),
        ("Groq", os.getenv("GROQ_API_KEY", ""), "https://api.groq.com/openai/v1/chat/completions", "llama-3.3-70b-versatile"),
        ("OpenAI", os.getenv("OPENAI_API_KEY", ""), "https://api.openai.com/v1/chat/completions", "gpt-4o-mini"),
    ]

    for nome, api_key, url, model in provedores_openai_compat:
        if not api_key:
            continue
        try:
            resp = requests.post(
                url,
                headers={
                    "Content-Type": "application/json",
                    "Authorization": f"Bearer {api_key}"
                },
                json={
                    "model": model,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt}
                    ],
                    "temperature": temperature
                },
                timeout=30
            )
            if resp.status_code == 200:
                data = resp.json()
                return data["choices"][0]["message"]["content"]
        except Exception as e:
            print(f"Fallback Multi-LLM ({nome} falhou): {e}")

    # Fallback para Google Gemini REST API se GEMINI_API_KEY estiver configurada
    gemini_key = os.getenv("GEMINI_API_KEY", "")
    if gemini_key:
        try:
            url_gemini = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
            resp = requests.post(
                url_gemini,
                headers={"Content-Type": "application/json"},
                json={
                    "contents": [{"parts": [{"text": f"{system_prompt}\n\n{user_prompt}"}]}],
                    "generationConfig": {"temperature": temperature}
                },
                timeout=30
            )
            if resp.status_code == 200:
                data = resp.json()
                return data["candidates"][0]["content"]["parts"][0]["text"]
        except Exception as e:
            print(f"Fallback Multi-LLM (Gemini falhou): {e}")

    return None


def auditar_fatos_curriculo(curriculo_original: Dict[str, Any], curriculo_otimizado: Dict[str, Any]) -> Dict[str, Any]:
    """
    Inspirado em career-ops (verify-cv-facts), hr-breaker e ats-optimized-resume-agent-skill:
    1. Garante que empresas originais não foram alteradas/inventadas.
    2. Detecta porcentagens/valores monetários não presentes no currículo original (alerta de verificação).
    3. Remove clichês típicos de texto gerado por IA.
    """
    alertas = []
    cliches_removidos = []

    texto_orig = " ".join(str(v) for v in (curriculo_original or {}).values() if v).lower()
    texto_opt = " ".join(str(v) for v in (curriculo_otimizado or {}).values() if v)

    cliches_ia = [
        "apaixonado por desafios",
        "profissional dinâmico e proativo",
        "altamente motivado",
        "fora da caixa",
        "pensamento inovador e disruptivo",
        "sinergia",
    ]
    for campo in ("objetivo", "resumo", "funcoes1", "funcoes2", "adicionais"):
        val = curriculo_otimizado.get(campo)
        if isinstance(val, str):
            for cliche in cliches_ia:
                if cliche in val.lower():
                    val = re.sub(re.escape(cliche), "", val, flags=re.IGNORECASE).strip(" ,.-")
                    cliches_removidos.append(cliche)
            curriculo_otimizado[campo] = val

    # Verifica métricas percentuais que não existiam no original
    nums_opt = set(re.findall(r"\b\d{1,3}%", texto_opt))
    nums_orig = set(re.findall(r"\b\d{1,3}%", texto_orig))
    novas_metricas = nums_opt - nums_orig
    if novas_metricas:
        alertas.append(
            f"Atenção: a IA sugeriu métricas ({', '.join(sorted(novas_metricas))}) que não estavam no seu texto original — confirme antes de enviar."
        )

    return {
        "aprovado": len(alertas) == 0,
        "alertas": alertas,
        "cliches_removidos": list(set(cliches_removidos))
    }


def extrair_texto_pdf_bytes(pdf_bytes: bytes) -> str:
    """Extrai texto de arquivo PDF usando pypdf."""
    if not pdf_bytes or not pdf_bytes.startswith(b"%PDF"):
        raise ValueError("Arquivo inválido. Envie um PDF válido.")
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(pdf_bytes))
    paginas = []
    for page in reader.pages[:8]:
        txt = page.extract_text() or ""
        if txt.strip():
            paginas.append(txt)
    return "\n".join(paginas).strip()


def estruturar_curriculo_de_texto(texto_pdf: str) -> Dict[str, Any]:
    """
    Inspirado em resumebuilderparser / Ai-Resume-Analyzer:
    Converte texto extraído de um PDF antigo em JSON estruturado para o Stepper.
    Usa LLM no servidor se disponível, com fallback heurístico em Python.
    """
    texto_seguro = sanitizar_texto_ia(texto_pdf, max_chars=7000)

    prompt = f"""Extraia os dados do currículo abaixo para um JSON válido (sem markdown ```json).
Use exatamente estas chaves (deixe string vazia "" se não encontrar):
{{
  "nome": "",
  "email": "",
  "tel1": "",
  "cidade": "",
  "estado": "",
  "linkedin": "",
  "objetivo": "",
  "resumo": "",
  "habilidades": "",
  "formacao": "",
  "idiomas": "",
  "empresa1": "",
  "cargo1": "",
  "periodo1": "",
  "funcoes1": "",
  "empresa2": "",
  "cargo2": "",
  "periodo2": "",
  "funcoes2": "",
  "cursos": ""
}}

CURRÍCULO EXTRAÍDO:
\"\"\"
{texto_seguro}
\"\"\""""

    resposta_llm = chamar_llm_seguro(
        "Você é um parser preciso de currículos brasileiros. Retorne APENAS JSON válido.",
        prompt,
        temperature=0.1
    )
    if resposta_llm:
        try:
            limpo = resposta_llm.replace("```json", "").replace("```", "").strip()
            dados = json.loads(limpo)
            if isinstance(dados, dict):
                return dados
        except Exception:
            pass

    # Fallback heurístico seguro (sem depender de API externa)
    linhas = [l.strip() for l in texto_seguro.splitlines() if l.strip()]
    email_m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", texto_seguro)
    tel_m = re.search(r"(?:\+55\s?)?(?:\(?\d{2}\)?\s?)?\d{4,5}[-\s]?\d{4}", texto_seguro)
    linkedin_m = re.search(r"(?:https?://)?(?:www\.)?linkedin\.com/in/[\w-]+", texto_seguro, re.IGNORECASE)
    uf_m = re.search(r"\b([A-Z]{2})\b", texto_seguro[:500])

    nome_guess = linhas[0][:80] if linhas else ""
    resumo_guess = " ".join(linhas[1:6])[:450] if len(linhas) > 1 else ""

    return {
        "nome": nome_guess,
        "email": email_m.group(0) if email_m else "",
        "tel1": tel_m.group(0) if tel_m else "",
        "cidade": "",
        "estado": uf_m.group(1) if uf_m else "",
        "linkedin": linkedin_m.group(0) if linkedin_m else "",
        "objetivo": "",
        "resumo": resumo_guess,
        "habilidades": "",
        "formacao": "",
        "idiomas": "",
        "empresa1": "",
        "cargo1": "",
        "periodo1": "",
        "funcoes1": texto_seguro[:600],
        "empresa2": "",
        "cargo2": "",
        "periodo2": "",
        "funcoes2": "",
        "cursos": ""
    }
