import { Hono } from 'hono'
import { simulador, type FabricaAdaptador } from './adaptador.ts'
import type { Db } from './db.ts'
import { tratarErros } from './erros.ts'
import { criarRepo, type Repo } from './repo.ts'
import { rotasAnuncios } from './rotas/anuncios.ts'
import { rotasCanais } from './rotas/canais.ts'
import { rotasLotes } from './rotas/lotes.ts'
import { rotasVinculos } from './rotas/vinculos.ts'

export interface Ctx { db: Db; repo: Repo; agora: () => Date; adaptador: FabricaAdaptador }
export interface Opcoes { agora?: () => Date; adaptador?: FabricaAdaptador }

export function createApp(db: Db, o: Opcoes = {}) {
  const app = new Hono()
  tratarErros(app)
  const ctx: Ctx = { db, repo: criarRepo(db), agora: o.agora ?? (() => new Date()), adaptador: o.adaptador ?? simulador() }
  rotasAnuncios(app, ctx)
  rotasCanais(app, ctx)
  rotasLotes(app, ctx)
  rotasVinculos(app, ctx)
  return app
}
