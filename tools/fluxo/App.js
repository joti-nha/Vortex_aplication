import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import Logo from './src/components/Logo';
import { C } from './src/config/theme';
import Mesa from './src/mesa/Mesa';
import Inicio from './src/screens/Inicio';
import MeusAssets from './src/screens/MeusAssets';
import { PacksUsuario } from './src/screens/Packs';
import CriadorMapas from './src/screens/CriadorMapas';
import { entrarComPerfil, registrarRecente } from './src/services/auth';
import { enderecoDoSite, perfilDoSite } from './src/services/site';
import { codigoValido, mesaDoLink } from './src/utils/link';

const INICIO = { nome: 'inicio' };

export default function App() {
  const [usuario, setUsuario] = useState(null);
  const [erro, setErro] = useState(false);
  const [tela, setTela] = useState(INICIO); // inicio | meus | packs | mesa | mapas

  async function entrar() {
    const perfil = perfilDoSite();
    if (!perfil) {
      // aberto fora do site ou sem perfil: quem pede o código é a aba Mapas
      const mesa = mesaDoLink();
      window.top.location.replace(`${enderecoDoSite()}#/mapas${mesa ? '/' + mesa : ''}`);
      return;
    }
    setErro(false);
    try {
      setUsuario(await entrarComPerfil(perfil));
    } catch (e) {
      console.warn(e);
      setErro(true);
    }
  }

  useEffect(() => {
    entrar();
  }, []);

  function abrirMesa(codigo) {
    setTela({ nome: 'mesa', codigo });
    registrarRecente(usuario.usuario, codigo).catch(() => {});
  }

  useEffect(() => {
    if (!usuario) return undefined;
    const pedida = mesaDoLink();
    if (pedida) abrirMesa(pedida);
    // o site chama isto quando alguém abre outro link de mesa com a aba já carregada
    window.fluxoAbrirMesa = (c) => codigoValido(c) && abrirMesa(codigoValido(c));
    return () => {
      delete window.fluxoAbrirMesa;
    };
  }, [usuario]);

  const voltar = () => setTela(INICIO);

  let conteudo;
  if (!usuario) {
    conteudo = (
      <View style={s.splash}>
        <Logo tamanho={96} id="logoSplash" />
        {erro ? (
          <>
            <Text style={s.erro}>Não foi possível abrir seus mapas. Confira a conexão e tente de novo.</Text>
            <TouchableOpacity style={s.botao} onPress={entrar}>
              <Text style={s.botaoTxt}>Tentar de novo</Text>
            </TouchableOpacity>
          </>
        ) : (
          <ActivityIndicator color={C.destaque2} style={{ marginTop: 20 }} />
        )}
      </View>
    );
  } else if (tela.nome === 'mesa') {
    conteudo = (
      <Mesa
        key={tela.codigo}
        codigo={tela.codigo}
        usuario={usuario}
        onSair={voltar}
        onCriarMapa={() => setTela({ nome: 'mapas', de: tela })}
      />
    );
  } else if (tela.nome === 'meus') {
    conteudo = (
      <MeusAssets
        usuario={usuario}
        abaInicial={tela.aba}
        onVoltar={voltar}
        onAbrirPacks={() => setTela({ nome: 'packs', de: tela })}
        onCriarMapa={(asset) => setTela({ nome: 'mapas', asset, de: { nome: 'meus', aba: 'mapa' } })}
      />
    );
  } else if (tela.nome === 'mapas') {
    conteudo = (
      <CriadorMapas
        key={(tela.asset && tela.asset.id) || 'novo'}
        usuario={usuario}
        asset={tela.asset}
        onVoltar={() => setTela(tela.de || INICIO)}
      />
    );
  } else if (tela.nome === 'packs') {
    conteudo = <PacksUsuario usuario={usuario} abaInicial={tela.aba} onVoltar={() => setTela(tela.de || INICIO)} />;
  } else {
    conteudo = (
      <Inicio
        usuario={usuario}
        onAbrirMesa={abrirMesa}
        onMeusAssets={(aba) => setTela({ nome: 'meus', aba })}
        onPacks={(aba) => setTela({ nome: 'packs', aba })}
        onCriarMapa={(asset) => setTela({ nome: 'mapas', asset })}
      />
    );
  }

  return <View style={s.raiz}>{conteudo}</View>;
}

const s = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: C.bg },
  splash: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  erro: { color: C.texto, textAlign: 'center', marginTop: 20, maxWidth: 340 },
  botao: { backgroundColor: C.destaque, borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, marginTop: 16 },
  botaoTxt: { color: '#fff', fontWeight: '700' },
});
