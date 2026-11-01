import fs from 'node:fs';
import path from 'node:path';
import { abrirSqlite } from './sqlite.js';
import { abrirMysql } from './mysql.js';

export async function abrirBD(cfg) {
  if (cfg.motor === 'sqlite') {
    fs.mkdirSync(path.dirname(cfg.sqlite), { recursive: true });
    if (cfg.reiniciar) for (const s of ['', '-wal', '-shm']) fs.rmSync(cfg.sqlite + s, { force: true });
    return abrirSqlite(cfg.sqlite);
  }
  return abrirMysql(cfg.mysql);
}
