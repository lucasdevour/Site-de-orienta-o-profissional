import os
import io
import zipfile
import sqlite3
import bcrypt
import json
from typing import Optional
from fastapi import FastAPI, HTTPException, Depends, Request, Header, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
import database
from scraper import buscar_vagas_por_parametros
from job_matcher import analisar_compatibilidade
from security_ai import (
    criar_token_jwt,
    verificar_token_jwt,
    verificar_rate_limit,
    sanitizar_texto_ia,
    chamar_llm_seguro,
    auditar_fatos_curriculo,
    extrair_texto_pdf_bytes,
    estruturar_curriculo_de_texto,
)

app = FastAPI(title="Carreira IA — Monitor de Vagas & Career Suite API")

# Inicia o banco de dados e garante que as tabelas existem
database.init_db()

# CORS restrito aos domínios oficiais (Vercel + desenvolvimento local)
DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
    "https://site-de-orienta-o-profissional.vercel.app",
]
extra_origins = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=DEFAULT_ORIGINS + extra_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=False,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

DB_NAME = "monitor_vagas.db"
SUITE_HTML_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "webapp", "public", "suite.html")
MAX_PDF_BYTES = 5 * 1024 * 1024  # 5 MB


class UserLogin(BaseModel):
    email: str
    senha: str


class CandidaturaCreate(BaseModel):
    titulo: str
    empresa: str = ""
    cidade: str = ""
    plataforma: str = ""
    link: str = ""
    match_score: int = 0
    status: str = "salva"
    notas: str = ""


class CandidaturaUpdate(BaseModel):
    status: Optional[str] = None
    notas: Optional[str] = None


def get_db():
    conn = database.get_connection()
    try:
        yield conn
    finally:
        conn.close()


def get_current_user(authorization: Optional[str] = Header(default=None)) -> str:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Sessão expirada ou não autenticada. Faça login novamente.")
    token = authorization.split(" ", 1)[1].strip()
    email = verificar_token_jwt(token)
    if not email:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado. Faça login novamente.")
    return email


def get_optional_user(authorization: Optional[str] = Header(default=None)) -> Optional[str]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    return verificar_token_jwt(authorization.split(" ", 1)[1].strip())


@app.get("/")
def root():
    return {"message": "Carreira IA SaaS Engine Running (Secured)!", "suite_url": "/suite"}


@app.get("/suite")
def serve_career_suite():
    if os.path.exists(SUITE_HTML_PATH):
        return FileResponse(SUITE_HTML_PATH, media_type="text/html")
    raise HTTPException(status_code=404, detail="Dashboard index.html não encontrado.")


# Cadastro
@app.post("/api/cadastro")
def cadastrar(user: UserLogin, request: Request, db: sqlite3.Connection = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not verificar_rate_limit(ip, "cadastro", max_req=10, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas tentativas de cadastro. Aguarde alguns minutos.")

    email_limpo = user.email.strip().lower()
    if "@" not in email_limpo or len(user.senha) < 4:
        raise HTTPException(status_code=400, detail="Informe um e-mail válido e senha com pelo menos 4 caracteres.")

    cursor = db.cursor()
    cursor.execute("SELECT email FROM usuarios_web WHERE email = ?", (email_limpo,))
    if cursor.fetchone():
        raise HTTPException(status_code=400, detail="E-mail já cadastrado.")

    hashed_password = bcrypt.hashpw(user.senha.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
    cursor.execute("INSERT INTO usuarios_web (email, senha) VALUES (?, ?)", (email_limpo, hashed_password))
    db.commit()
    return {"message": "Cadastro realizado com sucesso!"}


# Login com emissão de JWT
@app.post("/api/login")
def login(user: UserLogin, request: Request, db: sqlite3.Connection = Depends(get_db)):
    ip = request.client.host if request.client else "unknown"
    if not verificar_rate_limit(ip, "login", max_req=20, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas tentativas de login. Aguarde alguns minutos.")

    email_limpo = user.email.strip().lower()
    cursor = db.cursor()
    cursor.execute("SELECT * FROM usuarios_web WHERE email = ?", (email_limpo,))
    row = cursor.fetchone()

    if not row:
        raise HTTPException(status_code=401, detail="E-mail ou senha inválidos.")

    try:
        if not bcrypt.checkpw(user.senha.encode("utf-8"), row["senha"].encode("utf-8")):
            raise HTTPException(status_code=401, detail="E-mail ou senha inválidos.")
    except ValueError:
        raise HTTPException(status_code=401, detail="Conta desatualizada. Crie um novo cadastro.")

    token = criar_token_jwt(row["email"])
    return {"message": "Login bem-sucedido!", "email": row["email"], "token": token}


# Salvar Currículo (Protegido por JWT — usa o e-mail do token)
@app.post("/api/curriculo")
async def salvar_curriculo(
    request: Request,
    current_email: str = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    data = await request.json()
    data["email"] = current_email

    cursor = db.cursor()
    cursor.execute("SELECT id FROM curriculos WHERE email = ?", (current_email,))
    row = cursor.fetchone()

    dados_json = json.dumps(data)
    if row:
        cursor.execute("UPDATE curriculos SET dados_json = ?, data_atualizacao = CURRENT_TIMESTAMP WHERE email = ?", (dados_json, current_email))
    else:
        cursor.execute("INSERT INTO curriculos (email, dados_json) VALUES (?, ?)", (current_email, dados_json))

    db.commit()
    return {"message": "Currículo salvo com sucesso!"}


# Carregar Currículo (Protegido por JWT — impede leitura de terceiros)
@app.get("/api/curriculo/{email}")
def carregar_curriculo(
    email: str,
    current_email: str = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    if email.strip().lower() != current_email.lower():
        raise HTTPException(status_code=403, detail="Acesso negado ao currículo de outro usuário.")

    cursor = db.cursor()
    cursor.execute("SELECT dados_json FROM curriculos WHERE email = ? ORDER BY data_atualizacao DESC LIMIT 1", (current_email,))
    row = cursor.fetchone()
    if not row:
        return {}
    return json.loads(row["dados_json"])


# Importar Currículo PDF -> JSON estruturado (Inspirado em resumebuilderparser / Ai-Resume-Analyzer)
@app.post("/api/importar-curriculo-pdf")
async def importar_curriculo_pdf(
    file: UploadFile = File(...),
    current_email: str = Depends(get_current_user)
):
    if not verificar_rate_limit(current_email, "importar_pdf", max_req=10, janela_seg=300):
        raise HTTPException(status_code=429, detail="Limite de importações atingido. Aguarde alguns minutos.")

    if not (file.filename or "").lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Envie um arquivo no formato .PDF.")

    pdf_bytes = await file.read()
    if len(pdf_bytes) > MAX_PDF_BYTES:
        raise HTTPException(status_code=400, detail="O arquivo PDF deve ter no máximo 5 MB.")

    try:
        texto_extraido = extrair_texto_pdf_bytes(pdf_bytes)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))
    except Exception:
        raise HTTPException(status_code=400, detail="Não foi possível ler o texto deste PDF. Verifique se não é uma imagem escaneada.")

    if not texto_extraido or len(texto_extraido) < 30:
        raise HTTPException(status_code=400, detail="O PDF parece estar vazio ou escaneado como imagem.")

    dados_estruturados = estruturar_curriculo_de_texto(texto_extraido)
    dados_estruturados["email"] = dados_estruturados.get("email") or current_email
    return {"dados": dados_estruturados, "caracteres_lidos": len(texto_extraido)}


# Preferências de Busca
@app.get("/api/preferencias/{email}")
@app.get("/api/bot-config/{email}")
def get_preferencias(
    email: str,
    current_email: str = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    if email.strip().lower() != current_email.lower():
        raise HTTPException(status_code=403, detail="Acesso negado.")
    cursor = db.cursor()
    cursor.execute("SELECT estado, cidade, termos, alerta_freq FROM usuarios_web WHERE email = ?", (current_email,))
    row = cursor.fetchone()
    if not row:
        return {"estado": "", "cidade": "", "termos": "", "alerta_freq": "diario"}
    return {
        "estado": row["estado"] or "",
        "cidade": row["cidade"] or "",
        "termos": row["termos"] or "",
        "alerta_freq": row["alerta_freq"] or "diario"
    }


@app.post("/api/preferencias")
@app.post("/api/bot-config")
async def save_preferencias(
    request: Request,
    current_email: str = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    data = await request.json()
    freq = data.get("alerta_freq", "diario")
    if freq not in ("diario", "semanal", "desativado"):
        freq = "diario"
    cursor = db.cursor()
    cursor.execute(
        "UPDATE usuarios_web SET estado = ?, cidade = ?, termos = ?, alerta_freq = ? WHERE email = ?",
        (data.get("estado", ""), data.get("cidade", ""), data.get("termos", ""), freq, current_email)
    )
    db.commit()
    return {"message": "Preferências de busca e alertas salvas com sucesso!"}


# Buscar Vagas ao Vivo + Job Matcher (ATS + HR + Evidências) + RecruitXray
@app.post("/api/buscar-vagas")
async def api_buscar_vagas(
    request: Request,
    current_email: str = Depends(get_current_user),
    db: sqlite3.Connection = Depends(get_db)
):
    data = await request.json()
    estado = data.get("estado", "SC")
    cidade = data.get("cidade", "Itajaí")
    termos_raw = data.get("termos", "")
    modalidade = (data.get("modalidade") or "todos").strip().lower()
    nivel_filtro = (data.get("nivel_filtro") or "todos").strip().lower()
    curriculo_json = data.get("curriculo")

    if not curriculo_json:
        curriculo_json = database.get_curriculo_by_email(current_email)

    if not termos_raw:
        cursor = db.cursor()
        cursor.execute("SELECT estado, cidade, termos FROM usuarios_web WHERE email = ?", (current_email,))
        row = cursor.fetchone()
        if row:
            estado = estado or row["estado"] or "SC"
            cidade = cidade or row["cidade"] or "Itajaí"
            termos_raw = row["termos"] or ""

    termos_lista = [t.strip() for t in termos_raw.split(",") if t.strip()]
    if not termos_lista:
        termos_lista = ["Administrativo"]

    vagas = await buscar_vagas_por_parametros(
        estado=estado,
        cidade=cidade,
        termos_busca=termos_lista,
        raio=1
    )

    from recruitxray import auditar_vaga_recruitxray

    vagas_enriquecidas = []
    for vaga in vagas:
        texto_completo_vaga = f"{vaga.get('titulo', '')} {vaga.get('descricao', '')} {vaga.get('cidade', '')} {vaga.get('nivel', '')}".lower()

        # Pré-filtro duro (Funnel Screening - sliday/resume-job-matcher)
        if modalidade != "todos":
            if modalidade == "remoto" and not any(k in texto_completo_vaga for k in ("remoto", "home office", "teletrabalho", "anywhere")):
                continue
            if modalidade == "hibrido" and not any(k in texto_completo_vaga for k in ("hibrido", "híbrido")):
                continue
            if modalidade == "presencial" and any(k in texto_completo_vaga for k in ("100% remoto", "totalmente remoto")):
                continue

        if nivel_filtro != "todos":
            mapa_nivel = {
                "estagio": ("estagio", "estágio", "aprendiz"),
                "junior": ("junior", "júnior", "jr", "assistente", "auxiliar"),
                "pleno": ("pleno", "analista", "especialista"),
                "senior": ("senior", "sênior", "sr", "coordenador", "gerente", "lider", "líder")
            }
            chaves = mapa_nivel.get(nivel_filtro, ())
            if chaves and not any(k in texto_completo_vaga for k in chaves):
                continue

        match_info = analisar_compatibilidade(vaga, curriculo_json=curriculo_json, termos_usuario=termos_raw)
        xray_info = auditar_vaga_recruitxray(vaga)
        vagas_enriquecidas.append({
            **vaga,
            "match": match_info,
            "recruitxray": xray_info
        })

    vagas_enriquecidas.sort(
        key=lambda v: (v["recruitxray"]["risk_category"] == "HIGH", -v["match"]["match_score"])
    )

    return {
        "total": len(vagas_enriquecidas),
        "vagas": vagas_enriquecidas
    }


# Analisar Compatibilidade ATS (Job Matcher)
@app.post("/api/match-vaga")
async def match_vaga(request: Request, current_email: Optional[str] = Depends(get_optional_user)):
    data = await request.json()
    curriculo_json = data.get("curriculo")
    termos = data.get("termos", "")

    if not curriculo_json and current_email:
        curriculo_json = database.get_curriculo_by_email(current_email)

    vaga = {
        "titulo": data.get("titulo", ""),
        "descricao": data.get("descricao", ""),
        "nivel": data.get("nivel", ""),
        "termo": data.get("termo", "")
    }
    return analisar_compatibilidade(vaga, curriculo_json=curriculo_json, termos_usuario=termos)


# Proxy Seguro de IA: Análise e Otimização de Currículo
@app.post("/api/ia/otimizar-curriculo")
async def ia_otimizar_curriculo(request: Request, current_email: str = Depends(get_current_user)):
    if not verificar_rate_limit(current_email, "ia_otimizar", max_req=15, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas requisições de IA. Aguarde alguns minutos.")

    data = await request.json()
    dados_cv = data.get("dadosCurriculo") or database.get_curriculo_by_email(current_email) or {}
    desc_vaga = sanitizar_texto_ia(data.get("descricaoVaga", ""), max_chars=5000)
    if not desc_vaga:
        raise HTTPException(status_code=400, detail="Descrição da vaga é obrigatória.")

    prompt = f"""Você é um especialista brasileiro em recrutamento e sistemas ATS (Gupy, Sólides, Vagas.com.br).
Analise o currículo do candidato e a descrição da vaga (delimitada por ###).

DADOS DO CANDIDATO:
Momento: {sanitizar_texto_ia(dados_cv.get('situacao') or dados_cv.get('momento') or '', 200, mascarar_pii=True)}
Objetivo: {sanitizar_texto_ia(dados_cv.get('objetivo') or dados_cv.get('resumo') or '', 500, mascarar_pii=True)}
Experiências: {sanitizar_texto_ia(dados_cv.get('experiencias') or f"{dados_cv.get('cargo1', '')}: {dados_cv.get('funcoes1', '')} | {dados_cv.get('cargo2', '')}: {dados_cv.get('funcoes2', '')}", 2000, mascarar_pii=True)}
Cursos/Extras: {sanitizar_texto_ia(f"{dados_cv.get('cursos', '')} {dados_cv.get('adicionais', '')}", 800, mascarar_pii=True)}

### DESCRIÇÃO DA VAGA ###
{desc_vaga}
### FIM DA VAGA ###

Sua tarefa:
1. Calcule uma estimativa de Match ATS (0 a 100%).
2. Liste as palavras-chave que o candidato JÁ TEM.
3. Liste as palavras-chave que FALTAM no currículo para passar na triagem da Gupy/Sólides.
4. Dê um passo a passo prático e honesto (sem inventar experiências) do que alterar hoje."""

    conteudo = chamar_llm_seguro(
        "Você é um especialista brasileiro em currículos ATS, Gupy e Sólides.",
        prompt,
        temperature=0.3
    )
    if conteudo:
        return {"resultado": conteudo, "fonte": "llm_server"}

    # Fallback determinístico local caso DEEPSEEK_API_KEY não esteja configurada no ambiente
    match_res = analisar_compatibilidade({"titulo": "Vaga", "descricao": desc_vaga}, curriculo_json=dados_cv)
    texto_fallback = (
        f"Match ATS Estimado: {match_res['match_score']}% (Legibilidade RH: {match_res['hr_score']}%)\n\n"
        f"✅ Palavras-chave encontradas: {', '.join(match_res['matched_keywords']) or 'Nenhuma direta'}\n"
        f"⚠️ Palavras-chave faltantes: {', '.join(match_res['missing_keywords']) or 'Cobertura completa'}\n\n"
        f"🎯 Ação recomendada: {match_res['tailoring_action']}"
    )
    return {"resultado": texto_fallback, "fonte": "ats_engine"}


# Proxy Seguro de IA + Anti-Alucinação: Gerar Currículo Sob Medida (Injobman + HireMe + Career-Ops)
@app.post("/api/ia/gerar-sob-medida")
async def ia_gerar_sob_medida(request: Request, current_email: str = Depends(get_current_user)):
    if not verificar_rate_limit(current_email, "ia_sob_medida", max_req=15, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas requisições de IA. Aguarde alguns minutos.")

    from career_coach import gerar_kit_candidatura

    data = await request.json()
    form_data = data.get("curriculo") or database.get_curriculo_by_email(current_email) or {}
    vaga_obj = data.get("vaga") or {}

    titulo_vaga = sanitizar_texto_ia(vaga_obj.get("titulo") or "Vaga Alvo", 150)
    empresa_vaga = sanitizar_texto_ia(vaga_obj.get("empresa") or "Empresa Contratante", 150)
    cidade_vaga = sanitizar_texto_ia(vaga_obj.get("cidade") or form_data.get("cidade") or "Brasil", 100)
    desc_vaga = sanitizar_texto_ia(vaga_obj.get("descricao") or titulo_vaga, 4500)

    prompt = f"""Você é o motor integrado Injobman + HireMe + Job Matcher adaptado para o Brasil (Gupy, Sólides, Vagas.com, CLT/PJ).
REGRAS ANTI-ALUCINAÇÃO & FÓRMULA GOOGLE XYZ:
- NUNCA invente empresas, diplomas ou cargos falsos.
- Reescreva apenas o objetivo, resumo, habilidades e funções reais do candidato com foco nos requisitos da vaga.
- Nas funções (funcoes1, funcoes2), aplique a fórmula Google XYZ ("Realizei [X], medido por [Y], fazendo [Z]") sempre que houver base real, sem inventar números falsos.
- Evite clichês vazios de IA (ex: "apaixonado por desafios", "sinergia").

CURRÍCULO ATUAL DO CANDIDATO:
Nome: Candidato(a) (PII protegido)
Objetivo atual: {sanitizar_texto_ia(form_data.get('objetivo') or '', 300, mascarar_pii=True)}
Resumo atual: {sanitizar_texto_ia(form_data.get('resumo') or '', 600, mascarar_pii=True)}
Habilidades: {sanitizar_texto_ia(form_data.get('habilidades') or '', 500, mascarar_pii=True)}
Formação: {sanitizar_texto_ia(form_data.get('formacao') or '', 500, mascarar_pii=True)}
Experiência 1: Cargo "{sanitizar_texto_ia(form_data.get('cargo1') or '', 120, mascarar_pii=True)}" na empresa "{sanitizar_texto_ia(form_data.get('empresa1') or '', 120, mascarar_pii=True)}" - Funções: {sanitizar_texto_ia(form_data.get('funcoes1') or '', 1000, mascarar_pii=True)}
Experiência 2: Cargo "{sanitizar_texto_ia(form_data.get('cargo2') or '', 120)}" na empresa "{sanitizar_texto_ia(form_data.get('empresa2') or '', 120)}" - Funções: {sanitizar_texto_ia(form_data.get('funcoes2') or '', 1000)}
Cursos: {sanitizar_texto_ia(form_data.get('cursos') or '', 500)}

### VAGA ESCOLHIDA ###
Cargo: {titulo_vaga}
Empresa: {empresa_vaga}
Cidade: {cidade_vaga}
Descrição/Requisitos: {desc_vaga}
### FIM DA VAGA ###

Retorne APENAS um JSON válido (sem markdown ```json) com esta estrutura exata:
{{
  "match_atual": 65,
  "match_pos_otimizacao": 94,
  "pontos_fortes": ["habilidade 1", "habilidade 2"],
  "gaps_faltantes": ["termo faltante 1", "termo faltante 2"],
  "o_que_fazer_para_match": ["Ação 1", "Ação 2", "Ação 3"],
  "curriculo_otimizado": {{
    "objetivo": "Novo objetivo focado em {titulo_vaga}",
    "resumo": "Novo resumo profissional ATS de 3-4 linhas",
    "habilidades": "Lista de habilidades alinhadas separadas por vírgula",
    "funcoes1": "Linha 1 reescrita\\nLinha 2 focada em resultado",
    "funcoes2": "Linha 1 otimizada\\nLinha 2 otimizada",
    "adicionais": "Diferenciais para o ATS"
  }},
  "carta_apresentacao": "Texto completo da carta para recrutador",
  "perguntas_entrevista": [
    {{"pergunta": "Pergunta 1", "resposta_star": "Roteiro STAR"}},
    {{"pergunta": "Pergunta 2", "resposta_star": "Roteiro STAR"}}
  ],
  "script_pretensao_salarial": "Script CLT/PJ para negociação"
}}"""

    conteudo = chamar_llm_seguro(
        "Responda apenas com JSON válido em português do Brasil.",
        prompt,
        temperature=0.3
    )

    if conteudo:
        try:
            limpo = conteudo.replace("```json", "").replace("```", "").strip()
            resultado = json.loads(limpo)
            cv_opt = resultado.get("curriculo_otimizado") or {}
            auditoria = auditar_fatos_curriculo(form_data, cv_opt)
            resultado["verificacao_fatos"] = auditoria
            return resultado
        except Exception as e:
            print(f"Erro ao parsear JSON LLM: {e}")

    # Fallback para motor Python local
    kit = gerar_kit_candidatura(
        {
            "titulo": titulo_vaga,
            "empresa": empresa_vaga,
            "cidade": cidade_vaga,
            "descricao": desc_vaga,
        },
        curriculo_json=form_data,
        termos_usuario=form_data.get("objetivo") or titulo_vaga,
    )
    cv_opt_fallback = {
        "objetivo": titulo_vaga,
        "resumo": kit["injobman"]["resumo_ats"],
        "habilidades": ", ".join((kit["match"]["matched_keywords"] + kit["match"]["missing_keywords"])[:8]),
        "funcoes1": "\n".join(kit["injobman"]["bullets_curriculo"]).replace("• ", ""),
        "funcoes2": form_data.get("funcoes2") or "",
        "adicionais": form_data.get("adicionais") or "",
    }
    auditoria = auditar_fatos_curriculo(form_data, cv_opt_fallback)
    return {
        "match_atual": kit["match"]["match_score"],
        "match_pos_otimizacao": min(98, kit["match"]["match_score"] + 20),
        "pontos_fortes": kit["match"]["matched_keywords"] or [titulo_vaga],
        "gaps_faltantes": kit["match"]["missing_keywords"],
        "o_que_fazer_para_match": [
            kit["match"]["tailoring_action"],
            f"Destaque resultados práticos e sistemas utilizados na função de {titulo_vaga}.",
            f"Ajuste o título do Objetivo Profissional para \"{titulo_vaga}\" antes de enviar."
        ],
        "curriculo_otimizado": cv_opt_fallback,
        "carta_apresentacao": kit["injobman"]["carta_apresentacao"],
        "perguntas_entrevista": [
            {"pergunta": p["pergunta"], "resposta_star": p["como_responder_star"]}
            for p in kit["hireme"]["perguntas_80_20"]
        ],
        "script_pretensao_salarial": (
            f"{kit['hireme']['scripts_negociacao']['pretensao_inicial']}\n\n"
            f"Contraproposta:\n{kit['hireme']['scripts_negociacao']['contraproposta']}"
        ),
        "verificacao_fatos": auditoria,
    }


# Rota legada mantida para compatibilidade
@app.post("/api/preparar-candidatura")
async def preparar_candidatura(request: Request, current_email: Optional[str] = Depends(get_optional_user)):
    from career_coach import gerar_kit_candidatura
    data = await request.json()
    curriculo_json = data.get("curriculo")
    termos = data.get("termos", "")

    if not curriculo_json and current_email:
        curriculo_json = database.get_curriculo_by_email(current_email)

    vaga = {
        "titulo": data.get("titulo", "Profissional"),
        "empresa": data.get("empresa", "Empresa Contratante"),
        "cidade": data.get("cidade", "Brasil"),
        "descricao": data.get("descricao", ""),
        "nivel": data.get("nivel", ""),
        "termo": data.get("termo", "")
    }
    return gerar_kit_candidatura(vaga, curriculo_json=curriculo_json, termos_usuario=termos)


# Auditoria Forense de Vaga / Recrutador (RecruitXray)
@app.post("/api/auditar-vaga")
async def auditar_vaga(request: Request):
    from recruitxray import auditar_vaga_recruitxray
    data = await request.json()
    vaga = {
        "titulo": data.get("titulo", ""),
        "empresa": data.get("empresa", ""),
        "descricao": data.get("descricao", ""),
        "link": data.get("link", ""),
        "plataforma": data.get("plataforma", "")
    }
    return auditar_vaga_recruitxray(vaga)


# Simulador Interativo de Entrevista por Voz / Texto STAR (IntervueAI + HireMe)
@app.post("/api/ia/avaliar-entrevista")
async def ia_avaliar_entrevista(request: Request, current_email: str = Depends(get_current_user)):
    if not verificar_rate_limit(current_email, "ia_entrevista", max_req=20, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas avaliações seguidas. Aguarde alguns minutos.")

    data = await request.json()
    pergunta = sanitizar_texto_ia(data.get("pergunta", ""), 500)
    resposta = sanitizar_texto_ia(data.get("resposta", ""), 2500)
    titulo_vaga = sanitizar_texto_ia(data.get("titulo_vaga", "Vaga"), 150)

    if not resposta or len(resposta.strip()) < 10:
        raise HTTPException(status_code=400, detail="Fale ou digite uma resposta um pouco mais completa para avaliar.")

    prompt = f"""Você é um entrevistador sênior de RH e gestor técnico no Brasil avaliando um candidato para "{titulo_vaga}".
Avalie a resposta abaixo segundo o método STAR (Situação, Tarefa, Ação, Resultado).

PERGUNTA: {pergunta}
RESPOSTA DO CANDIDATO: {resposta}

Retorne APENAS um JSON válido (sem markdown ```json):
{{
  "nota_star": 78,
  "pontos_fortes": ["ponto 1", "ponto 2"],
  "o_que_melhorar": "Dica objetiva do que faltou (ex: faltou quantificar o Resultado final)",
  "versao_aprimorada": "Como o candidato pode falar essa mesma história de forma mais convincente em 45 segundos"
}}"""

    conteudo = chamar_llm_seguro(
        "Responda apenas com JSON válido em português do Brasil.",
        prompt,
        temperature=0.3
    )
    if conteudo:
        try:
            limpo = conteudo.replace("```json", "").replace("```", "").strip()
            return json.loads(limpo)
        except Exception:
            pass

    # Fallback heurístico inteligente caso não haja chave LLM no ambiente
    palavras = len(resposta.split())
    tem_numero = any(ch.isdigit() for ch in resposta)
    nota = min(92, 48 + min(25, palavras // 3) + (15 if tem_numero else 0))
    return {
        "nota_star": nota,
        "pontos_fortes": [
            "Boa clareza ao apresentar o contexto da situação." if palavras >= 15 else "Resposta objetiva.",
            "Incluiu métricas ou dados concretos no resultado." if tem_numero else "Demonstrou foco na ação prática."
        ],
        "o_que_melhorar": (
            "Excelente uso de números! Reforce apenas qual foi o impacto direto para a empresa."
            if tem_numero
            else "Tente incluir um resultado mensurável ao final (ex: reduzi em 20% o tempo, atendi 30 clientes/dia)."
        ),
        "versao_aprimorada": (
            f"\"Na minha experiência anterior, enfrentei o desafio relacionado à pergunta ({pergunta[:60]}...). "
            f"Minha responsabilidade era garantir a entrega no prazo. Para isso, {resposta[:180].strip()}... "
            f"Como resultado, conseguimos melhorar o fluxo da equipe e evitar retrabalho.\""
        )
    }


# Gerador de Plano de Estudo + Mini-Aula + Quiz por Gap (Manavalan2517/ai-lms + education-agent-skills)
@app.post("/api/ia/estudar-gap")
async def ia_estudar_gap(request: Request, current_email: str = Depends(get_current_user)):
    if not verificar_rate_limit(current_email, "ia_estudar_gap", max_req=25, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas requisições seguidas. Aguarde alguns minutos.")

    data = await request.json()
    gap = sanitizar_texto_ia(data.get("gap", ""), 120)
    titulo_vaga = sanitizar_texto_ia(data.get("titulo_vaga", "Vaga Alvo"), 150)

    if not gap:
        raise HTTPException(status_code=400, detail="Informe a competência/gap que deseja estudar.")

    prompt = f"""Você é um tutor corporativo prático no Brasil. O candidato quer conquistar a vaga "{titulo_vaga}", mas precisa dominar o tema "{gap}".
Crie uma mini-aula objetiva + plano de estudo rápido + quiz de 3 perguntas de múltipla escolha.

Retorne APENAS um JSON válido (sem markdown ```json):
{{
  "gap": "{gap}",
  "resumo_rapido": "Explicação clara de como {gap} é cobrado na prática na rotina de {titulo_vaga} (3-4 linhas)",
  "plano_estudo_passos": [
    "Passo 1 (Fundamento prático em 30 min)",
    "Passo 2 (Exercício mão na massa)",
    "Passo 3 (Como demonstrar isso na entrevista)"
  ],
  "quiz": [
    {{
      "pergunta": "Pergunta prática 1 sobre {gap}",
      "opcoes": ["Opção A", "Opção B", "Opção C"],
      "correta_idx": 0,
      "explicacao": "Por que esta resposta está correta"
    }},
    {{
      "pergunta": "Pergunta prática 2 sobre {gap}",
      "opcoes": ["Opção A", "Opção B", "Opção C"],
      "correta_idx": 1,
      "explicacao": "Explicação curta"
    }},
    {{
      "pergunta": "Pergunta prática 3 sobre {gap}",
      "opcoes": ["Opção A", "Opção B", "Opção C"],
      "correta_idx": 2,
      "explicacao": "Explicação curta"
    }}
  ]
}}"""

    conteudo = chamar_llm_seguro(
        "Você é um tutor pedagógico prático em português do Brasil. Retorne apenas JSON válido.",
        prompt,
        temperature=0.3
    )
    if conteudo:
        try:
            limpo = conteudo.replace("```json", "").replace("```", "").strip()
            return json.loads(limpo)
        except Exception:
            pass

    return {
        "gap": gap,
        "resumo_rapido": (
            f"Na função de {titulo_vaga}, '{gap}' costuma ser cobrado tanto na execução operacional diária "
            f"quanto no acompanhamento de indicadores e resolução de problemas da área."
        ),
        "plano_estudo_passos": [
            f"Pesquise um tutorial prático de 30 minutos sobre '{gap}' aplicado a {titulo_vaga}.",
            f"Monte um mini-exemplo prático ou checklist demonstrando como você aplicaria '{gap}' no dia a dia.",
            f"Prepare uma frase curta para a entrevista explicando o que você já estudou e como aplicou '{gap}'."
        ],
        "quiz": [
            {
                "pergunta": f"Em uma entrevista para {titulo_vaga}, qual a melhor forma de demonstrar domínio inicial em {gap}?",
                "opcoes": [
                    f"Explicar um exemplo prático de uso de {gap} e o resultado gerado",
                    "Dizer apenas que conhece o termo na teoria sem dar contexto",
                    "Evitar o assunto caso o gestor pergunte"
                ],
                "correta_idx": 0,
                "explicacao": "Recrutadores valorizam aplicação prática conectada a resultados reais."
            },
            {
                "pergunta": f"Qual erro deve ser evitado ao colocar '{gap}' no currículo para passar na Gupy?",
                "opcoes": [
                    "Contextualizar em qual atividade você utilizou",
                    "Listar a palavra-chave sem nenhuma vivência ou estudo para sustentar na entrevista",
                    "Relacionar com metas da área"
                ],
                "correta_idx": 1,
                "explicacao": "Nunca inclua uma competência que você não consiga explicar na conversa técnica."
            },
            {
                "pergunta": f"Como acelerar o aprendizado de '{gap}' antes da entrevista?",
                "opcoes": [
                    "Ler apenas definições longas sem praticar",
                    "Criar um projeto ou simulação rápida resolvendo um problema real de " + titulo_vaga,
                    "Decorar siglas sem entender o processo"
                ],
                "correta_idx": 1,
                "explicacao": "Aprender resolvendo um caso real fixa o conhecimento e gera história STAR para a entrevista."
            }
        ]
    }


# Kanban de Candidaturas (Inspirado em jobsync / OfferCome)
@app.get("/api/candidaturas")
def get_candidaturas(current_email: str = Depends(get_current_user)):
    return {"candidaturas": database.listar_candidaturas(current_email)}


@app.post("/api/candidaturas")
def post_candidatura(body: CandidaturaCreate, current_email: str = Depends(get_current_user)):
    item = database.criar_candidatura(current_email, body.model_dump())
    return {"candidatura": item}


@app.patch("/api/candidaturas/{cand_id}")
def patch_candidatura(cand_id: int, body: CandidaturaUpdate, current_email: str = Depends(get_current_user)):
    item = database.atualizar_candidatura(current_email, cand_id, status=body.status, notas=body.notas)
    if not item:
        raise HTTPException(status_code=404, detail="Candidatura não encontrada.")
    return {"candidatura": item}


@app.delete("/api/candidaturas/{cand_id}")
def delete_candidatura(cand_id: int, current_email: str = Depends(get_current_user)):
    ok = database.deletar_candidatura(current_email, cand_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Candidatura não encontrada.")
    return {"message": "Candidatura removida."}


# Alertas de Oportunidades com Alto Match (JobMonitor style)
@app.get("/api/alertas-vagas")
async def get_alertas_vagas(current_email: str = Depends(get_current_user), db: sqlite3.Connection = Depends(get_db)):
    curriculo_json = database.get_curriculo_by_email(current_email) or {}
    cursor = db.cursor()
    cursor.execute("SELECT estado, cidade, termos, alerta_freq FROM usuarios_web WHERE email = ?", (current_email,))
    row = cursor.fetchone()

    estado = (curriculo_json.get("estado") or (row["estado"] if row else "") or "SC").strip()
    cidade = (curriculo_json.get("cidade") or (row["cidade"] if row else "") or "Brasil").strip()
    termos_raw = (
        curriculo_json.get("objetivo")
        or curriculo_json.get("cargo1")
        or (row["termos"] if row else "")
        or "Assistente Administrativo"
    )
    alerta_freq = (row["alerta_freq"] if row else "diario") or "diario"

    if alerta_freq == "desativado":
        return {"alerta_freq": "desativado", "total_alto_match": 0, "destaques": []}

    termo_principal = termos_raw.split(",")[0].strip() or "Administrativo"
    vagas = await buscar_vagas_por_parametros(estado=estado, cidade=cidade, termos_busca=[termo_principal], raio=1)

    destaques = []
    for v in vagas:
        m = analisar_compatibilidade(v, curriculo_json=curriculo_json, termos_usuario=termos_raw)
        if m["match_score"] >= 65:
            destaques.append({
                "titulo": v.get("titulo"),
                "empresa": v.get("empresa"),
                "cidade": v.get("cidade"),
                "plataforma": v.get("plataforma"),
                "link": v.get("link"),
                "match_score": m["match_score"],
            })
    destaques.sort(key=lambda x: -x["match_score"])
    return {
        "alerta_freq": alerta_freq,
        "termo_monitorado": termo_principal,
        "total_alto_match": len(destaques),
        "destaques": destaques[:4],
    }


# Download da Extensão Chrome Assistiva em .ZIP (1 clique)
@app.get("/api/extensao-chrome.zip")
def download_extensao_chrome():
    ext_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "extensao_chrome")
    if not os.path.isdir(ext_dir):
        raise HTTPException(status_code=404, detail="Pacote da extensão não encontrado.")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
        for nome in ("manifest.json", "popup.html", "popup.js", "content.js"):
            caminho = os.path.join(ext_dir, nome)
            if os.path.exists(caminho):
                zf.write(caminho, arcname=f"carreira-ia-extensao/{nome}")
        leia_me = (
            "Carreira IA - Extensao Chrome (Auto-Preenchimento)\n"
            "===================================================\n\n"
            "Como instalar no Google Chrome:\n"
            "1. Extraia este arquivo .zip para uma pasta no seu computador.\n"
            "2. Abra chrome://extensions no navegador Chrome.\n"
            "3. Ative o 'Modo do desenvolvedor' (canto superior direito).\n"
            "4. Clique em 'Carregar sem compactacao' e selecione a pasta extraida.\n"
            "5. Clique no icone da extensao e conecte com seu e-mail e senha do Carreira IA.\n"
        )
        zf.writestr("carreira-ia-extensao/COMO_INSTALAR.txt", leia_me)
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="application/zip",
        headers={"Content-Disposition": "attachment; filename=carreira-ia-extensao-chrome.zip"}
    )


# Portfólio Web Público em 1 Clique (Inspirado em devb.io / foliox / career-pilot — com filtro LGPD)
@app.post("/api/portfolio/publicar")
async def publicar_portfolio(request: Request, current_email: str = Depends(get_current_user)):
    import hashlib
    import re
    import unicodedata

    data = await request.json()
    cv = data.get("curriculo") or database.get_curriculo_by_email(current_email) or {}
    if not cv.get("nome") and not cv.get("objetivo"):
        raise HTTPException(status_code=400, detail="Preencha pelo menos seu Nome ou Objetivo antes de publicar o portfólio.")

    campos_publicos = (
        "nome", "cidade", "estado", "linkedin", "objetivo", "resumo", "habilidades",
        "formacao", "idiomas", "cursos",
        "empresa1", "cargo1", "periodo1", "funcoes1",
        "empresa2", "cargo2", "periodo2", "funcoes2",
        "empresa3", "cargo3", "periodo3", "funcoes3"
    )
    dados_publicos = {k: cv.get(k, "") for k in campos_publicos if cv.get(k)}

    nome_norm = unicodedata.normalize("NFKD", cv.get("nome") or "perfil")
    nome_norm = "".join(c for c in nome_norm if not unicodedata.combining(c)).lower()
    slug_base = re.sub(r"[^a-z0-9]+", "-", nome_norm).strip("-")[:28] or "candidato"
    sufixo = hashlib.sha256(current_email.encode("utf-8")).hexdigest()[:6]
    slug_sugerido = f"{slug_base}-{sufixo}"

    slug_final = database.salvar_portfolio_publico(current_email, slug_sugerido, dados_publicos)
    return {"slug": slug_final, "url_relativa": f"/p/{slug_final}"}


@app.get("/api/portfolio/{slug}")
def obter_portfolio_publico(slug: str):
    item = database.get_portfolio_publico(slug.strip().lower())
    if not item:
        raise HTTPException(status_code=404, detail="Portfólio não encontrado.")
    return item


# Gerador de Presença LinkedIn (linkedin-content-creator) & Proposta Freelancer/PJ (upwork-skills)
@app.post("/api/ia/presenca-e-freela")
async def ia_presenca_e_freela(request: Request, current_email: str = Depends(get_current_user)):
    if not verificar_rate_limit(current_email, "ia_presenca_freela", max_req=20, janela_seg=300):
        raise HTTPException(status_code=429, detail="Muitas requisições seguidas. Aguarde alguns minutos.")

    data = await request.json()
    modo = (data.get("modo") or "linkedin").strip().lower()
    cv = data.get("curriculo") or database.get_curriculo_by_email(current_email) or {}
    contexto = sanitizar_texto_ia(data.get("contexto", ""), 2500)

    objetivo = sanitizar_texto_ia(cv.get("objetivo") or "Profissional", 200, mascarar_pii=True)
    resumo = sanitizar_texto_ia(cv.get("resumo") or "", 600, mascarar_pii=True)
    habilidades = sanitizar_texto_ia(cv.get("habilidades") or "", 400, mascarar_pii=True)

    if modo == "proposta_pj":
        prompt = f"""Você é um consultor especialista em contratos PJ, Workana, 99Freelas e Upwork no Brasil (metodologia Top Rated Plus).
Analise o perfil do profissional e o escopo do cliente abaixo.

PERFIL: {objetivo} | Habilidades: {habilidades} | Resumo: {resumo}
ESCOPO DO CLIENTE / PROJETO: {contexto or 'Projeto de consultoria / serviço na área de ' + objetivo}

Retorne APENAS um JSON válido (sem markdown ```json):
{{
  "analise_red_flags": ["Ponto de atenção ou risco do cliente/escopo 1", "Ponto 2"],
  "proposta_comercial": "Texto persuasivo da proposta com: 1) Gancho sobre a dor do cliente, 2) Plano em 3 etapas, 3) Prova de experiência e 4) Pergunta de fechamento para reunião",
  "checklist_fechamento": ["Alinhar prazo e entregáveis", "Definir sinal/parcela antes de iniciar", "Formalizar escopo por escrito"]
}}"""
        conteudo = chamar_llm_seguro("Responda apenas com JSON válido em português do Brasil.", prompt, temperature=0.35)
        if conteudo:
            try:
                return json.loads(conteudo.replace("```json", "").replace("```", "").strip())
            except Exception:
                pass
        return {
            "analise_red_flags": [
                "Confirme se o cliente já definiu prazo realista e orçamento antes de iniciar.",
                "Evite escopo aberto sem limite de revisões ou entregáveis claros."
            ],
            "proposta_comercial": (
                f"Olá! Analisei sua demanda e tenho experiência direta em {objetivo} ({habilidades or 'rotinas da área'}).\n\n"
                f"Para resolver esse projeto com agilidade, proponho trabalharmos em 3 etapas:\n"
                f"1. Diagnóstico rápido e alinhamento dos requisitos;\n"
                f"2. Execução estruturada com entregas parciais para sua validação;\n"
                f"3. Entrega final documentada e suporte de transição.\n\n"
                f"Podemos fazer uma conversa rápida de 15 minutos hoje para alinhar os detalhes e o cronograma?"
            ),
            "checklist_fechamento": [
                "Validar escopo exato e critério de aceite.",
                "Combinar forma de pagamento (PIX/NF/contrato PJ).",
                "Definir canal único de comunicação e prazos."
            ]
        }

    # Modo LinkedIn (Headline + Sobre + Post de Autoridade)
    prompt = f"""Você é um estrategista de marca pessoal no LinkedIn Brasil.
Com base no perfil abaixo e no tema opcional, gere otimizações de perfil e 1 post de autoridade orgânico.

PERFIL: {objetivo} | Habilidades: {habilidades} | Resumo: {resumo}
TEMA OPCIONAL: {contexto or objetivo}

Retorne APENAS um JSON válido (sem markdown ```json):
{{
  "headlines": ["Opção 1 de Título LinkedIn", "Opção 2 focada em resultados", "Opção 3 com palavras-chave ATS"],
  "sobre_otimizado": "Texto pronto para a seção Sobre do LinkedIn (primeira pessoa, humano e com palavras-chave)",
  "post_autoridade": "Texto pronto para publicar no LinkedIn mostrando domínio prático e gerando engajamento de recrutadores"
}}"""
    conteudo = chamar_llm_seguro("Responda apenas com JSON válido em português do Brasil.", prompt, temperature=0.4)
    if conteudo:
        try:
            return json.loads(conteudo.replace("```json", "").replace("```", "").strip())
        except Exception:
            pass
    return {
        "headlines": [
            f"{objetivo} | {habilidades.split(',')[0].strip() if habilidades else 'Resultados & Processos'}",
            f"Especialista em {objetivo} • Foco em Eficiência e Indicadores",
            f"{objetivo} | Experiência Prática em {habilidades[:60] if habilidades else 'Gestão e Execução'}"
        ],
        "sobre_otimizado": (
            f"Atuo como {objetivo}, com foco em transformar demandas operacionais em resultados mensuráveis.\n\n"
            f"Principais competências: {habilidades or objetivo}.\n\n"
            f"{resumo or 'Busco novos desafios onde possa contribuir com organização, agilidade e entrega consistente.'}"
        ),
        "post_autoridade": (
            f"Nos últimos projetos atuando com {contexto or objetivo}, percebi 3 pontos que fazem toda diferença no resultado final:\n\n"
            f"1️⃣ Clareza de processo antes da execução.\n"
            f"2️⃣ Acompanhamento diário de indicadores simples.\n"
            f"3️⃣ Comunicação direta entre quem executa e quem decide.\n\n"
            f"Na sua área, qual desses 3 costuma ser o maior gargalo? 👇"
        )
    }


# Health Check & Status Multi-LLM
@app.get("/api/health")
def health_check():
    llm_ativo = any(bool(os.getenv(k)) for k in ("DEEPSEEK_API_KEY", "GROQ_API_KEY", "OPENAI_API_KEY", "GEMINI_API_KEY"))
    return {
        "status": "ok",
        "llm_ativo": llm_ativo,
        "banco": "postgresql" if database.IS_POSTGRES else "sqlite"
    }


# Visão Geral Unificada do Candidato (1 chamada para KPIs do Dashboard)
@app.get("/api/dashboard-summary")
def dashboard_summary(current_email: str = Depends(get_current_user)):
    resumo = database.obter_resumo_dashboard(current_email)
    return resumo


# Histórico de Currículos Sob Medida por Vaga (career-ops / Resume-Matcher)
@app.get("/api/curriculos-adaptados")
def get_curriculos_adaptados(current_email: str = Depends(get_current_user)):
    return {"itens": database.listar_curriculos_adaptados(current_email)}


@app.post("/api/curriculos-adaptados")
async def post_curriculo_adaptado(request: Request, current_email: str = Depends(get_current_user)):
    data = await request.json()
    item = database.salvar_curriculo_adaptado(
        email=current_email,
        titulo_vaga=data.get("titulo_vaga", "Vaga"),
        empresa=data.get("empresa", ""),
        match_score=int(data.get("match_score") or 0),
        dados_cv=data.get("dados") or {},
    )
    return {"item": item}


@app.delete("/api/curriculos-adaptados/{item_id}")
def delete_curriculo_adaptado(item_id: int, current_email: str = Depends(get_current_user)):
    ok = database.deletar_curriculo_adaptado(current_email, item_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Versão não encontrada.")
    return {"message": "Versão removida."}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("server:app", host="0.0.0.0", port=8000, reload=True)
