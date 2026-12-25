import React from 'react';
import { View, Text, Image } from 'react-native';
import Icone from '@expo/vector-icons/MaterialCommunityIcons';
import { TokenMini } from './Ficha';
import { C } from '../config/theme';
import { useImagem } from '../services/imagens';
import Svg from 'react-native-svg';
import { MapaTilesSvg } from './MapaTiles';

// ---------- miniatura de qualquer asset ----------
export function AssetMini({ asset, tamanho = 46 }) {
  const src = useImagem(asset.tipo === 'objeto' || asset.tipo === 'mapa' ? asset.img : '');
  if (asset.tipo === 'personagem') return <TokenMini item={asset} tamanho={tamanho} />;
  const tiles = asset.tipo === 'mapa' && !asset.img && (asset.itens || []).find((i) => i.type === 'tiles');
  if (tiles) {
    const cel = tamanho / Math.max(tiles.cols || 1, tiles.rows || 1);
    return (
      <View style={{ width: tamanho, height: tamanho, borderRadius: 10, overflow: 'hidden', backgroundColor: C.painel2, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={(tiles.cols || 1) * cel} height={(tiles.rows || 1) * cel}>
          <MapaTilesSvg linhas={tiles.linhas} cel={cel} tema={tiles.tema} mostrarGrade={false} />
        </Svg>
      </View>
    );
  }
  const caixaMini = {
    width: tamanho,
    height: tamanho,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: C.painel2,
    borderWidth: 1,
    borderColor: C.borda,
  };
  if (src) {
    return (
      <View style={caixaMini}>
        <Image source={{ uri: src }} style={{ width: tamanho, height: tamanho }} resizeMode="cover" />
      </View>
    );
  }
  if (asset.tipo === 'objeto') {
    return (
      <View style={caixaMini}>
        <Text style={{ fontSize: tamanho * 0.55 }}>{asset.emoji || '❔'}</Text>
      </View>
    );
  }
  return (
    <View style={[caixaMini, { backgroundColor: asset.tipo === 'estrutura' ? 'rgba(240,184,90,0.15)' : 'rgba(43,120,150,0.2)' }]}>
      <Icone name={asset.tipo === 'estrutura' ? 'home-city-outline' : 'map-outline'} size={tamanho * 0.5} color={asset.tipo === 'estrutura' ? C.destaque2 : C.destaque} />
    </View>
  );
}
