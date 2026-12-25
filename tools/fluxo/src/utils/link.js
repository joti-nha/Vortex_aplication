// Links de convite para mesas: <site>/#/mapas/CODIGO
import { enderecoDoSite } from '../services/site';

const RE_CODIGO = /^[A-Z0-9]{4,8}$/;
export const codigoValido = (c) => (RE_CODIGO.test(String(c || '').toUpperCase()) ? String(c).toUpperCase() : null);

// Mesa pedida pelo site ao abrir a aba (fluxo/index.html?mesa=CODIGO)
export const mesaDoLink = () => codigoValido(new URLSearchParams(window.location.search).get('mesa'));

export const linkDaMesa = (codigo) => `${enderecoDoSite()}#/mapas/${codigo}`;
