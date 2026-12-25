import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator, ScrollView, Modal } from 'react-native';
import Icone from '@expo/vector-icons/MaterialCommunityIcons';
import Logo from '../components/Logo';
import { C } from '../config/theme';
import { AssetMini } from '../components/AssetMini';
import { assetsDe, carregarMeusAssets, carregarNotificacoes, marcarLida, resumoAsset } from '../services/assets';
import { COL, apagar, consultar, lerDoc, listar, salvar } from '../services/firestore';
import { gerarCodigo, gerarId } from '../utils/util';

const CAMADAS_PADRAO = ['Cenário', 'Desenhos', 'Tokens'];

// Tela inicial da aba Mapas: os mapas do perfil, atalhos (assets e packs) e as mesas
export default function Inicio({ usuario, onAbrirMesa, onMeusAssets, onPacks, onCriarMapa }) {
  const [codigo, setCodigo] = useState('');
  const [nomeMesa, setNomeMesa] = useState('');
  const [mapas, setMapas] = useState([]);
  const [mesas, setMesas] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState('');
  const [confirmar, setConfirmar] = useState(null);
  const [notificacoes, setNotificacoes] = useState([]);
  const [verNotif, setVerNotif] = useState(false);

  async function carregarNotif() {
    try {
      setNotificacoes(await carregarNotificacoes(usuario.usuario, false));
    } catch (e) {}
  }
  useEffect(() => {
    carregarNotif();
    const t = setInterval(carregarNotif, 20000);
    return () => clearInterval(t);
  }, []);

  const naoLidas = notificacoes.filter((n) => !n.lida);

  function abrirNotificacao(n) {
    if (!n.lida) {
      marcarLida(n.id);
      setNotificacoes((l) => l.map((x) => (x.id === n.id ? { ...x, lida: true } : x)));
    }
    setVerNotif(false);
    if (n.tipo === 'revisao') onPacks('meus');
  }

  async function carregar() {
    setCarregando(true);
    try {
      const [minhas, conta, assets] = await Promise.all([
        consultar(COL.mesas, 'criador', usuario.usuario),
        lerDoc(`${COL.usuarios}/${usuario.usuario}`),
        carregarMeusAssets(usuario.usuario),
      ]);
      setMapas(assets.filter((a) => a.tipo === 'mapa').sort((a, b) => (b.atualizadoEm || b.criadoEm || 0) - (a.atualizadoEm || a.criadoEm || 0)));
      const minhasIds = new Set(minhas.map((m) => m.id));
      const recentes = ((conta && conta.recentes) || []).filter((c) => !minhasIds.has(c));
      const outras = (await Promise.all(recentes.map((c) => lerDoc(`${COL.mesas}/${c}`).catch(() => null)))).filter(Boolean);
      setMesas(
        [...minhas.map((m) => ({ ...m, papel: 'Mestre' })), ...outras.map((m) => ({ ...m, papel: 'Jogador' }))].sort(
          (a, b) => (b.criadoEm || 0) - (a.criadoEm || 0)
        )
      );
      setErro('');
    } catch (e) {
      setErro('Não foi possível carregar seus mapas e mesas.');
    }
    setCarregando(false);
  }

  useEffect(() => {
    carregar();
  }, []);

  async function criar() {
    setOcupado(true);
    setErro('');
    try {
      const cod = gerarCodigo();
      await salvar(`${COL.mesas}/${cod}`, {
        nome: nomeMesa.trim() || `Mesa de ${usuario.nome}`,
        criador: usuario.usuario,
        mestre: usuario.nome,
        mapUrl: '',
        mapW: 1400,
        mapH: 1000,
        grade: true,
        tamGrade: 70,
        snap: true,
        criadoEm: Date.now(),
      });
      await Promise.all(
        CAMADAS_PADRAO.map((n, i) =>
          salvar(`${COL.mesas}/${cod}/camadas/${gerarId()}`, { nome: n, ordem: i, visivel: true, travada: false })
        )
      );
      setNomeMesa('');
      onAbrirMesa(cod);
    } catch (e) {
      setErro('Não foi possível criar a mesa.');
    }
    setOcupado(false);
  }

  async function entrarPorCodigo() {
    const cod = codigo.trim().toUpperCase();
    if (cod.length < 4) return setErro('Código inválido.');
    setOcupado(true);
    setErro('');
    try {
      const mesa = await lerDoc(`${COL.mesas}/${cod}`);
      if (!mesa) setErro('Mesa não encontrada.');
      else {
        setCodigo('');
        onAbrirMesa(cod);
      }
    } catch (e) {
      setErro('Erro de conexão.');
    }
    setOcupado(false);
  }

  // o primeiro toque na lixeira pede confirmação; o segundo, em até 2,5 s, exclui
  function confirmou(id) {
    if (confirmar === id) return true;
    setConfirmar(id);
    setTimeout(() => setConfirmar((c) => (c === id ? null : c)), 2500);
    return false;
  }

  // só mapas feitos aqui abrem no editor; os importados (imagem) ficam em Meus assets
  const abrirMapa = (m) => ((m.itens || []).some((i) => i.type === 'tiles') ? onCriarMapa(m) : onMeusAssets('mapa'));

  async function excluirMapa(m) {
    if (!confirmou(m.id)) return;
    try {
      await apagar(`${assetsDe(usuario.usuario)}/${m.id}`);
      setMapas((l) => l.filter((x) => x.id !== m.id));
    } catch (e) {
      setErro('Não foi possível excluir o mapa.');
    }
    setConfirmar(null);
  }

  async function excluirMesa(m) {
    if (!confirmou(m.id)) return;
    setOcupado(true);
    try {
      const base = `${COL.mesas}/${m.id}`;
      const [cams, its] = await Promise.all([listar(`${base}/camadas`), listar(`${base}/itens`)]);
      await Promise.all([
        ...cams.map((x) => apagar(`${base}/camadas/${x.id}`)),
        ...its.map((x) => apagar(`${base}/itens/${x.id}`)),
      ]);
      await apagar(base);
      setMesas((l) => l.filter((x) => x.id !== m.id));
    } catch (e) {
      setErro('Não foi possível excluir a mesa.');
    }
    setConfirmar(null);
    setOcupado(false);
  }

  const lixeira = (id, rotulo, acao) => (
    <TouchableOpacity onPress={acao} style={s.lixeira} accessibilityLabel={confirmar === id ? 'Confirmar exclusão' : rotulo}>
      <Icone name={confirmar === id ? 'check-bold' : 'trash-can-outline'} size={18} color={confirmar === id ? C.perigo : C.suave} />
    </TouchableOpacity>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={s.topo}>
        <Logo tamanho={34} id="logoTopo" />
        <View style={{ flex: 1 }}>
          <Text style={s.marca}>Criador de mapas</Text>
          <Text style={s.perfilNome} numberOfLines={1}>Fluxo · {usuario.nome}</Text>
        </View>
        <TouchableOpacity style={s.icone} onPress={carregar} accessibilityLabel="Atualizar">
          <Icone name="refresh" size={22} color={C.suave} />
        </TouchableOpacity>
        <TouchableOpacity style={s.icone} onPress={() => setVerNotif(true)} accessibilityLabel="Notificações">
          <Icone name={naoLidas.length ? 'bell-ring-outline' : 'bell-outline'} size={22} color={naoLidas.length ? C.destaque2 : C.suave} />
          {naoLidas.length > 0 && (
            <View style={s.badge}>
              <Text style={s.badgeTxt}>{naoLidas.length > 9 ? '9+' : naoLidas.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={s.conteudo} keyboardShouldPersistTaps="handled">
        <TouchableOpacity style={s.novo} onPress={() => onCriarMapa()}>
          <Icone name="map-plus" size={24} color="#fff" />
          <Text style={s.novoTxt}>Criar mapa</Text>
        </TouchableOpacity>
        <View style={s.linha}>
          {[
            { rot: 'Meus assets', icone: 'treasure-chest', acao: () => onMeusAssets() },
            { rot: 'Packs', icone: 'package-variant', acao: () => onPacks() },
          ].map((a) => (
            <TouchableOpacity key={a.rot} style={s.atalho} onPress={a.acao}>
              <Icone name={a.icone} size={20} color={C.destaque2} />
              <Text style={s.atalhoTit}>{a.rot}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {!!erro && <Text style={s.erro}>{erro}</Text>}

        <Text style={[s.secao, s.secaoLista]}>Seus mapas ({mapas.length})</Text>
        {carregando ? (
          <ActivityIndicator color={C.destaque2} />
        ) : mapas.length === 0 ? (
          <Text style={s.vazio}>Nenhum mapa ainda. Toque em Criar mapa para começar.</Text>
        ) : (
          mapas.map((m) => (
            <TouchableOpacity key={m.id} style={s.mesa} onPress={() => abrirMapa(m)}>
              <AssetMini asset={m} tamanho={46} />
              <View style={{ flex: 1 }}>
                <Text style={s.mesaNome} numberOfLines={1}>{m.nome}</Text>
                <Text style={s.mesaInfo}>{resumoAsset(m)}</Text>
              </View>
              {lixeira(m.id, 'Excluir mapa', () => excluirMapa(m))}
            </TouchableOpacity>
          ))
        )}

        <Text style={[s.secao, s.secaoLista]}>Mesas ({mesas.length})</Text>
        <Text style={s.explica}>Numa mesa, o grupo vê o mapa e move os tokens ao mesmo tempo.</Text>
        <View style={s.linha}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={nomeMesa}
            onChangeText={setNomeMesa}
            placeholder="Nome da nova mesa"
            placeholderTextColor={C.suave}
            onSubmitEditing={criar}
          />
          <TouchableOpacity style={s.btnPrim} onPress={criar} disabled={ocupado}>
            <Text style={s.btnTxt}>Criar</Text>
          </TouchableOpacity>
        </View>
        <View style={s.linha}>
          <TextInput
            style={[s.input, { flex: 1 }]}
            value={codigo}
            onChangeText={(t) => setCodigo(t.toUpperCase())}
            placeholder="Código da mesa"
            placeholderTextColor={C.suave}
            autoCapitalize="characters"
            maxLength={6}
            onSubmitEditing={entrarPorCodigo}
          />
          <TouchableOpacity style={s.btnSec} onPress={entrarPorCodigo} disabled={ocupado}>
            <Text style={[s.btnTxt, { color: C.destaque2 }]}>Entrar</Text>
          </TouchableOpacity>
        </View>
        {ocupado && <ActivityIndicator color={C.destaque2} />}

        {mesas.map((m) => (
          <TouchableOpacity key={m.id} style={s.mesa} onPress={() => onAbrirMesa(m.id)}>
            <View style={s.mesaIcone}>
              <Icone name={m.papel === 'Mestre' ? 'crown-outline' : 'dice-d20-outline'} size={22} color={C.destaque2} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.mesaNome} numberOfLines={1}>{m.nome}</Text>
              <Text style={s.mesaInfo}>
                {m.id} · {m.papel}
                {m.papel === 'Jogador' && m.mestre ? ` · mestre: ${m.mestre}` : ''}
              </Text>
            </View>
            {m.papel === 'Mestre' && lixeira(m.id, 'Excluir mesa', () => excluirMesa(m))}
          </TouchableOpacity>
        ))}
        {!!confirmar && <Text style={s.aviso}>Toque de novo na lixeira para excluir.</Text>}
      </ScrollView>

      <Modal visible={verNotif} transparent animationType="fade" onRequestClose={() => setVerNotif(false)}>
        <View style={s.fundoNotif}>
          <View style={s.caixaNotif}>
            <View style={[s.linha, { justifyContent: 'space-between', marginBottom: 6 }]}>
              <Text style={s.tituloNotif}>Notificações</Text>
              <TouchableOpacity onPress={() => setVerNotif(false)}>
                <Icone name="close" size={22} color={C.suave} />
              </TouchableOpacity>
            </View>
            <ScrollView>
              {notificacoes.length === 0 && <Text style={s.vazio}>Nada por aqui ainda.</Text>}
              {notificacoes.slice(0, 40).map((n) => {
                const icone =
                  n.tipo === 'pedido' ? 'inbox-arrow-down' : n.decisao === 'aprovado' ? 'check-decagram' : n.decisao === 'recusado' ? 'close-octagon-outline' : 'message-alert-outline';
                const cor = n.tipo === 'pedido' ? '#eab308' : n.decisao === 'aprovado' ? C.ok : n.decisao === 'recusado' ? C.perigo : '#f97316';
                return (
                  <TouchableOpacity key={n.id} style={[s.notif, n.lida && { opacity: 0.5 }]} onPress={() => abrirNotificacao(n)}>
                    <Icone name={icone} size={22} color={cor} />
                    <View style={{ flex: 1 }}>
                      <Text style={s.notifTxt}>{n.texto}</Text>
                      {!!n.comentario && <Text style={s.notifCom}>"{n.comentario}" — {n.por}</Text>}
                      <Text style={s.notifData}>{n.em ? new Date(n.em).toLocaleString('pt-BR') : ''}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  topo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: C.painel,
    borderBottomWidth: 1,
    borderColor: C.borda,
  },
  marca: { color: C.texto, fontWeight: '800', fontSize: 17 },
  perfilNome: { color: C.suave, fontSize: 12 },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  conteudo: { padding: 16, gap: 10, maxWidth: 640, width: '100%', alignSelf: 'center' },
  tituloNotif: { color: C.texto, fontSize: 18, fontWeight: '800' },
  novo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: C.destaque, borderRadius: 12, minHeight: 56 },
  novoTxt: { color: '#fff', fontWeight: '800', fontSize: 17 },
  atalho: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.borda, backgroundColor: C.painel },
  atalhoTit: { color: C.texto, fontWeight: '700' },
  secao: { color: C.texto, fontSize: 16, fontWeight: '700' },
  secaoLista: { marginTop: 14 },
  explica: { color: C.suave, fontSize: 13, marginTop: -6 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  input: {
    backgroundColor: C.painel2,
    borderWidth: 1,
    borderColor: C.borda,
    color: C.texto,
    borderRadius: 10,
    paddingHorizontal: 12,
    minHeight: 46,
    minWidth: 0,
    fontSize: 16,
  },
  btnPrim: { backgroundColor: C.destaque, borderRadius: 10, minHeight: 46, width: 84, alignItems: 'center', justifyContent: 'center' },
  btnSec: { borderWidth: 1, borderColor: C.destaque2, borderRadius: 10, minHeight: 46, width: 84, alignItems: 'center', justifyContent: 'center' },
  btnTxt: { color: '#fff', fontWeight: '700' },
  erro: { color: C.perigo, textAlign: 'center' },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: C.perigo,
    borderRadius: 9,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
  fundoNotif: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  caixaNotif: { width: '100%', maxWidth: 440, maxHeight: '80%', backgroundColor: C.painel, borderRadius: 16, borderWidth: 1, borderColor: C.borda, padding: 16 },
  notif: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderColor: C.borda },
  notifTxt: { color: C.texto, fontSize: 13 },
  notifCom: { color: C.suave, fontSize: 12, fontStyle: 'italic', marginTop: 3 },
  notifData: { color: C.suave, fontSize: 11, marginTop: 3 },
  vazio: { color: C.suave, textAlign: 'center', paddingVertical: 16 },
  mesa: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: C.painel,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.borda,
    padding: 10,
  },
  mesaIcone: { width: 46, height: 46, borderRadius: 10, backgroundColor: C.painel2, alignItems: 'center', justifyContent: 'center' },
  mesaNome: { color: C.texto, fontWeight: '700', fontSize: 15 },
  mesaInfo: { color: C.suave, fontSize: 12 },
  lixeira: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  aviso: { color: C.perigo, fontSize: 13, textAlign: 'center' },
});
