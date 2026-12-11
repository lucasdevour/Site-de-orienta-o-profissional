import os
import sqlite3
import json
from pathlib import Path
from typing import Dict, Any, Optional, List

try:
    from dotenv import load_dotenv
    _BASE_DIR = Path(__file__).resolve().parent
    # Carrega .env e .env.local (gerado pelo neon deploy) sem sobrescrever vars do sistema
    load_dotenv(_BASE_DIR / ".env", override=False)
    load_dotenv(_BASE_DIR / ".env.local", override=False)
except ImportError:
    pass


def _normalize_pg_url(url: str) -> str:
    clean = (url or "").strip()
    if clean.startswith("postgres://"):
        return clean.replace("postgres://", "postgresql://", 1)
    return clean


DB_NAME = "monitor_vagas.db"
DATABASE_URL = _normalize_pg_url(os.getenv("DATABASE_URL") or "")
DATABASE_URL_UNPOOLED = _normalize_pg_url(os.getenv("DATABASE_URL_UNPOOLED") or "") or DATABASE_URL

IS_POSTGRES = DATABASE_URL.startswith("postgresql://")


class UnifiedCursor:
    """Wrapper unificado para SQLite e PostgreSQL (traduz ? -> %s automaticamente)."""
    def __init__(self, cursor, is_pg: bool):
        self._cur = cursor
        self._is_pg = is_pg

    def execute(self, sql: str, params: tuple = ()):
        if self._is_pg:
            sql_pg = sql.replace("?", "%s")
            self._cur.execute(sql_pg, params)
        else:
            self._cur.execute(sql, params)
        return self

    def fetchone(self):
        return self._cur.fetchone()

    def fetchall(self):
        return self._cur.fetchall()

    @property
    def lastrowid(self):
        return getattr(self._cur, "lastrowid", None)

    @property
    def rowcount(self):
        return getattr(self._cur, "rowcount", 0)


class UnifiedConnection:
    def __init__(self, dsn: Optional[str] = None):
        if IS_POSTGRES:
            import psycopg2
            from psycopg2.extras import RealDictCursor
            target_dsn = dsn or DATABASE_URL
            self._conn = psycopg2.connect(target_dsn, cursor_factory=RealDictCursor)
            self._is_pg = True
        else:
            self._conn = sqlite3.connect(DB_NAME, check_same_thread=False)
            self._conn.row_factory = sqlite3.Row
            self._is_pg = False

    def cursor(self) -> UnifiedCursor:
        return UnifiedCursor(self._conn.cursor(), self._is_pg)

    def commit(self):
        self._conn.commit()

    def close(self):
        self._conn.close()


def get_connection(direct: bool = False) -> UnifiedConnection:
    if direct and IS_POSTGRES:
        return UnifiedConnection(DATABASE_URL_UNPOOLED)
    return UnifiedConnection()


def init_db():
    # Usa conexao direta (unpooled) para DDL/migracoes conforme boas praticas Neon
    conn = get_connection(direct=True)
    cursor = conn.cursor()

    if IS_POSTGRES:
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS usuarios_web (
            email TEXT PRIMARY KEY,
            senha TEXT,
            nome TEXT,
            telefone TEXT,
            momento TEXT,
            resumo TEXT,
            experiencias TEXT,
            estado TEXT DEFAULT '',
            cidade TEXT DEFAULT '',
            termos TEXT DEFAULT '',
            alerta_freq TEXT DEFAULT 'diario',
            data_cadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS curriculos (
            id SERIAL PRIMARY KEY,
            email TEXT REFERENCES usuarios_web(email),
            dados_json TEXT,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS candidaturas (
            id SERIAL PRIMARY KEY,
            email TEXT NOT NULL REFERENCES usuarios_web(email),
            titulo TEXT NOT NULL,
            empresa TEXT DEFAULT '',
            cidade TEXT DEFAULT '',
            plataforma TEXT DEFAULT '',
            link TEXT DEFAULT '',
            match_score INTEGER DEFAULT 0,
            status TEXT DEFAULT 'salva',
            notas TEXT DEFAULT '',
            data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS portfolios_publicos (
            slug TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL REFERENCES usuarios_web(email),
            dados_publicos_json TEXT NOT NULL,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS curriculos_adaptados (
            id SERIAL PRIMARY KEY,
            email TEXT NOT NULL REFERENCES usuarios_web(email),
            titulo_vaga TEXT NOT NULL,
            empresa TEXT DEFAULT '',
            match_score INTEGER DEFAULT 0,
            dados_json TEXT NOT NULL,
            data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
    else:
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS usuarios_web (
            email TEXT PRIMARY KEY,
            senha TEXT,
            nome TEXT,
            telefone TEXT,
            momento TEXT,
            resumo TEXT,
            experiencias TEXT,
            estado TEXT DEFAULT '',
            cidade TEXT DEFAULT '',
            termos TEXT DEFAULT '',
            alerta_freq TEXT DEFAULT 'diario',
            data_cadastro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS curriculos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT,
            dados_json TEXT,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(email) REFERENCES usuarios_web(email)
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS candidaturas (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            titulo TEXT NOT NULL,
            empresa TEXT DEFAULT '',
            cidade TEXT DEFAULT '',
            plataforma TEXT DEFAULT '',
            link TEXT DEFAULT '',
            match_score INTEGER DEFAULT 0,
            status TEXT DEFAULT 'salva',
            notas TEXT DEFAULT '',
            data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(email) REFERENCES usuarios_web(email)
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS portfolios_publicos (
            slug TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            dados_publicos_json TEXT NOT NULL,
            data_atualizacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(email) REFERENCES usuarios_web(email)
        )
        ''')
        cursor.execute('''
        CREATE TABLE IF NOT EXISTS curriculos_adaptados (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            email TEXT NOT NULL,
            titulo_vaga TEXT NOT NULL,
            empresa TEXT DEFAULT '',
            match_score INTEGER DEFAULT 0,
            dados_json TEXT NOT NULL,
            data_criacao TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY(email) REFERENCES usuarios_web(email)
        )
        ''')
        for col, default in (("estado", "''"), ("cidade", "''"), ("termos", "''"), ("alerta_freq", "'diario'")):
            try:
                cursor.execute(f"ALTER TABLE usuarios_web ADD COLUMN {col} TEXT DEFAULT {default}")
            except sqlite3.OperationalError:
                pass

    conn.commit()
    conn.close()


def get_curriculo_by_email(email: str) -> Optional[Dict[str, Any]]:
    if not email:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT dados_json FROM curriculos WHERE email = ? ORDER BY data_atualizacao DESC LIMIT 1",
        (email,)
    )
    row = cursor.fetchone()
    conn.close()
    if row and row["dados_json"]:
        try:
            return json.loads(row["dados_json"])
        except Exception:
            return None
    return None


def listar_candidaturas(email: str) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        """
        SELECT id, email, titulo, empresa, cidade, plataforma, link, match_score, status, notas,
               data_criacao, data_atualizacao
        FROM candidaturas
        WHERE email = ?
        ORDER BY data_atualizacao DESC, id DESC
        """,
        (email,)
    )
    rows = [dict(r) for r in cursor.fetchall()]
    conn.close()
    return rows


def criar_candidatura(email: str, dados: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_connection()
    cursor = conn.cursor()

    link = (dados.get("link") or "").strip()
    titulo = (dados.get("titulo") or "Vaga").strip()
    empresa = (dados.get("empresa") or "Empresa").strip()

    if link:
        cursor.execute("SELECT id FROM candidaturas WHERE email = ? AND link = ?", (email, link))
    else:
        cursor.execute(
            "SELECT id FROM candidaturas WHERE email = ? AND titulo = ? AND empresa = ?",
            (email, titulo, empresa)
        )
    existente = cursor.fetchone()

    status = dados.get("status", "salva")
    if status not in ("salva", "aplicada", "entrevista", "oferta", "arquivada"):
        status = "salva"

    if existente:
        cand_id = existente["id"]
        cursor.execute(
            """
            UPDATE candidaturas
            SET match_score = ?, status = ?, notas = ?, data_atualizacao = CURRENT_TIMESTAMP
            WHERE id = ? AND email = ?
            """,
            (int(dados.get("match_score") or 0), status, dados.get("notas", ""), cand_id, email)
        )
    else:
        sql_ins = """
            INSERT INTO candidaturas (email, titulo, empresa, cidade, plataforma, link, match_score, status, notas)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        """
        if IS_POSTGRES:
            sql_ins += " RETURNING id"
        cursor.execute(
            sql_ins,
            (
                email,
                titulo,
                empresa,
                dados.get("cidade", ""),
                dados.get("plataforma", ""),
                link,
                int(dados.get("match_score") or 0),
                status,
                dados.get("notas", "")
            )
        )
        cand_id = cursor.fetchone()["id"] if IS_POSTGRES else cursor.lastrowid

    conn.commit()
    cursor.execute("SELECT * FROM candidaturas WHERE id = ?", (cand_id,))
    item = dict(cursor.fetchone())
    conn.close()
    return item


def atualizar_candidatura(email: str, cand_id: int, status: Optional[str] = None, notas: Optional[str] = None) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM candidaturas WHERE id = ? AND email = ?", (cand_id, email))
    atual = cursor.fetchone()
    if not atual:
        conn.close()
        return None

    novo_status = status if status in ("salva", "aplicada", "entrevista", "oferta", "arquivada") else atual["status"]
    novas_notas = notas if notas is not None else atual["notas"]

    cursor.execute(
        """
        UPDATE candidaturas
        SET status = ?, notas = ?, data_atualizacao = CURRENT_TIMESTAMP
        WHERE id = ? AND email = ?
        """,
        (novo_status, novas_notas, cand_id, email)
    )
    conn.commit()
    cursor.execute("SELECT * FROM candidaturas WHERE id = ?", (cand_id,))
    item = dict(cursor.fetchone())
    conn.close()
    return item


def deletar_candidatura(email: str, cand_id: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM candidaturas WHERE id = ? AND email = ?", (cand_id, email))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted


def salvar_portfolio_publico(email: str, slug: str, dados_publicos: Dict[str, Any]) -> str:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT slug FROM portfolios_publicos WHERE email = ?", (email,))
    row = cursor.fetchone()
    dados_str = json.dumps(dados_publicos, ensure_ascii=False)
    if row:
        slug_final = row["slug"]
        cursor.execute(
            "UPDATE portfolios_publicos SET dados_publicos_json = ?, data_atualizacao = CURRENT_TIMESTAMP WHERE email = ?",
            (dados_str, email)
        )
    else:
        slug_final = slug
        cursor.execute(
            "INSERT INTO portfolios_publicos (slug, email, dados_publicos_json) VALUES (?, ?, ?)",
            (slug_final, email, dados_str)
        )
    conn.commit()
    conn.close()
    return slug_final


def get_portfolio_publico(slug: str) -> Optional[Dict[str, Any]]:
    if not slug:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT slug, dados_publicos_json, data_atualizacao FROM portfolios_publicos WHERE slug = ?", (slug,))
    row = cursor.fetchone()
    conn.close()
    if not row:
        return None
    try:
        return {"slug": row["slug"], "dados": json.loads(row["dados_publicos_json"]), "atualizado_em": str(row["data_atualizacao"])}
    except Exception:
        return None


def salvar_curriculo_adaptado(email: str, titulo_vaga: str, empresa: str, match_score: int, dados_cv: Dict[str, Any]) -> Dict[str, Any]:
    conn = get_connection()
    cursor = conn.cursor()
    sql = """
        INSERT INTO curriculos_adaptados (email, titulo_vaga, empresa, match_score, dados_json)
        VALUES (?, ?, ?, ?, ?)
    """
    if IS_POSTGRES:
        sql += " RETURNING id"
    cursor.execute(
        sql,
        (email, titulo_vaga or "Vaga", empresa or "Empresa", int(match_score or 0), json.dumps(dados_cv, ensure_ascii=False))
    )
    novo_id = cursor.fetchone()["id"] if IS_POSTGRES else cursor.lastrowid
    conn.commit()
    cursor.execute("SELECT id, email, titulo_vaga, empresa, match_score, dados_json, data_criacao FROM curriculos_adaptados WHERE id = ?", (novo_id,))
    row = dict(cursor.fetchone())
    conn.close()
    row["dados"] = json.loads(row.pop("dados_json"))
    row["data_criacao"] = str(row["data_criacao"])
    return row


def listar_curriculos_adaptados(email: str) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "SELECT id, titulo_vaga, empresa, match_score, dados_json, data_criacao FROM curriculos_adaptados WHERE email = ? ORDER BY id DESC LIMIT 30",
        (email,)
    )
    itens = []
    for r in cursor.fetchall():
        d = dict(r)
        try:
            d["dados"] = json.loads(d.pop("dados_json"))
        except Exception:
            d["dados"] = {}
        d["data_criacao"] = str(d["data_criacao"])
        itens.append(d)
    conn.close()
    return itens


def deletar_curriculo_adaptado(email: str, item_id: int) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM curriculos_adaptados WHERE id = ? AND email = ?", (item_id, email))
    ok = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return ok


def obter_resumo_dashboard(email: str) -> Dict[str, Any]:
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("SELECT status, COUNT(*) as qtd FROM candidaturas WHERE email = ? GROUP BY status", (email,))
    contagem_kanban = {r["status"]: r["qtd"] for r in cursor.fetchall()}

    cursor.execute("SELECT COUNT(*) as total FROM curriculos_adaptados WHERE email = ?", (email,))
    total_adaptados = cursor.fetchone()["total"]

    cursor.execute("SELECT slug FROM portfolios_publicos WHERE email = ?", (email,))
    row_port = cursor.fetchone()
    slug_portfolio = row_port["slug"] if row_port else None

    cursor.execute("SELECT alerta_freq FROM usuarios_web WHERE email = ?", (email,))
    row_user = cursor.fetchone()
    alerta_freq = (row_user["alerta_freq"] if row_user else "diario") or "diario"

    conn.close()
    return {
        "kanban": {
            "total": sum(contagem_kanban.values()),
            "salva": contagem_kanban.get("salva", 0),
            "aplicada": contagem_kanban.get("aplicada", 0),
            "entrevista": contagem_kanban.get("entrevista", 0),
            "oferta": contagem_kanban.get("oferta", 0),
        },
        "total_curriculos_adaptados": total_adaptados,
        "portfolio_slug": slug_portfolio,
        "alerta_freq": alerta_freq,
    }
