import { useState, useEffect } from 'react';
import { ScanBarcode, ShoppingCart, ListFilter, Store, Plus, Check, ArrowLeft, Trash2, AlertTriangle, Link2 } from 'lucide-react';
import Scanner from './scanner';

const API_URL = 'https://app-compras-j7on.onrender.com'; // <-- Confirma aqui o teu link do Render

export default function App() {
  const [mercados, setMercados] = useState([]);
  const [mercadoAtual, setMercadoAtual] = useState(null);
  const [aba, setAba] = useState('lista');

  const [listaCompras, setListaCompras] = useState([]);
  const [novoItemLista, setNovoItemLista] = useState('');
  const [timersRemocao, setTimersRemocao] = useState({});

  const [catalogo, setCatalogo] = useState([]);
  const [pesquisaCatalogo, setPesquisaCatalogo] = useState('');

  const [aLerCodigo, setALerCodigo] = useState(false);
  const [codigoLido, setCodigoLido] = useState(null);
  const [modoNovoManual, setModoNovoManual] = useState(false);
  const [resultadoProduto, setResultadoProduto] = useState(null);

  const [precoAtualInput, setPrecoAtualInput] = useState('');
  const [novoNome, setNovoNome] = useState('');
  const [novaQtd, setNovaQtd] = useState('1');
  const [novaUnidade, setNovaUnidade] = useState('kg');
  const [mensagemSucesso, setMensagemSucesso] = useState('');

  const [aAssociarExistente, setAAssociarExistente] = useState(false);
  const [pesquisaAssociar, setPesquisaAssociar] = useState('');
  const [artigoSelecionadoAssociar, setArtigoSelecionadoAssociar] = useState(null);

  const [popupInflacao, setPopupInflacao] = useState(null);
  const [popupEliminar, setPopupEliminar] = useState(false);

  useEffect(() => {
    fetch(`${API_URL}/mercados`).then(r => r.json()).then(d => { if (Array.isArray(d)) setMercados(d); });
    carregarLista();
    carregarCatalogo();
  }, []);

  const carregarLista = () => {
    fetch(`${API_URL}/lista`).then(r => r.json()).then(d => { if (Array.isArray(d)) setListaCompras(d); });
  };

  const carregarCatalogo = () => {
    fetch(`${API_URL}/catalogo`).then(r => r.json()).then(d => { if (Array.isArray(d)) setCatalogo(d); });
  };

  const limparEstadosFormulario = () => {
    setPrecoAtualInput('');
    setNovoNome('');
    setNovaQtd('1');
    setNovaUnidade('kg');
    setMensagemSucesso('');
    setAAssociarExistente(false);
    setArtigoSelecionadoAssociar(null);
    setPesquisaAssociar('');
    setPopupInflacao(null);
    setPopupEliminar(false);
  };

  const handleCodigoLido = async (codigo) => {
    setALerCodigo(false);
    setModoNovoManual(false);
    setCodigoLido(codigo);
    limparEstadosFormulario();

    const res = await fetch(`${API_URL}/referencias/${codigo}`);
    const dados = await res.json();
    setResultadoProduto(dados);
  };

  const handleAbrirArtigoCatalogo = async (artigoId) => {
    setModoNovoManual(false);
    setCodigoLido(null);
    limparEstadosFormulario();

    const res = await fetch(`${API_URL}/artigos/${artigoId}`);
    const dados = await res.json();
    setResultadoProduto(dados);
  };

  const handleAbrirNovoManual = () => {
    setCodigoLido(null);
    setModoNovoManual(true);
    limparEstadosFormulario();
    setResultadoProduto({ encontrado: false });
  };

  const handleGuardarPreco = async (e) => {
    e.preventDefault();
    if (!precoAtualInput) return;

    const precoNum = parseFloat(precoAtualInput.replace(',', '.'));
    const res = await fetch(`${API_URL}/precos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        artigo_id: resultadoProduto.item.artigo_id,
        mercado_id: mercadoAtual.id,
        preco_pago: precoNum,
        qtd_unidade: resultadoProduto.item.qtd_unidade,
        forcar_reset: false
      })
    });
    const data = await res.json();

    if (data.status === 'inflacao') {
      setPopupInflacao({ preco_pago: precoNum, preco_unitario: data.preco_unitario });
      return;
    }

    setMensagemSucesso('Preço registado com sucesso!');
    carregarCatalogo();
    const resAtualizado = await fetch(`${API_URL}/artigos/${resultadoProduto.item.artigo_id}`);
    setResultadoProduto(await resAtualizado.json());
    setPrecoAtualInput('');
  };

  const confirmarInflacao = async (aceitar) => {
    if (aceitar && popupInflacao) {
      await fetch(`${API_URL}/precos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artigo_id: resultadoProduto.item.artigo_id,
          mercado_id: mercadoAtual.id,
          preco_pago: popupInflacao.preco_pago,
          qtd_unidade: resultadoProduto.item.qtd_unidade,
          forcar_reset: true
        })
      });
      setMensagemSucesso('Valores atualizados para a nova realidade!');
      carregarCatalogo();
      const resAtualizado = await fetch(`${API_URL}/artigos/${resultadoProduto.item.artigo_id}`);
      setResultadoProduto(await resAtualizado.json());
    }
    setPopupInflacao(null);
    setPrecoAtualInput('');
  };

  const handleCriarOuAssociarProduto = async (e) => {
    e.preventDefault();
    if (!precoAtualInput) return;
    const precoNum = parseFloat(precoAtualInput.replace(',', '.'));
    const qtdNum = parseFloat(novaQtd.replace(',', '.'));

    if (artigoSelecionadoAssociar) {
      await fetch(`${API_URL}/referencias/associar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo_barras: codigoLido,
          artigo_id: artigoSelecionadoAssociar.id,
          qtd_unidade: qtdNum
        })
      });

      await fetch(`${API_URL}/precos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artigo_id: artigoSelecionadoAssociar.id,
          mercado_id: mercadoAtual.id,
          preco_pago: precoNum,
          qtd_unidade: qtdNum,
          forcar_reset: false
        })
      });

      setMensagemSucesso(`Associado a "${artigoSelecionadoAssociar.nome}"!`);
    } else {
      if (!novoNome) return;
      await fetch(`${API_URL}/artigos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          codigo_barras: codigoLido,
          nome: novoNome,
          qtd_unidade: qtdNum,
          unidade: novaUnidade,
          mercado_id: mercadoAtual.id,
          preco_pago: precoNum
        })
      });
      setMensagemSucesso('Produto novo guardado!');
    }

    carregarCatalogo();
    setTimeout(() => {
      setResultadoProduto(null);
      setModoNovoManual(false);
    }, 1500);
  };

  const handleEliminarProduto = async () => {
    await fetch(`${API_URL}/artigos/${resultadoProduto.item.artigo_id}`, { method: 'DELETE' });
    setPopupEliminar(false);
    setResultadoProduto(null);
    carregarCatalogo();
  };

  const handleAdicionarLista = async (e) => {
    e.preventDefault();
    if (!novoItemLista.trim()) return;
    await fetch(`${API_URL}/lista`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nome_item: novoItemLista })
    });
    setNovoItemLista('');
    carregarLista();
  };

  const toggleItemLista = (item) => {
    if (item.riscado) {
      clearTimeout(timersRemocao[item.id]);
      setListaCompras(prev =>
        prev.map(i => (i.id === item.id ? { ...i, riscado: false, aDesaparecer: false } : i))
      );
      return;
    }

    setListaCompras(prev =>
      prev.map(i => (i.id === item.id ? { ...i, riscado: true } : i))
    );

    const timerId = setTimeout(() => {
      setListaCompras(prev =>
        prev.map(i => (i.id === item.id ? { ...i, aDesaparecer: true } : i))
      );

      setTimeout(async () => {
        await fetch(`${API_URL}/lista/${item.id}`, { method: 'DELETE' });
        setListaCompras(prev => prev.filter(i => i.id !== item.id));
      }, 700);
    }, 5300);

    setTimersRemocao(prev => ({ ...prev, [item.id]: timerId }));
  };

  // ECRÃ 1: ESCOLHA DO SUPERMERCADO
  if (!mercadoAtual) {
    return (
      <div className="min-h-screen bg-slate-100 p-6 flex flex-col justify-center">
        <div className="max-w-md mx-auto w-full bg-white rounded-3xl shadow-lg p-6">
          <div className="flex justify-center mb-4 text-blue-600">
            <Store size={56} />
          </div>
          <h1 className="text-3xl font-extrabold text-center text-slate-800 mb-2">
            Onde está a fazer compras?
          </h1>
          <p className="text-center text-slate-500 text-lg mb-6">
            Toque no supermercado atual:
          </p>

          <div className="space-y-3">
            {mercados.map((m) => (
              <button
                key={m.id}
                onClick={() => setMercadoAtual(m)}
                className="w-full py-5 px-6 bg-blue-600 hover:bg-blue-700 text-white text-2xl font-bold rounded-2xl shadow transition text-center"
              >
                {m.nome}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ECRÃ 2: DETALHE DO PRODUTO / NOVO PRODUTO / ASSOCIAR
  if (resultadoProduto) {
    const precoUnitarioDigitado = precoAtualInput && resultadoProduto.encontrado
      ? (parseFloat(precoAtualInput.replace(',', '.')) / resultadoProduto.item.qtd_unidade).toFixed(2)
      : null;

    const catalogoAssociarFiltrado = catalogo.filter(p =>
      p.nome.toLowerCase().includes(pesquisaAssociar.toLowerCase())
    );

    return (
      <div className="min-h-screen bg-slate-100 p-4 pb-24">
        <div className="flex justify-between items-center mb-4">
          <button
            onClick={() => { setResultadoProduto(null); setModoNovoManual(false); }}
            className="flex items-center gap-2 text-xl font-bold text-slate-700 bg-white px-4 py-3 rounded-xl shadow"
          >
            <ArrowLeft size={28} /> Voltar
          </button>

          {resultadoProduto.encontrado && (
            <button
              onClick={() => setPopupEliminar(true)}
              className="flex items-center gap-2 text-lg font-bold text-white bg-red-600 hover:bg-red-700 px-4 py-3 rounded-xl shadow"
            >
              <Trash2 size={24} /> Eliminar
            </button>
          )}
        </div>

        {popupInflacao && (
          <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-5 shadow-2xl border-4 border-amber-500">
              <div className="flex justify-center text-amber-500">
                <AlertTriangle size={56} />
              </div>
              <h3 className="text-2xl font-black text-center text-slate-900">
                Parece que os preços estão a subir!
              </h3>
              <p className="text-lg text-center text-slate-600">
                O preço registado (<strong>{popupInflacao.preco_unitario}€/{resultadoProduto.item.unidade}</strong>) é mais caro que os 4 anteriores. Pretende atualizar o valor?
              </p>
              <div className="space-y-3 pt-2">
                <button
                  onClick={() => confirmarInflacao(true)}
                  className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white text-xl font-bold rounded-2xl shadow"
                >
                  Sim, atualizar valor
                </button>
                <button
                  onClick={() => confirmarInflacao(false)}
                  className="w-full py-4 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xl font-bold rounded-2xl"
                >
                  Não, ignorar
                </button>
              </div>
            </div>
          </div>
        )}

        {popupEliminar && (
          <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-6 max-w-sm w-full space-y-5 shadow-2xl border-4 border-red-600">
              <div className="flex justify-center text-red-600">
                <Trash2 size={56} />
              </div>
              <h3 className="text-2xl font-black text-center text-slate-900">
                Eliminar produto?
              </h3>
              <p className="text-lg text-center text-slate-600">
                Quer mesmo eliminar <strong>{resultadoProduto.item.nome}</strong> da base de dados?
              </p>
              <div className="space-y-3 pt-2">
                <button
                  onClick={handleEliminarProduto}
                  className="w-full py-4 bg-red-600 hover:bg-red-700 text-white text-xl font-bold rounded-2xl shadow"
                >
                  Sim, eliminar artigo
                </button>
                <button
                  onClick={() => setPopupEliminar(false)}
                  className="w-full py-4 bg-slate-200 hover:bg-slate-300 text-slate-800 text-xl font-bold rounded-2xl"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        )}

        {mensagemSucesso && (
          <div className="bg-green-600 text-white text-2xl font-bold p-5 rounded-2xl text-center mb-4">
            {mensagemSucesso}
          </div>
        )}

        {resultadoProduto.encontrado ? (
          <div className="bg-white rounded-3xl shadow-lg p-6 space-y-6">
            <div>
              {codigoLido && <span className="text-sm font-semibold text-slate-400">REF: {codigoLido}</span>}
              <h2 className="text-3xl font-extrabold text-slate-900">{resultadoProduto.item.nome}</h2>
              <p className="text-xl text-slate-600">
                Embalagem: <strong>{resultadoProduto.item.qtd_unidade} {resultadoProduto.item.unidade}</strong>
              </p>
            </div>

            {resultadoProduto.top4 && resultadoProduto.top4.length > 0 ? (
              <div className="space-y-3">
                {resultadoProduto.top4.map((registo, index) => {
                  const estilos = [
                    { bg: 'bg-green-100 border-green-600 text-green-900', label: 'MELHOR PREÇO' },
                    { bg: 'bg-yellow-100 border-yellow-500 text-yellow-900', label: 'PREÇO MÉDIO' },
                    { bg: 'bg-yellow-100 border-yellow-500 text-yellow-900', label: 'PREÇO MÉDIO' },
                    { bg: 'bg-red-100 border-red-600 text-red-900', label: 'MAIS CARO' }
                  ];
                  const atual = estilos[index] || estilos[3];

                  return (
                    <div
                      key={registo.id}
                      className={`${atual.bg} border-l-8 p-4 rounded-xl flex justify-between items-center`}
                    >
                      <div>
                        <p className="font-extrabold text-base">{atual.label}</p>
                        <p className="text-sm opacity-90">{registo.mercado}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-2xl font-black block">
                          {Number(registo.preco_pago).toFixed(2)}€
                        </span>
                        <span className="text-xs font-bold opacity-80">
                          ({Number(registo.preco_unitario).toFixed(2)}€/{resultadoProduto.item.unidade})
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="bg-amber-50 text-amber-800 p-4 rounded-xl text-lg">
                Ainda sem preços registados. Insira o preço abaixo!
              </p>
            )}

            <form onSubmit={handleGuardarPreco} className="pt-4 border-t border-slate-200 space-y-4">
              <label className="block text-xl font-bold text-slate-800">
                Preço hoje no {mercadoAtual.nome} (€):
              </label>
              <input
                type="number"
                step="0.01"
                placeholder="Ex: 2.49"
                value={precoAtualInput}
                onChange={(e) => setPrecoAtualInput(e.target.value)}
                className="w-full text-3xl font-bold p-4 border-2 border-slate-300 rounded-2xl focus:border-blue-600 outline-none"
              />

              {precoUnitarioDigitado && (
                <div className="bg-blue-50 p-4 rounded-xl text-center">
                  <p className="text-2xl font-black text-blue-800">
                    Embalagem: {Number(precoAtualInput.replace(',', '.')).toFixed(2)} €
                  </p>
                  <p className="text-base font-bold text-blue-600">
                    ({precoUnitarioDigitado} € / {resultadoProduto.item.unidade})
                  </p>
                </div>
              )}

              <button
                type="submit"
                className="w-full py-5 bg-blue-600 hover:bg-blue-700 text-white text-2xl font-bold rounded-2xl shadow-lg"
              >
                Guardar Preço Atual
              </button>
            </form>
          </div>
        ) : (
          <form onSubmit={handleCriarOuAssociarProduto} className="bg-white rounded-3xl shadow-lg p-6 space-y-5">
            <h2 className="text-2xl font-extrabold text-slate-900">
              {modoNovoManual ? 'Novo Produto a Granel' : 'Nova Referência Detetada'}
            </h2>
            {codigoLido && <p className="text-slate-500">Código: {codigoLido}</p>}

            {/* OPÇÃO DE ASSOCIAR A PRODUTO EXISTENTE (SÓ APARECE SE VEIO DE CÓDIGO DE BARRAS) */}
            {codigoLido && catalogo.length > 0 && (
              <div className="bg-blue-50 p-4 rounded-2xl border border-blue-200 space-y-3">
                {!artigoSelecionadoAssociar ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setAAssociarExistente(!aAssociarExistente)}
                       className="flex items-center justify-center gap-2 w-full text-blue-700 font-extrabold text-lg underline"
                    >
                      <Link2 size={22} />
                      <span>
                        {aAssociarExistente ? 'Criar como produto novo' : 'Associar a produto já existente'}
                      </span>
                    </button>

                    {aAssociarExistente && (
                      <div className="space-y-2 pt-2">
                        <input
                          type="text"
                          placeholder="Procurar na tabela..."
                          value={pesquisaAssociar}
                          onChange={(e) => setPesquisaAssociar(e.target.value)}
                          className="w-full p-3 rounded-xl border border-blue-300 bg-white text-lg"
                        />
                        <div className="max-h-48 overflow-y-auto space-y-2">
                          {catalogoAssociarFiltrado.map((art) => (
                            <button
                              type="button"
                              key={art.id}
                              onClick={() => {
                                setArtigoSelecionadoAssociar(art);
                                setNovaUnidade(art.unidade);
                                setAAssociarExistente(false);
                              }}
                              className="w-full text-left p-3 bg-white hover:bg-blue-100 rounded-xl font-bold text-slate-800 border border-slate-200"
                            >
                              {art.nome} ({art.unidade})
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="flex items-center justify-between bg-white p-3 rounded-xl border border-blue-400">
                    <div>
                      <span className="text-xs font-bold text-blue-600 block">A associar a:</span>
                      <span className="text-lg font-extrabold text-slate-900">
                        {artigoSelecionadoAssociar.nome}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setArtigoSelecionadoAssociar(null)}
                      className="text-sm font-bold text-red-600 underline"
                    >
                      Desfazer
                    </button>
                  </div>
                )}
              </div>
            )}

            {!artigoSelecionadoAssociar && (
              <div>
                <label className="block text-lg font-bold text-slate-700 mb-1">
                  Nome do Produto:
                </label>
                <input
                  type="text"
                  required
                  placeholder={modoNovoManual ? 'Ex: Cenouras' : 'Ex: Líquido da Loiça'}
                  value={novoNome}
                  onChange={(e) => setNovoNome(e.target.value)}
                  className="w-full text-xl p-4 border-2 border-slate-300 rounded-xl"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-lg font-bold text-slate-700 mb-1">
                  Peso / Volume:
                </label>
                <input
                  type="number"
                  step="0.001"
                  required
                  value={novaQtd}
                  onChange={(e) => setNovaQtd(e.target.value)}
                  className="w-full text-xl p-4 border-2 border-slate-300 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-lg font-bold text-slate-700 mb-1">
                  Unidade:
                </label>
                <select
                  value={novaUnidade}
                  disabled={!!artigoSelecionadoAssociar}
                  onChange={(e) => setNovaUnidade(e.target.value)}
                  className="w-full text-xl p-4 border-2 border-slate-300 rounded-xl bg-white disabled:bg-slate-100"
                >
                  <option value="kg">Quilos (kg)</option>
                  <option value="L">Litros (L)</option>
                  <option value="un">Unidade (un)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-lg font-bold text-slate-700 mb-1">
                Preço no {mercadoAtual.nome} (€):
              </label>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Ex: 1.49"
                value={precoAtualInput}
                onChange={(e) => setPrecoAtualInput(e.target.value)}
                className="w-full text-2xl font-bold p-4 border-2 border-slate-300 rounded-xl"
              />
            </div>

            <button
              type="submit"
              className="w-full py-5 bg-green-600 hover:bg-green-700 text-white text-2xl font-bold rounded-2xl shadow-lg"
            >
              {artigoSelecionadoAssociar ? 'Associar e Guardar Preço' : 'Guardar Novo Produto'}
            </button>
          </form>
        )}
      </div>
    );
  }
  // ECRÃ 3: APP PRINCIPAL
  const catalogoFiltrado = catalogo.filter(p =>
    p.nome.toLowerCase().includes(pesquisaCatalogo.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-slate-100 pb-28">
      <div className="bg-blue-700 text-white p-4 shadow-md flex justify-between items-center">
        <div>
          <p className="text-xs uppercase tracking-wider text-blue-200">Supermercado Atual</p>
          <h1 className="text-2xl font-extrabold">{mercadoAtual.nome}</h1>
        </div>
        <button
          onClick={() => setMercadoAtual(null)}
          className="bg-blue-800 px-4 py-2 rounded-xl text-sm font-bold border border-blue-400"
        >
          Mudar Loja
        </button>
      </div>

      {aLerCodigo && (
        <Scanner
          onScanSuccess={handleCodigoLido}
          onClose={() => setALerCodigo(false)}
        />
      )}

      {aba === 'lista' && (
        <div className="p-4 space-y-6 max-w-lg mx-auto">
          <button
            onClick={() => setALerCodigo(true)}
            className="w-full py-6 bg-emerald-600 hover:bg-emerald-700 text-white rounded-3xl shadow-xl flex flex-col items-center justify-center gap-2 transition"
          >
            <ScanBarcode size={48} />
            <span className="text-2xl font-black">LER CÓDIGO DE BARRAS</span>
            <span className="text-emerald-100 text-base">Verificar se é boa compra</span>
          </button>

          <form onSubmit={handleAdicionarLista} className="flex gap-2">
            <input
              type="text"
              placeholder="Escrever produto na lista..."
              value={novoItemLista}
              onChange={(e) => setNovoItemLista(e.target.value)}
              className="flex-1 text-xl p-4 rounded-2xl border-2 border-slate-300 bg-white"
            />
            <button
              type="submit"
              className="bg-blue-600 text-white px-6 rounded-2xl font-bold flex items-center justify-center"
            >
              <Plus size={32} />
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-xl font-extrabold text-slate-700">
              Lista de Compras ({listaCompras.filter(i => !i.riscado).length})
            </h2>
            {listaCompras.map((item) => (
              <div
                key={item.id}
                onClick={() => toggleItemLista(item)}
                className={`p-5 rounded-2xl shadow flex items-center justify-between cursor-pointer transition-all duration-700 ${
                  item.aDesaparecer
                    ? 'opacity-0 scale-90 -translate-x-4 bg-green-100'
                    : item.riscado
                    ? 'bg-slate-200 opacity-60 line-through'
                    : 'bg-white'
                }`}
              >
                <div>
                  <span className="text-2xl font-semibold text-slate-800 block">
                    {item.nome_item}
                  </span>
                  {item.riscado && !item.aDesaparecer && (
                    <span className="text-xs font-bold text-red-600 no-underline inline-block mt-1">
                      A remover em 6s... (toque para cancelar)
                    </span>
                  )}
                </div>
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center border-2 ${
                    item.riscado
                      ? 'bg-green-600 border-green-600 text-white'
                      : 'border-slate-300'
                  }`}
                >
                  {item.riscado && <Check size={24} />}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {aba === 'catalogo' && (
        <div className="p-4 space-y-4 max-w-lg mx-auto">
          <button
            onClick={handleAbrirNovoManual}
            className="w-full py-4 bg-blue-600 hover:bg-blue-700 text-white text-xl font-bold rounded-2xl shadow flex items-center justify-center gap-2"
          >
            <Plus size={28} /> Novo Produto (Sem Código / Granel)
          </button>

          <input
            type="text"
            placeholder="Procurar produto..."
            value={pesquisaCatalogo}
            onChange={(e) => setPesquisaCatalogo(e.target.value)}
            className="w-full text-xl p-4 rounded-2xl border-2 border-slate-300 bg-white shadow-sm"
          />

          <div className="space-y-3">
            {catalogoFiltrado.map((prod) => (
              <div
                key={prod.id}
                onClick={() => handleAbrirArtigoCatalogo(prod.id)}
                className="bg-white p-5 rounded-2xl shadow space-y-2 cursor-pointer"
              >
                <div className="flex justify-between items-start">
                  <h3 className="text-xl font-extrabold text-slate-900">{prod.nome}</h3>
                  <span className="text-sm bg-slate-100 px-2 py-1 rounded font-bold text-slate-600">
                    {prod.qtd_padrao} {prod.unidade}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 text-center">
                  <div className="bg-green-100 p-2 rounded-xl">
                    <p className="text-xs font-bold text-green-800">MELHOR PREÇO</p>
                    <p className="text-xl font-black text-green-900">
                      {prod.pago_min ? `${Number(prod.pago_min).toFixed(2)}€` : '-'}
                    </p>
                    {prod.preco_min && (
                      <p className="text-xs font-semibold text-green-800">
                        ({Number(prod.preco_min).toFixed(2)}€/{prod.unidade})
                      </p>
                    )}
                  </div>
                  <div className="bg-red-100 p-2 rounded-xl">
                    <p className="text-xs font-bold text-red-800">MAIS CARO</p>
                    <p className="text-xl font-black text-red-900">
                      {prod.pago_max ? `${Number(prod.pago_max).toFixed(2)}€` : '-'}
                    </p>
                    {prod.preco_max && (
                      <p className="text-xs font-semibold text-red-800">
                        ({Number(prod.preco_max).toFixed(2)}€/{prod.unidade})
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="fixed bottom-0 inset-x-0 bg-white border-t-2 border-slate-200 flex shadow-lg">
        <button
          onClick={() => setAba('lista')}
          className={`flex-1 py-4 flex flex-col items-center gap-1 font-extrabold text-lg ${
            aba === 'lista' ? 'text-blue-600 bg-blue-50' : 'text-slate-500'
          }`}
        >
          <ShoppingCart size={28} />
          <span>Lista &amp; Leitor</span>
        </button>

        <button
          onClick={() => setAba('catalogo')}
          className={`flex-1 py-4 flex flex-col items-center gap-1 font-extrabold text-lg ${
            aba === 'catalogo' ? 'text-blue-600 bg-blue-50' : 'text-slate-500'
          }`}
        >
          <ListFilter size={28} />
          <span>Tabela Preços</span>
        </button>
      </div>
    </div>
  );
}