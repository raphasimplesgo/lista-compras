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

function topo(titulo, { voltar, menu } = {}) {
  return h('div', { class: 'topo' },
    voltar ? h('button', { class: 'btn-icone', 'aria-label': 'Voltar', onclick: () => voltar() }, '←') : null,
    h('h1', {}, titulo),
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
  const cartoes = db.listas.map((l) => {
    const todos = l.categorias.flatMap((c) => c.itens);
    const pend = todos.filter((i) => !i.marcado).length;
    return h('button', { class: 'cartao-lista', onclick: () => ir(`/lista/${l.id}`) },
      l.nome, h('small', {}, `${pend} pendente(s) de ${todos.length}`));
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
function telaItens(lista) {
  const blocos = lista.categorias.map((cat) => {
    const feitos = cat.itens.filter((i) => i.marcado).length;
    const ordenados = [...cat.itens.filter((i) => !i.marcado), ...cat.itens.filter((i) => i.marcado)];
    return h('section', {},
      h('div', { class: 'secao-titulo' },
        h('span', {}, `${cat.icone ? cat.icone + ' ' : ''}${cat.nome}`),
        h('span', { class: 'contador' }, `${feitos}/${cat.itens.length}`)),
      ordenados.map((item) => linhaItem(lista, item)));
  });
  tela(
    topo(lista.nome, { voltar: () => ir(''), menu: () => menuLista(lista) }),
    blocos.length ? blocos : h('div', { class: 'vazio' }, 'Lista vazia.', h('br'), 'Toque em “+ Adicionar” para cadastrar o primeiro item.'),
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
  return h('div', { class: 'item' + (item.marcado ? ' marcado' : '') },
    h('button', { class: 'miniatura', 'aria-label': 'Detalhes do item', onclick: () => ir(`/lista/${lista.id}/item/${item.id}`) },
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

  const pintaPrevia = () => previa.replaceChildren(imagem ? h('img', { src: imagem, alt: '' }) : '🖼');
  pintaPrevia();
  arq.addEventListener('change', async () => {
    if (!arq.files[0]) return;
    try { imagem = await reduzirImagem(arq.files[0]); pintaPrevia(); }
    catch (e) { aviso('Não consegui ler essa imagem.'); }
  });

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
        h('label', { for: 'det' }, 'Detalhes'), det,
        h('label', {}, 'Ícone / imagem'),
        h('div', { class: 'imagem-area' }, previa,
          h('button', { class: 'btn', type: 'button', onclick: () => arq.click() }, 'Escolher imagem'),
          imagem ? h('button', { class: 'btn', type: 'button', onclick: () => { imagem = ''; pintaPrevia(); } }, 'Remover') : null),
        arq),
      h('div', { class: 'acoes' },
        h('button', { class: 'btn primario', onclick: gravar }, item ? 'Salvar alterações' : 'Salvar Item'),
        item ? h('button', { class: 'btn perigo', onclick: excluir }, 'Excluir') : null)));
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
