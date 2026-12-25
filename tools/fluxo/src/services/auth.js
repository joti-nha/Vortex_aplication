// Conta do Fluxo dentro do site: é o perfil do Vortex (código de 1 a 6 dígitos), sem e-mail nem senha.
import { CORES } from '../config/theme';
import { COL, atualizar, lerDoc, salvar } from './firestore';

// O banco do Fluxo deixa listar as contas. Por isso o ID não é o código do perfil, e sim um
// derivado lento dele: o mesmo código dá sempre o mesmo ID, mas o ID não mostra o código.
const RODADAS = 300000;
async function idDoCodigo(codigo) {
  const texto = new TextEncoder();
  const chave = await crypto.subtle.importKey('raw', texto.encode(codigo), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: texto.encode('vortex-fluxo'), iterations: RODADAS }, chave, 128);
  return 'vx_' + Array.from(new Uint8Array(bits), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Abre a conta do perfil; na primeira vez, cria
export async function entrarComPerfil({ code, name }) {
  const id = await idDoCodigo(code);
  const nome = name || 'Jogador';
  const conta = await lerDoc(`${COL.usuarios}/${id}`);
  if (!conta) {
    const nova = { usuario: id, nome, cor: CORES[parseInt(id.slice(3, 5), 16) % 9], papel: 'jogador', provedor: 'vortex', recentes: [], criadoEm: Date.now() };
    await salvar(`${COL.usuarios}/${id}`, nova);
    return nova;
  }
  if (conta.nome !== nome) await atualizar(`${COL.usuarios}/${id}`, { nome });
  return { usuario: id, nome, cor: conta.cor, papel: 'jogador', provedor: 'vortex' };
}

// Packs que o usuário escolheu usar. null = nunca escolheu (todos os publicados ficam ativos)
export async function lerPacksAtivos(usuario) {
  const conta = await lerDoc(`${COL.usuarios}/${usuario}`);
  return conta && Array.isArray(conta.packsAtivos) ? conta.packsAtivos : null;
}

export async function salvarPacksAtivos(usuario, ids) {
  await atualizar(`${COL.usuarios}/${usuario}`, { packsAtivos: ids });
}

export async function registrarRecente(usuario, codigo) {
  const conta = await lerDoc(`${COL.usuarios}/${usuario}`);
  if (!conta) return;
  const recentes = [codigo, ...(conta.recentes || []).filter((c) => c !== codigo)].slice(0, 12);
  await atualizar(`${COL.usuarios}/${usuario}`, { recentes });
}
