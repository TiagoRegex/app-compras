const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123qwe',
  database: process.env.DB_NAME || 'gestao_compras',
  ssl: process.env.DB_HOST ? { minVersion: 'TLSv1.2', rejectUnauthorized: true } : undefined
};

// 1. Listar mercados
app.get('/mercados', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    const [rows] = await conn.execute('SELECT * FROM mercados ORDER BY nome ASC');
    await conn.end();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 2. Consultar por Código de Barras
app.get('/referencias/:codigo', async (req, res) => {
  try {
    const { codigo } = req.params;
    const conn = await mysql.createConnection(dbConfig);

    const [refs] = await conn.execute(`
      SELECT r.codigo_barras, r.qtd_unidade, a.id AS artigo_id, a.nome, a.unidade
      FROM referencias r
      JOIN artigos a ON r.artigo_id = a.id
      WHERE r.codigo_barras = ?
    `, [codigo]);

    if (refs.length === 0) {
      await conn.end();
      return res.json({ encontrado: false });
    }

    const item = refs[0];
    const [top4] = await conn.execute(`
      SELECT rp.id, rp.preco_pago, rp.qtd_registada, rp.preco_unitario, m.nome AS mercado
      FROM registos_precos rp
      JOIN mercados m ON rp.mercado_id = m.id
      WHERE rp.artigo_id = ?
      ORDER BY rp.preco_unitario ASC
      LIMIT 4
    `, [item.artigo_id]);

    await conn.end();
    res.json({ encontrado: true, item, top4 });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 3. Consultar Artigo diretamente (ao clicar na Tabela de Preços, incluindo produtos a granel)
app.get('/artigos/:id', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    const [artigos] = await conn.execute('SELECT id AS artigo_id, nome, unidade, qtd_padrao AS qtd_unidade FROM artigos WHERE id = ?', [req.params.id]);
    if (artigos.length === 0) {
      await conn.end();
      return res.status(404).json({ encontrado: false });
    }

    const [top4] = await conn.execute(`
      SELECT rp.id, rp.preco_pago, rp.qtd_registada, rp.preco_unitario, m.nome AS mercado
      FROM registos_precos rp
      JOIN mercados m ON rp.mercado_id = m.id
      WHERE rp.artigo_id = ?
      ORDER BY rp.preco_unitario ASC
      LIMIT 4
    `, [req.params.id]);

    await conn.end();
    res.json({ encontrado: true, item: artigos[0], top4 });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 4. Criar Novo Artigo (com código de barras OU manual sem código para legumes/fruta)
app.post('/artigos', async (req, res) => {
  try {
    const { codigo_barras, nome, qtd_unidade, unidade, mercado_id, preco_pago } = req.body;
    const preco_unitario = (Number(preco_pago) / Number(qtd_unidade)).toFixed(2);
    const conn = await mysql.createConnection(dbConfig);

    const [resArtigo] = await conn.execute(
      'INSERT INTO artigos (nome, unidade, qtd_padrao) VALUES (?, ?, ?)',
      [nome, unidade, qtd_unidade]
    );
    const artigo_id = resArtigo.insertId;

    // Se veio de leitura de código de barras, guarda a referência
    if (codigo_barras) {
      await conn.execute(
        'INSERT INTO referencias (codigo_barras, artigo_id, qtd_unidade) VALUES (?, ?, ?)',
        [codigo_barras, artigo_id, qtd_unidade]
      );
    }

    await conn.execute(
      'INSERT INTO registos_precos (artigo_id, mercado_id, preco_pago, qtd_registada, preco_unitario) VALUES (?, ?, ?, ?, ?)',
      [artigo_id, mercado_id, preco_pago, qtd_unidade, preco_unitario]
    );

    await conn.end();
    res.json({ sucesso: true, artigo_id });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 5. Associar novo código de barras a um Artigo já existente + registar preço!
app.post('/referencias/associar', async (req, res) => {
  try {
    const { codigo_barras, artigo_id, qtd_unidade, mercado_id, preco_pago } = req.body;
    const conn = await mysql.createConnection(dbConfig);

    await conn.execute(
      'INSERT INTO referencias (codigo_barras, artigo_id, qtd_unidade) VALUES (?, ?, ?)',
      [codigo_barras, artigo_id, qtd_unidade]
    );

    await conn.end();
    // Depois de associar, chama a lógica normal de registo de preço
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 6. Registar preço num Artigo (Top 4 + Alerta Inflação)
app.post('/precos', async (req, res) => {
  try {
    const { artigo_id, mercado_id, preco_pago, qtd_unidade, forcar_reset } = req.body;
    const preco_unitario = Number((Number(preco_pago) / Number(qtd_unidade)).toFixed(2));
    const conn = await mysql.createConnection(dbConfig);

    if (forcar_reset) {
      await conn.execute('DELETE FROM registos_precos WHERE artigo_id = ?', [artigo_id]);
      await conn.execute(
        'INSERT INTO registos_precos (artigo_id, mercado_id, preco_pago, qtd_registada, preco_unitario) VALUES (?, ?, ?, ?, ?)',
        [artigo_id, mercado_id, preco_pago, qtd_unidade, preco_unitario]
      );
      await conn.end();
      return res.json({ status: 'reset_concluido' });
    }

    const [atuais] = await conn.execute(
      'SELECT id, preco_unitario FROM registos_precos WHERE artigo_id = ? ORDER BY preco_unitario ASC',
      [artigo_id]
    );

    if (atuais.length >= 4 && preco_unitario > Number(atuais[3].preco_unitario)) {
      await conn.end();
      return res.json({ status: 'inflacao', preco_unitario });
    }

    await conn.execute(
      'INSERT INTO registos_precos (artigo_id, mercado_id, preco_pago, qtd_registada, preco_unitario) VALUES (?, ?, ?, ?, ?)',
      [artigo_id, mercado_id, preco_pago, qtd_unidade, preco_unitario]
    );

    const [todos] = await conn.execute(
      'SELECT id FROM registos_precos WHERE artigo_id = ? ORDER BY preco_unitario ASC',
      [artigo_id]
    );

    if (todos.length > 4) {
      const idsParaApagar = todos.slice(4).map(r => r.id);
      await conn.query('DELETE FROM registos_precos WHERE id IN (?)', [idsParaApagar]);
    }

    await conn.end();
    res.json({ status: 'guardado' });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 7. Eliminar Artigo (e todas as suas referências e preços)
app.delete('/artigos/:id', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    await conn.execute('DELETE FROM artigos WHERE id = ?', [req.params.id]);
    await conn.end();
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 8. Tabela de Preços Geral
app.get('/catalogo', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    const [rows] = await conn.execute(`
      SELECT 
        a.id, a.nome, a.unidade, a.qtd_padrao,
        MIN(rp.preco_pago) AS pago_min,
        MAX(rp.preco_pago) AS pago_max,
        MIN(rp.preco_unitario) AS preco_min,
        MAX(rp.preco_unitario) AS preco_max
      FROM artigos a
      LEFT JOIN registos_precos rp ON a.id = rp.artigo_id
      GROUP BY a.id
      ORDER BY a.nome ASC
    `);
    await conn.end();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 9. Lista de Compras
app.get('/lista', async (req, res) => {
  const conn = await mysql.createConnection(dbConfig);
  const [rows] = await conn.execute('SELECT * FROM lista_compras ORDER BY id DESC');
  await conn.end();
  res.json(rows);
});

app.post('/lista', async (req, res) => {
  const { nome_item } = req.body;
  const conn = await mysql.createConnection(dbConfig);
  await conn.execute('INSERT INTO lista_compras (nome_item) VALUES (?)', [nome_item]);
  await conn.end();
  res.json({ sucesso: true });
});

app.delete('/lista/:id', async (req, res) => {
  const conn = await mysql.createConnection(dbConfig);
  await conn.execute('DELETE FROM lista_compras WHERE id = ?', [req.params.id]);
  await conn.end();
  res.json({ sucesso: true });
});

app.listen(3001, () => console.log('API v3 com associacao de referencias a correr'));