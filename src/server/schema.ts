import type { Db } from './db.ts'

export { semear } from './semente.ts'

export function criarTabelas(db: Db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS canal (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL UNIQUE,
      regras TEXT NOT NULL CHECK (json_valid(regras)),
      falha_pct INTEGER NOT NULL DEFAULT 0 CHECK (falha_pct BETWEEN 0 AND 100)
    );
    CREATE TABLE IF NOT EXISTS produto (
      id INTEGER PRIMARY KEY,
      sku TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      marca TEXT NOT NULL,
      categoria TEXT NOT NULL,
      gtin TEXT UNIQUE,
      preco INTEGER NOT NULL CHECK (preco > 0),
      atributos TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(atributos))
    );
    CREATE TABLE IF NOT EXISTS anuncio (
      id INTEGER PRIMARY KEY,
      canal_id INTEGER NOT NULL REFERENCES canal(id),
      produto_id INTEGER REFERENCES produto(id),
      codigo TEXT NOT NULL,
      titulo TEXT NOT NULL,
      descricao TEXT NOT NULL,
      preco INTEGER NOT NULL CHECK (preco > 0),
      status TEXT NOT NULL CHECK (status IN ('rascunho', 'ativo', 'pausado')),
      gtin TEXT,
      fotos TEXT NOT NULL CHECK (json_valid(fotos)),
      atributos TEXT NOT NULL CHECK (json_valid(atributos)),
      ignorado INTEGER NOT NULL DEFAULT 0 CHECK (ignorado IN (0, 1)),
      versao INTEGER NOT NULL DEFAULT 1,
      atualizado_em TEXT NOT NULL,
      UNIQUE (canal_id, codigo),
      UNIQUE (canal_id, produto_id)
    );
    CREATE INDEX IF NOT EXISTS anuncio_produto ON anuncio (produto_id);
    CREATE TABLE IF NOT EXISTS lote (
      id INTEGER PRIMARY KEY,
      nome TEXT NOT NULL,
      criado_em TEXT NOT NULL,
      desfaz_id INTEGER UNIQUE REFERENCES lote(id)
    );
    CREATE TABLE IF NOT EXISTS lote_item (
      id INTEGER PRIMARY KEY,
      lote_id INTEGER NOT NULL REFERENCES lote(id),
      anuncio_id INTEGER NOT NULL REFERENCES anuncio(id),
      campo TEXT NOT NULL CHECK (campo IN ('preco', 'status', 'titulo')),
      antes TEXT NOT NULL,
      depois TEXT NOT NULL,
      estado TEXT NOT NULL DEFAULT 'pendente' CHECK (estado IN ('pendente', 'enviando', 'ok', 'falhou', 'recusado', 'conflito')),
      mensagem TEXT,
      tentativas INTEGER NOT NULL DEFAULT 0,
      enviado_em TEXT,
      UNIQUE (lote_id, anuncio_id)
    );
    CREATE INDEX IF NOT EXISTS lote_item_estado ON lote_item (lote_id, estado);
    CREATE INDEX IF NOT EXISTS lote_item_anuncio ON lote_item (anuncio_id);
    CREATE TABLE IF NOT EXISTS historico (
      id INTEGER PRIMARY KEY,
      anuncio_id INTEGER NOT NULL REFERENCES anuncio(id) ON DELETE CASCADE,
      em TEXT NOT NULL,
      texto TEXT NOT NULL,
      lote_id INTEGER REFERENCES lote(id)
    );
    CREATE INDEX IF NOT EXISTS historico_anuncio ON historico (anuncio_id, id);
  `)
}
