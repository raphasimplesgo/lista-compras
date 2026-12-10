'use strict';

/* ===== Dados (localStorage) =====
   db = { versao, listas: [ { id, nome, categorias: [ { id, nome, icone, itens: [ { id, nome, detalhes, imagem, marcado } ] } ] } ] }
   A ordem das categorias é o roteiro da loja. Categorias com nome repetido (ex.: "HIGIENE PESSOAL 1/2/3") são independentes. */
const CHAVE = 'lista-compras-v1';
let db = carregar();

function carregar() {
  try {
    const j = JSON.parse(localStorage.getItem(CHAVE));
    if (j && Array.isArray(j.listas)) return j;
  } catch (e) { /* dados corrompidos: começa vazio */ }
  return { versao: 1, listas: [] };
}

function salvar() {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(db));
  } catch (e) {
    aviso('Não foi possível salvar (armazenamento cheio). Faça um backup e remova imagens.');
  }
}

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/* ===== Utilitários de DOM ===== */
function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  for (const f of filhos.flat()) {
    if (f == null || f === false) continue;
    el.append(f.nodeType ? f : document.createTextNode(f));
  }
  return el;
}

const app = document.getElementById('app');
function tela(...nos) { app.replaceChildren(...nos.flat()); window.scrollTo(0, 0); }

function aviso(msg) {
  const el = h('div', { class: 'aviso' }, msg);
  document.body.append(el);
  setTimeout(() => el.remove(), 3000);
}

function folha(opcoes) {
  const fundo = h('div', { class: 'folha-fundo', onclick: (e) => { if (e.target === fundo) fundo.remove(); } },
    h('div', { class: 'folha' }, opcoes.map((o) =>
      h('button', { class: o.perigo ? 'perigo' : '', onclick: () => { fundo.remove(); o.acao(); } }, o.texto))));
  document.body.append(fundo);
}

function topo(titulo, { voltar, menu, busca, sub } = {}) {
  return h('div', { class: 'topo' },
    voltar ? h('button', { class: 'btn-icone', 'aria-label': 'Voltar', onclick: () => voltar() }, '←') : null,
    h('div', { class: 'titulo' }, h('h1', {}, titulo), sub ? h('small', {}, sub) : null),
    busca ? h('button', { class: 'btn-icone', 'aria-label': 'Buscar', onclick: busca }, '🔍') : null,
    menu ? h('button', { class: 'btn-icone', 'aria-label': 'Menu', onclick: menu }, '⋮') : null);
}

function ir(rota) { location.hash = rota; }

/* ===== Roteador (hash) ===== */
window.addEventListener('hashchange', rotear);
function rotear() {
  const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (p.length === 0) return telaListas();
  if (p[0] === 'nova') return telaNovaLista();
  if (p[0] === 'lista' && p[1]) {
    const lista = db.listas.find((l) => l.id === p[1]);
    if (!lista) return ir('');
    if (p[2] === 'item' && p[3] === 'novo') return telaItem(lista, null);
    if (p[2] === 'item' && p[3]) return telaItem(lista, p[3]);
    return telaItens(lista);
  }
  ir('');
}

/* ===== Tela 1: Listas ===== */
function telaListas() {
  vista = null;
  const cartoes = db.listas.map((l) => {
    const todos = l.categorias.flatMap((c) => c.itens);
    const pend = todos.filter((i) => !i.marcado).length;
    const pct = todos.length ? Math.round(((todos.length - pend) / todos.length) * 100) : 0;
    return h('button', { class: 'cartao-lista', onclick: () => ir(`/lista/${l.id}`) },
      l.nome, h('small', {}, `${pend} pendente(s) de ${todos.length}`),
      h('span', { class: 'barra-card' }, h('i', { style: `width:${pct}%` })));
  });
  tela(
    topo('Minhas listas', { menu: menuGeral }),
    h('div', { class: 'conteudo' },
      cartoes.length ? cartoes : h('div', { class: 'vazio' }, 'Nenhuma lista ainda.', h('br'), 'Toque em “+ Nova Lista” ou importe um backup pelo menu ⋮.')),
    h('button', { class: 'fab', onclick: () => ir('/nova') }, '+ Nova Lista'));
}

function menuGeral() {
  folha([
    { texto: 'Exportar backup (JSON)', acao: exportar },
    { texto: 'Importar backup (JSON)', acao: () => document.getElementById('arquivo-importar').click() }
  ]);
}

/* ===== Tela 2: Nova lista ===== */
function telaNovaLista() {
  const nome = h('input', { type: 'text', id: 'nome', placeholder: 'Ex.: Atacadão', autocomplete: 'off' });
  const gravar = () => {
    const n = nome.value.trim();
    if (!n) return aviso('Informe o nome da lista.');
    const lista = { id: uid(), nome: n, categorias: [] };
    db.listas.push(lista);
    salvar();
    location.replace(`#/lista/${lista.id}`);
  };
  tela(
    topo('Nova Lista', { voltar: () => history.back() }),
    h('div', { class: 'conteudo' },
      h('fieldset', {}, h('legend', {}, 'Nova Lista'), h('label', { for: 'nome' }, 'Nome'), nome),
      h('div', { class: 'acoes' }, h('button', { class: 'btn primario', onclick: gravar }, 'Salvar Lista'))));
  nome.focus();
}

/* ===== Tela 3: Itens da lista ===== */
// Estado de busca/filtro da tela de itens. Volta ao padrão ao sair da lista (telaListas).
let vista = null;

function telaItens(lista) {
  if (!vista || vista.listaId !== lista.id) vista = { listaId: lista.id, busca: '', modo: 'todos', aberta: false };

  const todos = lista.categorias.flatMap((c) => c.itens);
  const qtdMarcados = todos.filter((i) => i.marcado).length;
  const qtdPendentes = todos.length - qtdMarcados;

  const corpo = h('div', {});
  const pintaCorpo = () => {
    const termo = semAcento(vista.busca.trim());
    const filtrando = !!termo || vista.modo !== 'todos';
    const blocos = lista.categorias.map((cat) => {
      const feitos = cat.itens.filter((i) => i.marcado).length;
      const visiveis = cat.itens.filter((i) =>
        (vista.modo === 'todos' || (vista.modo === 'marcados') === i.marcado) &&
        (!termo || semAcento(i.nome).includes(termo)));
      // com busca ou filtro ativo, só aparecem as categorias que têm item correspondente
      if (filtrando && !visiveis.length) return null;
      const ordenados = [...visiveis.filter((i) => !i.marcado), ...visiveis.filter((i) => i.marcado)];
      const completa = cat.itens.length > 0 && feitos === cat.itens.length;
      return h('section', {},
        h('div', { class: 'secao-titulo' + (completa ? ' completa' : '') },
          h('span', { class: 'nome-secao' }, `${cat.icone ? cat.icone + ' ' : ''}${cat.nome}`),
          h('span', { class: 'contador' }, `${completa ? '✓ ' : ''}${feitos}/${cat.itens.length}`)),
        ordenados.map((item) => linhaItem(lista, item)));
    }).filter(Boolean);

    let conteudo = blocos;
    if (!blocos.length) {
      conteudo = [filtrando
        ? h('div', { class: 'vazio' }, h('span', { class: 'emoji' }, '🔍'), 'Nenhum item encontrado.', h('br'), 'Tente outro termo ou troque o filtro.')
        : h('div', { class: 'vazio' }, h('span', { class: 'emoji' }, '🛒'), 'Lista vazia.', h('br'), 'Toque em “+ Adicionar” para cadastrar o primeiro item.')];
    }
    corpo.replaceChildren(...conteudo);
  };

  const campo = h('input', { type: 'text', id: 'busca', placeholder: 'Buscar item…', autocomplete: 'off', value: vista.busca });
  campo.addEventListener('input', () => { vista.busca = campo.value; pintaCorpo(); });
  const barraBusca = h('div', { class: 'barra-busca' }, campo);
  barraBusca.hidden = !vista.aberta;

  const qtds = { todos: todos.length, pendentes: qtdPendentes, marcados: qtdMarcados };
  const botoes = [['todos', 'Todos'], ['pendentes', 'Pendentes'], ['marcados', 'Marcados']].map(([modo, texto]) => {
    const b = h('button', { class: 'filtro' + (vista.modo === modo ? ' ativo' : ''), onclick: () => {
      vista.modo = modo;
      botoes.forEach((x) => x.classList.toggle('ativo', x === b));
      pintaCorpo();
    } }, texto, h('span', { class: 'qtd' }, String(qtds[modo])));
    return b;
  });

  const alternaBusca = () => {
    vista.aberta = !vista.aberta;
    barraBusca.hidden = !vista.aberta;
    if (vista.aberta) campo.focus();
    else { vista.busca = ''; campo.value = ''; pintaCorpo(); }
  };

  const pct = todos.length ? Math.round((qtdMarcados / todos.length) * 100) : 0;
  pintaCorpo();
  tela(
    h('div', { class: 'cabecalho' },
      topo(lista.nome, {
        voltar: () => ir(''), menu: () => menuLista(lista), busca: alternaBusca,
        sub: todos.length ? `${qtdMarcados} de ${todos.length} comprados` : 'Nenhum item ainda'
      }),
      barraBusca,
      h('div', { class: 'filtros' }, botoes),
      h('div', { class: 'progresso' }, h('i', { style: `width:${pct}%` }))),
    corpo,
    h('button', { class: 'fab', onclick: () => ir(`/lista/${lista.id}/item/novo`) }, '+ Adicionar'));
}

function linhaItem(lista, item) {
  const alternar = () => {
    item.marcado = !item.marcado;
    salvar();
    const y = window.scrollY;
    telaItens(lista);
    window.scrollTo(0, y);
  };
  const matiz = ([...item.nome].reduce((a, c) => a + c.charCodeAt(0), 0) * 7) % 360;
  return h('div', { class: 'item' + (item.marcado ? ' marcado' : '') },
    h('button', { class: 'miniatura' + (item.imagem ? ' com-img' : ''), style: `--h:${matiz}`, 'aria-label': 'Detalhes do item', onclick: () => ir(`/lista/${lista.id}/item/${item.id}`) },
      item.imagem ? h('img', { src: item.imagem, alt: '' }) : (item.nome.trim().charAt(0).toUpperCase() || '•')),
    h('div', { class: 'nome', onclick: alternar }, item.nome),
    h('button', { class: 'marca', 'aria-label': item.marcado ? 'Desmarcar' : 'Marcar', onclick: alternar }));
}

function menuLista(lista) {
  folha([
    { texto: 'Desmarcar todos os itens', acao: () => {
        if (!confirm('Desmarcar todos os itens desta lista?')) return;
        lista.categorias.forEach((c) => c.itens.forEach((i) => { i.marcado = false; }));
        salvar(); telaItens(lista);
      } },
    { texto: 'Renomear lista', acao: () => {
        const n = (prompt('Novo nome da lista:', lista.nome) || '').trim();
        if (!n) return;
        lista.nome = n; salvar(); telaItens(lista);
      } },
    { texto: 'Exportar backup (JSON)', acao: exportar },
    { texto: 'Excluir lista', perigo: true, acao: () => {
        if (!confirm(`Excluir a lista “${lista.nome}” e todos os itens?`)) return;
        db.listas = db.listas.filter((l) => l.id !== lista.id);
        salvar(); ir('');
      } }
  ]);
}

/* ===== Tela 4: Adicionar / detalhes do item (editar e excluir) ===== */
function telaItem(lista, itemId) {
  let cat = null, item = null;
  if (itemId) {
    for (const c of lista.categorias) {
      const i = c.itens.find((x) => x.id === itemId);
      if (i) { cat = c; item = i; }
    }
    if (!item) return ir(`/lista/${lista.id}`);
  }
  let imagem = item ? item.imagem : '';

  const selCat = h('select', { id: 'cat' },
    h('option', { value: '' }, 'Selecione a categoria…'),
    lista.categorias.map((c) => h('option', { value: c.id }, c.nome)));
  if (cat) selCat.value = cat.id;
  const novaCat = h('input', { type: 'text', id: 'nova-cat', placeholder: 'Ou digite uma nova categoria', autocomplete: 'off' });
  const desc = h('input', { type: 'text', id: 'desc', autocomplete: 'off', value: item ? item.nome : '' });
  const det = h('textarea', { id: 'det' }, item ? item.detalhes : '');
  const previa = h('div', { class: 'previa' });
  const arq = h('input', { type: 'file', accept: 'image/*', hidden: true });
  const btnRemover = h('button', { class: 'btn', type: 'button', onclick: () => { imagem = ''; limpaEscolha(); pintaPrevia(); } }, 'Remover');

  const pintaPrevia = () => {
    previa.replaceChildren(imagem ? h('img', { src: imagem, alt: '' }) : '🖼');
    btnRemover.hidden = !imagem;
  };
  pintaPrevia();
  arq.addEventListener('change', async () => {
    if (!arq.files[0]) return;
    try { imagem = await reduzirImagem(arq.files[0]); limpaEscolha(); pintaPrevia(); }
    catch (e) { aviso('Não consegui ler essa imagem.'); }
  });

  // --- sugestão de ícones ---
  const statusSug = h('div', { class: 'status-sug' });
  const sugestoes = h('div', { class: 'sugestoes' });
  const campoBusca = h('input', { type: 'text', id: 'busca-icone', placeholder: 'Buscar outro ícone (pode ser em inglês)', autocomplete: 'off' });
  let escolhido = '', imagemAntes = imagem, tokenBusca = 0, timer = null;

  const marcaEscolhido = () => [...sugestoes.children].forEach((b) => b.classList.toggle('ativa', b.getAttribute('data-id') === escolhido));
  function limpaEscolha() { escolhido = ''; marcaEscolhido(); }

  async function escolher(id) {
    if (escolhido === id) {            // toque de novo: desfaz e volta à imagem anterior
      imagem = imagemAntes; limpaEscolha(); pintaPrevia(); return;
    }
    try {
      const dados = await baixarIcone(id);
      if (!escolhido) imagemAntes = imagem;
      imagem = dados; escolhido = id; pintaPrevia(); marcaEscolhido();
    } catch (e) { aviso('Sem conexão para baixar o ícone.'); }
  }

  async function sugerir(texto) {
    const token = ++tokenBusca;
    const consultas = consultasIcone(texto);
    if (!consultas.length) { sugestoes.replaceChildren(); statusSug.textContent = ''; return; }
    statusSug.textContent = 'Buscando ícones…';
    try {
      const respostas = await Promise.all(consultas.map(buscarIcones));
      if (token !== tokenBusca) return;     // chegou resposta de uma busca antiga
      const ids = [...new Set(respostas.flat())].slice(0, 12);
      statusSug.textContent = ids.length ? 'Toque para escolher o ícone:' : 'Nenhuma sugestão. Tente outro termo (pode ser em inglês).';
      sugestoes.replaceChildren(...ids.map((id) =>
        h('button', { class: 'sug' + (id === escolhido ? ' ativa' : ''), type: 'button', 'data-id': id, 'aria-label': id.split(':')[1], onclick: () => escolher(id) },
          h('img', { src: urlIcone(id), alt: '' }))));
    } catch (e) {
      if (token !== tokenBusca) return;
      sugestoes.replaceChildren();
      statusSug.textContent = 'Sem conexão para buscar ícones.';
    }
  }

  const agenda = (texto) => { clearTimeout(timer); timer = setTimeout(() => sugerir(texto), 500); };
  campoBusca.addEventListener('input', () => agenda(campoBusca.value));
  // busca automática só ao cadastrar item novo, e só se não houver busca manual em andamento
  desc.addEventListener('input', () => { if (!item && !campoBusca.value.trim()) agenda(desc.value); });

  const gravar = () => {
    const nome = desc.value.trim();
    if (!nome) return aviso('Informe a descrição do item.');
    let destino = null;
    const nomeNovo = novaCat.value.trim();
    if (nomeNovo) {
      // mesmo nome (sem diferenciar maiúsculas) reaproveita a categoria existente
      destino = lista.categorias.find((c) => c.nome.toLowerCase() === nomeNovo.toLowerCase());
      if (!destino) { destino = { id: uid(), nome: nomeNovo, icone: '', itens: [] }; lista.categorias.push(destino); }
    } else {
      destino = lista.categorias.find((c) => c.id === selCat.value);
    }
    if (!destino) return aviso('Escolha uma categoria ou digite uma nova.');

    if (item) {
      Object.assign(item, { nome, detalhes: det.value.trim(), imagem });
      if (destino !== cat) {
        cat.itens = cat.itens.filter((i) => i !== item);
        destino.itens.push(item);
      }
    } else {
      destino.itens.push({ id: uid(), nome, detalhes: det.value.trim(), imagem, marcado: false });
    }
    salvar();
    history.back();
  };

  const excluir = () => {
    if (!confirm(`Excluir o item “${item.nome}”?`)) return;
    cat.itens = cat.itens.filter((i) => i !== item);
    salvar();
    history.back();
  };

  tela(
    topo(item ? 'Detalhes do item' : 'Novo item', { voltar: () => history.back() }),
    h('div', { class: 'conteudo' },
      h('fieldset', {}, h('legend', {}, 'Item'),
        h('label', { for: 'cat' }, 'Categoria'), selCat,
        h('label', { for: 'nova-cat' }, 'Nova Categoria'), novaCat,
        h('label', { for: 'desc' }, 'Descrição'), desc,
        statusSug, sugestoes, campoBusca,
        h('label', { for: 'det' }, 'Detalhes'), det,
        h('label', {}, 'Ícone / imagem'),
        h('div', { class: 'imagem-area' }, previa,
          h('button', { class: 'btn', type: 'button', onclick: () => arq.click() }, 'Escolher imagem'),
          btnRemover),
        arq),
      h('div', { class: 'acoes' },
        h('button', { class: 'btn primario', onclick: gravar }, item ? 'Salvar alterações' : 'Salvar Item'),
        item ? h('button', { class: 'btn perigo', onclick: excluir }, 'Excluir') : null)));
}

/* ===== Sugestão de ícones (Iconify, coleção Noto: emojis coloridos) ===== */
const ICONES_API = 'https://api.iconify.design';

// português (sem acento, minúsculas) -> termo de busca em inglês
const DICIONARIO = {
  'refrigerante': 'cup with straw', 'energetico': 'bottle', 'suco': 'beverage box', 'agua': 'potable water', 'cerveja': 'beer', 'vinho': 'wine',
  'cafe': 'hot beverage', 'filtro': 'hot beverage', 'cha': 'teacup', 'leite': 'milk', 'leite coco': 'coconut', 'coco': 'coconut', 'iogurte': 'milk',
  'achocolatado': 'chocolate', 'chocolate': 'chocolate', 'biscoito': 'cookie', 'bolacha': 'cookie', 'chiclete': 'candy', 'bala': 'candy', 'doce': 'candy',
  'pacoca': 'peanuts', 'amendoim': 'peanuts', 'gelatina': 'custard', 'bolo': 'cake', 'torta': 'cake',
  'arroz': 'rice', 'feijao': 'beans', 'sal': 'salt', 'tempero': 'salt', 'oregano': 'herb', 'macarrao': 'spaghetti', 'massa': 'spaghetti', 'lasanha': 'spaghetti',
  'miojo': 'steaming bowl', 'granola': 'bowl with spoon', 'cereal': 'bowl with spoon', 'molho': 'tomato', 'ketchup': 'tomato', 'maionese': 'jar',
  'vinagre': 'jar', 'pote': 'jar', 'oleo': 'oil', 'azeite': 'olive', 'azeitona': 'olive', 'farinha': 'sheaf of rice', 'fermento': 'sheaf of rice', 'trigo': 'sheaf of rice',
  'milho': 'corn', 'canjica': 'corn', 'ervilha': 'pea', 'pipoca': 'popcorn', 'salgadinho': 'french fries',
  'queijo': 'cheese', 'requeijao': 'cheese', 'manteiga': 'butter', 'presunto': 'cut of meat', 'ovo': 'egg', 'pao': 'bread', 'torrada': 'bread',
  'carne': 'meat', 'bacon': 'bacon', 'frango': 'chicken', 'linguica': 'hot dog', 'calabresa': 'hot dog', 'salsicha': 'hot dog',
  'peixe': 'fish', 'pescado': 'fish', 'sardinha': 'fish', 'hamburguer': 'hamburger', 'nuggets': 'poultry leg', 'pizza': 'pizza', 'sorvete': 'ice cream', 'polpa': 'ice cream',
  'alface': 'leafy green', 'repolho': 'leafy green', 'couve': 'leafy green', 'batata': 'potato', 'cebola': 'onion', 'alho': 'garlic', 'cenoura': 'carrot',
  'pimentao': 'bell pepper', 'tomate': 'tomato', 'chuchu': 'cucumber', 'abobrinha': 'cucumber',
  'banana': 'banana', 'maca': 'apple', 'mamao': 'mango', 'laranja': 'tangerine', 'caqui': 'tangerine', 'limao': 'lemon', 'melao': 'melon', 'melancia': 'watermelon',
  'uva': 'grapes', 'morango': 'strawberry',
  'shampoo': 'lotion', 'condicionador': 'lotion', 'desodorante': 'lotion', 'perfume': 'lotion', 'sabonete': 'soap', 'sabao': 'soap', 'detergente': 'soap', 'desinfetante': 'soap',
  'escova': 'toothbrush', 'dente': 'tooth', 'dental': 'tooth', 'barbeador': 'razor', 'barbear': 'razor', 'fralda': 'baby',
  'higienico': 'roll of paper', 'papel': 'roll of paper', 'guardanapo': 'roll of paper', 'esponja': 'sponge', 'vassoura': 'broom', 'balde': 'bucket',
  'lixo': 'wastebasket', 'lixeira': 'wastebasket', 'inseticida': 'mosquito', 'amaciante': 'shirt', 'vanish': 'shirt', 'chinelo': 'sandal',
  'lampada': 'light bulb', 'pilha': 'battery', 'vela': 'candle', 'copo': 'cup', 'colher': 'spoon', 'canudo': 'straw', 'saco': 'shopping bag', 'sacola': 'shopping bag',
  'dipirona': 'pill', 'remedio': 'pill', 'curativo': 'adhesive bandage', 'soro': 'syringe'
};

function semAcento(t) {
  return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

// Termos de busca para um texto: traduz palavras conhecidas (em ordem de aparição);
// sem nenhuma tradução, usa o próprio texto (serve para quem digita em inglês).
function consultasIcone(texto) {
  const limpo = semAcento(texto).replace(/[^a-z0-9]+/g, ' ').trim();
  if (!limpo) return [];
  const junto = ` ${limpo} `;
  const achados = [];
  for (const chave of Object.keys(DICIONARIO)) {
    for (const suf of [' ', 's ', 'es ']) {
      const pos = junto.indexOf(` ${chave}${suf}`);
      if (pos >= 0) { achados.push({ pos, tam: chave.length, termo: DICIONARIO[chave] }); break; }
    }
  }
  achados.sort((a, b) => a.pos - b.pos || b.tam - a.tam);
  const termos = [...new Set(achados.map((a) => a.termo))].slice(0, 3);
  return termos.length ? termos : [limpo.slice(0, 40)];
}

function urlIcone(id) {
  const [prefixo, nome] = id.split(':');
  return `${ICONES_API}/${prefixo}/${nome}.svg`;
}

async function buscarIcones(termo) {
  const r = await fetch(`${ICONES_API}/search?query=${encodeURIComponent(termo)}&prefixes=noto&limit=8`);
  if (!r.ok) throw new Error('busca');
  return (await r.json()).icons || [];
}

// Baixa o SVG e devolve como data URL, para ficar guardado no item e funcionar offline.
async function baixarIcone(id) {
  const r = await fetch(urlIcone(id));
  if (!r.ok) throw new Error('download');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(await r.text());
}

// Reduz a imagem para caber no armazenamento do navegador.
function reduzirImagem(arquivo, max = 160) {
  return new Promise((ok, falha) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const e = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * e));
      c.height = Math.max(1, Math.round(img.height * e));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); falha(new Error('imagem inválida')); };
    img.src = url;
  });
}

/* ===== Exportar / importar ===== */
function exportar() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `lista-compras-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  aviso('Backup exportado.');
}

document.getElementById('arquivo-importar').addEventListener('change', async (e) => {
  const arquivo = e.target.files[0];
  e.target.value = '';
  if (!arquivo) return;
  try {
    const j = JSON.parse(await arquivo.text());
    if (!j || !Array.isArray(j.listas)) throw new Error('formato');
    const qtd = j.listas.length;
    if (!confirm(`Importar ${qtd} lista(s)? Elas serão ADICIONADAS às listas atuais.`)) return;
    for (const l of j.listas) {
      // gera ids novos para não colidir com listas existentes
      db.listas.push({
        id: uid(),
        nome: String(l.nome || 'Lista importada'),
        categorias: (l.categorias || []).map((c) => ({
          id: uid(), nome: String(c.nome || ''), icone: String(c.icone || ''),
          itens: (c.itens || []).map((i) => ({
            id: uid(), nome: String(i.nome || ''), detalhes: String(i.detalhes || ''),
            imagem: String(i.imagem || ''), marcado: !!i.marcado
          }))
        }))
      });
    }
    salvar();
    aviso(`${qtd} lista(s) importada(s).`);
    rotear();
  } catch (err) {
    aviso('Arquivo inválido. Use um backup exportado por este app.');
  }
});

/* ===== Início ===== */
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
rotear();
