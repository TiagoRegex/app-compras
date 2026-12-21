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

// 1. Listar todos os supermercados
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

// 2. Consultar produto pelo Código de Barras (Devolve o Top 4 ordenados do mais barato para o mais caro)
app.get('/produtos/:codigo', async (req, res) => {
  try {
    const { codigo } = req.params;
    const conn = await mysql.createConnection(dbConfig);

    const [produtos] = await conn.execute('SELECT * FROM produtos WHERE codigo_barras = ?', [codigo]);
    if (produtos.length === 0) {
      await conn.end();
      return res.json({ encontrado: false });
    }

    const [precos] = await conn.execute(`
      SELECT r.id, r.preco_unitario, r.preco_pago, r.data_registo, m.nome AS mercado
      FROM registos_precos r
      JOIN mercados m ON r.mercado_id = m.id
      WHERE r.codigo_barras = ?
      ORDER BY r.preco_unitario ASC
      LIMIT 4
    `, [codigo]);

    await conn.end();
    res.json({ encontrado: true, produto: produtos[0], top4: precos });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 3. Registar um novo produto E o primeiro preço dele
app.post('/produtos', async (req, res) => {
  try {
    const { codigo_barras, nome, qtd_unidade, unidade, mercado_id, preco_pago } = req.body;
    const preco_unitario = (Number(preco_pago) / Number(qtd_unidade)).toFixed(2);

    const conn = await mysql.createConnection(dbConfig);
    await conn.execute(
      'INSERT INTO produtos (codigo_barras, nome, qtd_unidade, unidade) VALUES (?, ?, ?, ?)',
      [codigo_barras, nome, qtd_unidade, unidade]
    );
    await conn.execute(
      'INSERT INTO registos_precos (codigo_barras, mercado_id, preco_pago, preco_unitario) VALUES (?, ?, ?, ?)',
      [codigo_barras, mercado_id, preco_pago, preco_unitario]
    );
    await conn.end();

    res.json({ sucesso: true, preco_unitario });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 4. Registar novo preço com regra de Top 4 e Alerta de Inflação
app.post('/precos', async (req, res) => {
  try {
    const { codigo_barras, mercado_id, preco_pago, qtd_unidade, forcar_reset } = req.body;
    const preco_unitario = Number((Number(preco_pago) / Number(qtd_unidade)).toFixed(2));

    const conn = await mysql.createConnection(dbConfig);

    // Se o utilizador confirmou "Sim" no pop-up de inflação: limpa os 4 antigos e insere este como 1º
    if (forcar_reset) {
      await conn.execute('DELETE FROM registos_precos WHERE codigo_barras = ?', [codigo_barras]);
      await conn.execute(
        'INSERT INTO registos_precos (codigo_barras, mercado_id, preco_pago, preco_unitario) VALUES (?, ?, ?, ?)',
        [codigo_barras, mercado_id, preco_pago, preco_unitario]
      );
      await conn.end();
      return res.json({ status: 'reset_concluido' });
    }

    // Buscar os registos atuais ordenados do mais barato para o mais caro
    const [atuais] = await conn.execute(
      'SELECT id, preco_unitario FROM registos_precos WHERE codigo_barras = ? ORDER BY preco_unitario ASC',
      [codigo_barras]
    );

    // Se já existem 4 registos e o novo é mais caro que o 4º -> devolve aviso de inflação
    if (atuais.length >= 4 && preco_unitario > Number(atuais[3].preco_unitario)) {
      await conn.end();
      return res.json({ status: 'inflacao', preco_unitario });
    }

    // Caso contrário, insere o novo preço e mantém apenas os 4 mais baratos
    await conn.execute(
      'INSERT INTO registos_precos (codigo_barras, mercado_id, preco_pago, preco_unitario) VALUES (?, ?, ?, ?)',
      [codigo_barras, mercado_id, preco_pago, preco_unitario]
    );

    const [todos] = await conn.execute(
      'SELECT id FROM registos_precos WHERE codigo_barras = ? ORDER BY preco_unitario ASC',
      [codigo_barras]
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

// 5. Eliminar um produto da base de dados (e os seus preços)
app.delete('/produtos/:codigo', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    await conn.execute('DELETE FROM produtos WHERE codigo_barras = ?', [req.params.codigo]);
    await conn.end();
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 6. Catálogo geral (Tabela Preços)
app.get('/catalogo', async (req, res) => {
  try {
    const conn = await mysql.createConnection(dbConfig);
    const [rows] = await conn.execute(`
      SELECT 
        p.codigo_barras, p.nome, p.qtd_unidade, p.unidade,
        MIN(r.preco_pago) AS pago_min,
        MAX(r.preco_pago) AS pago_max,
        MIN(r.preco_unitario) AS preco_min,
        MAX(r.preco_unitario) AS preco_max
      FROM produtos p
      LEFT JOIN registos_precos r ON p.codigo_barras = r.codigo_barras
      GROUP BY p.codigo_barras
      ORDER BY p.nome ASC
    `);

    await conn.end();
    res.json(rows);
  } catch (err) {
    res.status(500).json({ erro: err.message });
  }
});

// 7. Lista de Compras (Ler, Adicionar, Eliminar definitivamente)
app.get('/lista', async (req, res) => {
  const conn = await mysql.createConnection(dbConfig);
  const [rows] = await conn.execute('SELECT * FROM lista_compras ORDER BY id DESC');
  await conn.end();
  res.json(rows);
});

app.post('/lista', async (req, res) => {
  const { nome_item, codigo_barras } = req.body;
  const conn = await mysql.createConnection(dbConfig);
  await conn.execute('INSERT INTO lista_compras (nome_item, codigo_barras) VALUES (?, ?)', [nome_item, codigo_barras || null]);
  await conn.end();
  res.json({ sucesso: true });
});

app.delete('/lista/:id', async (req, res) => {
  const conn = await mysql.createConnection(dbConfig);
  await conn.execute('DELETE FROM lista_compras WHERE id = ?', [req.params.id]);
  await conn.end();
  res.json({ sucesso: true });
});

app.listen(3001, () => console.log('API atualizada a correr em http://localhost:3001'));
